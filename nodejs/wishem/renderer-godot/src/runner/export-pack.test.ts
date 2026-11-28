// @vitest-environment node
import { EventEmitter } from 'node:events'
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { PassThrough } from 'node:stream'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { DOCKER_REQUIRED_MESSAGE, type ChildProcessLike, type DockerCli } from './docker.js'
import { exportGodotPack } from './export-pack.js'

/** A child process that prints the output and ends with the exit code. */
class FakeChild extends EventEmitter implements ChildProcessLike {
  readonly stdin = new PassThrough()
  readonly stdout = new PassThrough()
  readonly stderr = new PassThrough()

  constructor(output: string, code: number) {
    super()
    setImmediate(() => {
      this.stdout.end(output)
      this.stderr.end()
      setImmediate(() => this.emit('exit', code))
    })
  }

  kill() {
    // Nothing runs.
  }
}

/** A child process that never ends until it is killed. */
class HangingChild extends EventEmitter implements ChildProcessLike {
  readonly stdin = new PassThrough()
  readonly stdout = new PassThrough()
  readonly stderr = new PassThrough()
  killed = false

  kill() {
    this.killed = true
  }
}

interface Copy {
  files: string[]
  preset: string
  view: string
}

describe('exportGodotPack', () => {
  let work: string
  let viewsDir: string
  let outFile: string
  let events: string[]
  let copies: Copy[]
  let exitCode: number
  let output: string
  let infoWorks: boolean
  let packCopyWorks: boolean
  let hangs: HangingChild | undefined

  beforeEach(() => {
    work = mkdtempSync(join(tmpdir(), 'wishem-godot-pack-'))
    viewsDir = join(work, 'my-views')
    mkdirSync(viewsDir)
    writeFileSync(join(viewsDir, 'Box.gd'), 'extends Node')
    outFile = join(work, 'out', 'product.pck')
    events = []
    copies = []
    exitCode = 0
    output = ''
    infoWorks = true
    packCopyWorks = true
    hangs = undefined
  })

  afterEach(() => {
    rmSync(work, { recursive: true, force: true })
  })

  const fakeDocker = (): DockerCli => ({
    run: (args) => {
      events.push(`run ${args.join(' ')}`)
      if (args[0] === 'info') {
        return infoWorks ? 'ok' : undefined
      }
      if (args[0] === 'ps') {
        return 'old1\n'
      }
      if (args[0] === 'cp' && args[2].endsWith(':/srv/godot')) {
        const dir = args[1]
        copies.push({
          files: readdirSync(dir, { recursive: true, withFileTypes: true })
            .filter((entry) => entry.isFile())
            .map((entry) => join(entry.parentPath, entry.name).slice(dir.length + 1))
            .sort(),
          preset: readFileSync(join(dir, 'export_presets.cfg'), 'utf8'),
          view: readFileSync(join(dir, 'views', 'Box.gd'), 'utf8'),
        })
      }
      if (args[0] === 'cp' && args[1].includes(':/out/')) {
        if (!packCopyWorks) {
          return undefined
        }
        writeFileSync(args[2], 'PACK')
      }
      return ''
    },
    spawn: (args) => {
      events.push(`spawn ${args.join(' ')}`)
      if (hangs !== undefined) {
        return hangs
      }
      return new FakeChild(output, exitCode)
    },
  })

  const exportPack = () => exportGodotPack({ viewsDir, outFile, docker: fakeDocker(), log: () => undefined })

  it('copies the project with no tests and with the views folder as views', async () => {
    await exportPack()
    expect(copies).toHaveLength(1)
    const [copy] = copies
    expect(copy.files.some((file) => file.startsWith('tests/'))).toBe(false)
    expect(copy.files).toContain('main.gd')
    expect(copy.files).toContain('project.godot')
    expect(copy.files).toContain('views/Box.gd')
    expect(copy.files).not.toContain('views/ClearColor.gd')
    expect(copy.view).toBe('extends Node')
  })

  it('writes the preset for a pack', async () => {
    await exportPack()
    expect(copies[0].preset).toContain('name="Pack"')
    expect(copies[0].preset).toContain('platform="Linux"')
  })

  it('exports the pack in a container and copies it to the out file', async () => {
    await exportPack()
    expect(events.some((e) => e.includes('--export-pack Pack /out/product.pck'))).toBe(true)
    expect(existsSync(outFile)).toBe(true)
    expect(readFileSync(outFile, 'utf8')).toBe('PACK')
  })

  it('gives the container a label and removes it after a pass', async () => {
    await exportPack()
    const create = events.find((e) => e.startsWith('run create'))
    expect(create).toMatch(/--label wishem-godot-pack=[0-9a-f]{8}/)
    expect(events.at(-1)).toMatch(/^run rm --force wishem-godot-pack-[0-9a-f]{8}$/)
    expect(events.some((e) => e.startsWith('run rm --force old1'))).toBe(true)
  })

  it('removes the container and rejects with the output of Godot after a failed export', async () => {
    exitCode = 1
    output = 'ERROR: the export failed'
    await expect(exportPack()).rejects.toThrow('ERROR: the export failed')
    expect(events.at(-1)).toMatch(/^run rm --force wishem-godot-pack-[0-9a-f]{8}$/)
  })

  it('removes the container and rejects when the copy of the pack fails', async () => {
    packCopyWorks = false
    await expect(exportPack()).rejects.toThrow('The copy of the pack failed.')
    expect(events.at(-1)).toMatch(/^run rm --force wishem-godot-pack-[0-9a-f]{8}$/)
  })

  it('kills the child, removes the container and rejects when the export passes the limit', async () => {
    hangs = new HangingChild()
    hangs.stdout.write('Godot is busy')
    await expect(
      exportGodotPack({ viewsDir, outFile, docker: fakeDocker(), log: () => undefined, limitMs: 50 }),
    ).rejects.toThrow(/did not end within 50 ms[\s\S]*Godot is busy/)
    expect(hangs.killed).toBe(true)
    expect(events.at(-1)).toMatch(/^run rm --force wishem-godot-pack-[0-9a-f]{8}$/)
  })

  it('rejects when Docker is not available', async () => {
    infoWorks = false
    await expect(exportPack()).rejects.toThrow(DOCKER_REQUIRED_MESSAGE)
  })
})
