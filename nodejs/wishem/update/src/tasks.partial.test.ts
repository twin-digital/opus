import { createTime } from '@thrashplay/wishem-clock'
import { createStore, type Model } from '@thrashplay/wishem-core'
import { createHub, hubInputs, type Hub, type ModelSubsystem, type RecordedInput } from '@thrashplay/wishem-hub'
import { task, type Handler, type LoadedScript, type PropValue, type TaskHandler } from '@thrashplay/wishem-scripts'
import { afterEach, describe, expect, it } from 'vitest'
import { createScriptLibrary } from './library.js'
import { TASKS_ID, TASKS_INTERRUPT, TASKS_RESULT, TASKS_STOP, UPDATE_ID, UPDATE_SEND, UPDATE_START } from './names.js'
import type { TaskEntry, TaskMark, TasksPart, UpdatePart } from './part.js'
import { attachTaskRunner, TASK_RUNNER_ID } from './task-runner.js'
import { runTask } from './run-task.js'
import { createTasks } from './tasks.js'
import { createUpdate } from './update.js'

const GEN = 'ct_11111111-1111-4111-8111-111111111111'
const COUNT = 'fld_11111111-1111-4111-8111-111111111111'
const C1 = 'c_11111111-1111-4111-8111-111111111111'

// Each limit of a wait is 3 times the expected time.
const APPLY_LIMIT_MS = 3000
const TIME_LIMIT_WAIT_MS = 6000
const STOP_WAIT_LIMIT_MS = 31_000
const BOTH_WAIT_LIMIT_MS = 33_000

const STOPPED = 'The task was stopped.'
const NOT_ENDED = 'The task did not end in 1 seconds.'

const model: Model = {
  assets: [],
  definitions: [{ id: GEN, label: 'Generator', fields: [{ id: COUNT, label: 'count', type: 'number' }] }],
  entities: [
    {
      id: 'e_11111111-1111-4111-8111-111111111111',
      enabled: true,
      components: [{ id: C1, type: GEN, enabled: true, fields: { [COUNT]: 0 } }],
    },
  ],
}

const cleanups: (() => void)[] = []

afterEach(() => {
  for (const cleanup of cleanups.splice(0)) {
    cleanup()
  }
})

/**
 * Rejects when `promise` does not settle in `ms`.
 */
const within = async <T>(promise: Promise<T>, ms: number): Promise<T> => {
  let timer: ReturnType<typeof setTimeout> | undefined
  try {
    return await Promise.race([
      promise,
      new Promise<never>((_resolve, reject) => {
        timer = setTimeout(() => {
          reject(new Error(`no result in ${String(ms)} ms`))
        }, ms)
      }),
    ])
  } finally {
    clearTimeout(timer)
  }
}

/**
 * One run of the handler, which is held until the test settles it.
 */
interface Held {
  readonly signal: AbortSignal
  readonly progress: (message: string) => void
  readonly give: (result: { count: number }) => void
  readonly fail: (error: Error) => void
}

let probes = 0

