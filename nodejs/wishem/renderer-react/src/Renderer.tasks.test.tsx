import { createStore, IDLE_TASK, storeInputs, type Model } from '@thrashplay/wishem-core'
import {
  createChannelPair,
  createHub,
  InputRefusedError,
  openLink,
  serveLink,
  type ModelSubsystem,
  type Port,
  type RemoteLink,
} from '@thrashplay/wishem-hub'
import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { collectViews, type ViewProps } from './collect-views.js'
import { Renderer, type PortReader } from './Renderer.js'
import { stubViewTools, type InputOutcome, type ViewTools } from './view-tools.js'

const NOTE = 'ct_aaaaaaaa-0000-4000-8000-000000000001'
const BAR = 'ct_aaaaaaaa-0000-4000-8000-000000000002'
const F_SOURCE = 'fld_aaaaaaaa-0000-4000-8000-000000000011'
const F_TITLE = 'fld_aaaaaaaa-0000-4000-8000-000000000012'
const E1 = 'e_aaaaaaaa-0000-4000-8000-000000000021'
const E2 = 'e_aaaaaaaa-0000-4000-8000-000000000022'
const C = 'c_00000000-0000-4000-8000-000000000041'
const D = 'c_00000000-0000-4000-8000-000000000042'

const inputs = storeInputs()

