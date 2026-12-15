import { createTime } from '@thrashplay/wishem-clock'
import { createByteIndex, createStore, type ByteEntry, type ByteIndexPart, type Model } from '@thrashplay/wishem-core'
import { createHub, hubInputs, type Hub, type ModelSubsystem, type RecordedInput } from '@thrashplay/wishem-hub'
import { task, type Handler, type LoadedScript, type PropValue } from '@thrashplay/wishem-scripts'
import { describe, expect, it } from 'vitest'
import { createScriptLibrary } from './library.js'
import { TASKS_ID, TASKS_RESULT, TASKS_STOP } from './names.js'
import { attachTaskRunner, type TaskExecutor, type TaskRequest } from './task-runner.js'
import type { TaskOutcome } from './run-task.js'
import { createTasks, type TasksPart } from './tasks.js'
import { UPDATE_SEND, UPDATE_START, createUpdate } from './update.js'

/**
 * `LoadedScript.handlers` has no type for a task, so a test casts it.
 */
const asTask = (...args: Parameters<typeof task>) => task(...args) as unknown as Handler<Record<string, PropValue>>

const H1 = 'sha256-e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855'
const H2 = 'sha256-ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad'
const H3 = 'sha256-41ac191451363711c1db22216e91eed834d33e80357885581766ab2ffc2007d0'
const PNG: ByteEntry = { mediaType: 'image/png', size: 75, width: 2, height: 2 }

const GEN = 'ct_11111111-1111-4111-8111-111111111111'
const IMAGE = 'fld_11111111-1111-4111-8111-111111111111'
const PROMPT = 'fld_22222222-2222-4222-8222-222222222222'
const C1 = 'c_11111111-1111-4111-8111-111111111111'

const model: Model = {
  assets: [],
  definitions: [
    {
      id: GEN,
      label: 'Generator',
      fields: [
        { id: IMAGE, label: 'image', type: 'bytes', accept: ['image/*'] },
        { id: PROMPT, label: 'prompt', type: 'string' },
      ],
    },
  ],
  entities: [
    {
      id: 'e_11111111-1111-4111-8111-111111111111',
      enabled: true,
      components: [{ id: C1, type: GEN, enabled: true, fields: { [IMAGE]: H1, [PROMPT]: 'cat' } }],
    },
  ],
}

/**
 * One call of the executor. `end` gives the outcome, and resolves after the runner handled it.
 */
interface Call {
  request: TaskRequest
  signal: AbortSignal
  progress: (message: string) => void
  end: (outcome: TaskOutcome) => Promise<void>
  fail: (error: unknown) => Promise<void>
}

interface Timer {
  ms: number
  run: () => void
  live: boolean
}

interface Options {
  timeLimit?: number
  startTask?: boolean
}

