import { cp, mkdtemp, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import type { Model } from '@thrashplay/wishem-core'
import { readModelFolder } from '@thrashplay/wishem-host-nodejs'
import { COUNT_FIELD, COUNTER_COMPONENT } from '@thrashplay/wishem-sample-product'
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { inProcessLauncher } from './launchers.js'
import type { LaunchedConstruct } from './launchers.js'
import { runPlayTest } from './play-test-run.js'
import type { PlayTestLauncher, PlayTestResult, PlayTestValue, RunPlayTestOptions } from './play-test-run.js'

const MODEL_FOLDER = fileURLToPath(new URL('../../sample-product/model', import.meta.url))
const SAMPLE_SCRIPTS = fileURLToPath(new URL('../../sample-product/scripts', import.meta.url))
const COUNT_ADD = `export default {
  'time/advance': ({ count }) => ({ count: Number(count) + 1 }),
  add: ({ count }) => ({ count: Number(count) + 100 }),
}
`
const TEST_MS = 30_000
const WAIT_MS = 5000

let model: Model
let scripts: string
const constructs: LaunchedConstruct[] = []
const closes: ReturnType<typeof vi.fn>[] = []

beforeAll(async () => {
  model = (await readModelFolder(MODEL_FOLDER)).data as Model
})

beforeEach(async () => {
  scripts = await mkdtemp(join(tmpdir(), 'play-test-run-'))
  await cp(SAMPLE_SCRIPTS, scripts, { recursive: true })
  await writeFile(join(scripts, 'Count.ts'), COUNT_ADD)
})

afterEach(async () => {
  for (const construct of constructs.splice(0)) {
    await construct.close()
  }
  closes.length = 0
  await rm(scripts, { recursive: true, force: true })
})

interface Hooks {
  gate?: Promise<void>
  /**
   * Holds each `submit` of the construct until the promise settles.
   */
  submitGate?: () => Promise<void> | undefined
  fail?: Error
}

const launcher = (hooks: Hooks = {}): PlayTestLauncher => {
  const inner = inProcessLauncher({ productScripts: scripts })
  return async (start, launchHooks) => {
    await hooks.gate
    if (hooks.fail !== undefined) {
      throw hooks.fail
    }
    const construct = await inner(start, launchHooks)
    constructs.push(construct)
    const close = vi.fn(() => construct.close())
    closes.push(close)
    return {
      input: {
        ...construct.input,
        read: () => construct.input.read(),
        subscribe: (listener) => construct.input.subscribe(listener),
        submit: async (item) => {
          await hooks.submitGate?.()
          return construct.input.submit(item)
        },
      },
      ended: construct.ended,
      close,
    }
  }
}

const options = (extra: Partial<RunPlayTestOptions> = {}): RunPlayTestOptions => ({
  launch: launcher(),
  start: { id: 'play-test-1', model, input: 'wish-1' },
  steps: [],
  read: [COUNTER_COMPONENT],
  ...extra,
})

const countOf = (values: PlayTestValue[] | undefined): unknown =>
  values?.[0]?.fields.find((field) => field.id === COUNT_FIELD)?.value

const advanceValues = (step: PlayTestResult['steps'][number] | undefined): PlayTestValue[] | undefined =>
  step !== undefined && 'values' in step ? step.values : undefined

const okResult = async (extra: Partial<RunPlayTestOptions>) => {
  const run = await runPlayTest(options(extra))
  if (!run.ok) {
    throw new Error(run.text)
  }
  return run.result
}

describe('runPlayTest', () => {
  it('adds 3 to the count with 3 ticks', { timeout: TEST_MS }, async () => {
    const result = await okResult({ steps: [{ advance: { ticks: 3 } }] })

    expect(countOf(result.start)).toBe(0)
    expect(result.steps).toHaveLength(1)
    expect(countOf(advanceValues(result.steps[0]))).toBe(3)
    expect(result.construct).toBe('play-test-1')
    expect(result.stopped).toBeUndefined()
    expect(closes[0]).toHaveBeenCalledTimes(1)
  })

  it('runs a set and a send', { timeout: TEST_MS }, async () => {
    const result = await okResult({
      steps: [
        { set: { component: COUNTER_COMPONENT, field: COUNT_FIELD, value: 5 } },
        { send: { component: COUNTER_COMPONENT, name: 'add' } },
        { advance: { ticks: 1 } },
      ],
    })

    expect(result.steps.slice(0, 2)).toEqual([
      { step: 1, kind: 'set', ok: true },
      { step: 2, kind: 'send', ok: true },
    ])
    expect(countOf(advanceValues(result.steps[2]))).toBe(106)
  })

  it('stops at a refused step', { timeout: TEST_MS }, async () => {
    const result = await okResult({
      steps: [{ advance: { ticks: 1 } }, { send: { component: COUNTER_COMPONENT, name: 'fly' } }],
    })

    expect(result.steps).toHaveLength(1)
    expect(result.stopped).toMatchObject({ step: 2, reason: 'refused', text: 'The hub refused step 2.' })
  })

  it('gives a launch error as a result', { timeout: TEST_MS }, async () => {
    const run = await runPlayTest(options({ launch: launcher({ fail: new Error('no launch') }) }))

    expect(run).toEqual({ ok: false, text: 'no launch' })
  })

  it('rejects at an abort while the launch is held, and closes the construct', { timeout: TEST_MS }, async () => {
    let release: () => void = () => undefined
    const gate = new Promise<void>((resolve) => {
      release = resolve
    })
    const controller = new AbortController()
    const run = runPlayTest(
      options({ launch: launcher({ gate }), signal: controller.signal, steps: [{ advance: { ticks: 1 } }] }),
    )
    const outcome = expect(run).rejects.toThrow('aborted here')
    controller.abort(new Error('aborted here'))
    release()
    await outcome

    expect(closes).toHaveLength(1)
    expect(closes[0]).toHaveBeenCalledTimes(1)
  })

  it('rejects at an abort between two steps, and closes the construct', { timeout: TEST_MS }, async () => {
    let submits = 0
    let reached: () => void = () => undefined
    const atSecond = new Promise<void>((resolve) => {
      reached = resolve
    })
    let release: () => void = () => undefined
    const wait = new Promise<void>((resolve) => {
      release = resolve
    })
    const submitGate = () => {
      submits += 1
      if (submits === 2) {
        reached()
        return wait
      }
      return undefined
    }
    const controller = new AbortController()
    const run = runPlayTest(
      options({
        launch: launcher({ submitGate }),
        signal: controller.signal,
        stepWaitMs: WAIT_MS,
        steps: [{ advance: { ticks: 1 } }, { advance: { ticks: 1 } }],
      }),
    )
    const outcome = expect(run).rejects.toThrow('aborted here')
    await atSecond
    controller.abort(new Error('aborted here'))
    release()
    await outcome

    expect(closes).toHaveLength(1)
    expect(closes[0]).toHaveBeenCalledTimes(1)
  })
})
