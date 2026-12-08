import { Container } from 'pixi.js'
import { describe, expect, it, onTestFinished } from 'vitest'
import { createStore, IDLE_TASK } from '@thrashplay/wishem-core'
import type { Model } from '@thrashplay/wishem-core'
import {
  createChannelPair,
  createHub,
  InputRefusedError,
  LinkClosedError,
  openLink,
  serveLink,
} from '@thrashplay/wishem-hub'
import type { ModelSubsystem, Port } from '@thrashplay/wishem-hub'
import { startRenderer } from './renderer.js'
import type { PixiViewTools, PortReader, RendererOptions } from './types.js'

const NOTE = 'ct_aaaaaaaa-0000-4000-8000-000000000001'
const F_TITLE = 'fld_aaaaaaaa-0000-4000-8000-000000000011'
const E1 = 'e_aaaaaaaa-0000-4000-8000-000000000021'
const E2 = 'e_aaaaaaaa-0000-4000-8000-000000000022'
const C = 'c_00000000-0000-4000-8000-000000000041'
const D = 'c_00000000-0000-4000-8000-000000000042'

/**
 * The limit of one wait. A wait takes a few milliseconds.
 */
const WAIT_MS = 1000
/**
 * Above the sum of the limits of the waits of one test (at most 4).
 */
const TEST_MS = 10_000

const within = async <T>(promise: Promise<T>): Promise<T> => {
  let timer: ReturnType<typeof setTimeout> | undefined
  const limit = new Promise<never>((_resolve, reject) => {
    timer = setTimeout(() => {
      reject(new Error(`no result in ${String(WAIT_MS)} ms`))
    }, WAIT_MS)
  })
  try {
    return await Promise.race([promise, limit])
  } finally {
    clearTimeout(timer)
  }
}

const entityOf = (id: string, component: string) => ({
  id,
  enabled: true,
  components: [{ id: component, type: NOTE, enabled: true, fields: { [F_TITLE]: component } }],
})

const model: Model = {
  definitions: [{ id: NOTE, label: 'Note', fields: [{ id: F_TITLE, label: 'title', type: 'string' }] }],
  entities: [entityOf(E1, C), entityOf(E2, D)],
  assets: [],
}

type Entry = Readonly<Record<string, unknown>>

const working: Entry = {
  status: 'working',
  event: { type: 'generate' },
  error: null,
  progress: null,
  outOfDate: false,
  cycle: null,
}

/**
 * A stand-in for the subsystem `tasks`: it refuses an input for a task that does not work.
 */
const tasks: ModelSubsystem<Readonly<Record<string, Entry>>> = {
  id: 'tasks',
  inputs: ['tasks/stop', 'tasks/progress'],
  initial: { [C]: working },
  apply: (part, input) => {
    const { component, message } = input.payload as { component: string; message?: string }
    const entry = part[component] as Entry | undefined
    if (entry?.status !== 'working') {
      throw new InputRefusedError([{ message: `The component ${component} has no working task.` }])
    }
    const next =
      input.type === 'tasks/stop' ?
        { ...entry, status: 'failed', error: 'The task was stopped.' }
      : { ...entry, progress: message }
    return { ...part, [component]: next }
  },
}

const other: ModelSubsystem<{ count: number }> = {
  id: 'other',
  inputs: ['other/count'],
  initial: { count: 0 },
  apply: (part) => ({ count: part.count + 1 }),
}

interface World {
  output: PortReader
  input: Port
  record: () => readonly { source: string; type: string; payload?: unknown }[]
}

const startHub = (subsystems: ModelSubsystem<never>[] = [tasks as ModelSubsystem<never>]) => {
  const hub = createHub({ subsystems: [createStore({ model }), other, ...subsystems] })
  hub.start()
  return hub
}

const direct = (): Promise<World> => {
  const hub = startHub()
  return Promise.resolve({
    output: hub.attach({ id: 'screen', kind: 'output' }),
    input: hub.attach({ id: 'tester', kind: 'input' }),
    record: () => hub.record(),
  })
}

const remote = async (): Promise<World> => {
  const hub = startHub()
  const [client, server] = createChannelPair()
  serveLink(hub, server)
  const link = await within(
    openLink(client, [
      { id: 'screen', kind: 'output' },
      { id: 'tester', kind: 'input' },
    ]),
  )
  onTestFinished(() => {
    link.close()
  })
  return { output: link.ports.screen, input: link.ports.tester, record: () => hub.record() }
}

interface Call {
  component: string
  display: Container
  tools: PixiViewTools
}

/**
 * Starts a renderer with one view that records each `update`.
 */
const draw = (port: PortReader, input?: RendererOptions['input'], failFirstCreate = false) => {
  const calls: Call[] = []
  const errors: unknown[] = []
  let creates = 0
  const renderer = startRenderer({
    port,
    input,
    views: new Map([
      [
        NOTE,
        {
          sidecar: 'Note.view.json',
          componentType: NOTE,
          props: { title: F_TITLE },
          view: {
            create: () => {
              creates += 1
              if (failFirstCreate && creates === 1) {
                throw new Error('create fails')
              }
              return new Container()
            },
            update: (display, props, _viewport, tools) => {
              calls.push({ component: props.title as string, display, tools })
            },
          },
        },
      ],
    ]),
    stage: new Container(),
    viewport: { width: 100, height: 50 },
    onError: (error) => errors.push(error),
  })
  onTestFinished(() => {
    renderer.stop()
  })
  const last = (component: string): Call => {
    const found = calls.findLast((call) => call.component === component)
    if (!found) {
      throw new Error(`The view of ${component} was not drawn.`)
    }
    return found
  }
  return { calls, errors, creates: () => creates, last }
}