const open = (options: Options = {}) => {
  const calls: Call[] = []
  const execute: TaskExecutor = (request, signal, progress) => {
    let resolve!: (outcome: TaskOutcome) => void
    let reject!: (error: unknown) => void
    const promise = new Promise<TaskOutcome>((ok, fail) => {
      resolve = ok
      reject = fail
    })
    const settled = promise.then(
      () => undefined,
      () => undefined,
    )
    calls.push({
      request,
      signal,
      progress,
      end: async (outcome) => {
        resolve(outcome)
        await settled
      },
      fail: async (error) => {
        reject(error)
        await settled
      },
    })
    return promise
  }
  const timers: Timer[] = []
  const setTimer = (ms: number, run: () => void) => {
    const timer: Timer = { ms, run, live: true }
    timers.push(timer)
    return () => {
      timer.live = false
    }
  }
  const fire = (ms: number) => {
    for (const timer of timers.filter((candidate) => candidate.live && candidate.ms === ms)) {
      timer.live = false
      timer.run()
    }
  }
  const lines: string[] = []
  const scripts: LoadedScript[] = [
    {
      name: 'Generator',
      code: '',
      componentType: GEN,
      props: { image: IMAGE, prompt: PROMPT },
      handlers: {
        generate: asTask(
          () => Promise.resolve(undefined),
          options.timeLimit === undefined ? {} : { timeLimit: options.timeLimit },
        ),
        ...(options.startTask === true ? { start: asTask(() => Promise.resolve(undefined)) } : {}),
      },
    },
  ]
  const store = createStore({ model, byteIndex: 'bytes' })
  const [update, wrapped] = createUpdate({
    store,
    library: createScriptLibrary({ scripts, digests: {}, digest: 'd1' }),
    byteIndex: 'bytes',
  })
  const subsystems: ModelSubsystem[] = [
    createTime(),
    createByteIndex({ id: 'bytes', entries: { [H1]: PNG, [H2]: PNG } }),
    update,
    wrapped,
    createTasks({ inputs: update.inputs }),
  ]
  const hub = createHub({ subsystems, checkpointInterval: 1000 })
  const submitted: string[] = []
  const spied = {
    attach: ((subsystem) => {
      const port = hub.attach(subsystem)
      if (subsystem.id !== 'task-runner') {
        return port
      }
      return {
        ...port,
        submit: (next: Parameters<typeof port.submit>[0]) => {
          submitted.push(next.type)
          return port.submit(next)
        },
      }
    }) as Hub['attach'],
  }
  const runner = attachTaskRunner(spied, {
    execute,
    onLine: (line) => lines.push(line),
    progressMs: 50,
    setTimer,
  })
  const input = hub.attach({ id: 'input', kind: 'input' })
  hub.start()
  const tasks = () => hub.read()[TASKS_ID] as TasksPart
  const types = () => hub.record().map((recorded) => recorded.type)
  const image = () => (hub.read().store as Model).entities[0]?.components[0]?.fields[IMAGE]
  const send = async () => {
    const sent = await input.submit({ type: UPDATE_SEND, payload: { component: C1, name: 'generate' } })
    return sent.ok ? sent.seq : -1
  }
  return { hub, runner, input, calls, fire, timers, submitted, lines, tasks, types, image, send }
}

let probes = 0

/**
 * Resolves at the next applied input of the type. Call it before the action.
 */
const applied = (hub: Hub, type: string): Promise<RecordedInput> =>
  new Promise((resolve) => {
    const probe = hub.attach({ id: `probe-${String(probes++)}`, kind: 'output' })
    const stop = probe.subscribe((event) => {
      if (event.type === 'applied' && event.input.type === type) {
        stop()
        probe.close()
        resolve(event.input)
      }
    })
  })

