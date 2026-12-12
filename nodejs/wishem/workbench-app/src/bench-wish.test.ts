// @vitest-environment node
// The bench case of the time of a wish (#2136): the option errors and one small run with a real workbench and `play`.
import { spawn, type ChildProcess } from 'node:child_process'
import { existsSync, mkdtempSync, readdirSync, readFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { createConnection } from 'node:net'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { WishTimes } from '@thrashplay/wishem-agent'
import { processesOf, untilNoProcess } from './test/code-guide.js'

const script = join(import.meta.dirname, '..', 'scripts', 'bench-wish.ts')
// The small run takes about 4 s. Each limit is more than 3 times that, and less than the timeout of the test.
const EXIT_MS = 100_000
const OPTION_EXIT_MS = 20_000
const TEST_MS = 120_000
// The hold point comes after the start of the workbench and of play, about 3 s. Each of the 2 signals gets its own waits.
const HOLD_MS = 40_000
const SIGNAL_EXIT_MS = 15_000

const portOpen = (host: string, port: number) =>
  new Promise<boolean>((resolve) => {
    const socket = createConnection({ host, port })
    socket.once('connect', () => {
      socket.destroy()
      resolve(true)
    })
    socket.once('error', () => {
      resolve(false)
    })
  })

interface Finished {
  code: number | null
  lines: string[]
}

describe('the bench case of the time of a wish', () => {
  let out = ''
  const children: ChildProcess[] = []
  const kept: string[] = []

  beforeEach(() => {
    out = mkdtempSync(join(tmpdir(), 'bench-wish-'))
  })

  afterEach(async () => {
    // Kill each child that is still alive, by its process group, and wait for its exit.
    for (const child of children.splice(0)) {
      if (child.exitCode === null && child.signalCode === null && child.pid !== undefined) {
        try {
          process.kill(-child.pid, 'SIGKILL')
        } catch {
          // The group is gone.
        }
        await new Promise<void>((resolve) => {
          child.once('exit', () => {
            resolve()
          })
          setTimeout(resolve, 5_000)
        })
      }
    }
    const left: number[] = []
    for (const folder of kept.splice(0)) {
      left.push(...(await untilNoProcess(folder)))
      rmSync(folder, { recursive: true, force: true })
    }
    rmSync(out, { recursive: true, force: true })
    expect(left).toEqual([])
  })

  const run = (args: string[], limit: number, what: string, env: Record<string, string> = {}) =>
    new Promise<Finished>((resolve, reject) => {
      const child = spawn('node', [script, ...args], {
        detached: true,
        stdio: ['ignore', 'pipe', 'pipe'],
        env: { ...process.env, ...env },
      })
      children.push(child)
      let text = ''
      child.stdout.on('data', (chunk: Buffer) => {
        text += chunk.toString()
      })
      child.stderr.on('data', (chunk: Buffer) => {
        text += chunk.toString()
      })
      const timer = setTimeout(() => {
        reject(new Error(`no exit of the child process (${what}) in ${String(limit)} ms. Output:\n${text}`))
      }, limit)
      child.on('exit', (code) => {
        clearTimeout(timer)
        const lines = text.split('\n').filter((line) => line !== '')
        const folder = lines.find((line) => line.startsWith('bench-wish: fixture at '))?.slice(23)
        if (folder !== undefined) {
          kept.push(folder)
        }
        resolve({ code, lines })
      })
    })

  it('gives exit code 2 and the line for a number of runs that is not a whole number of 1 or more', async () => {
    const result = await run(['--runs', 'zero'], OPTION_EXIT_MS, 'a wrong number of runs')
    expect(result).toEqual({
      code: 2,
      lines: ['bench-wish: the number of runs zero is not a whole number of 1 or more'],
    })
    expect((await run(['--runs', '0'], OPTION_EXIT_MS, 'zero runs')).code).toBe(2)
  })

  it('gives exit code 2 for an option that the case does not know', async () => {
    const result = await run(['--runs', '1', '--bogus'], OPTION_EXIT_MS, 'an unknown option')
    expect(result.code).toBe(2)
    expect(result.lines).toHaveLength(1)
    expect(result.lines[0]).toMatch(/^bench-wish: /)
  })

  it(
    'runs the small case: the lines, the result file, and the record file with 5 call rows',
    { timeout: TEST_MS },
    async () => {
      const result = await run(['--runs', '1', '--small', '--keep', '--out', out], EXIT_MS, 'the small run')
      expect(result.code, result.lines.join('\n')).toBe(0)
      const text = result.lines.join('\n')
      expect(text).toContain('bench-wish: run 1 of 1: done, 3 changes, 5 calls')
      expect(text).toMatch(/bench-wish: readScript: 1 calls, median \d+ ms, max \d+ ms, check median \d+ ms/)
      expect(text).toMatch(/bench-wish: writeScript: 2 calls, median \d+ ms, max \d+ ms, check median \d+ ms/)
      expect(text).toMatch(/bench-wish: writeView: 1 calls/)
      expect(text).toMatch(/bench-wish: totals: median total [\d.]+ s, tools [\d.]+ s, checks [\d.]+ s/)
      expect(text).toMatch(
        /bench-wish: hand save: 2 saves, code median \d+ ms, max \d+ ms, play median \d+ ms, max \d+ ms, 0 timeouts/,
      )

      const files = readdirSync(out)
      expect(files).toHaveLength(1)
      expect(files[0]).toMatch(/^wish-tools-.*\.json$/)
      const resultFile = JSON.parse(readFileSync(join(out, files[0] ?? ''), 'utf8')) as {
        commit: string
        runs: { times: WishTimes; saves: { codeMs?: number; playMs?: number }[] }[]
      }
      expect(resultFile.commit).toMatch(/^[0-9a-f]{40}$/)
      expect(resultFile.runs).toHaveLength(1)
      expect(resultFile.runs[0]?.saves).toHaveLength(2)

      const folder = result.lines.find((line) => line.startsWith('bench-wish: fixture at '))?.slice(23) ?? ''
      const directory = join(folder, 'model', '.wishem', 'wish-times')
      expect(existsSync(directory)).toBe(true)
      const records = readdirSync(directory)
      expect(records).toHaveLength(1)
      const record = JSON.parse(readFileSync(join(directory, records[0] ?? ''), 'utf8')) as WishTimes
      expect(record.calls).toHaveLength(5)
      expect(record.calls.filter((call) => call.tool.startsWith('read'))).toHaveLength(2)
      const writes = record.calls.filter((call) => call.tool.startsWith('write'))
      expect(writes).toHaveLength(3)
      for (const call of writes.filter((entry) => entry.tool === 'writeScript')) {
        expect(call.checkMs).toBeGreaterThan(0)
      }
      expect(await untilNoProcess(folder)).toEqual([])
    },
  )

  it('closes the workbench and play on SIGTERM and SIGINT, and exits with 1', { timeout: TEST_MS }, async () => {
    for (const signal of ['SIGTERM', 'SIGINT'] as const) {
      const child = spawn('node', [script, '--runs', '1', '--small', '--out', out], {
        detached: true,
        stdio: ['ignore', 'pipe', 'pipe'],
        env: { ...process.env, WISHEM_BENCH_HOLD: 'play' },
      })
      children.push(child)
      let text = ''
      const exited = new Promise<number | null>((resolve) => {
        child.on('exit', (code) => {
          resolve(code)
        })
      })
      for (const stream of [child.stdout, child.stderr]) {
        stream.on('data', (chunk: Buffer) => {
          text += chunk.toString()
        })
      }
      const held = await vi.waitFor(
        () => {
          const found = /bench-wish: hold: folder (\S+) link ws:\/\/([^:/\s]+):(\d+)/.exec(text)
          if (found === null) {
            throw new Error(`no hold line yet. Output:\n${text}`)
          }
          return { folder: found[1], host: found[2], port: Number(found[3]) }
        },
        { timeout: HOLD_MS, interval: 50 },
      )
      kept.push(held.folder)
      expect(processesOf(held.folder).length, 'play runs at the hold point').toBeGreaterThan(0)
      expect(await portOpen(held.host, held.port), 'the workbench listens at the hold point').toBe(true)

      expect(child.pid).toBeDefined()
      process.kill(child.pid ?? 0, signal)
      const code = await Promise.race([
        exited,
        new Promise<string>((resolve) =>
          setTimeout(() => {
            resolve(`no exit in ${String(SIGNAL_EXIT_MS)} ms`)
          }, SIGNAL_EXIT_MS),
        ),
      ])
      expect(code, `exit code after ${signal}. Output:\n${text}`).toBe(1)
      expect(await untilNoProcess(held.folder), `processes of play after ${signal}`).toEqual([])
      expect(await portOpen(held.host, held.port), `the workbench listens after ${signal}`).toBe(false)
    }
  })
})
