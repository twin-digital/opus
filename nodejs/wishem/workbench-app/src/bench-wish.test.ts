// @vitest-environment node
// The bench case of the time of a wish (#2136): the option errors and one small run with a real workbench and `play`.
import { spawn, type ChildProcess } from 'node:child_process'
import { existsSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { createConnection } from 'node:net'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { WishTimes } from '@thrashplay/wishem-agent'
import { pidEnded } from '@thrashplay/wishem-agent/test-support'
import { largeGameAnswer, LARGE_GAME_WISH } from '@thrashplay/wishem-agent/fixtures/large-game'
import { processesOf, untilNoProcess } from './test/code-guide.js'
import { FAKE_CLAUDE } from '../tests/start-fake.js'

const script = join(import.meta.dirname, '..', 'scripts', 'bench-wish.ts')
// The small run takes about 4 s. Each limit is more than 3 times that, and less than the timeout of the test.
const EXIT_MS = 100_000
const OPTION_EXIT_MS = 20_000
const TEST_MS = 120_000
// The hold point comes after the start of the workbench and of play, about 3 s. Each of the 2 signals gets its own waits.
const HOLD_MS = 40_000
const SIGNAL_EXIT_MS = 15_000
// The large scripted run takes about 3 s, a fake Claude run about 2 to 4 s. Each limit is 3 times that or more.
const LARGE_EXIT_MS = 30_000
const LARGE_TEST_MS = 60_000
const FAKE_EXIT_MS = 30_000
const FAKE_TEST_MS = 60_000
const FAKE_HOLD_MS = 20_000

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

  it('gives exit code 2 and the line for each wrong option of the fixture and the adapter', async () => {
    expect(await run(['--fixture', 'huge'], OPTION_EXIT_MS, 'a wrong fixture')).toEqual({
      code: 2,
      lines: ['bench-wish: the fixture huge is not test or large'],
    })
    expect(await run(['--adapter', 'gpt'], OPTION_EXIT_MS, 'a wrong adapter')).toEqual({
      code: 2,
      lines: ['bench-wish: the adapter gpt is not scripted or claude'],
    })
    expect(await run(['--fixture', 'large', '--small'], OPTION_EXIT_MS, 'small with large')).toEqual({
      code: 2,
      lines: ['bench-wish: --small works only with the fixture test'],
    })
  })

  it(
    'runs the large fixture: 41 calls, no turns, 5 hand saves, codeBytes on the reads, the result file',
    { timeout: LARGE_TEST_MS },
    async () => {
      const result = await run(
        ['--fixture', 'large', '--runs', '1', '--keep', '--out', out],
        LARGE_EXIT_MS,
        'large run',
      )
      expect(result.code, result.lines.join('\n')).toBe(0)
      const text = result.lines.join('\n')
      expect(text).toContain('bench-wish: run 1 of 1: done, 1 changes, 41 calls')
      expect(text).toContain('bench-wish: readScript: 20 calls')
      expect(text).toContain('bench-wish: readView: 20 calls')
      expect(text).toContain('bench-wish: read share: no turns')
      expect(text).toMatch(/bench-wish: hand save: 5 saves, .* 0 timeouts/)
      expect(text).toMatch(/bench-wish: code bytes: read median [1-9]\d*, project [1-9]\d*/)

      const files = readdirSync(out)
      expect(files).toHaveLength(1)
      const resultFile = JSON.parse(readFileSync(join(out, files[0] ?? ''), 'utf8')) as {
        fixture: string
        adapter: string
        runs: { saves: unknown[]; codeBytes: { read: number; project: number } }[]
      }
      expect(resultFile.fixture).toBe('large')
      expect(resultFile.adapter).toBe('scripted')
      expect(resultFile.runs[0]?.saves).toHaveLength(5)
      expect(resultFile.runs[0]?.codeBytes.read).toBeGreaterThan(0)
      expect(resultFile.runs[0]?.codeBytes.project).toBeGreaterThan(resultFile.runs[0]?.codeBytes.read ?? 0)

      const folder = result.lines.find((line) => line.startsWith('bench-wish: fixture at '))?.slice(23) ?? ''
      const directory = join(folder, 'model', '.wishem', 'wish-times')
      const records = readdirSync(directory)
      expect(records).toHaveLength(1)
      const record = JSON.parse(readFileSync(join(directory, records[0] ?? ''), 'utf8')) as WishTimes
      expect(record.calls).toHaveLength(41)
      for (const row of record.calls.filter((call) => call.tool.startsWith('read'))) {
        expect(row.codeBytes, row.tool).toBeGreaterThan(0)
      }
      expect(await untilNoProcess(folder)).toEqual([])
    },
  )

  describe('with the Claude adapter and the fake command', () => {
    const fakeEnv = (script: object) => {
      const record = join(out, 'record.json')
      const file = join(out, 'fake.json')
      writeFileSync(file, JSON.stringify({ ...script, record }))
      return {
        record,
        env: {
          WISHEM_FAKE_CLAUDE: file,
          WISHEM_BENCH_CLAUDE_COMMAND: JSON.stringify([process.execPath, FAKE_CLAUDE]),
        },
      }
    }
    const args = ['--fixture', 'large', '--adapter', 'claude', '--runs', '1', '--keep', '--out']
    const answer = largeGameAnswer()
    const writeCall = { tool: 'writeScript', arguments: { target: 'product', name: 'Trap', code: answer.code } }
    const readCall = { tool: 'readScript', arguments: { target: 'product', name: 'Trap' } }

    it(
      '(a) gives exit code 1 and the line of the failed wish when the fake is not logged in',
      { timeout: FAKE_TEST_MS },
      async () => {
        const { env } = fakeEnv({ fixture: 'not-logged-in' })
        const result = await run([...args, out], FAKE_EXIT_MS, 'the fake that is not logged in', env)
        expect(result.code, result.lines.join('\n')).toBe(1)
        expect(result.lines).toContainEqual(
          expect.stringMatching(/^bench-wish: run 1 of 1: failed, the wish ended with the status failed: .+/),
        )
        expect(result.lines.join('\n')).not.toContain('hand save')
        const folder = result.lines.find((line) => line.startsWith('bench-wish: fixture at '))?.slice(23) ?? ''
        expect(await untilNoProcess(folder)).toEqual([])
      },
    )

    it(
      '(b) gives the share line, no hand-save line, and the Trap that the model wrote',
      { timeout: FAKE_TEST_MS },
      async () => {
        const { env, record } = fakeEnv({ fixture: 'bench-read-share', calls: [readCall, writeCall] })
        const result = await run([...args, out], FAKE_EXIT_MS, 'the fake that reads and writes', env)
        expect(result.code, result.lines.join('\n')).toBe(0)
        const text = result.lines.join('\n')
        expect(text).toContain('bench-wish: run 1 of 1: done, 1 changes, 2 calls')
        // The turns hold 10000, 30000, and 40000 input tokens. Turn 1 reads: 10000 of 80000 is 12.5 %.
        expect(text).toMatch(
          /bench-wish: read share: median time \d+(\.\d)? %, input tokens 12\.5 %, after-read time \d+(\.\d)? %, after-read input tokens \d+(\.\d)? %, 1 runs, 0 turns with no tokens/,
        )
        expect(text).not.toContain('hand save')
        const folder = result.lines.find((line) => line.startsWith('bench-wish: fixture at '))?.slice(23) ?? ''
        expect(readFileSync(join(folder, 'product', 'scripts', 'Trap.ts'), 'utf8')).toBe(answer.code)
        expect(answer.code).toContain('damage')
        const fake = JSON.parse(readFileSync(record, 'utf8')) as { pid: number; stdin: string }
        expect(fake.stdin).toContain(LARGE_GAME_WISH)
        expect(pidEnded(fake.pid)).toBe(true)
        expect(await untilNoProcess(folder)).toEqual([])
      },
    )

    it('(c) passes when the model makes one refused call', { timeout: FAKE_TEST_MS }, async () => {
      const refused = { tool: 'readScript', arguments: { target: 'product', name: 'NoSuchScript' } }
      const { env } = fakeEnv({ fixture: 'bench-read-share', calls: [refused, writeCall] })
      const result = await run([...args, out], FAKE_EXIT_MS, 'the fake that makes a refused call', env)
      expect(result.code, result.lines.join('\n')).toBe(0)
      expect(result.lines.join('\n')).toContain('bench-wish: run 1 of 1: done, 1 changes, 2 calls')
      const folder = result.lines.find((line) => line.startsWith('bench-wish: fixture at '))?.slice(23) ?? ''
      expect(await untilNoProcess(folder)).toEqual([])
    })

    it(
      'closes the workbench and the Claude child on SIGTERM and SIGINT at the hold point of the wish',
      { timeout: FAKE_TEST_MS * 2 },
      async () => {
        for (const signal of ['SIGTERM', 'SIGINT'] as const) {
          const { env, record } = fakeEnv({ hold: true, fixture: 'bench-read-share', printLines: 1 })
          rmSync(record, { force: true })
          const child = spawn('node', [script, ...args, out], {
            detached: true,
            stdio: ['ignore', 'pipe', 'pipe'],
            env: { ...process.env, ...env, WISHEM_BENCH_HOLD: 'wish' },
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
            { timeout: FAKE_HOLD_MS, interval: 50 },
          )
          kept.push(held.folder)
          const fakePid = await vi.waitFor(() => (JSON.parse(readFileSync(record, 'utf8')) as { pid: number }).pid, {
            timeout: FAKE_HOLD_MS,
            interval: 50,
          })
          expect(pidEnded(fakePid), 'the fake runs at the hold point').toBe(false)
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
          expect(await untilNoProcess(held.folder), `processes after ${signal}`).toEqual([])
          expect(pidEnded(fakePid), `the Claude child after ${signal}`).toBe(true)
          expect(await portOpen(held.host, held.port), `the workbench listens after ${signal}`).toBe(false)
        }
      },
    )
  })
})
