import { createStore, type Model } from '@thrashplay/wishem-core'
import { createHub, type Hub, type ModelSubsystem } from '@thrashplay/wishem-hub'
import { task, type Handler, type LoadedScript, type PropValue } from '@thrashplay/wishem-scripts'
import { describe, expect, it } from 'vitest'
import { createScriptLibrary } from './library.js'
import { TASKS_ID, TASKS_RESULT } from './names.js'
import type { UpdatePart } from './part.js'
import { runTask, type TaskRequest } from './run-task.js'
import { attachTaskRunner } from './task-runner.js'
import { createTasks, type TasksPart } from './tasks.js'
import { UPDATE_ID, UPDATE_SEND, UPDATE_START, createUpdate } from './update.js'

const GEN = 'ct_11111111-1111-4111-8111-111111111111'
const PROMPT = 'fld_22222222-2222-4222-8222-222222222222'
const C1 = 'c_11111111-1111-4111-8111-111111111111'

const model: Model = {
  assets: [],
  definitions: [{ id: GEN, label: 'Generator', fields: [{ id: PROMPT, label: 'prompt', type: 'string' }] }],
  entities: [
    {
      id: 'e_11111111-1111-4111-8111-111111111111',
      enabled: true,
      components: [{ id: C1, type: GEN, enabled: true, fields: { [PROMPT]: 'cat' } }],
    },
  ],
}

/**
 * What the task saw of its event.
 */
interface Seen {
  event: { type: string; values: Record<string, unknown> }
  nullPrototype: boolean
  frozen: boolean
  toStringType: string
}

/**
 * A hub with the task runner. `carry` gives the request that the executor gets from the request of the runner.
 */
const open = (carry: (request: TaskRequest) => TaskRequest) => {
  const seen: Seen[] = []
  const generate = task((_props, context) => {
    const event = context.event as unknown as Seen['event']
    seen.push({
      event,
      nullPrototype: Object.getPrototypeOf(event.values) === null,
      frozen: Object.isFrozen(event) && Object.isFrozen(event.values),
      toStringType: typeof event.values.toString,
    })
    return Promise.resolve(undefined)
  }) as unknown as Handler<Record<string, PropValue>>
  const script: LoadedScript = {
    name: 'Generator',
    code: '',
    componentType: GEN,
    props: { prompt: PROMPT },
    handlers: { generate },
  }
  const [update, wrapped] = createUpdate({
    store: createStore({ model }),
    library: createScriptLibrary({ scripts: [script], digests: {}, digest: 'd1' }),
  })
  const subsystems: ModelSubsystem[] = [update, wrapped, createTasks({ inputs: update.inputs })]
  const hub = createHub({ subsystems })
  const runner = attachTaskRunner(hub, {
    execute: (request, signal, progress) =>
      runTask(script, carry(request), {
        bytes: { put: () => Promise.resolve(''), get: () => Promise.resolve(undefined) },
        fetch: () => Promise.reject(new Error('no network in this test')),
        signal,
        progress,
      }),
  })
  const input = hub.attach({ id: 'input', kind: 'input' })
  hub.start()
  return { hub, input, runner, seen }
}

/**
 * Resolves when the hub applies an input of the type, with the value of `read` at that moment.
 */
const applied = <T>(hub: Hub, type: string, read: () => T): Promise<T> =>
  new Promise((resolve) => {
    const probe = hub.attach({ id: `probe-${type.replace('/', '-')}`, kind: 'output' })
    const stop = probe.subscribe((event) => {
      if (event.type === 'applied' && event.input.type === type) {
        stop()
        probe.close()
        resolve(read())
      }
    })
  })

const run = async (carry: (request: TaskRequest) => TaskRequest, values?: Record<string, number>) => {
  const o = open(carry)
  await o.input.submit({ type: UPDATE_START })
  const marked = applied(o.hub, UPDATE_SEND, () => ({
    mark: (o.hub.read()[UPDATE_ID] as UpdatePart).marks[0],
    entry: (o.hub.read()[TASKS_ID] as TasksPart)[C1],
  }))
  const done = applied(o.hub, TASKS_RESULT, () => undefined)
  await o.input.submit({
    type: UPDATE_SEND,
    payload: { component: C1, name: 'generate', ...(values === undefined ? {} : { values }) },
  })
  const { mark, entry } = await marked
  await done
  o.runner.close()
  return { mark, entry, seen: o.seen }
}

const paths = [
  { path: 'in the process of the hub', carry: (request: TaskRequest) => request },
  { path: 'as JSON data', carry: (request: TaskRequest) => JSON.parse(JSON.stringify(request)) as TaskRequest },
]

describe('the event of a task of a custom name', () => {
  it.each(paths)('holds the value in the mark, the entry, and the context $path', async ({ carry }) => {
    const { mark, entry, seen } = await run(carry, { size: 64 })
    expect(mark.event).toEqual({ type: 'generate', values: { size: 64 } })
    expect(entry.event).toEqual({ type: 'generate', values: { size: 64 } })
    expect(seen).toEqual([
      {
        event: { type: 'generate', values: { size: 64 } },
        nullPrototype: true,
        frozen: true,
        toStringType: 'undefined',
      },
    ])
  })

  it.each(paths)('holds an empty object for an input with no values $path', async ({ carry }) => {
    const { mark, seen } = await run(carry)
    expect(mark.event).toEqual({ type: 'generate', values: {} })
    expect(seen).toEqual([
      { event: { type: 'generate', values: {} }, nullPrototype: true, frozen: true, toStringType: 'undefined' },
    ])
  })
})