const open = (options: { partial?: boolean; timeLimit?: number } = {}) => {
  let started!: (held: Held) => void
  const held = new Promise<Held>((resolve) => {
    started = resolve
  })
  const handler: TaskHandler<{ count: number }> = (_props, context) =>
    new Promise((give, fail) => {
      cleanups.push(() => {
        give(undefined)
      })
      started({
        signal: context.signal,
        progress: (message) => {
          context.progress(message)
        },
        give,
        fail,
      })
    })
  const script: LoadedScript = {
    name: 'Generator',
    code: '',
    componentType: GEN,
    props: { count: COUNT },
    handlers: { generate: task(handler, options) as unknown as Handler<Record<string, PropValue>> },
  }
  const [update, wrapped] = createUpdate({
    store: createStore({ model }),
    library: createScriptLibrary({ scripts: [script], digests: {}, digest: 'd1' }),
  })
  const subsystems: ModelSubsystem[] = [createTime(), update, wrapped, createTasks({ inputs: update.inputs })]
  const hub = createHub({ subsystems, checkpointInterval: 1000 })
  const lines: string[] = []
  const runner = attachTaskRunner(hub, {
    execute: (request, signal, progress) =>
      runTask(script, request, {
        bytes: { put: () => Promise.resolve(''), get: () => Promise.resolve(undefined) },
        fetch: () => Promise.reject(new Error('no network')),
        signal,
        progress,
      }),
    onLine: (line) => lines.push(line),
    progressMs: 1,
  })
  cleanups.push(() => {
    runner.close()
  })
  const input = hub.attach({ id: 'input', kind: 'input' })
  hub.start()
  const entry = () => (hub.read()[TASKS_ID] as TasksPart)[C1]
  const count = () => (hub.read().store as Model).entities[0]?.components[0]?.fields[COUNT]
  const types = () => hub.record().map((recorded) => recorded.type)

  /**
   * Resolves when an applied input leaves the entry in the state of `test`.
   */
  const until = (test: (current: TaskEntry) => boolean, ms: number): Promise<TaskEntry> =>
    within(
      new Promise<TaskEntry>((resolve) => {
        const probe = hub.attach({ id: `probe-${String(probes++)}`, kind: 'output' })
        const check = () => {
          const current = entry() as TaskEntry | undefined
          if (current !== undefined && test(current)) {
            stop()
            probe.close()
            resolve(current)
          }
        }
        const stop = probe.subscribe((event) => {
          if (event.type === 'applied') {
            check()
          }
        })
        check()
      }),
      ms,
    )

  const run = async () => {
    await input.submit({ type: UPDATE_START })
    await input.submit({ type: UPDATE_SEND, payload: { component: C1, name: 'generate' } })
    return within(held, APPLY_LIMIT_MS)
  }
  const stopTask = () => input.submit({ type: TASKS_STOP, payload: { component: C1 } })

  return { hub, input, lines, entry, count, types, until, run, stopTask }
}

const ended = (current: TaskEntry) => current.status !== 'working'
const stopping = (current: TaskEntry) => current.stopping === true

describe('a task with partial after a stop', () => {
  it('applies the result that the handler returns after the stop', { timeout: 15_000 }, async () => {
    const o = open({ partial: true })
    const handler = await o.run()
    expect(o.entry().stopping).toBeUndefined()
    await o.stopTask()
    expect(o.entry()).toMatchObject({ status: 'working', stopping: true, error: null })
    expect(handler.signal.aborted).toBe(true)
    handler.give({ count: 2 })
    await o.until(ended, APPLY_LIMIT_MS)
    expect(o.entry()).toMatchObject({ status: 'idle', error: null })
    expect(o.entry().stopping).toBeUndefined()
    expect(o.count()).toBe(2)
    expect(o.lines.at(-1)).toBe(`the task generate of ${C1} ended`)
  })

  it('fails as a stop when the handler does not return in 10 seconds', { timeout: 40_000 }, async () => {
    const o = open({ partial: true, timeLimit: 2 })
    const handler = await o.run()
    const from = performance.now()
    await o.stopTask()
    await o.until(ended, STOP_WAIT_LIMIT_MS)
    // A timer can fire 1 ms early.
    expect(performance.now() - from).toBeGreaterThanOrEqual(9990)
    expect(o.entry()).toMatchObject({ status: 'failed', error: STOPPED })
    expect(o.entry().stopping).toBeUndefined()
    handler.give({ count: 2 })
    expect(o.count()).toBe(0)
    expect(o.types().filter((type) => type === TASKS_RESULT)).toHaveLength(1)
  })

  it('fails as a stop when the handler throws after the stop', { timeout: 15_000 }, async () => {
    const o = open({ partial: true })
    const handler = await o.run()
    await o.stopTask()
    expect(o.entry()).toMatchObject({ status: 'working', stopping: true })
    handler.fail(new Error('The service answered 500.'))
    await o.until(ended, APPLY_LIMIT_MS)
    expect(o.entry()).toMatchObject({ status: 'failed', error: STOPPED })
    expect(o.entry().stopping).toBeUndefined()
    expect(o.count()).toBe(0)
  })

  it('refuses a second stop', { timeout: 15_000 }, async () => {
    const o = open({ partial: true })
    const handler = await o.run()
    await o.stopTask()
    const second = await o.stopTask()
    expect(second.ok).toBe(false)
    expect(second.ok ? [] : second.problems.map((problem) => problem.message)).toEqual([
      `The task of the component ${C1} is stopping.`,
    ])
    handler.give({ count: 2 })
    await o.until(ended, APPLY_LIMIT_MS)
  })

  it('is interrupted by a rewind to before the stop, and applies no result', { timeout: 15_000 }, async () => {
    const o = open({ partial: true })
    const handler = await o.run()
    handler.progress('one')
    await o.until((current) => current.progress === 'one', APPLY_LIMIT_MS)
    const before = o.hub.seq
    await o.stopTask()
    handler.progress('two')
    await o.until((current) => current.progress === 'two', APPLY_LIMIT_MS)
    expect(o.entry().stopping).toBe(true)

    expect((await o.input.submit(hubInputs.rewind(before))).ok).toBe(true)
    await o.until((current) => current.status === 'interrupted', APPLY_LIMIT_MS)
    expect(o.entry()).toMatchObject({ progress: 'one', error: 'The task was interrupted.' })
    expect(o.entry().stopping).toBeUndefined()
    handler.give({ count: 2 })
    await o.input.submit({ type: UPDATE_START })
    expect(o.types()).not.toContain(TASKS_RESULT)
    expect(o.count()).toBe(0)
  })
})

