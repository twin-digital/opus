// @vitest-environment node
// Runs the steps 2 to 6 of the test guide of the change 1569 with real child processes.
import { spawn, type ChildProcess } from 'node:child_process'
import { cpSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, describe, expect, it } from 'vitest'

const callTools = join(import.meta.dirname, '..', 'scripts', 'call-tools.ts')
const recordTools = join(import.meta.dirname, 'test', 'read-game.child.ts')
const sample = join(import.meta.dirname, '..', '..', 'sample-product')
const workbench = join(import.meta.dirname, '..', '..', 'workbench')

const COUNTER = 'c_3b9f1d2e-6a4c-4e7b-8d05-2f1a9c6e4b73'
const COUNT_FIELD = 'fld_ef085a2e-22ef-4409-bac4-9cd5648d0705'
const NONE = 'c_00000000-0000-4000-8000-000000000000'
const NOT_RUNNING = 'The game does not run. Ask the designer to press Run, and then call readGame again.'

// Five runs of both limits are less than the test timeout.
const DONE_LIMIT_MS = 18000
const EXIT_LIMIT_MS = 8000
const TEST_TIMEOUT_MS = 140000

const input = (type: string, payload: unknown) => ({ input: { type, payload } })
const SET = { tool: 'setField', arguments: { target: 'product', component: COUNTER, field: COUNT_FIELD, value: 5 } }
const START = input('constructs/start', { construct: 'play', running: false })
const RUN = input('constructs/start', { construct: 'play', running: true })
const STOP = input('constructs/stop', { construct: 'play' })
const ADV = input('constructs/send', { construct: 'play', input: { type: 'time/advance', payload: { ms: 50 } } })
const READ = { tool: 'readGame', arguments: { read: [COUNTER] } }
const BAD = { tool: 'readGame', arguments: { read: [NONE] } }
const EMPTY = { tool: 'readGame', arguments: { read: [] } }
const QUERY = { tool: 'query', arguments: { target: 'product' } }

const FAULT_SCRIPT = `import type { Handlers } from './Count.script.gen.js'

export default {
  'time/advance': ({ count }) => {
    if (count === 6) throw new Error('count is 6')
    return typeof count === 'number' ? { count: count + 1 } : undefined
  },
} satisfies Handlers
`

interface GameLine {
  construct: string
  time: { ticks: number; now: number; running: boolean }
  values: { fields: { label: string; value: unknown }[] }[]
  fault: unknown
  waiting: unknown[]
}

interface Authored {
  entities: { components: { id: string; fields: { id: string; value: unknown }[] }[] }[]
}

const within = <T>(promise: Promise<T>, ms: number, what: () => string) =>
  new Promise<T>((resolve, reject) => {
    const timer = setTimeout(() => {
      reject(new Error(`timeout: ${what()}`))
    }, ms)
    promise.then(resolve, reject).finally(() => {
      clearTimeout(timer)
    })
  })

const lineOf = (lines: string[], n: number) => lines.find((line) => line.startsWith(`wishem: call ${String(n)} `))

/**
 * The result of the line of call `n`, which must be an `ok` line of the item `name`.
 */
const okOf = (lines: string[], n: number, name: string): unknown => {
  const prefix = `wishem: call ${String(n)} ${name}: ok `
  const line = lineOf(lines, n)
  expect(line?.slice(0, prefix.length)).toBe(prefix)
  return JSON.parse(line?.slice(prefix.length) ?? '')
}

const gameOf = (lines: string[], n: number) => okOf(lines, n, 'readGame') as GameLine

const countOf = (game: GameLine) => game.values[0]?.fields.find((field) => field.label === 'count')?.value

/**
 * The line after the line of call `n`: the length of the workbench record.
 */
const recordAfter = (lines: string[], n: number): string | undefined =>
  lines[lines.findIndex((line) => line.startsWith(`wishem: call ${String(n)} `)) + 1]

