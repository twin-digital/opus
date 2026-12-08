import { spawn } from 'node:child_process'
import { createHash } from 'node:crypto'
import { watch } from 'node:fs'
import { chmod, lstat, mkdir, mkdtemp, readdir, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { reapWhenParentDies } from '../test-support/reap.ts'

const packageRoot = path.resolve(import.meta.dirname, '..')
const cli = path.join(packageRoot, 'dist', 'cli.js')
const sample = path.join(packageRoot, '..', 'sample-product')
const MODEL = path.join(sample, 'model')
const VIEWS = path.join(sample, 'views', 'react')
// Measured: a build with a page takes about 3 s. The limit is more than 3 times that.
const RUN_MS = 60_000

/**
 * A `docker` that answers every command, and holds `start` until a signal ends it.
 */
const FAKE_DOCKER = `#!/usr/bin/env node
import { writeFileSync } from 'node:fs'
import { join } from 'node:path'
if (process.argv[2] === 'start') {
  writeFileSync(join(process.env.HOLD_DIR, 'held'), '')
  setInterval(() => undefined, 1_000_000)
} else {
  process.exit(0)
}
`

const hashOf = async (file: string) =>
  createHash('sha256')
    .update(await readFile(file))
    .digest('hex')

/**
 * The kind or the hash of each entry under `folder`, and of `folder`.
 */
const snapshot = async (folder: string): Promise<Record<string, string>> => {
  const result: Record<string, string> = { '.': 'dir' }
  for (const entry of await readdir(folder, { recursive: true, withFileTypes: true })) {
    const full = path.join(entry.parentPath, entry.name)
    result[path.relative(folder, full)] = entry.isDirectory() ? 'dir' : await hashOf(full)
  }
  return result
}

describe('wishem build --replace when the process stops', () => {
  let root: string
  const groups: number[] = []

  const killGroup = (pid: number | undefined, signal: NodeJS.Signals) => {
    if (pid === undefined) {
      return
    }
    try {
      process.kill(-pid, signal)
    } catch {
      // The group has ended.
    }
  }

  /**
   * Runs the command to its end.
   */
  const run = async (args: string[]) => {
    const child = spawn(process.execPath, [cli, ...args], { detached: true, stdio: ['ignore', 'pipe', 'pipe'] })
    groups.push(child.pid ?? 0)
    child.stdout.resume()
    child.stderr.resume()
    return new Promise<number | null>((resolve) => {
      const timer = setTimeout(() => {
        killGroup(child.pid, 'SIGKILL')
      }, RUN_MS)
      child.on('close', (code) => {
        clearTimeout(timer)
        resolve(code)
      })
    })
  }

  beforeEach(async () => {
    root = await mkdtemp(path.join(tmpdir(), 'wishem-cli-stop-'))
  })

  afterEach(async () => {
    groups.splice(0).forEach((pid) => {
      killGroup(pid, 'SIGKILL')
    })
    await rm(root, { recursive: true, force: true })
  })

  it.each(['SIGINT', 'SIGKILL'] as const)(
    'keeps the earlier build byte for byte after %s, and the next build is not blocked',
    async (signal) => {
      const out = path.join(root, 'game')
      const base = ['build', '--product', MODEL, '--out', out]
      expect(await run([...base, '--product-views', VIEWS])).toBe(0)
      const folder = await snapshot(out)
      const archive = await hashOf(`${out}.tar.gz`)

      const bin = path.join(root, 'bin')
      const hold = path.join(root, 'hold')
      await mkdir(bin)
      await mkdir(hold)
      await writeFile(path.join(bin, 'docker'), FAKE_DOCKER)
      await chmod(path.join(bin, 'docker'), 0o755)
      const views = path.join(root, 'godot-views')
      await mkdir(views)
      // the stage of the export lives in the root, so a killed process leaves nothing outside it
      const scratch = path.join(root, 'scratch')
      await mkdir(scratch)
      const held = new Promise<void>((resolve) => {
        const watcher = watch(hold, (_event, name) => {
          if (name === 'held') {
            watcher.close()
            resolve()
          }
        })
      })
      const child = spawn(process.execPath, [cli, ...base, '--godot-views', views, '--replace'], {
        detached: true,
        stdio: ['ignore', 'pipe', 'pipe'],
        env: {
          ...process.env,
          PATH: `${bin}${path.delimiter}${process.env.PATH ?? ''}`,
          HOLD_DIR: hold,
          TMPDIR: scratch,
        },
      })
      groups.push(child.pid ?? 0)
      if (child.pid !== undefined) {
        reapWhenParentDies(child.pid)
      }
      child.stdout.resume()
      child.stderr.resume()
      const ended = new Promise<void>((resolve) => {
        child.on('close', () => {
          resolve()
        })
      })
      let timer: NodeJS.Timeout | undefined
      const late = new Promise<never>((_resolve, reject) => {
        timer = setTimeout(() => {
          reject(new Error('the build did not reach the export'))
        }, RUN_MS)
      })
      await Promise.race([held, late]).finally(() => {
        clearTimeout(timer)
      })

      killGroup(child.pid, signal)
      await ended
      if (signal === 'SIGINT') {
        expect(await readdir(scratch)).toEqual([])
      }

      expect(await snapshot(out)).toEqual(folder)
      expect(await hashOf(`${out}.tar.gz`)).toBe(archive)

      expect(await run([...base, '--product-views', VIEWS, '--replace'])).toBe(0)
      expect((await readdir(root)).filter((name) => name.startsWith('game')).sort()).toEqual(['game', 'game.tar.gz'])
      expect((await lstat(path.join(out, 'run.mjs'))).isFile()).toBe(true)
    },
    RUN_MS * 3,
  )
})