describe('the time limit of a task with partial', () => {
  it('applies the result that the handler returns after the time limit', { timeout: 20_000 }, async () => {
    const o = open({ partial: true, timeLimit: 1 })
    const handler = await o.run()
    await o.until(stopping, TIME_LIMIT_WAIT_MS)
    expect(o.entry()).toMatchObject({ status: 'working', error: null })
    expect(handler.signal.aborted).toBe(true)
    handler.give({ count: 2 })
    await o.until(ended, APPLY_LIMIT_MS)
    expect(o.entry()).toMatchObject({ status: 'idle', error: null })
    expect(o.count()).toBe(2)
  })

  it('fails with the time limit when the handler throws after it', { timeout: 20_000 }, async () => {
    const o = open({ partial: true, timeLimit: 1 })
    const handler = await o.run()
    await o.until(stopping, TIME_LIMIT_WAIT_MS)
    handler.fail(new Error('The service answered 500.'))
    await o.until(ended, APPLY_LIMIT_MS)
    expect(o.entry()).toMatchObject({ status: 'failed', error: NOT_ENDED })
    expect(o.count()).toBe(0)
  })

  it('fails with the time limit when the handler does not return', { timeout: 45_000 }, async () => {
    const o = open({ partial: true, timeLimit: 1 })
    await o.run()
    const from = performance.now()
    await o.until(ended, BOTH_WAIT_LIMIT_MS)
    expect(performance.now() - from).toBeGreaterThanOrEqual(10_900)
    expect(o.entry()).toMatchObject({ status: 'failed', error: NOT_ENDED })
    expect(o.entry().stopping).toBeUndefined()
    expect(o.count()).toBe(0)
  })
})