describe('the task runner', () => {
  it('starts one run for a new mark and sends the result as one input', async () => {
    const o = open()
    await o.input.submit({ type: UPDATE_START })
    const seq = await o.send()
    expect(o.calls).toHaveLength(1)
    expect(o.calls[0].request).toMatchObject({
      component: C1,
      mark: { status: 'working', seq, event: { type: 'generate', values: {} } },
    })
    expect((o.calls[0].request.state[TASKS_ID] as TasksPart)[C1].seq).toBe(seq)
    const done = applied(o.hub, 'tasks/result')
    await o.calls[0].end({ result: { image: H2 } })
    const recorded = await done
    expect(recorded).toMatchObject({ source: 'task-runner', payload: { component: C1, seq, result: { image: H2 } } })
    expect(o.image()).toBe(H2)
    expect(o.tasks()[C1].status).toBe('idle')
    expect(o.calls).toHaveLength(1)
  })

  it('sends the error of an outcome and of a rejected executor', async () => {
    const o = open()
    await o.input.submit({ type: UPDATE_START })
    await o.send()
    await o.calls[0].end({ error: 'The service answered 500.' })
    expect(o.tasks()[C1]).toMatchObject({ status: 'failed', error: 'The service answered 500.' })
    expect(o.image()).toBe(H1)
    await o.send()
    await o.calls[1].fail(new Error('The executor broke.'))
    expect(o.tasks()[C1]).toMatchObject({ status: 'failed', error: 'The executor broke.' })
  })

  it('sends the path of the entry in the result of an error outcome', async () => {
    const o = open()
    await o.input.submit({ type: UPDATE_START })
    await o.send()
    await o.calls[0].end({ error: 'The service answered 500.' })
    const sent = o.hub.record().find((recorded) => recorded.type === 'tasks/result')
    expect(sent?.payload).toMatchObject({ component: C1, path: [C1], error: 'The service answered 500.' })
  })

  it('runs a task on start one time, with the runner attached before update/start, and sends no interrupt', async () => {
    const o = open({ startTask: true })
    await o.input.submit({ type: UPDATE_START })
    expect(o.calls).toHaveLength(1)
    expect(o.calls[0].request.mark.event).toEqual({ type: 'start' })
    await o.calls[0].end({ result: undefined })
    expect(o.tasks()[C1].status).toBe('idle')
    expect(o.types()).not.toContain('tasks/interrupt')
    expect(o.calls).toHaveLength(1)
  })

  it('prints the start and the end lines, and the failed line', async () => {
    const o = open()
    await o.input.submit({ type: UPDATE_START })
    await o.send()
    expect(o.lines).toEqual([`the task generate of ${C1} started`])
    await o.calls[0].end({ result: undefined })
    expect(o.lines).toEqual([`the task generate of ${C1} started`, `the task generate of ${C1} ended`])
    await o.send()
    await o.calls[1].end({ error: 'The service answered 500.' })
    expect(o.lines.slice(2)).toEqual([
      `the task generate of ${C1} started`,
      `the task generate of ${C1} failed: The service answered 500.`,
    ])
  })

  it('prints one ended line for an outcome that the hub applies, and no other line after it', async () => {
    const o = open()
    await o.input.submit({ type: UPDATE_START })
    await o.send()
    await o.calls[0].end({ result: { image: H2 } })
    expect(o.lines).toEqual([`the task generate of ${C1} started`, `the task generate of ${C1} ended`])
  })

  it('prints one failed line for a hash that the byte index does not hold, and no ended line', async () => {
    const o = open()
    await o.input.submit({ type: UPDATE_START })
    await o.send()
    await o.calls[0].end({ result: { image: H3 } })
    const entry = o.tasks()[C1]
    expect(entry.status).toBe('failed')
    expect(entry.error).toContain(H3)
    expect(o.lines).toEqual([`the task generate of ${C1} started`, `the task generate of ${C1} failed: ${entry.error}`])
  })

  it('prints one failed line for a prop that is not in the prop map, and no ended line', async () => {
    const o = open()
    await o.input.submit({ type: UPDATE_START })
    await o.send()
    await o.calls[0].end({ result: { colour: 'red' } })
    expect(o.lines).toEqual([
      `the task generate of ${C1} started`,
      `the task generate of ${C1} failed: The prop "colour" is not in the prop map.`,
    ])
  })

  it('aborts the signal and sends the time limit error, and drops the later outcome', async () => {
    const o = open({ timeLimit: 1 })
    await o.input.submit({ type: UPDATE_START })
    await o.send()
    expect(o.calls[0].request.mark.timeLimit).toBe(1)
    expect(o.calls[0].signal.aborted).toBe(false)
    const done = applied(o.hub, 'tasks/result')
    o.fire(1000)
    await done
    expect(o.calls[0].signal.aborted).toBe(true)
    expect(o.tasks()[C1]).toMatchObject({ status: 'failed', error: 'The task did not end in 1 seconds.' })
    expect(o.lines.at(-1)).toBe(`the task generate of ${C1} failed: The task did not end in 1 seconds.`)
    await o.calls[0].end({ result: { image: H2 } })
    expect(o.types().filter((type) => type === 'tasks/result')).toHaveLength(1)
    expect(o.image()).toBe(H1)
  })

  it('aborts the signal on a stop and sends nothing for a late outcome', async () => {
    const o = open()
    await o.input.submit({ type: UPDATE_START })
    await o.send()
    expect((await o.input.submit({ type: TASKS_STOP, payload: { component: C1 } })).ok).toBe(true)
    expect(o.calls[0].signal.aborted).toBe(true)
    expect(o.tasks()[C1]).toMatchObject({ status: 'failed', error: 'The task was stopped.' })
    await o.calls[0].end({ result: { image: H2 } })
    expect(o.types().filter((type) => type === 'tasks/result')).toHaveLength(0)
    expect(o.image()).toBe(H1)
    expect(o.lines).toEqual([`the task generate of ${C1} started`])
  })

  it('sends the first progress at once, and then the last message of each period, cut at 200', async () => {
    const o = open()
    await o.input.submit({ type: UPDATE_START })
    await o.send()
    const { progress } = o.calls[0]
    const sent = () => o.types().filter((type) => type === 'tasks/progress').length
    progress('1/10')
    expect(sent()).toBe(1)
    expect(o.tasks()[C1].progress).toBe('1/10')
    for (let n = 2; n <= 10; n += 1) {
      progress(`${String(n)}/10`)
    }
    expect(sent()).toBe(1)
    o.fire(50)
    expect(sent()).toBe(2)
    expect(o.tasks()[C1].progress).toBe('10/10')
    progress('a'.repeat(300))
    expect(sent()).toBe(2)
    o.fire(50)
    expect(sent()).toBe(3)
    expect(o.tasks()[C1].progress).toBe('a'.repeat(200))
    progress('a'.repeat(250))
    o.fire(50)
    expect(sent()).toBe(3)
  })

  it('sends no waiting message after the end of the task', async () => {
    const o = open()
    await o.input.submit({ type: UPDATE_START })
    await o.send()
    const { progress } = o.calls[0]
    progress('1/2')
    progress('2/2')
    await o.calls[0].end({ result: undefined })
    o.fire(50)
    expect(o.types().filter((type) => type === 'tasks/progress')).toHaveLength(1)
    expect(o.tasks()[C1].status).toBe('idle')
  })

  it('submits bytes/add from the port task-runner and resolves after the apply', async () => {
    const o = open()
    const done = o.runner.addBytes({ hash: H3, mediaType: 'image/png', size: 75, width: 2, height: 2 })
    await done
    const recorded = o.hub.record().find((input) => input.type === 'bytes/add')
    expect(recorded).toMatchObject({ source: 'task-runner', payload: { hash: H3 } })
    expect((o.hub.read().bytes as ByteIndexPart)[H3]).toMatchObject({ mediaType: 'image/png', size: 75 })
  })

  it('rejects addBytes with the text of the problems when the hub refuses', async () => {
    const o = open()
    await expect(o.runner.addBytes({ hash: 'nope', mediaType: 'image/png', size: 75 })).rejects.toThrow(/hash/i)
    expect(o.hub.record().some((input) => input.type === 'bytes/add')).toBe(false)
  })

  it('starts no task after close', async () => {
    const o = open()
    await o.input.submit({ type: UPDATE_START })
    o.runner.close()
    await o.send()
    expect(o.calls).toHaveLength(0)
  })

  it('ends the timers of a run after a result, a stop, the time limit, and a rewind abort', async () => {
    const live = (o: ReturnType<typeof open>) => o.timers.filter((timer) => timer.live)

    const result = open({ timeLimit: 1 })
    await result.input.submit({ type: UPDATE_START })
    await result.send()
    result.calls[0].progress('1/2')
    result.calls[0].progress('2/2')
    expect(live(result)).toHaveLength(2)
    await result.calls[0].end({ result: undefined })
    expect(live(result)).toHaveLength(0)

    const stopped = open({ timeLimit: 1 })
    await stopped.input.submit({ type: UPDATE_START })
    await stopped.send()
    stopped.calls[0].progress('1/2')
    expect(live(stopped)).toHaveLength(2)
    await stopped.input.submit({ type: TASKS_STOP, payload: { component: C1 } })
    expect(live(stopped)).toHaveLength(0)

    const limited = open({ timeLimit: 1 })
    await limited.input.submit({ type: UPDATE_START })
    await limited.send()
    limited.calls[0].progress('1/2')
    limited.fire(1000)
    expect(live(limited)).toHaveLength(0)

    const rewound = open({ timeLimit: 1 })
    await rewound.input.submit({ type: UPDATE_START })
    const mark = await rewound.send()
    rewound.calls[0].progress('1/2')
    expect(live(rewound)).toHaveLength(2)
    await rewound.input.submit(hubInputs.rewind(mark - 1))
    expect(rewound.calls[0].signal.aborted).toBe(true)
    expect(live(rewound)).toHaveLength(0)
  })

  it('sends no progress for a late progress call after a stop and after a result', async () => {
    const stopped = open()
    await stopped.input.submit({ type: UPDATE_START })
    await stopped.send()
    await stopped.input.submit({ type: TASKS_STOP, payload: { component: C1 } })
    stopped.calls[0].progress('late')
    expect(stopped.submitted).not.toContain('tasks/progress')

    const ended = open()
    await ended.input.submit({ type: UPDATE_START })
    await ended.send()
    await ended.calls[0].end({ result: undefined })
    ended.calls[0].progress('late')
    expect(ended.submitted).not.toContain('tasks/progress')
  })

  it('aborts each running task on the stop of the hub', async () => {
    const o = open()
    await o.input.submit({ type: UPDATE_START })
    await o.send()
    expect(o.calls[0].signal.aborted).toBe(false)
    o.hub.stop()
    expect(o.calls[0].signal.aborted).toBe(true)
    await o.calls[0].end({ result: { image: H2 } })
    expect(o.submitted).not.toContain('tasks/result')
  })

  it('aborts each running task on close, and sends nothing for a late outcome', async () => {
    const o = open()
    await o.input.submit({ type: UPDATE_START })
    await o.send()
    o.runner.close()
    expect(o.calls[0].signal.aborted).toBe(true)
    await o.calls[0].end({ result: { image: H2 } })
    expect(o.types()).not.toContain('tasks/result')
    expect(o.image()).toBe(H1)
  })
})

