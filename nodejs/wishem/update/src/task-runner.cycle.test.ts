import { createTime } from '@thrashplay/wishem-clock'
import { createStore, type Model } from '@thrashplay/wishem-core'
import { createHub, type Hub, type ModelSubsystem } from '@thrashplay/wishem-hub'
import { task, type Handler, type LoadedScript, type PropValue } from '@thrashplay/wishem-scripts'
import { describe, expect, it } from 'vitest'
import { createScriptLibrary } from './library.js'
import { TASKS_ID, TASKS_RESULT, UPDATE_SEND, UPDATE_START } from './names.js'
import type { TasksPart } from './part.js'
import type { TaskOutcome } from './run-task.js'
import { attachTaskRunner } from './task-runner.js'
import { createTasks } from './tasks.js'
import { createUpdateSubsystem, createWritesStore } from './update.js'

const asTask = (...args: Parameters<typeof task>) => task(...args) as unknown as Handler<Record<string, PropValue>>

const STAGE = 'ct_11111111-1111-4111-8111-111111111111'
const IMAGE = 'fld_11111111-1111-4111-8111-111111111111'
const ROUND = 'fld_22222222-2222-4222-8222-222222222222'
const NEXT = 'fld_44444444-4444-4444-8444-444444444444'
const A = 'c_aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa'
const B = 'c_bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb'

const stage = (id: string, next: string) => ({
  id,
  type: STAGE,
  enabled: true,
  fields: { [IMAGE]: 'old', [ROUND]: 0, [NEXT]: next },
})

const model: Model = {
  definitions: [
    {
      id: STAGE,
      label: 'Stage',
      fields: [
        { id: IMAGE, label: 'image', type: 'string' },
        { id: ROUND, label: 'round', type: 'number' },
        {
          id: NEXT,
          label: 'next',
          type: 'component',
          requires: [
            { name: 'image', type: 'string' },
            { name: 'round', type: 'number' },
          ],
        },
      ],
    },
  ],
  entities: [
    { id: 'e_aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', enabled: true, components: [stage(A, B)] },
    { id: 'e_bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb', enabled: true, components: [stage(B, A)] },
  ],
  assets: [],
}

describe('the lines of the task runner for a cycle', () => {
  it('prints one failed line with the cycle text for the refused result, and no ended line', async () => {
    const store = createStore({ model })
    const scripts: LoadedScript[] = [
      {
        name: 'Stage',
        code: '',
        componentType: STAGE,
        props: { image: IMAGE, round: ROUND, next: NEXT },
        handlers: {
          generate: asTask(() => Promise.resolve(undefined)),
          changed: asTask(() => Promise.resolve(undefined)),
        },
      },
    ]
    const update = createUpdateSubsystem({
      store,
      library: createScriptLibrary({ scripts, digests: {}, digest: 'd1' }),
    })
    const subsystems: ModelSubsystem[] = [
      createTime(),
      update,
      createWritesStore(store),
      createTasks({ inputs: update.inputs }),
    ]
    const hub = createHub({ subsystems, checkpointInterval: 1000 })
    const lines: string[] = []
    const runner = attachTaskRunner(hub, {
      execute: () => Promise.resolve({ result: { through: { next: { round: 3 } } } }),
      onLine: (line) => lines.push(line),
    })
    const input = hub.attach({ id: 'input', kind: 'input' })
    hub.start()
    await input.submit({ type: UPDATE_START })
    const done = new Promise<void>((resolve) => {
      const stop = input.subscribe(() => {
        if ((hub.read()[TASKS_ID] as Partial<TasksPart>)[B]?.status === 'failed') {
          stop()
          resolve()
        }
      })
    })
    await input.submit({ type: UPDATE_SEND, payload: { component: A, name: 'generate' } })
    await done
    runner.close()
    const text = `The write through the reference "next" enters a cycle: ${A} -> ${B} -> ${A}.`
    expect(lines).toEqual([
      `the task generate of ${A} started`,
      `the task generate of ${A} ended`,
      `the task changed of ${B} started`,
      `the task changed of ${B} failed: ${text}`,
    ])
  })
})

const C = 'c_cccccccc-cccc-4ccc-8ccc-cccccccccccc'
const D = 'c_dddddddd-dddd-4ddd-8ddd-dddddddddddd'
const NEXT2 = 'fld_66666666-6666-4666-8666-666666666666'

const diamondModel = (): Model => {
  const link = (id: string, next?: string, next2?: string) => ({
    id,
    type: STAGE,
    enabled: true,
    fields: {
      [IMAGE]: 'old',
      [ROUND]: 0,
      ...(next === undefined ? {} : { [NEXT]: next }),
      ...(next2 === undefined ? {} : { [NEXT2]: next2 }),
    },
  })
  return {
    definitions: [
      {
        id: STAGE,
        label: 'Stage',
        fields: [
          { id: IMAGE, label: 'image', type: 'string' },
          { id: ROUND, label: 'round', type: 'number' },
          { id: NEXT, label: 'next', type: 'component', requires: [{ name: 'image', type: 'string' }] },
          { id: NEXT2, label: 'next2', type: 'component', requires: [{ name: 'image', type: 'string' }] },
        ],
      },
    ],
    entities: [link(A, B, C), link(B, D), link(C, D), link(D)].map((component) => ({
      id: `e_${component.id.slice(2)}`,
      enabled: true,
      components: [component],
    })),
    assets: [],
  }
}

