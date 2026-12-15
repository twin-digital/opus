import { createTime, timeInputs } from '@thrashplay/wishem-clock'
import { createByteIndex, createStore, type ByteEntry, type Model } from '@thrashplay/wishem-core'
import { createHub, hubInputs, type Hub, type HubRecord, type ModelSubsystem } from '@thrashplay/wishem-hub'
import { task, type Handler, type LoadedScript, type PropValue } from '@thrashplay/wishem-scripts'
import { describe, expect, it } from 'vitest'
import { createScriptLibrary } from './library.js'
import { TASKS_ID } from './names.js'
import type { TaskOutcome } from './run-task.js'
import { attachTaskRunner, type TaskExecutor, type TaskRequest } from './task-runner.js'
import { createTasks, type TasksPart } from './tasks.js'
import { UPDATE_SEND, UPDATE_START, createUpdate } from './update.js'

/**
 * `LoadedScript.handlers` has no type for a task, so a test casts it.
 */
const asTask = (...args: Parameters<typeof task>) => task(...args) as unknown as Handler<Record<string, PropValue>>

const H1 = 'sha256-e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855'
const H2 = 'sha256-ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad'
const PNG: ByteEntry = { mediaType: 'image/png', size: 75, width: 2, height: 2 }

const GEN = 'ct_11111111-1111-4111-8111-111111111111'
const IMAGE = 'fld_11111111-1111-4111-8111-111111111111'
const C1 = 'c_11111111-1111-4111-8111-111111111111'

const model: Model = {
  assets: [],
  definitions: [
    { id: GEN, label: 'Generator', fields: [{ id: IMAGE, label: 'image', type: 'bytes', accept: ['image/*'] }] },
  ],
  entities: [
    {
      id: 'e_11111111-1111-4111-8111-111111111111',
      enabled: true,
      components: [{ id: C1, type: GEN, enabled: true, fields: { [IMAGE]: H1 } }],
    },
  ],
}

interface Call {
  request: TaskRequest
  signal: AbortSignal
  end: (outcome: TaskOutcome) => Promise<void>
}