const STAGE = 'ct_44444444-4444-4444-8444-444444444444'
const S_ROUND = 'fld_44444444-4444-4444-8444-444444444441'
const S_SEEN = 'fld_44444444-4444-4444-8444-444444444442'
const S_NEXT = 'fld_44444444-4444-4444-8444-444444444443'
const SA = 'c_aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa'
const SB = 'c_bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb'
const SC = 'c_cccccccc-cccc-4ccc-8ccc-cccccccccccc'

const stageModel = (): Model => {
  const stage = (id: string, next?: string) => ({
    id,
    type: STAGE,
    enabled: true,
    fields: { [S_ROUND]: 0, [S_SEEN]: 0, ...(next === undefined ? {} : { [S_NEXT]: next }) },
  })
  return {
    assets: [],
    definitions: [
      {
        id: STAGE,
        label: 'Stage',
        fields: [
          { id: S_ROUND, label: 'round', type: 'number' },
          { id: S_SEEN, label: 'seen', type: 'number' },
          { id: S_NEXT, label: 'next', type: 'component', requires: [{ name: 'round', type: 'number' }] },
        ],
      },
    ],
    entities: [
      { id: 'e_aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', enabled: true, components: [stage(SA, SB)] },
      { id: 'e_bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb', enabled: true, components: [stage(SB, SC)] },
      { id: 'e_cccccccc-cccc-4ccc-8ccc-cccccccccccc', enabled: true, components: [stage(SC)] },
    ],
  }
}

