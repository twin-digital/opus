// @vitest-environment node
// Runs the steps 1 to 7 of the test guide of the change 1439 with real child processes.
import { spawn, type ChildProcess } from 'node:child_process'
import { createHash } from 'node:crypto'
import { cpSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, relative } from 'node:path'
import { afterEach, describe, expect, it } from 'vitest'

const callTools = join(import.meta.dirname, '..', 'scripts', 'call-tools.ts')
const sample = join(import.meta.dirname, '..', '..', 'sample-product')
const workbench = join(import.meta.dirname, '..', '..', 'workbench')

const COUNTER = 'c_3b9f1d2e-6a4c-4e7b-8d05-2f1a9c6e4b73'
const COUNT_FIELD = 'fld_ef085a2e-22ef-4409-bac4-9cd5648d0705'
const FAULT_LINE = 'wishem: construct play-test-1: the script Count failed at the event time/advance: boom'

// Measured: one run is done after 2 s and stops after 1 s. Five runs of both limits are less than the test timeout.
const DONE_LIMIT_MS = 18000
const EXIT_LIMIT_MS = 8000
const TEST_TIMEOUT_MS = 140000

interface PlayTestLine {
  construct: string
  start: { fields: { label: string; value: unknown }[] }[]
  steps: { step: number; values: { fields: { label: string; value: unknown }[] }[] }[]
  faults: { step: number; script: string; event: string; message: string }[]
  stopped?: { step: number; reason: string; problems?: { message: string }[] }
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

/**
 * The sha256 of each file of the folder. Of the folder `.wishem/`, only the files of `.wishem/blobs/` count.
 */
const hashes = (folder: string): string[] =>
  readdirSync(folder, { recursive: true, withFileTypes: true })
    .filter((entry) => entry.isFile())
    .map((entry) => join(entry.parentPath, entry.name))
    .map((file) => ({ file, path: `./${relative(folder, file)}` }))
    .filter(({ path }) => !path.includes('/.wishem/') || path.includes('/.wishem/blobs/'))
    .map(({ file, path }) => `${createHash('sha256').update(readFileSync(file)).digest('hex')}  ${path}`)
    .sort()

const playTest = (read: string[], steps: unknown[]) => ({ tool: 'playTest', arguments: { steps, read } })

const writeCount = (body: string) => ({
  tool: 'writeScript',
  arguments: {
    target: 'product',
    name: 'Count',
    code: `import type { Handlers } from './Count.script.gen.js'\n\nexport default {\n  'time/advance': ${body},\n} satisfies Handlers\n`,
  },
})

/**
 * The result of the line of call `n`, which must be `ok`.
 */
const resultOf = (lines: string[], n: number): PlayTestLine => {
  const prefix = `wishem: call ${String(n)} playTest: ok `
  const line = lines.find((candidate) => candidate.startsWith(`wishem: call ${String(n)} `))
  expect(line?.slice(0, prefix.length)).toBe(prefix)
  return JSON.parse(line?.slice(prefix.length) ?? '') as PlayTestLine
}

const countOf = (values: PlayTestLine['start']) => values[0]?.fields.find((field) => field.label === 'count')?.value

describe('the test guide of a play-test', () => {
  const children: ChildProcess[] = []
  let root = ''

  /**
   * Runs `call-tools.ts` with the calls, stops it with Ctrl+C after the last call, and gives the output lines.
   */
  const session = async (args: string[], calls: unknown[]): Promise<string[]> => {
    const file = join(root, 'calls.json')
    writeFileSync(file, JSON.stringify(calls))
    const child = spawn(
      'node',
      [callTools, ...args, '--port', '0', '--hub-port', '0', '--no-view-types', '--calls', file],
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

  it('runs play-tests of the code of the state and changes no file', { timeout: TEST_TIMEOUT_MS }, async () => {
    // Step 1
    root = mkdtempSync(join(tmpdir(), 'wishem-play-guide-'))
    const folder = join(root, 'product')
    for (const part of ['model', 'views', 'scripts']) {
      cpSync(join(sample, part), join(folder, part), { recursive: true })
    }
    const before = hashes(folder)
    cpSync(join(workbench, 'model'), join(root, 'wb'), { recursive: true })
    expect(before).not.toEqual([])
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
    const advance = playTest([COUNTER], [{ advance: { ticks: 3 } }])
    const calls = [advance, advance, playTest([], [{ send: { component: COUNTER, name: 'fly' } }])]

    // Step 2
    const first = await session(productArgs, calls)
    const one = resultOf(first, 1)
    expect(one.construct).toBe('play-test-1')
    expect(countOf(one.start)).toBe(0)
    expect(one.steps[0]?.step).toBe(1)
    expect(countOf(one.steps[0]?.values ?? [])).toBe(3)
    const two = resultOf(first, 2)
    expect(two.construct).toBe('play-test-2')
    expect(two.start).toEqual(one.start)
    expect(two.steps).toEqual(one.steps)
    const three = resultOf(first, 3)
    expect(three.stopped).toMatchObject({ step: 1, reason: 'refused' })
    expect(three.stopped?.problems?.map((problem) => problem.message)).toContain(
      'The script Count has no handler "fly".',
    )

    // Step 3
    expect(hashes(folder)).toEqual(before)

    // Step 4
    const script = join(folder, 'scripts', 'Count.ts')
    const code = readFileSync(script, 'utf8')
    expect(code).toContain('+ 1 }')
    writeFileSync(script, code.replace('+ 1 }', '+ 10 }'))
    const edited = resultOf(await session(productArgs, calls), 1)
    expect(countOf(edited.steps[0]?.values ?? [])).toBe(30)

    // Step 5
    const written = await session(productArgs, [
      { tool: 'readScript', arguments: { target: 'product', name: 'Count' } },
      writeCount("({ count }) => (typeof count === 'number' ? { count: count + 2 } : undefined)"),
      { tool: 'setField', arguments: { target: 'product', component: COUNTER, field: COUNT_FIELD, value: 5 } },
      advance,
    ])
    const after = resultOf(written, 4)
    expect(countOf(after.start)).toBe(5)
    expect(countOf(after.steps[0]?.values ?? [])).toBe(11)

    // Step 6
    const faulted = await session(productArgs, [
      writeCount("() => {\n    throw new Error('boom')\n  }"),
      playTest([COUNTER], [{ advance: { ticks: 2 } }]),
    ])
    const fault = resultOf(faulted, 2)
    const expected = { step: 1, script: 'Count', event: 'time/advance', message: 'boom' }
    expect(fault.faults).toHaveLength(2)
    expect(fault.faults[0]).toMatchObject(expected)
    expect(fault.faults[1]).toMatchObject(expected)
    expect(countOf(fault.start)).toBe(5)
    expect(countOf(fault.steps[0]?.values ?? [])).toBe(countOf(fault.start))
    expect(faulted.filter((line) => line === FAULT_LINE)).toHaveLength(2)

    // Step 7
    const bare = await session([], calls)
    expect(bare).toContain('wishem: call 1 playTest: error: This workbench cannot run a play-test.')
  })
})
