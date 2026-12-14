import { createTime } from '@thrashplay/wishem-clock'
import { createStore, type Model } from '@thrashplay/wishem-core'
import { createHub, hubInputs, type Hub, type HubRecord } from '@thrashplay/wishem-hub'
import { task, type Handler, type LoadedScript, type PropValue } from '@thrashplay/wishem-scripts'
import { describe, expect, it } from 'vitest'
import { createScriptLibrary } from './library.js'
import { TASKS_ID } from './names.js'
import type { TaskOutcome } from './run-task.js'
import { attachTaskRunner, type TaskExecutor } from './task-runner.js'
import { createTasks, type TasksPart } from './tasks.js'
import { UPDATE_SEND, UPDATE_START, createUpdate } from './update.js'

/**
 * `LoadedScript.handlers` has no type for a task, so a test casts it.
 */
const asTask = (...args: Parameters<typeof task>) => task(...args) as unknown as Handler<Record<string, PropValue>>

const STAGE = 'ct_44444444-4444-4444-8444-444444444444'
const ROUND = 'fld_44444444-4444-4444-8444-444444444441'
const SEEN = 'fld_44444444-4444-4444-8444-444444444442'
const NEXT = 'fld_44444444-4444-4444-8444-444444444443'
const A = 'c_aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa'
const B = 'c_bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb'
const C = 'c_cccccccc-cccc-4ccc-8ccc-cccccccccccc'

const stageModel = (): Model => {
  const stage = (id: string, next?: string) => ({
    id,
    type: STAGE,
    enabled: true,
    fields: { [ROUND]: 0, [SEEN]: 0, ...(next === undefined ? {} : { [NEXT]: next }) },
  })
  return {
    assets: [],
    definitions: [
      {
        id: STAGE,
        label: 'Stage',
        fields: [
          { id: ROUND, label: 'round', type: 'number' },
          { id: SEEN, label: 'seen', type: 'number' },
          { id: NEXT, label: 'next', type: 'component', requires: [{ name: 'round', type: 'number' }] },
        ],
      },
    ],
    entities: [
      { id: 'e_aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', enabled: true, components: [stage(A, B)] },
      { id: 'e_bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb', enabled: true, components: [stage(B, C)] },
      { id: 'e_cccccccc-cccc-4ccc-8ccc-cccccccccccc', enabled: true, components: [stage(C)] },
    ],
  }
}

const outcomes: Record<string, TaskOutcome> = {
  [A]: { result: { through: { next: { round: 1 } } } },
  [B]: { result: { seen: 1, through: { next: { round: 2 } } } },
  [C]: { result: { seen: 2 } },
}

const open = (ran: string[], record?: HubRecord) => {
  const execute: TaskExecutor = (request) => {
    ran.push(request.component)
    return Promise.resolve(outcomes[request.component])
  }
  const scripts: LoadedScript[] = [
    {
      name: 'Stage',
      code: '',
      componentType: STAGE,
      props: { round: ROUND, seen: SEEN, next: NEXT },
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
    ...(record === undefined ? {} : { record }),
  })
  const runner = attachTaskRunner(hub, { execute })
  const input = hub.attach({ id: 'input', kind: 'input' })
  hub.start()
  return { hub, input, runner }
}

let probes = 0

/**
 * Resolves when the state satisfies the test after an event. Call it before the action.
 */
const when = (hub: Hub, test: () => boolean): Promise<void> =>
  new Promise((resolve) => {
    const probe = hub.attach({ id: `chain-probe-${String(probes++)}`, kind: 'output' })
    const stop = probe.subscribe(() => {
      if (test()) {
        stop()
        probe.close()
        resolve()
      }
    })
  })

const tasksOf = (hub: Hub) => hub.read()[TASKS_ID] as TasksPart
const seenOf = (hub: Hub, component: string) =>
  (hub.read().store as Model).entities
    .flatMap((entity) => entity.components)
    .find((candidate) => candidate.id === component)?.fields[SEEN]
const recordOf = (hub: Hub): HubRecord => ({ start: hub.recordStart(), inputs: hub.record() })

const runChain = async (ran: string[]) => {
  const first = open(ran)
  const finished = when(first.hub, () => tasksOf(first.hub)[C].status === 'idle')
  await first.input.submit({ type: UPDATE_START })
  await first.input.submit({ type: UPDATE_SEND, payload: { component: A, name: 'generate' } })
  await finished
  return first
}

describe('the replay of a chain of three', () => {
  it('gives equal fields and an equal part tasks in a new hub, and runs no task', async () => {
    const ran: string[] = []
    const first = await runChain(ran)
    try {
      expect(ran).toEqual([A, B, C])
      expect(tasksOf(first.hub)[C].path).toEqual([A, B, C])

      const replayRan: string[] = []
      const replay = open(replayRan, recordOf(first.hub))
      try {
        expect(replay.hub.read()[TASKS_ID]).toEqual(first.hub.read()[TASKS_ID])
        expect(replay.hub.read().store).toEqual(first.hub.read().store)
        expect(seenOf(replay.hub, B)).toBe(1)
        expect(replayRan).toEqual([])
      } finally {
        replay.runner.close()
      }
    } finally {
      first.runner.close()
    }
  })

  it('restores seen of B and the working entry of B after a rewind to the result of A, and runs no task a second time', async () => {
    const ran: string[] = []
    const first = await runChain(ran)
    try {
      expect(seenOf(first.hub, B)).toBe(1)
      const resultOfA = first.hub.record().find((recorded) => recorded.type === 'tasks/result')
      const rewindTo = resultOfA?.seq ?? -1
      const interrupted = when(first.hub, () => tasksOf(first.hub)[B].status === 'interrupted')

      expect(await first.input.submit(hubInputs.rewind(rewindTo))).toMatchObject({ ok: true })

      expect(seenOf(first.hub, B)).toBe(0)
      expect(tasksOf(first.hub)[C]).toBeUndefined()
      await interrupted
      expect(tasksOf(first.hub)[B]).toMatchObject({ path: [A, B], status: 'interrupted' })
      expect(ran).toEqual([A, B, C])
    } finally {
      first.runner.close()
    }
  })
})