describe('the line of a run with eachImage', () => {
  const ran = async (outcome: TaskOutcome) => {
    const o = open()
    await o.input.submit({ type: UPDATE_START })
    await o.send()
    const done = applied(o.hub, TASKS_RESULT)
    await o.calls[0].end(outcome)
    await done
    return o
  }

  it('gives the counts, and sends no images in tasks/result', async () => {
    const o = await ran({ result: { prompt: 'dog' }, images: { run: 2, cached: 1 } })
    expect(o.lines[1]).toBe(`the task generate of ${C1} ended (eachImage: 2 run, 1 from the cache)`)
    const result = o.hub.record().find((input) => input.type === TASKS_RESULT)
    expect(result?.payload).toStrictEqual({
      component: C1,
      seq: expect.any(Number) as number,
      path: [C1],
      result: { prompt: 'dog' },
    })
    expect(JSON.stringify(o.hub.read()[TASKS_ID])).not.toContain('images')
  })

  it('gives no counts for a run with no eachImage', async () => {
    const o = await ran({ result: undefined })
    expect(o.lines[1]).toBe(`the task generate of ${C1} ended`)
  })

  it('gives no counts for a run that failed', async () => {
    const o = await ran({ error: 'bad PNG' })
    expect(o.lines[1]).toBe(`the task generate of ${C1} failed: bad PNG`)
  })

  it('gives no counts for a result that the hub fails', async () => {
    const o = await ran({ result: { image: H3 }, images: { run: 1, cached: 0 } })
    expect(o.lines[1]).toContain(`the task generate of ${C1} failed: `)
    expect(o.lines[1]).not.toContain('eachImage')
  })
})