/**
 * A hub with the runner. A test ends each run by hand with `release`, which resolves after the hub answers the result.
 */
const rig = (tamper?: (payload: Record<string, unknown>) => Record<string, unknown>) => {
  const store = createStore({ model: diamondModel() })
  const scripts: LoadedScript[] = [
    {
      name: 'Stage',
      code: '',
      componentType: STAGE,
      props: { image: IMAGE, round: ROUND, next: NEXT, next2: NEXT2 },
      handlers: {
        generate: asTask(() => Promise.resolve(undefined)),
        changed: asTask(() => Promise.resolve(undefined)),
        boom: () => {
          throw new Error('boom')
        },
      },
    },
  ]
  const update = createUpdateSubsystem({
    store,
    library: createScriptLibrary({ scripts, digests: {}, digest: 'd1' }),
  })
  const subsystems: ModelSubsystem[] = [
    createTime(),
    update,
    createWritesStore(store),
    createTasks({ inputs: update.inputs }),
  ]
  const hub = createHub({ subsystems, checkpointInterval: 1000 })
  const lines: string[] = []
  const open = new Map<string, (outcome: TaskOutcome) => void>()
  const answers: Promise<unknown>[] = []
  let sent: (() => void) | undefined
  const spied = {
    attach: ((subsystem) => {
      const port = hub.attach(subsystem)
      if (subsystem.id !== 'task-runner') {
        return port
      }
      return {
        ...port,
        submit: (next: Parameters<typeof port.submit>[0]) => {
          const isResult = next.type === TASKS_RESULT
          const answer = port.submit(
            isResult && tamper !== undefined ?
              { ...next, payload: tamper(next.payload as Record<string, unknown>) }
            : next,
          )
          if (isResult) {
            answers.push(answer)
            sent?.()
          }
          return answer
        },
      }
    }) as Hub['attach'],
  }
  const runner = attachTaskRunner(spied, {
    execute: (request) =>
      new Promise<TaskOutcome>((resolve) => {
        open.set(request.component, resolve)
      }),
    onLine: (line) => lines.push(line),
  })
  const input = hub.attach({ id: 'input', kind: 'input' })
  hub.start()
  const release = async (component: string, outcome: TaskOutcome) => {
    const resolve = open.get(component)
    expect(resolve).toBeDefined()
    const submitted = new Promise<void>((done) => {
      sent = done
    })
    resolve?.(outcome)
    await submitted
    await answers.at(-1)
  }
  const send = (component: string, name: string) => input.submit({ type: UPDATE_SEND, payload: { component, name } })
  return { hub, runner, input, lines, release, send }
}

const label = (event: string, component: string) => `the task ${event} of ${component}`

describe('the lines of the task runner for a refused or held result', () => {
  it('prints one failed line with the reason when the hub refuses the result, and no ended line', async () => {
    const o = rig((payload) => ({ ...payload, path: ['wrong'] }))
    await o.input.submit({ type: UPDATE_START })
    await o.send(A, 'generate')
    await o.release(A, { result: undefined })
    o.runner.close()
    expect(o.lines).toEqual([
      `${label('generate', A)} started`,
      `${label('generate', A)} failed: The path of the task result of the component ${A} is not the path of its task.`,
    ])
  })

  it('prints one failed line with the hold message for a result under a held fault, and no ended line', async () => {
    const o = rig()
    await o.input.submit({ type: UPDATE_START })
    await o.send(A, 'generate')
    await o.send(D, 'boom')
    await o.release(A, { result: undefined })
    o.runner.close()
    expect(o.lines).toEqual([
      `${label('generate', A)} started`,
      `${label('generate', A)} failed: A fault of the script Stage holds the construct.`,
    ])
  })

  it('prints ended of a run, then started of its promoted pending mark, then the end of that run', async () => {
    const o = rig()
    await o.input.submit({ type: UPDATE_START })
    await o.send(A, 'generate')
    await o.release(A, { result: { through: { next: { image: 'a' }, next2: { image: 'a' } } } })
    await o.release(B, { result: { through: { next: { image: 'b' } } } })
    await o.release(C, { result: { through: { next: { image: 'c' } } } })
    o.lines.length = 0
    await o.release(D, { result: undefined })
    expect(o.lines).toEqual([`${label('changed', D)} ended`, `${label('changed', D)} started`])
    await o.release(D, { result: undefined })
    o.runner.close()
    expect(o.lines).toEqual([
      `${label('changed', D)} ended`,
      `${label('changed', D)} started`,
      `${label('changed', D)} ended`,
    ])
  })
})