const open = (record?: HubRecord, late = false) => {
  const calls: Call[] = []
  const execute: TaskExecutor = (request, signal) => {
    let resolve!: (outcome: TaskOutcome) => void
    const promise = new Promise<TaskOutcome>((ok) => {
      resolve = ok
    })
    calls.push({
      request,
      signal,
      end: async (outcome) => {
        resolve(outcome)
        await promise
      },
    })
    return promise
  }
  const scripts: LoadedScript[] = [
    {
      name: 'Generator',
      code: '',
      componentType: GEN,
      props: { image: IMAGE },
      handlers: { generate: asTask(() => Promise.resolve(undefined)) },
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
  const hub = createHub({ subsystems, checkpointInterval: 1000, ...(record === undefined ? {} : { record }) })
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
  const attachRunner = () => attachTaskRunner(spied, { execute, setTimer: () => () => undefined })
  const before = hub.attach({ id: 'before', kind: 'input' })
  const early = late ? undefined : attachRunner()
  const input = hub.attach({ id: 'input', kind: 'input' })
  hub.start()
  const runner = early ?? attachRunner()
  const tasks = () => hub.read()[TASKS_ID] as TasksPart
  const types = () => hub.record().map((recorded) => recorded.type)
  const image = () => (hub.read().store as Model).entities[0]?.components[0]?.fields[IMAGE]
  const send = async () => {
    const sent = await input.submit({ type: UPDATE_SEND, payload: { component: C1, name: 'generate' } })
    return sent.ok ? sent.seq : -1
  }
  const recordOf = (): HubRecord => ({ start: hub.recordStart(), inputs: hub.record() })
  return { hub, runner, input, before, calls, submitted, tasks, types, image, send, recordOf }
}

/**
 * Runs the pending microtasks of the runner.
 */
const settle = () => new Promise<void>((resolve) => setImmediate(resolve))

/**
 * A hub that ran one task to its result `H2`, with an input between the mark and the result.
 */
const ended = async () => {
  const o = open()
  await o.input.submit({ type: UPDATE_START })
  const mark = await o.send()
  await o.input.submit(timeInputs.advance(50))
  const between = o.hub.seq
  await o.calls[0].end({ result: { image: H2 } })
  expect(o.image()).toBe(H2)
  expect(o.tasks()[C1].status).toBe('idle')
  return { o, mark, between }
}

describe('the task runner and a rewind', () => {
  it('aborts a running task after a rewind to before its mark, and sends no result', async () => {
    const o = open()
    await o.input.submit({ type: UPDATE_START })
    const mark = await o.send()
    expect(o.calls[0].signal.aborted).toBe(false)
    expect((await o.input.submit(hubInputs.rewind(mark - 1))).ok).toBe(true)
    expect(o.calls[0].signal.aborted).toBe(true)
    expect(o.tasks()[C1]).toBeUndefined()
    await o.calls[0].end({ result: { image: H2 } })
    expect(o.types()).not.toContain('tasks/result')
    expect(o.types()).not.toContain('tasks/interrupt')
    expect(o.image()).toBe(H1)
  })

  it('restores the old image, interrupts the entry, and calls the executor no second time after a rewind between the mark and the result', async () => {
    const { o, mark, between } = await ended()
    expect(o.calls).toHaveLength(1)
    expect((await o.input.submit(hubInputs.rewind(between))).ok).toBe(true)
    expect(o.image()).toBe(H1)
    expect(o.types().slice(-2)).toEqual(['hub/rewind', 'tasks/interrupt'])
    expect(o.hub.record().at(-1)).toMatchObject({
      source: 'task-runner',
      payload: { component: C1, seq: mark },
    })
    expect(o.tasks()[C1]).toMatchObject({ status: 'interrupted', error: 'The task was interrupted.', seq: mark })
    await o.input.submit(timeInputs.advance(50))
    expect(o.calls).toHaveLength(1)
    expect(o.types().filter((type) => type === 'tasks/interrupt')).toHaveLength(1)
  })

  it('keeps the run of a task that works at a rewind to a point after its mark', async () => {
    const o = open()
    await o.input.submit({ type: UPDATE_START })
    const mark = await o.send()
    await o.input.submit(timeInputs.advance(50))
    expect((await o.input.submit(hubInputs.rewind(mark + 1))).ok).toBe(true)
    expect(o.calls[0].signal.aborted).toBe(false)
    expect(o.types()).not.toContain('tasks/interrupt')
    await o.calls[0].end({ result: { image: H2 } })
    expect(o.tasks()[C1].status).toBe('idle')
    expect(o.image()).toBe(H2)
  })

  it('sends tasks/interrupt at the attach, before update/start, for a working entry of a replayed record', async () => {
    const first = open()
    await first.input.submit({ type: UPDATE_START })
    const mark = await first.send()
    expect(first.tasks()[C1].status).toBe('working')

    const second = open(first.recordOf())
    expect(second.calls).toHaveLength(0)
    expect(second.tasks()[C1]).toMatchObject({ status: 'interrupted', seq: mark })
    expect(second.hub.record().at(-1)).toMatchObject({ type: 'tasks/interrupt', source: 'task-runner' })
    await second.input.submit({ type: UPDATE_START })
    const types = second.types()
    expect(types.lastIndexOf('tasks/interrupt')).toBeLessThan(types.lastIndexOf(UPDATE_START))
    expect(second.calls).toHaveLength(0)
  })

  it('sends tasks/interrupt at the attach to a running hub for a working entry of its record', async () => {
    const first = open()
    await first.input.submit({ type: UPDATE_START })
    const mark = await first.send()

    const second = open(first.recordOf(), true)
    expect(second.calls).toHaveLength(0)
    expect(second.submitted).toEqual(['tasks/interrupt'])
    expect(second.tasks()[C1]).toMatchObject({ status: 'interrupted', seq: mark })
  })

  it('sends one tasks/interrupt for two rewinds before the first interrupt applies', async () => {
    const { o, between } = await ended()
    const first = o.input.submit(hubInputs.rewind(between))
    const second = o.input.submit(hubInputs.rewind(between))
    await Promise.all([first, second])
    await o.input.submit(timeInputs.advance(1))
    expect(o.submitted.filter((type) => type === 'tasks/interrupt')).toHaveLength(1)
  })

  it('starts no second run for an older working entry at an input that applies before its interrupt', async () => {
    const { o, between } = await ended()
    const advances: Promise<unknown>[] = []
    o.before.subscribe((event) => {
      if (event.type === 'applied' && event.input.type === 'hub/rewind') {
        advances.push(o.before.submit(timeInputs.advance(1)))
      }
    })
    await o.input.submit(hubInputs.rewind(between))
    await Promise.all(advances)
    expect(advances).toHaveLength(1)
    expect(o.types().slice(-3)).toEqual(['hub/rewind', 'time/advance', 'tasks/interrupt'])
    expect(o.calls).toHaveLength(1)
    expect(o.tasks()[C1].status).toBe('interrupted')
  })

  it('sends tasks/interrupt again for the same entry after a second rewind to the working state', async () => {
    const { o, between } = await ended()
    await o.input.submit(hubInputs.rewind(between))
    expect(o.tasks()[C1].status).toBe('interrupted')
    await settle()
    await o.input.submit(hubInputs.rewind(between))
    expect(o.submitted.filter((type) => type === 'tasks/interrupt')).toHaveLength(2)
    expect(o.tasks()[C1].status).toBe('interrupted')
  })

  it('sends no interrupt at the attach to a hub with no record', async () => {
    const o = open()
    expect(o.types()).toEqual([])
    await o.input.submit({ type: UPDATE_START })
    expect(o.types()).not.toContain('tasks/interrupt')
  })

  it('runs the executor zero times for a replay of the full record, and gives the part tasks of the first hub', async () => {
    const { o, between } = await ended()
    await o.input.submit(hubInputs.rewind(between))
    const after = o.tasks()
    const replay = open(o.recordOf())
    expect(replay.calls).toHaveLength(0)
    expect(replay.tasks()).toEqual(after)
    expect(replay.image()).toBe(H1)
    expect(replay.types()).toEqual(o.types())
    expect(o.calls).toHaveLength(1)
  })
})