describe('the path of a task result', () => {
  it('holds the path of the entry in each result of a chain of three', async () => {
    const outcomes: Record<string, TaskOutcome> = {
      [SA]: { result: { through: { next: { round: 1 } } } },
      [SB]: { result: { seen: 1, through: { next: { round: 2 } } } },
      [SC]: { result: { seen: 2 } },
    }
    const execute: TaskExecutor = (request) => Promise.resolve(outcomes[request.component])
    const scripts: LoadedScript[] = [
      {
        name: 'Stage',
        code: '',
        componentType: STAGE,
        props: { round: S_ROUND, seen: S_SEEN, next: S_NEXT },
        handlers: {
          generate: asTask(() => Promise.resolve(undefined)),
          changed: asTask(() => Promise.resolve(undefined)),
        },
      },
    ]
    const [update, wrapped] = createUpdate({
      store: createStore({ model: stageModel() }),
      library: createScriptLibrary({ scripts, digests: {}, digest: 'd1' }),
    })
    const hub = createHub({
      subsystems: [createTime(), update, wrapped, createTasks({ inputs: update.inputs })],
      checkpointInterval: 1000,
    })
    const runner = attachTaskRunner(hub, { execute })
    const input = hub.attach({ id: 'input', kind: 'input' })
    hub.start()
    const finished = new Promise<void>((resolve) => {
      const probe = hub.attach({ id: 'chain-probe', kind: 'output' })
      const stop = probe.subscribe(() => {
        if ((hub.read()[TASKS_ID] as TasksPart)[SC].status === 'idle') {
          stop()
          resolve()
        }
      })
    })
    await input.submit({ type: UPDATE_START })
    await input.submit({ type: UPDATE_SEND, payload: { component: SA, name: 'generate' } })
    await finished
    const results = hub.record().filter((recorded) => recorded.type === 'tasks/result')
    expect(results.map((recorded) => (recorded.payload as { path: string[] }).path)).toEqual([
      [SA],
      [SA, SB],
      [SA, SB, SC],
    ])
    runner.close()
  })
})