describe('the test guide of a read of the game', () => {
  const children: ChildProcess[] = []
  let root = ''

  /**
   * Runs the script with the calls, stops it with Ctrl+C after the last call, and gives the output lines.
   */
  const session = async (script: string, args: string[], calls: unknown[]): Promise<string[]> => {
    const file = join(root, 'calls.json')
    writeFileSync(file, JSON.stringify(calls))
    const child = spawn(
      'node',
      [script, ...args, '--port', '0', '--hub-port', '0', '--no-view-types', '--calls', file],
      { stdio: ['ignore', 'pipe', 'pipe'], detached: true },
    )
    children.push(child)
    let text = ''
    let done: () => void = () => undefined
    const finished = new Promise<void>((resolve, reject) => {
      done = resolve
      child.once('close', () => {
        reject(new Error(`the process ended before the last call:\n${text}`))
      })
    })
    const onData = (chunk: Buffer) => {
      text += chunk.toString()
      if (text.includes('wishem: the calls are done')) {
        done()
      }
    }
    child.stdout.on('data', onData)
    child.stderr.on('data', onData)
    const exit = new Promise<number | null>((resolve) => child.once('close', resolve))
    await within(finished, DONE_LIMIT_MS, () => `the calls:\n${text}`)
    // Ctrl+C sends the signal to the process group.
    process.kill(-(child.pid ?? 0), 'SIGINT')
    expect(await within(exit, EXIT_LIMIT_MS, () => `the exit:\n${text}`)).toBe(0)
    return text.split('\n')
  }

  afterEach(() => {
    for (const child of children.splice(0)) {
      try {
        if (child.pid !== undefined) {
          process.kill(-child.pid, 'SIGKILL')
        }
      } catch {
        // The group is already gone.
      }
    }
    rmSync(root, { recursive: true, force: true })
  })

  it('reads the live game and sends no input for a read', { timeout: TEST_TIMEOUT_MS }, async () => {
    root = mkdtempSync(join(tmpdir(), 'wishem-read-guide-'))
    const folder = join(root, 'product')
    for (const part of ['model', 'views', 'scripts']) {
      cpSync(join(sample, part), join(folder, part), { recursive: true })
    }
    cpSync(join(workbench, 'model'), join(root, 'wb'), { recursive: true })
    const productArgs = [
      '--model',
      join(root, 'wb'),
      '--scripts',
      join(workbench, 'scripts'),
      '--product',
      join(folder, 'model'),
      '--product-views',
      join(folder, 'views', 'react'),
      '--product-scripts',
      join(folder, 'scripts'),
    ]

    // Step 2: calls 1 and 2 are SET and START, 3 to 37 are the ticks, then 38 to 41.
    const ticks = Array.from({ length: 35 }, () => ADV)
    const live = await session(recordTools, productArgs, [SET, START, ...ticks, READ, QUERY, READ, BAD])
    for (let n = 2; n <= 37; n++) {
      expect(okOf(live, n, 'input')).toHaveProperty('seq')
    }
    const first = gameOf(live, 38)
    expect(first).toMatchObject({
      construct: 'play',
      time: { ticks: 35, now: 1750, running: false },
      fault: null,
      waiting: [],
    })
    expect(countOf(first)).toBe(40)
    expect(gameOf(live, 40)).toEqual(first)
    const authored = (okOf(live, 39, 'query') as Authored).entities
      .flatMap((entity) => entity.components)
      .find((component) => component.id === COUNTER)
    expect(authored?.fields.find((field) => field.id === COUNT_FIELD)?.value).toBe(5)
    expect(lineOf(live, 41)).toBe(
      `wishem: call 41 readGame: error: The game has no component of an entity with the ID ${NONE}.`,
    )
    for (const n of [38, 40, 41]) {
      expect(recordAfter(live, n)).toMatch(/^record \d+$/)
      expect(recordAfter(live, n)).toBe(recordAfter(live, n - 1))
    }

    // Step 3
    const run = await session(callTools, productArgs, [SET, RUN, ADV, READ, READ, READ, READ, READ])
    for (let n = 4; n <= 8; n++) {
      const game = gameOf(run, n)
      expect(game.time.running).toBe(true)
      expect(game.time.ticks).toBeGreaterThan(0)
      expect(countOf(game)).toBe(5 + game.time.ticks)
    }

    // Step 4
    writeFileSync(join(folder, 'scripts', 'Count.ts'), FAULT_SCRIPT)
    const faulted = await session(callTools, productArgs, [SET, START, ADV, ADV, READ])
    const fault = gameOf(faulted, 5)
    expect(fault.fault).toEqual({
      script: 'Count',
      event: 'time/advance',
      entity: 'e_99969ed3-f499-4dbb-bf6d-958db4542884',
      component: COUNTER,
      message: 'count is 6',
    })
    expect(countOf(fault)).toBe(6)

    // Step 5
    const stopped = await session(callTools, productArgs, [READ, START, STOP, READ])
    expect(lineOf(stopped, 1)).toBe(`wishem: call 1 readGame: error: ${NOT_RUNNING}`)
    expect(lineOf(stopped, 4)).toBe(`wishem: call 4 readGame: error: ${NOT_RUNNING}`)
    expect(stopped.filter((line) => line === 'wishem: construct play stopped')).toHaveLength(1)
    expect(stopped.filter((line) => line.startsWith('wishem: construct play runs in the process '))).toHaveLength(1)

    // Step 6
    const bare = await session(callTools, [], [EMPTY])
    expect(bare).toContain('wishem: call 1 readGame: error: This workbench cannot read the game.')
  })
})
