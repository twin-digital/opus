// @vitest-environment node
// Runs the steps 7 and 10 of the test guide of the change 1014 with real child processes.
// The hold point is the line `started <pid>` of `start-check.child.ts`. The tests use no `ps`.
// The tests use the Node.js of the path: run them with Node.js 24 and with Node.js 26.
import { spawn, type ChildProcess } from 'node:child_process'
import { cpSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, describe, expect, it } from 'vitest'
import { alive, untilGone } from './test/process-gone.js'
import { UNION } from '@thrashplay/wishem-agent/check/limit-cases'

const child = join(import.meta.dirname, 'test', 'start-check.child.ts')
const wishem = join(import.meta.dirname, '..', '..')
const sample = join(wishem, 'sample-product')

// The first test sets a check limit of 3 s, so the check of the types that do not end stops after 3 s. A check that ends
// takes about 1 s. The wait for the stop line has a limit of 30 s. Each other wait has at least 3 times its time.
const CHECK_LIMIT_MS = 3000
const TIME_LINE_LIMIT_MS = 30_000
const START_LIMIT_MS = 45_000
const EXIT_LIMIT_MS = 15_000
const GONE_LIMIT_MS = 20_000
const TEST_TIMEOUT = 210_000

const within = <T>(promise: Promise<T>, ms: number, what: () => string) =>
  new Promise<T>((resolve, reject) => {
    const timer = setTimeout(() => {
      reject(new Error(`timeout: ${what()}`))
    }, ms)
    promise.then(resolve, reject).finally(() => {
      clearTimeout(timer)
    })
  })

interface Run {
  child: ChildProcess
  output: () => string
  exit: Promise<number | null>
  /**
   * Resolves with the match of the first output that matches.
   */
  line: (pattern: RegExp, limit: number) => Promise<RegExpExecArray>
}

const children: ChildProcess[] = []
const pids = new Set<number>()
let folder = ''

const run = (args: string[]): Run => {
  const process_ = spawn('node', [child, ...args], { stdio: ['ignore', 'pipe', 'pipe'], detached: true })
  children.push(process_)
  let text = ''
  const waiters: { pattern: RegExp; resolve: (match: RegExpExecArray) => void }[] = []
  const onData = (chunk: Buffer) => {
    text += chunk.toString()
    for (const waiter of waiters.splice(0)) {
      const match = waiter.pattern.exec(text)
      if (match === null) {
        waiters.push(waiter)
      } else {
        waiter.resolve(match)
      }
    }
  }
  process_.stdout.on('data', onData)
  process_.stderr.on('data', onData)
  const exit = new Promise<number | null>((resolve) => process_.once('close', resolve))
  const line = (pattern: RegExp, limit: number) =>
    within(
      new Promise<RegExpExecArray>((resolve, reject) => {
        const match = pattern.exec(text)
        if (match !== null) {
          resolve(match)
          return
        }
        waiters.push({ pattern, resolve })
        void exit.then(() => {
          reject(new Error(`the process ended before ${String(pattern)}:\n${text}`))
        })
      }),
      limit,
      () => `${String(pattern)}:\n${text}`,
    )
  return { child: process_, output: () => text, exit, line }
}

afterEach(() => {
  for (const pid of pids) {
    try {
      process.kill(pid, 'SIGKILL')
    } catch {
      // The process is gone.
    }
  }
  pids.clear()
  for (const process_ of children.splice(0)) {
    try {
      if (process_.pid !== undefined) {
        process.kill(-process_.pid, 'SIGKILL')
      }
    } catch {
      // The group is already gone.
    }
  }
  rmSync(folder, { recursive: true, force: true })
})

const setUp = (calls: unknown[]) => {
  folder = mkdtempSync(join(tmpdir(), 'wishem-check-stop-'))
  for (const name of ['model', 'scripts', 'views']) {
    cpSync(join(sample, name), join(folder, name), { recursive: true })
  }
  const file = join(folder, 'calls.json')
  writeFileSync(file, JSON.stringify(calls))
  return [
    '--product',
    join(folder, 'model'),
    '--product-scripts',
    join(folder, 'scripts'),
    '--product-views',
    join(folder, 'views', 'react'),
    '--no-view-types',
    '--port',
    '0',
    '--hub-port',
    '0',
    '--calls',
    file,
  ]
}

const checkCall = (code: string) => ({ tool: 'checkScript', arguments: { target: 'product', name: 'Color', code } })
const WRONG =
  "import type { Handlers } from './Color.script.gen.js'\n\nexport default {\n  'time/advance': () => ({ color: 1 }),\n} satisfies Handlers\n"

describe('the test guide of the code check, steps 7 and 10', () => {
  it(
    'stops a check at the limit, starts a new process, and ends it with the command',
    { timeout: TEST_TIMEOUT },
    async () => {
      const args = setUp([checkCall(UNION), checkCall(WRONG)])
      const started = run([...args, '--check-limit', String(CHECK_LIMIT_MS)])
      const first = Number((await started.line(/^started (\d+)$/m, START_LIMIT_MS))[1])
      pids.add(first)
      await started.line(/^wishem: call 1 checkScript: error: The check did not end in 3 seconds/m, TIME_LINE_LIMIT_MS)
      await started.line(/^wishem: call 2 checkScript: ok .*"passes":false/m, START_LIMIT_MS)
      const starts = [...started.output().matchAll(/^started (\d+)$/gm)].map((match) => Number(match[1]))
      expect(starts).toHaveLength(2)
      const second = starts[1] ?? 0
      pids.add(second)
      expect(second).not.toBe(first)
      expect(started.output()).toMatch(new RegExp(`^exit ${String(first)} SIGKILL$`, 'm'))
      await untilGone(first, GONE_LIMIT_MS)
      expect(alive(second)).toBe(true)

      // Step 10: SIGINT
      started.child.kill('SIGINT')
      expect(await within(started.exit, EXIT_LIMIT_MS, () => started.output())).toBe(0)
      expect(started.output()).toMatch(new RegExp(`^exit ${String(second)} (SIGKILL|\\d+)$`, 'm'))
      await untilGone(second, GONE_LIMIT_MS)
    },
  )

  it('ends the check process after a SIGKILL of the workbench during a check', { timeout: TEST_TIMEOUT }, async () => {
    const killed = run(setUp([checkCall(UNION)]))
    const pid = Number((await killed.line(/^started (\d+)$/m, START_LIMIT_MS))[1])
    pids.add(pid)
    expect(alive(pid)).toBe(true)
    killed.child.kill('SIGKILL')
    await within(killed.exit, EXIT_LIMIT_MS, () => killed.output())
    await untilGone(pid, GONE_LIMIT_MS)
  })
})
