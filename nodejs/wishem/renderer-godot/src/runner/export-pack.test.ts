// @vitest-environment node
import { EventEmitter } from 'node:events'
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { PassThrough } from 'node:stream'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { DOCKER_REQUIRED_MESSAGE, type ChildProcessLike, type DockerCli } from './docker.js'
import { exportGodotPack, packLabel } from './export-pack.js'

const host = vi.hoisted(() => ({ name: 'host-a' }))

vi.mock('node:os', async (importOriginal) => ({
  ...(await importOriginal<typeof import('node:os')>()),
  hostname: () => host.name,
}))

/**
 * A child process that prints the output and ends with the exit code (or null for a signal).
 */
class FakeChild extends EventEmitter implements ChildProcessLike {
  readonly stdin = new PassThrough()
  readonly stdout = new PassThrough()
  readonly stderr = new PassThrough()

  constructor(output: string, code: number | null, errorOutput = '') {
    super()
    setImmediate(() => {
      this.stdout.end(output)
      this.stderr.end(errorOutput)
      setImmediate(() => this.emit('exit', code))
    })
  }

  kill() {
    // Nothing runs.
  }
}

/**
 * A child process that never ends until it is killed.
 */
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
  stage: string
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
  let exitCode: number | null
  let output: string
  let errorOutput: string
  let psOutput: string | undefined
  let createWorks: boolean
  let projectCopyWorks: boolean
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
    errorOutput = ''
    psOutput = 'old1\n'
    createWorks = true
    projectCopyWorks = true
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
        return psOutput
      }
      if (args[0] === 'create' && !createWorks) {
        return undefined
      }
      if (args[0] === 'cp' && args[2].endsWith(':/srv/godot')) {
        if (!projectCopyWorks) {
          return undefined
        }
        const dir = args[1]
        copies.push({
          stage: dir,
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
      return new FakeChild(output, exitCode, errorOutput)
    },
  })

  const exportPack = () => exportGodotPack({ viewsDir, outFile, docker: fakeDocker(), log: () => undefined })

  const createEvent = () => events.find((e) => e.startsWith('run create')) ?? ''
  const containerName = () => /--name (wishem-godot-pack-[0-9a-f]{8})/.exec(createEvent())?.[1] ?? ''
  const labelOf = () => /--label (\S+)/.exec(createEvent())?.[1] ?? ''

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

  it('names the container and starts it with attached output', async () => {
    await exportPack()
    expect(containerName()).not.toBe('')
    expect(events).toContain(`spawn start --attach ${containerName()}`)
    expect(events.at(-1)).toBe(`run rm --force ${containerName()}`)
  })

  it('makes the out folder and imports the project before it exports the pack', async () => {
    await exportPack()
    const command = createEvent()
    expect(command.indexOf('mkdir -p /out')).toBeGreaterThan(-1)
    expect(command.indexOf('--import')).toBeGreaterThan(command.indexOf('mkdir -p /out'))
    expect(command.indexOf('--export-pack')).toBeGreaterThan(command.indexOf('--import'))
  })

  it('removes the old containers of the same out file, and only them', async () => {
    await exportPack()
    expect(events).toContain(`run ps -aq --filter label=${labelOf()}`)
    expect(events).toContain('run rm --force old1')
  })

  it('logs a line when a container is not removed', async () => {
    const lines: string[] = []
    const docker = fakeDocker()
    const run = docker.run
    docker.run = (args) => (args[0] === 'rm' ? undefined : run(args))
    await exportGodotPack({ viewsDir, outFile, docker, log: (line) => lines.push(line) })
    expect(lines.filter((line) => line.includes('was not removed'))).toHaveLength(2)
    expect(lines.some((line) => line.includes('docker rm --force old1'))).toBe(true)
    expect(lines.some((line) => /docker rm --force wishem-godot-pack-[0-9a-f]{8}$/.test(line))).toBe(true)
  })

  it('leaves no signal listener after an export', async () => {
    const before = [process.listenerCount('SIGINT'), process.listenerCount('SIGTERM')]
    await exportPack()
    exitCode = 1
    await expect(exportPack()).rejects.toThrow('failed')
    expect([process.listenerCount('SIGINT'), process.listenerCount('SIGTERM')]).toEqual(before)
  })

  it('removes no old container when there is none', async () => {
    psOutput = ''
    await exportPack()
    expect(events.filter((e) => e.startsWith('run rm'))).toEqual([`run rm --force ${containerName()}`])
  })

  it('goes on when the list of old containers fails', async () => {
    psOutput = undefined
    await exportPack()
    expect(events.filter((e) => e.startsWith('run rm'))).toEqual([`run rm --force ${containerName()}`])
  })

  it('gives the container the label of the out file', async () => {
    await exportPack()
    expect(labelOf()).toBe(packLabel(outFile))
    expect(packLabel(outFile)).not.toBe(packLabel(join(work, 'out', 'other.pck')))
    expect(packLabel(`${work}/out/../out/product.pck`)).toBe(packLabel(outFile))
    const onHostA = packLabel(outFile)
    host.name = 'host-b'
    try {
      expect(packLabel(outFile)).not.toBe(onHostA)
    } finally {
      host.name = 'host-a'
    }
  })

  it('gives a label of 8 hex digits that differs for the same file name in another folder', () => {
    expect(packLabel(outFile)).toMatch(/^wishem-godot-pack=[0-9a-f]{8}$/)
    expect(packLabel(join(work, 'other', 'product.pck'))).not.toBe(packLabel(outFile))
  })

  it('silences the output of the import', async () => {
    await exportPack()
    expect(createEvent()).toContain('--import >/dev/null 2>&1;')
  })

  it('copies the pack with the name of the out file', async () => {
    outFile = join(work, 'out', 'my-game.pck')
    await exportPack()
    expect(createEvent()).toContain('--export-pack Pack /out/my-game.pck')
    expect(events).toContain(`run cp ${containerName()}:/out/my-game.pck ${outFile}`)
    expect(readFileSync(outFile, 'utf8')).toBe('PACK')
  })

  it('makes each missing folder of the out file', async () => {
    outFile = join(work, 'a', 'b', 'product.pck')
    await exportPack()
    expect(existsSync(outFile)).toBe(true)
  })

  it('removes the staged copy of the project after a pass and after a failure', async () => {
    await exportPack()
    expect(existsSync(copies[0].stage)).toBe(false)
    exitCode = 1
    await expect(exportPack()).rejects.toThrow('failed')
    expect(existsSync(copies[1].stage)).toBe(false)
  })

  it('rejects when the creation of the container fails', async () => {
    createWorks = false
    await expect(exportPack()).rejects.toThrow('The creation of the container failed.')
    expect(events.some((e) => e.startsWith('run cp'))).toBe(false)
  })

  it('removes the container and rejects when the copy of the project fails', async () => {
    projectCopyWorks = false
    await expect(exportPack()).rejects.toThrow('The copy of the Godot project failed.')
    expect(events.some((e) => e.startsWith('spawn'))).toBe(false)
    expect(events.at(-1)).toBe(`run rm --force ${containerName()}`)
  })

  it('includes the error output of Godot in the message of a failed export', async () => {
    exitCode = 1
    errorOutput = 'ERROR: from the error stream'
    await expect(exportPack()).rejects.toThrow('ERROR: from the error stream')
  })

  it('rejects when Godot ends with no exit code', async () => {
    exitCode = null
    await expect(exportPack()).rejects.toThrow('failed (exit code 1)')
  })

  it('rejects when Godot ends with a negative exit code', async () => {
    exitCode = -1
    await expect(exportPack()).rejects.toThrow('exit code -1')
  })

  it('reports the exit code of a failed export', async () => {
    exitCode = 2
    await expect(exportPack()).rejects.toThrow('exit code 2')
  })

  it('logs the image and the file of the pack', async () => {
    const lines: string[] = []
    await exportGodotPack({ viewsDir, outFile, docker: fakeDocker(), log: (line) => lines.push(line) })
    expect(lines.some((line) => /^wishem-godot: image wishem-godot:4\.7\.2-[0-9a-f]{12} is ready$/.test(line))).toBe(
      true,
    )
    expect(lines.at(-1)).toBe(`wishem-godot: pack ${outFile} is ready`)
  })

  it('logs to the console when it has no log function', async () => {
    const spy = vi.spyOn(console, 'log').mockImplementation(() => undefined)
    try {
      await exportGodotPack({ viewsDir, outFile, docker: fakeDocker() })
      expect(spy).toHaveBeenCalledWith(`wishem-godot: pack ${outFile} is ready`)
    } finally {
      spy.mockRestore()
    }
  })

  describe('the time limit', () => {
    afterEach(() => {
      vi.useRealTimers()
    })

    it('clears the timer when the export ends', async () => {
      vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] })
      await exportPack()
      expect(vi.getTimerCount()).toBe(0)
    })

    it('is 120000 ms when the options give none', async () => {
      vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] })
      hangs = new HangingChild()
      let message = ''
      const pending = exportPack().catch((error: unknown) => {
        message = (error as Error).message
      })
      await vi.advanceTimersByTimeAsync(119_999)
      expect(message).toBe('')
      await vi.advanceTimersByTimeAsync(1)
      await pending
      expect(message).toContain('did not end within 120000 ms')
    })
  })

  it('rejects when Docker is not available', async () => {
    infoWorks = false
    await expect(exportPack()).rejects.toThrow(DOCKER_REQUIRED_MESSAGE)
  })
})