const submit = async (input: Port, type: string, payload?: unknown) => {
  expect((await within(input.submit({ type, payload }))).ok).toBe(true)
}

describe.each([
  ['a direct port', direct],
  ['a remote port', remote],
] as const)('the tasks of a PixiJS view with %s', { timeout: TEST_MS }, (_name, make) => {
  it('gives the task of the component of the view, and IDLE_TASK for a component with no entry', async () => {
    const { output } = await make()
    const { last } = draw(output)

    expect(last(C).tools.task).toEqual({ ...working, event: 'generate' })
    expect(last(D).tools.task).toBe(IDLE_TASK)
  })

  it('gives the task of a different component, and no value for a value that is not a string', async () => {
    const { output } = await make()
    const { last } = draw(output)
    const { tools } = last(D)

    expect(tools.taskOf(C)?.status).toBe('working')
    expect(tools.taskOf(D)).toBe(IDLE_TASK)
    expect(tools.taskOf(undefined)).toBeUndefined()
    expect(tools.taskOf(7)).toBeUndefined()
  })

  it('calls update again after tasks/progress, with the same part store and the same display object', async () => {
    const { output, input } = await make()
    const { calls, creates, last } = draw(output)
    const store = output.read().store
    const before = last(C)

    await submit(input, 'tasks/progress', { component: C, message: 'Asking the service' })

    expect(output.read().store).toBe(store)
    expect(calls).toHaveLength(4)
    expect(last(C).tools.task.progress).toBe('Asking the service')
    expect(last(C).display).toBe(before.display)
    expect(before.display.destroyed).toBe(false)
    expect(creates()).toBe(2)
  })

  it('makes no display object for a new part tasks', async () => {
    const { output, input } = await make()
    const { calls, creates, errors } = draw(output, undefined, true)
    expect(errors).toHaveLength(1)

    await submit(input, 'tasks/progress', { component: C, message: 'Step 1' })

    expect(creates()).toBe(2)
    expect(calls.map((call) => call.component)).toEqual([D, D])
  })

  it('makes a new display object when one event changes the part store and the part tasks', async () => {
    const { output, input } = await make()
    await submit(input, 'store/remove-entity', { entity: E2 })
    await submit(input, 'tasks/progress', { component: C, message: 'Step 1' })
    const { creates, last } = draw(output)
    const before = output.read()

    await submit(input, 'hub/rewind', { seq: 0 })

    expect(output.read().store).not.toBe(before.store)
    expect(output.read().tasks).not.toBe(before.tasks)
    expect(creates()).toBe(2)
    expect(last(D).display.destroyed).toBe(false)
  })

  it('calls no update for an input that changes neither part', async () => {
    const { output, input } = await make()
    const { calls } = draw(output)

    await submit(input, 'other/count')

    expect(output.read().other).toEqual({ count: 1 })
    expect(calls).toHaveLength(2)
  })

  it('sends no input when it draws', async () => {
    const { output, input, record } = await make()
    draw(output, input)

    await submit(input, 'other/count')

    expect(record().map(({ type }) => type)).toEqual(['other/count'])
  })

  it('sends tasks/stop through the input port when a view calls stopTask after its update', async () => {
    const { output, input, record } = await make()
    const { last } = draw(output, input)
    const { tools } = last(C)

    const outcome = await within(tools.stopTask())

    expect(outcome).toEqual({ ok: true, seq: 1 })
    expect(record()).toHaveLength(1)
    expect(record()[0]).toMatchObject({ type: 'tasks/stop', payload: { component: C } })
    expect(record()[0].source).toBe(input.subsystem.id)
    expect(last(C).tools.task).toMatchObject({ status: 'failed', error: 'The task was stopped.' })
  })

  it('reads the part tasks at the call of taskOf, and texture throws after the update', async () => {
    const { output, input } = await make()
    const { last } = draw(output)
    const { tools } = last(C)

    await submit(input, 'tasks/progress', { component: C, message: 'Later' })

    expect(tools.taskOf(C)?.progress).toBe('Later')
    expect(() => tools.texture(undefined)).toThrow('texture was called after the update ended')
  })

  it('gives the refusal for a task that does not work, and records no input', async () => {
    const { output, input, record } = await make()
    const { last } = draw(output, input)

    const outcome = await within(last(D).tools.stopTask())

    expect(outcome).toMatchObject({ ok: false, reason: 'invalid' })
    expect(record()).toHaveLength(0)
  })

  it('gives not-permitted with no input port', async () => {
    const { output } = await make()
    const { last } = draw(output)

    expect(await within(last(C).tools.stopTask())).toEqual({ ok: false, reason: 'not-permitted', problems: [] })
  })
})

describe('the tasks of a PixiJS view', { timeout: TEST_MS }, () => {
  it('gives IDLE_TASK in a construct with no part tasks', () => {
    const output = startHub([]).attach({ id: 'screen', kind: 'output' })
    const { last } = draw(output)

    expect(last(C).tools.task).toBe(IDLE_TASK)
    expect(last(C).tools.taskOf(C)).toBe(IDLE_TASK)
  })

  it.each([
    ['unknown', new LinkClosedError()],
    ['failed', new Error('the apply fails')],
  ])('gives the outcome %s when submit rejects', async (reason, error) => {
    const output = startHub().attach({ id: 'screen', kind: 'output' })
    const { last } = draw(output, { submit: () => Promise.reject(error) })

    expect(await within(last(C).tools.stopTask())).toEqual({ ok: false, reason, problems: [] })
  })
})