const model: Model = {
  definitions: [
    { id: NOTE, label: 'Note', fields: [{ id: F_SOURCE, label: 'source', type: 'string' }] },
    { id: BAR, label: 'Bar', fields: [{ id: F_TITLE, label: 'title', type: 'string' }] },
  ],
  entities: [
    { id: E1, enabled: true, components: [{ id: C, type: NOTE, enabled: true, fields: { [F_SOURCE]: D } }] },
    { id: E2, enabled: true, components: [{ id: D, type: BAR, enabled: true, fields: { [F_TITLE]: 'Title' } }] },
  ],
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
  initial: {
    [C]: working,
    [D]: { ...working, status: 'failed', error: 'The service answered 500.' },
  },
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

interface Seen {
  id: 'note' | 'bar'
  wishem: ViewTools
}

const views = (seen: Seen[]) =>
  collectViews(
    {
      './views/Note.view.json': { default: { kind: 'react', componentType: NOTE, props: { source: F_SOURCE } } },
      './views/Bar.view.json': { default: { kind: 'react', componentType: BAR, props: { title: F_TITLE } } },
    },
    {
      './views/Note.tsx': {
        default: ({ source, wishem }: ViewProps) => {
          seen.push({ id: 'note', wishem })
          const { status, progress, error } = wishem.task
          return (
            <p>{`${status}|${String(progress)}|${String(error)}|${String(wishem.taskOf(source as string)?.error)}`}</p>
          )
        },
      },
      './views/Bar.tsx': {
        default: ({ wishem }: ViewProps) => {
          seen.push({ id: 'bar', wishem })
          return null
        },
      },
    },
  )

const startHub = (subsystems: ModelSubsystem<never>[] = [tasks as ModelSubsystem<never>]) => {
  const hub = createHub({ subsystems: [createStore({ model }), other, ...subsystems] })
  hub.start()
  return hub
}

interface World {
  output: PortReader
  input: Port
  record: () => readonly { type: string; payload?: unknown }[]
  close: () => void
}

const direct = (): Promise<World> => {
  const hub = startHub()
  return Promise.resolve({
    output: hub.attach({ id: 'screen', kind: 'output' }),
    input: hub.attach({ id: 'tester', kind: 'input' }),
    record: () => hub.record(),
    close: () => undefined,
  })
}

const remote = async (): Promise<World> => {
  const hub = startHub()
  const [client, server] = createChannelPair()
  serveLink(hub, server)
  const link: RemoteLink = await openLink(client, [
    { id: 'screen', kind: 'output' },
    { id: 'tester', kind: 'input' },
  ])
  return {
    output: link.ports.screen,
    input: link.ports.tester,
    record: () => hub.record(),
    close: () => {
      link.close()
    },
  }
}

let container: HTMLDivElement
let root: Root
let world: World | undefined

beforeEach(() => {
  ;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true
  container = document.createElement('div')
  document.body.append(container)
  root = createRoot(container)
})

afterEach(() => {
  act(() => {
    root.unmount()
  })
  container.remove()
  world?.close()
  world = undefined
})

const draw = (port: PortReader, seen: Seen[], input?: Port) => {
  act(() => {
    root.render(<Renderer port={port} views={views(seen)} input={input} />)
  })
}

const last = (seen: Seen[], id: Seen['id']): ViewTools => {
  const found = seen.findLast((item) => item.id === id)
  if (!found) {
    throw new Error(`The view ${id} was not drawn.`)
  }
  return found.wishem
}

const submit = async (input: Port, type: string, payload?: unknown) => {
  await act(async () => {
    expect((await input.submit({ type, payload })).ok).toBe(true)
  })
}

describe.each([
  ['a direct port', direct],
  ['a remote port', remote],
] as const)('Renderer and the tasks with %s', (_name, make) => {
  const start = async (seen: Seen[]) => {
    world = await make()
    draw(world.output, seen, world.input)
    return world
  }

  it('gives each member of wishem, the task of the component, and the task of a source', async () => {
    const seen: Seen[] = []
    await start(seen)

    expect(Object.keys(last(seen, 'note')).sort()).toEqual([
      'assetComponent',
      'bytesUrl',
      'send',
      'setField',
      'stopTask',
      'submit',
      'task',
      'taskOf',
    ])
    expect(container.textContent).toBe('working|null|null|The service answered 500.')
  })

  it('draws again after tasks/progress, with the same part store', async () => {
    const seen: Seen[] = []
    const { input, output } = await start(seen)
    const store = output.read().store

    await submit(input, 'tasks/progress', { component: C, message: 'Asking the service' })

    expect(output.read().store).toBe(store)
    expect(last(seen, 'note').task.progress).toBe('Asking the service')
    expect(container.textContent).toContain('working|Asking the service|')
  })

  it('gives a new wishem object for a new part tasks, with the same bytesUrl', async () => {
    const seen: Seen[] = []
    const { input } = await start(seen)
    const before = last(seen, 'note')

    await submit(input, 'tasks/progress', { component: C, message: 'Step 1' })

    expect(last(seen, 'note')).not.toBe(before)
    expect(last(seen, 'note').bytesUrl).toBe(before.bytesUrl)
  })

  it('calls no view again for an input that changes neither part', async () => {
    const seen: Seen[] = []
    const { input, output } = await start(seen)
    const drawn = seen.length

    await submit(input, 'other/count')

    expect(output.read().other).toEqual({ count: 1 })
    expect(seen).toHaveLength(drawn)
  })

  it('sends tasks/stop for the component of the view, and shows the stopped task', async () => {
    const seen: Seen[] = []
    const { record } = await start(seen)
    let outcome: InputOutcome | undefined

    await act(async () => {
      outcome = await last(seen, 'note').stopTask()
    })

    expect(outcome).toEqual({ ok: true, seq: 1 })
    expect(record()).toEqual([expect.objectContaining({ type: 'tasks/stop', payload: { component: C } })])
    expect(last(seen, 'note').task).toMatchObject({ status: 'failed', error: 'The task was stopped.' })
  })

  it('gives the refusal for a task that does not work, and records no input', async () => {
    const seen: Seen[] = []
    const { record } = await start(seen)
    let outcome: InputOutcome | undefined

    await act(async () => {
      outcome = await last(seen, 'bar').stopTask()
    })

    expect(outcome).toMatchObject({
      ok: false,
      reason: 'invalid',
      problems: [{ message: `The component ${D} has no working task.` }],
    })
    expect(record()).toEqual([])
  })
})

// A remote port gives a new definition object with each new part `store`.
describe('Renderer with a direct port and a new title', () => {
  it('keeps the wishem object while the part tasks is the same', async () => {
    const seen: Seen[] = []
    world = await direct()
    draw(world.output, seen, world.input)
    const { input } = world
    const before = last(seen, 'bar')
    const drawn = seen.length

    await act(async () => {
      const result = await input.submit(inputs.setField({ component: D, field: F_TITLE, value: 'New' }))
      expect(result.ok).toBe(true)
    })

    expect(seen.length).toBeGreaterThan(drawn)
    expect(last(seen, 'bar')).toBe(before)
  })
})

describe('Renderer with no part tasks', () => {
  it('gives IDLE_TASK to each view', () => {
    const hub = startHub([])
    const seen: Seen[] = []

    draw(hub.attach({ id: 'screen', kind: 'output' }), seen)

    expect(last(seen, 'note').task).toBe(IDLE_TASK)
    expect(last(seen, 'note').taskOf(D)).toBe(IDLE_TASK)
  })
})

describe('a view of a task with the stub', () => {
  it('shows the working status, and records one stopTask for a press of Stop', () => {
    const { tools, calls } = stubViewTools(undefined, undefined, { task: { ...IDLE_TASK, status: 'working' } })
    const View = ({ wishem }: { wishem: ViewTools }) => (
      <button onClick={() => void wishem.stopTask()}>{`${wishem.task.status}: Stop`}</button>
    )

    act(() => {
      root.render(<View wishem={tools} />)
    })
    expect(container.textContent).toBe('working: Stop')
    act(() => {
      container.querySelector('button')?.click()
    })

    expect(calls).toEqual([{ kind: 'stopTask' }])
  })
})