describe('a task with no partial', () => {
  it('fails with the error of the handler', { timeout: 15_000 }, async () => {
    const o = open()
    const handler = await o.run()
    handler.fail(new Error('The service answered 500.'))
    await o.until(ended, APPLY_LIMIT_MS)
    expect(o.entry()).toMatchObject({ status: 'failed', error: 'The service answered 500.' })
    expect(o.count()).toBe(0)
  })

  it('fails at once at a stop, aborts the signal, and applies no result', { timeout: 15_000 }, async () => {
    const o = open()
    const handler = await o.run()
    await o.stopTask()
    expect(o.entry()).toMatchObject({ status: 'failed', error: STOPPED })
    expect(o.entry().stopping).toBeUndefined()
    expect(handler.signal.aborted).toBe(true)
    handler.give({ count: 2 })
    await o.input.submit({ type: UPDATE_START })
    expect(o.count()).toBe(0)
    expect(o.types()).not.toContain(TASKS_RESULT)
  })

  it('fails at its time limit', { timeout: 20_000 }, async () => {
    const o = open({ timeLimit: 1 })
    const handler = await o.run()
    await o.until(ended, TIME_LIMIT_WAIT_MS)
    expect(o.entry()).toMatchObject({ status: 'failed', error: NOT_ENDED })
    expect(handler.signal.aborted).toBe(true)
    expect(o.types()).not.toContain(TASKS_STOP)
  })
})

/**
 * The entry of a partial task, and the apply of one input to it.
 */
const applyTo = (entry: Partial<TaskEntry>, input: Partial<RecordedInput>, update?: Partial<UpdatePart>) => {
  const part = { [C1]: { status: 'working', seq: 1, made: null, pending: [], cycle: null, ...entry } } as TasksPart
  const context = { read: () => ({ [UPDATE_ID]: { marks: [], fault: null, ...update } }) }
  return createTasks({ inputs: [] }).apply(part, input as RecordedInput, context)[C1]
}

const mark = { component: C1, seq: 1, path: [C1] } as unknown as TaskMark
const outcome = { seq: 1, component: C1, error: STOPPED, cycle: null, made: null }

describe('the pending marks of a task with partial', () => {
  const stop = { type: TASKS_STOP, seq: 2, payload: { component: C1 } }
  const result = { type: TASKS_RESULT, seq: 2, payload: { component: C1, seq: 1, error: STOPPED } }

  it('are empty after the stop', () => {
    expect(applyTo({ partial: true, pending: [mark] }, stop)).toMatchObject({ pending: [], stopping: true })
  })

  it('start no task when the run ends as a stop', () => {
    const entry = applyTo({ partial: true, stopping: true, pending: [mark] }, result, { taskResult: outcome })
    expect(entry).toMatchObject({ status: 'failed', error: STOPPED, pending: [] })
    expect(entry.stopping).toBeUndefined()
  })

  it('start a task with no stopping when the handler gives a result', () => {
    const given = { ...result, payload: { component: C1, seq: 1 } }
    const entry = applyTo({ partial: true, stopping: true, pending: [mark] }, given, {
      taskResult: { ...outcome, error: null },
    })
    expect(entry).toMatchObject({ status: 'working', seq: 2 })
    expect(entry.stopping).toBeUndefined()
  })

  const atTimeLimit = () => applyTo({ partial: true, pending: [mark] }, { ...stop, source: TASK_RUNNER_ID })

  it('stay after the stop of the time limit', () => {
    expect(atTimeLimit()).toMatchObject({ pending: [mark], stopping: true })
  })

  it('start a task when the handler gives a result after the time limit', () => {
    const given = { ...result, payload: { component: C1, seq: 1 } }
    const entry = applyTo(atTimeLimit(), given, { taskResult: { ...outcome, error: null } })
    expect(entry).toMatchObject({ status: 'working', seq: 2, pending: [] })
    expect(entry.stopping).toBeUndefined()
  })

  it('start a task when the time limit ends the run with an error', () => {
    const failed = { ...result, payload: { component: C1, seq: 1, error: NOT_ENDED } }
    const entry = applyTo(atTimeLimit(), failed, { taskResult: { ...outcome, error: NOT_ENDED } })
    expect(entry).toMatchObject({ status: 'working', seq: 2, pending: [], error: null })
    expect(entry.stopping).toBeUndefined()
  })

  it('leave no stopping in an interrupted entry', () => {
    const entry = applyTo(
      { partial: true, stopping: true },
      { type: TASKS_INTERRUPT, seq: 2, payload: { component: C1, seq: 1 } },
    )
    expect(entry).toMatchObject({ status: 'interrupted' })
    expect(entry.stopping).toBeUndefined()
  })
})
