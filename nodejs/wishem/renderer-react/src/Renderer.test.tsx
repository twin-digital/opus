import {
  createStore,
  POSITION_TYPE_ID,
  POSITION_X_FIELD_ID,
  POSITION_Y_FIELD_ID,
  storeInputs,
  type Component,
  type Entity,
  type Model,
} from '@thrashplay/wishem-core'
import {
  createChannelPair,
  createHub,
  hubInputs,
  openLink,
  serveLink,
  type ModelSubsystem,
  type Port,
  type RemoteLink,
} from '@thrashplay/wishem-hub'
import { act, StrictMode, useState, type ReactNode } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { collectViews, type ViewProps } from './collect-views.js'
import type { PropMap } from './sidecar.js'
import { Renderer, type PortReader } from './Renderer.js'
import type { InputPort, ViewTools } from './view-tools.js'

const CT_A = 'ct_aaaaaaaa-0000-4000-8000-000000000001'
const CT_B = 'ct_bbbbbbbb-0000-4000-8000-000000000002'
const CT_C = 'ct_cccccccc-0000-4000-8000-000000000003'
const FLD_TITLE = 'fld_aaaaaaaa-0000-4000-8000-000000000011'
const FLD_OTHER = 'fld_aaaaaaaa-0000-4000-8000-000000000012'
const FLD_MAX_A = 'fld_aaaaaaaa-0000-4000-8000-000000000013'
const FLD_MAX_B = 'fld_aaaaaaaa-0000-4000-8000-000000000014'
const E1 = 'e_aaaaaaaa-0000-4000-8000-000000000021'
const E2 = 'e_aaaaaaaa-0000-4000-8000-000000000022'

const inputs = storeInputs()

const componentIds = new Map<string, string>()

/**
 * A stable component ID for one component type of one entity.
 */
const cid = (entity: string, type: string): string => {
  const key = `${entity}|${type}`
  const known = componentIds.get(key)
  if (known !== undefined) {
    return known
  }
  const id = `c_00000000-0000-4000-8000-${String(componentIds.size + 1).padStart(12, '0')}`
  componentIds.set(key, id)
  return id
}

const comp = (entity: string, type: string, fields: Component['fields'] = {}): Component => ({
  id: cid(entity, type),
  type,
  enabled: true,
  fields,
})

const baseModel = (titleOne: string | null = 'One'): Model => ({
  assets: [],
  definitions: [
    { id: CT_A, label: 'A', fields: [{ id: FLD_TITLE, label: 'title', type: 'string' }] },
    { id: CT_B, label: 'B', fields: [{ id: FLD_OTHER, label: 'other', type: 'string' }] },
  ],
  entities: [
    { id: E1, enabled: true, components: [comp(E1, CT_A, titleOne === null ? {} : { [FLD_TITLE]: titleOne })] },
    {
      id: E2,
      enabled: true,
      components: [comp(E2, CT_A, { [FLD_TITLE]: 'Two' }), comp(E2, CT_B, { [FLD_OTHER]: 'x' })],
    },
  ],
})

const counter: ModelSubsystem<{ count: number }> = {
  id: 'counter',
  inputs: ['counter/add'],
  initial: { count: 0 },
  apply: (part) => ({ count: part.count + 1 }),
}

/**
 * A hub that holds the model, with an input port and an output port.
 */
const startWorld = (model: Model) => {
  const hub = createHub({ subsystems: [createStore({ model }), counter] })
  hub.start()
  const input = hub.attach({ id: 'tester', kind: 'input' })
  const output = hub.attach({ id: 'screen', kind: 'output' })
  return { hub, input, output }
}

const setTitle = async (input: Port, entity: string, value: string) => {
  const result = await input.submit(inputs.setField({ component: cid(entity, CT_A), field: FLD_TITLE, value }))
  expect(result.ok).toBe(true)
}

/**
 * A port that counts the listeners that are registered on it.
 */
const counting = (port: PortReader) => {
  let active = 0
  return {
    read: () => port.read(),
    subscribe: (listener: Parameters<PortReader['subscribe']>[0]) => {
      active += 1
      const remove = port.subscribe(listener)
      let removed = false
      return () => {
        if (!removed) {
          removed = true
          active -= 1
        }
        remove()
      }
    },
    listeners: () => active,
  }
}

const text = (value: unknown): string =>
  value === undefined || typeof value === 'string' || typeof value === 'number' || typeof value === 'boolean' ?
    String(value)
  : ''

const viewA = ({ title }: ViewProps) => (
  <span className='a'>{title === undefined ? 'none' : `title:${text(title)}`}</span>
)

interface ViewSource {
  name: string
  componentType: string
  /**
   * With no value, the map of the component type in `DEFAULT_PROPS`.
   */
  props?: PropMap
  view: (props: ViewProps) => unknown
}

const DEFAULT_PROPS: Partial<Record<string, PropMap>> = {
  [CT_A]: { title: FLD_TITLE },
  [CT_B]: { other: FLD_OTHER },
  'ct_dddddddd-0000-4000-8000-000000000004': { first: 'fld_dddddddd-0000-4000-8000-000000000015' },
  'ct_eeeeeeee-0000-4000-8000-000000000005': { cards: 'fld_eeeeeeee-0000-4000-8000-000000000016' },
}

const tableOf = (...sources: ViewSource[]) =>
  collectViews(
    Object.fromEntries(
      sources.map(({ name, componentType, props }) => [
        `./views/${name}.view.json`,
        { default: { kind: 'react', componentType, props: props ?? DEFAULT_PROPS[componentType] ?? {} } },
      ]),
    ),
    Object.fromEntries(sources.map(({ name, view }) => [`./views/${name}.tsx`, { default: view }])),
  )

const sourceA: ViewSource = { name: 'A', componentType: CT_A, view: viewA }

describe('Renderer', () => {
  let container: HTMLDivElement
  let root: Root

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
    vi.restoreAllMocks()
  })

  const draw = (port: PortReader, views = tableOf(sourceA), entities?: readonly string[]) => {
    act(() => {
      root.render(<Renderer port={port} views={views} entities={entities} />)
    })
  }

  const wrappers = () => Array.from(container.querySelectorAll<HTMLElement>('[data-wishem-entity]'))

  describe('the port', () => {
    it('draws from a direct port of a hub', () => {
      draw(startWorld(baseModel()).output)
      expect(wrappers().map((wrapper) => wrapper.textContent)).toEqual(['title:One', 'title:Two'])
    })

    it('draws the same elements from a remote port of a link', async () => {
      const { hub, output } = startWorld(baseModel())
      draw(output)
      const direct = container.innerHTML

      const [clientChannel, hubChannel] = createChannelPair()
      serveLink(hub, hubChannel)
      let link: RemoteLink | undefined
      await act(async () => {
        link = await openLink(clientChannel, [{ id: 'remote', kind: 'output' }])
      })
      draw(link?.ports.remote as Port)

      expect(direct).not.toBe('')
      expect(container.innerHTML).toBe(direct)
    })

    it('reads the new port, removes its listener from the old port, and ignores the old port', async () => {
      const first = startWorld(baseModel('First'))
      const second = startWorld(baseModel('Second'))
      const oldPort = counting(first.output)
      const newPort = counting(second.output)

      draw(oldPort)
      expect(oldPort.listeners()).toBe(2)
      draw(newPort)

      expect(wrappers()[0]?.textContent).toBe('title:Second')
      expect(oldPort.listeners()).toBe(0)
      expect(newPort.listeners()).toBe(2)

      await act(async () => {
        await setTitle(first.input, E1, 'Changed')
      })
      expect(wrappers()[0]?.textContent).toBe('title:Second')
    })

    it('draws one time, and keeps the picture, when a new port holds an equal model', () => {
      const calls: string[] = []
      const counted: ViewSource = {
        ...sourceA,
        view: (props) => {
          calls.push('draw')
          return viewA(props)
        },
      }
      const views = tableOf(counted)
      draw(startWorld(baseModel()).output, views)
      const before = container.innerHTML
      calls.length = 0

      draw(startWorld(baseModel()).output, views)

      expect(calls).toHaveLength(2)
      expect(container.innerHTML).toBe(before)
    })

    it('leaves no listener and keeps the port open after the renderer is removed', async () => {
      const { hub, input, output } = startWorld(baseModel())
      const close = vi.spyOn(output, 'close')
      // A renderer that closes its port would reach `close` of the hub through this object.
      const port = {
        ...counting(output),
        close: () => {
          output.close()
        },
      }
      draw(port)
      expect(port.listeners()).toBe(2)

      act(() => {
        root.render(null)
      })

      expect(port.listeners()).toBe(0)
      expect(close).not.toHaveBeenCalled()
      await expect(setTitle(input, E1, 'After')).resolves.toBeUndefined()
      expect(hub.status).toBe('running')
      expect(output.read().store).toBeDefined()
      // The port is still open: it still accepts a listener.
      const seen: string[] = []
      const remove = output.subscribe((event) => seen.push(event.type))
      await setTitle(input, E1, 'Again')
      remove()
      expect(seen).toEqual(['applied'])
    })

    it('leaves no input in the record of the hub', () => {
      const { hub, input } = startWorld(baseModel())
      draw(input)
      expect(wrappers()).toHaveLength(2)
      expect(hub.record()).toEqual([])
    })

    it('keeps the last picture when the link of a remote port ends', async () => {
      const { hub } = startWorld(baseModel())
      const [clientChannel, hubChannel] = createChannelPair()
      serveLink(hub, hubChannel)
      let link: RemoteLink | undefined
      await act(async () => {
        link = await openLink(clientChannel, [{ id: 'remote', kind: 'output' }])
      })
      draw(link?.ports.remote as Port)
      const before = container.innerHTML

      await act(async () => {
        link?.close()
        await link?.closed
      })

      expect(before).toContain('title:One')
      expect(container.innerHTML).toBe(before)
    })

    it('lets two renderers on one port draw, and each removes only its own listener', () => {
      const { output } = startWorld(baseModel())
      const port = counting(output)
      const other = document.createElement('div')
      document.body.append(other)
      const otherRoot = createRoot(other)
      const views = tableOf(sourceA)

      act(() => {
        root.render(<Renderer port={port} views={views} />)
        otherRoot.render(<Renderer port={port} views={views} />)
      })
      expect(port.listeners()).toBe(4)
      expect(other.textContent).toBe('title:Onetitle:Two')
      expect(container.textContent).toBe('title:Onetitle:Two')

      act(() => {
        otherRoot.unmount()
      })
      expect(port.listeners()).toBe(2)
      act(() => {
        root.render(null)
      })
      expect(port.listeners()).toBe(0)
      other.remove()
    })

    it('has one listener for each part that it reads after the mount in StrictMode', () => {
      const { output } = startWorld(baseModel())
      const port = counting(output)
      act(() => {
        root.render(
          <StrictMode>
            <Renderer port={port} views={tableOf(sourceA)} />
          </StrictMode>,
        )
      })
      expect(port.listeners()).toBe(2)
      expect(wrappers()).toHaveLength(2)
    })

    it('draws nothing and logs no error when the joined state has no part store', () => {
      const error = vi.spyOn(console, 'error').mockImplementation(() => undefined)
      const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined)
      draw({ read: () => ({}), subscribe: () => () => undefined })
      expect(container.innerHTML).toBe('')
      expect(error).not.toHaveBeenCalled()
      expect(warn).not.toHaveBeenCalled()
    })

    it('draws nothing for an empty table of views', () => {
      draw(startWorld(baseModel()).output, collectViews({}, {}))
      expect(container.innerHTML).toBe('')
    })
  })

  describe('the picture follows the part store', () => {
    it('draws the new value after an input changes the store', async () => {
      const { input, output } = startWorld(baseModel('One'))
      draw(output)
      await act(async () => {
        await setTitle(input, E1, 'Hello')
      })
      expect(wrappers()[0]?.textContent).toBe('title:Hello')
    })

    it('draws the first title after a rewind to before a change', async () => {
      const { input, output } = startWorld(baseModel('One'))
      draw(output)
      let seq = -1
      await act(async () => {
        const result = await input.submit(
          inputs.setField({ component: cid(E1, CT_A), field: FLD_TITLE, value: 'Changed' }),
        )
        seq = result.ok ? result.seq - 1 : -1
      })
      expect(wrappers()[0]?.textContent).toBe('title:Changed')
      await act(async () => {
        expect((await input.submit(hubInputs.rewind(seq))).ok).toBe(true)
      })
      expect(wrappers()[0]?.textContent).toBe('title:One')
    })

    it('calls no view again after an input that leaves the part store the same object', async () => {
      const { input, output } = startWorld(baseModel())
      const calls = vi.fn()
      draw(
        output,
        tableOf({
          ...sourceA,
          view: (props) => {
            calls()
            return viewA(props)
          },
        }),
      )
      const before = calls.mock.calls.length
      const store = output.read().store

      await act(async () => {
        await input.submit({ type: 'counter/add' })
      })

      expect(output.read().store).toBe(store)
      expect(output.read().counter).toEqual({ count: 1 })
      expect(calls.mock.calls.length).toBe(before)
    })

    it('calls no view again on the event stopping', () => {
      const { hub, output } = startWorld(baseModel())
      const calls = vi.fn()
      draw(
        output,
        tableOf({
          ...sourceA,
          view: (props) => {
            calls()
            return viewA(props)
          },
        }),
      )
      const before = calls.mock.calls.length
      act(() => {
        hub.stop()
      })
      expect(hub.status).toBe('stopped')
      expect(calls.mock.calls.length).toBe(before)
      expect(wrappers()).toHaveLength(2)
    })

    it('keeps the prop title when the label of the field changes to heading and then to ???', async () => {
      const { input, output } = startWorld(baseModel('One'))
      const keys: string[][] = []
      draw(
        output,
        tableOf({
          ...sourceA,
          view: (props) => {
            keys.push(Object.keys(props))
            return <span>{`title:${text(props.title)}|heading:${text(props.heading)}`}</span>
          },
        }),
      )
      expect(wrappers()[0]?.textContent).toBe('title:One|heading:undefined')

      const relabel = async (label: string) => {
        const model = baseModel('One')
        await act(async () => {
          await input.submit(
            inputs.replaceModel({
              ...model,
              definitions: [
                { id: CT_A, label: 'A', fields: [{ id: FLD_TITLE, label, type: 'string' }] },
                model.definitions[1],
              ],
            }),
          )
        })
      }

      await relabel('heading')
      expect(wrappers()[0]?.textContent).toBe('title:One|heading:undefined')
      expect(keys.at(-1)).toEqual(['title', 'wishem'])

      await relabel('???')
      expect(wrappers()[0]?.textContent).toBe('title:One|heading:undefined')
      expect(keys.at(-1)).toEqual(['title', 'wishem'])
    })
  })

  describe('what is drawn', () => {
    it('draws one wrapper for each component that has a view, with the two attributes', () => {
      draw(startWorld(baseModel()).output)
      const found = wrappers()
      expect(found).toHaveLength(2)
      expect(found[0]?.dataset.wishemComponentType).toBe(CT_A)
      expect(found[0]?.style.display).toBe('contents')
    })

    it('gives each wrapper the ID of its component in data-wishem-component', () => {
      draw(startWorld(baseModel()).output)
      expect(wrappers().map((wrapper) => wrapper.dataset.wishemComponent)).toEqual([cid(E1, CT_A), cid(E2, CT_A)])
    })

    it('draws in the order of the entities', () => {
      draw(startWorld(baseModel()).output)
      expect(wrappers().map((wrapper) => wrapper.dataset.wishemEntity)).toEqual([E1, E2])
      expect(wrappers().map((wrapper) => wrapper.textContent)).toEqual(['title:One', 'title:Two'])
    })

    it('gives the element of a view its entity from the wrapper', () => {
      draw(startWorld(baseModel()).output)
      const element = container.querySelectorAll('.a')[1]
      expect(element.closest<HTMLElement>('[data-wishem-entity]')?.dataset.wishemEntity).toBe(E2)
    })

    it('gives a view no value for a field that the component omits', () => {
      draw(startWorld(baseModel(null)).output)
      expect(wrappers()[0]?.textContent).toBe('none')
    })

    it('gives a view one prop for each name of the map, in the order of the map, and no prop for a field that the map does not name', () => {
      const received: ViewProps[] = []
      const model: Model = {
        assets: [],
        definitions: [
          {
            id: CT_A,
            label: 'A',
            fields: [
              { id: FLD_TITLE, label: 'Max health', type: 'string' },
              { id: FLD_OTHER, label: 'other', type: 'string' },
              { id: FLD_MAX_A, label: 'unnamed', type: 'string' },
            ],
          },
        ],
        entities: [{ id: E1, enabled: true, components: [comp(E1, CT_A, { [FLD_TITLE]: '12', [FLD_MAX_A]: 'x' })] }],
      }

      draw(
        startWorld(model).output,
        tableOf({
          ...sourceA,
          props: { zed: FLD_OTHER, health: FLD_TITLE },
          view: (props) => {
            received.push(props)
            return null
          },
        }),
      )

      expect(received[0]).toEqual({ health: '12', zed: undefined, wishem: expect.anything() })
      expect(Object.keys(received[0] ?? {})).toEqual(['zed', 'health', 'wishem'])
    })

    it('gives two props the value of one field', () => {
      const received: ViewProps[] = []
      draw(
        startWorld(baseModel('One')).output,
        tableOf({
          ...sourceA,
          props: { title: FLD_TITLE, heading: FLD_TITLE },
          view: (props) => {
            received.push(props)
            return null
          },
        }),
      )

      expect(received[0]).toMatchObject({ title: 'One', heading: 'One' })
    })

    it('gives the prop with no value, and warns, for a name whose field the definition does not have', () => {
      const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined)
      const received: ViewProps[] = []
      const GHOST = 'fld_aaaaaaaa-0000-4000-8000-0000000000ff'
      draw(
        startWorld(baseModel('One')).output,
        tableOf({
          ...sourceA,
          props: { title: FLD_TITLE, subtitle: GHOST },
          view: (props) => {
            received.push(props)
            return null
          },
        }),
      )

      expect(received[0]).toHaveProperty('subtitle', undefined)
      expect(Object.keys(received[0] ?? {})).toEqual(['title', 'subtitle', 'wishem'])
      expect(warn).toHaveBeenCalledWith(
        `wishem: the sidecar A.view.json: the prop "subtitle" names the field ${GHOST}, which the component type ${CT_A} does not have. The prop has no value.`,
      )
    })

    it('mounts the function of the view as a React component', async () => {
      const Counter = ({ title }: ViewProps) => {
        const [count] = useState(7)
        return <span>{`${text(title)}:${count}`}</span>
      }
      const { input, output } = startWorld(baseModel())
      draw(output, tableOf({ ...sourceA, view: Counter }))
      expect(wrappers()[0]?.textContent).toBe('One:7')

      // A change of the number of views changes the hooks of the renderer if a view is not a component.
      const model = baseModel()
      await act(async () => {
        await input.submit(inputs.replaceModel({ ...model, entities: model.entities.slice(0, 1) }))
      })
      expect(wrappers().map((wrapper) => wrapper.textContent)).toEqual(['One:7'])
    })

    it('draws nothing for a component type that has no view, and logs no error', () => {
      const error = vi.spyOn(console, 'error').mockImplementation(() => undefined)
      draw(startWorld(baseModel()).output)
      expect(container.querySelectorAll(`[data-wishem-component-type="${CT_B}"]`)).toHaveLength(0)
      expect(error).not.toHaveBeenCalled()
    })

    it('draws nothing for a component whose type has a view and has no definition', () => {
      vi.spyOn(console, 'warn').mockImplementation(() => undefined)
      const model = baseModel()
      const withoutA = { ...model, definitions: model.definitions.filter(({ id }) => id !== CT_A) }
      const port = { read: () => ({ store: withoutA }), subscribe: () => () => undefined } as unknown as PortReader
      draw(port)
      expect(wrappers()).toHaveLength(0)
    })

    it('draws nothing for an entity that has no component of a type, and logs no error', () => {
      const error = vi.spyOn(console, 'error').mockImplementation(() => undefined)
      draw(startWorld(baseModel()).output, tableOf(sourceA, { name: 'B', componentType: CT_B, view: () => <b /> }))
      expect(container.querySelectorAll(`[data-wishem-component-type="${CT_B}"]`)).toHaveLength(1)
      expect(wrappers().filter((wrapper) => wrapper.dataset.wishemEntity === E1)).toHaveLength(1)
      expect(error).not.toHaveBeenCalled()
    })

    describe('with a view for each of two component types', () => {
      const sourceB: ViewSource = {
        name: 'B',
        componentType: CT_B,
        view: ({ other }) => <span className='b'>{`other:${text(other ?? 'none')}`}</span>,
      }
      const model: Model = {
        ...baseModel(),
        entities: [
          { id: E1, enabled: true, components: [comp(E1, CT_B, { [FLD_OTHER]: 'y' })] },
          {
            id: E2,
            enabled: true,
            components: [comp(E2, CT_A, { [FLD_TITLE]: 'Two' }), comp(E2, CT_B, { [FLD_OTHER]: 'x' })],
          },
        ],
      }

      it('draws in the order of the entities, then of the definitions', () => {
        draw(startWorld(model).output, tableOf(sourceA, sourceB))
        expect(wrappers().map((wrapper) => wrapper.textContent)).toEqual(['other:y', 'title:Two', 'other:x'])
      })

      it('marks each wrapper with its own entity and component type', () => {
        draw(startWorld(model).output, tableOf(sourceA, sourceB))
        expect(
          wrappers().map((wrapper) => [wrapper.dataset.wishemEntity, wrapper.dataset.wishemComponentType]),
        ).toEqual([
          [E1, CT_B],
          [E2, CT_A],
          [E2, CT_B],
        ])
      })
    })
  })

  describe('warnings', () => {
    it('writes no warning for two labels that give the same name, and gives the prop of the map', () => {
      const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined)
      const model: Model = {
        assets: [],
        definitions: [
          {
            id: CT_A,
            label: 'A',
            fields: [
              { id: FLD_MAX_A, label: 'Max health', type: 'string' },
              { id: FLD_MAX_B, label: 'max-health', type: 'string' },
            ],
          },
        ],
        entities: [
          { id: E1, enabled: true, components: [comp(E1, CT_A, { [FLD_MAX_A]: 'first', [FLD_MAX_B]: 'second' })] },
        ],
      }

      draw(
        startWorld(model).output,
        tableOf({
          ...sourceA,
          props: { maxHealth: FLD_MAX_A },
          view: ({ maxHealth }) => <span>{`max:${text(maxHealth)}`}</span>,
        }),
      )

      expect(wrappers()[0]?.textContent).toBe('max:first')
      expect(warn).not.toHaveBeenCalled()
    })

    it('writes the warnings when the set of warnings changes, and not again for the same set', async () => {
      const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined)
      const missing: ViewSource = { name: 'Missing', componentType: CT_C, view: () => null }
      const { input, output } = startWorld(baseModel('One'))
      draw(output, tableOf(sourceA, missing))
      expect(warn).toHaveBeenCalledTimes(1)
      expect(String(warn.mock.calls[0]?.[0])).toContain('Missing.view.json')
      expect(String(warn.mock.calls[0]?.[0])).toContain(CT_C)
      await act(async () => {
        await setTitle(input, E1, 'Two')
      })
      expect(warn).toHaveBeenCalledTimes(1)
      // A new warning changes the set.
      draw(
        output,
        tableOf(sourceA, missing, {
          name: 'Other',
          componentType: 'ct_dddddddd-0000-4000-8000-000000000004',
          view: () => null,
        }),
      )
      expect(warn).toHaveBeenCalledTimes(3)
      expect(String(warn.mock.calls[2]?.[0])).toContain('Other.view.json')
    })

    it('gives no new warning when the model gains the definition of a component type, and a warning when it loses it', async () => {
      const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined)
      const model = baseModel()
      const withoutA = { ...model, definitions: model.definitions.filter(({ id }) => id !== CT_A), entities: [] }
      const { input, output } = startWorld(withoutA)

      draw(output)
      expect(warn).toHaveBeenCalledTimes(1)
      await act(async () => {
        await input.submit(inputs.replaceModel(model))
      })
      expect(warn).toHaveBeenCalledTimes(1)
      expect(wrappers()).toHaveLength(2)

      await act(async () => {
        await input.submit(inputs.replaceModel(withoutA))
      })
      expect(warn).toHaveBeenCalledTimes(2)
      expect(String(warn.mock.calls[1]?.[0])).toContain(CT_A)
    })

    it('gives no warning for views that match their definitions', () => {
      const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined)
      draw(startWorld(baseModel()).output)
      expect(warn).not.toHaveBeenCalled()
    })

    it('writes one warning for each warning of a set', () => {
      const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined)
      draw(
        startWorld(baseModel()).output,
        tableOf(
          { name: 'One', componentType: CT_C, view: () => null },
          { name: 'Two', componentType: 'ct_cccccccc-0000-4000-8000-000000000004', view: () => null },
        ),
      )
      expect(warn).toHaveBeenCalledTimes(2)
      expect(String(warn.mock.calls[0]?.[0])).toContain('One.view.json')
      expect(String(warn.mock.calls[1]?.[0])).toContain('Two.view.json')
    })

    it('draws the same view when the label of the component type changes', async () => {
      const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined)
      const { input, output } = startWorld(baseModel('One'))
      draw(output)
      const before = container.innerHTML
      const model = baseModel('One')

      await act(async () => {
        await input.submit(
          inputs.replaceModel({
            ...model,
            definitions: model.definitions.map((definition) =>
              definition.id === CT_A ? { ...definition, label: 'Header' } : definition,
            ),
          }),
        )
      })

      expect(container.innerHTML).toBe(before)
      expect(warn).not.toHaveBeenCalled()
    })
  })
  describe('warnings of more than one renderer of a port', () => {
    const missing: ViewSource = { name: 'Missing', componentType: CT_C, view: () => null }
    const other: ViewSource = {
      name: 'Other',
      componentType: 'ct_dddddddd-0000-4000-8000-000000000004',
      view: () => null,
    }

    const drawEach = (port: PortReader, renderers: readonly (readonly [string, ReturnType<typeof tableOf>])[]) => {
      act(() => {
        root.render(renderers.map(([key, views]) => <Renderer key={key} port={port} views={views} entities={[E1]} />))
      })
    }

    const spyWarn = () => vi.spyOn(console, 'warn').mockImplementation(() => undefined)

    const linesOf = (warn: ReturnType<typeof spyWarn>) =>
      warn.mock.calls.map(([line]) => /sidecar (\S+?\.view\.json)/.exec(String(line))?.[1])

    it('writes each warning one time, also at the mount of one more and after a change of the model', async () => {
      const warn = spyWarn()
      const { input, output } = startWorld(baseModel('One'))
      const views = tableOf(sourceA, missing)

      drawEach(output, [
        ['a', views],
        ['b', views],
        ['c', views],
      ])
      drawEach(output, [
        ['a', views],
        ['b', views],
        ['c', views],
        ['d', views],
      ])
      await act(async () => {
        await setTitle(input, E1, 'Two')
      })

      expect(linesOf(warn)).toEqual(['Missing.view.json'])
    })

    it('writes nothing for a new table with the same warnings, also when a new renderer is first', () => {
      const warn = spyWarn()
      const { output } = startWorld(baseModel())
      const first = tableOf(sourceA, missing)
      drawEach(output, [['b', first]])

      const late = tableOf(sourceA, missing)
      drawEach(output, [
        ['a', late],
        ['b', late],
      ])

      expect(linesOf(warn)).toEqual(['Missing.view.json'])
    })

    it('writes the warnings of a new table with a new warning one time, and not again at a later mount', () => {
      const warn = spyWarn()
      const { output } = startWorld(baseModel())
      const first = tableOf(sourceA, missing)
      drawEach(output, [
        ['b', first],
        ['c', first],
      ])

      const late = tableOf(sourceA, missing, other)
      drawEach(output, [
        ['a', late],
        ['b', late],
        ['c', late],
      ])
      drawEach(output, [
        ['a', late],
        ['b', late],
        ['c', late],
        ['d', late],
      ])

      expect(linesOf(warn)).toEqual(['Missing.view.json', 'Missing.view.json', 'Other.view.json'])
    })

    it('writes the warnings again, one time, when a corrected difference comes back', async () => {
      const warn = spyWarn()
      const model = baseModel()
      const withoutA = { ...model, definitions: model.definitions.filter(({ id }) => id !== CT_A), entities: [] }
      const { input, output } = startWorld(withoutA)
      const views = tableOf(sourceA)
      drawEach(output, [
        ['a', views],
        ['b', views],
      ])

      await act(async () => {
        await input.submit(inputs.replaceModel(model))
      })
      await act(async () => {
        await input.submit(inputs.replaceModel(withoutA))
      })

      expect(linesOf(warn)).toEqual(['A.view.json', 'A.view.json'])
    })

    it('does not repeat the warnings of a table when a renderer of a different table wrote after them', async () => {
      const warn = spyWarn()
      const { input, output } = startWorld(baseModel('One'))
      const one = tableOf(sourceA, missing)
      const two = tableOf(sourceA, other)
      drawEach(output, [
        ['a', one],
        ['b', two],
      ])
      drawEach(output, [
        ['a', one],
        ['c', one],
        ['b', two],
      ])

      // After a change of the model, the renderer `b` is the last to record its set.
      await act(async () => {
        await setTitle(input, E1, 'Two')
      })
      // A new table with the same warnings.
      drawEach(output, [
        ['a', tableOf(sourceA, missing)],
        ['c', one],
        ['b', two],
      ])

      expect(linesOf(warn)).toEqual(['Missing.view.json', 'Other.view.json'])
    })

    it('writes the warnings for each port', () => {
      const warn = spyWarn()
      const views = tableOf(sourceA, missing)

      drawEach(startWorld(baseModel()).output, [['a', views]])
      act(() => {
        root.render(<Renderer key='b' port={startWorld(baseModel()).output} views={views} />)
      })

      expect(linesOf(warn)).toEqual(['Missing.view.json', 'Missing.view.json'])
    })
  })

  describe('the inputs of a view', () => {
    const SEEN_VIEW_SOURCE = (seen: ViewTools[]): ViewSource => ({
      name: 'A',
      componentType: CT_A,
      view: ({ wishem }: ViewProps) => {
        seen.push(wishem)
        return null
      },
    })

    const render = (output: PortReader, views: ReturnType<typeof tableOf>, input?: InputPort, strict = false) => {
      const element = <Renderer port={output} views={views} input={input} />
      act(() => {
        root.render(strict ? <StrictMode>{element}</StrictMode> : element)
      })
    }

    it('gives each view the prop wishem with setField and submit', () => {
      const seen: ViewTools[] = []
      render(startWorld(baseModel()).output, tableOf(SEEN_VIEW_SOURCE(seen)))
      expect(seen.length).toBeGreaterThan(0)
      expect(typeof seen[0]?.setField).toBe('function')
      expect(typeof seen[0]?.submit).toBe('function')
      expect(typeof seen[0]?.send).toBe('function')
    })

    it('sends update/send for the component of the view, one time, and sends nothing when it draws', async () => {
      const submit = vi.fn(() => Promise.resolve({ ok: true as const, seq: 1 }))
      const sendView = ({ wishem }: ViewProps) => (
        <button
          onClick={() => {
            void wishem.send('reset-title')
          }}
        />
      )
      act(() => {
        root.render(
          <Renderer
            port={startWorld(baseModel()).output}
            views={tableOf({ ...sourceA, view: sendView })}
            input={{ submit }}
          />,
        )
      })
      expect(submit).not.toHaveBeenCalled()

      await act(async () => {
        container.querySelector('button')?.click()
        await Promise.resolve()
      })

      expect(submit).toHaveBeenCalledTimes(1)
      expect(submit).toHaveBeenCalledWith({
        type: 'update/send',
        payload: { component: cid(E1, CT_A), name: 'reset-title' },
      })
    })

    it('gives not-permitted for send with no input port, and a view that sends an event name gets invalid', async () => {
      const outcomes: unknown[] = []
      const sendView = ({ wishem }: ViewProps) => (
        <button
          onClick={() => {
            void wishem.send('reset-title').then((outcome) => outcomes.push(outcome))
            void wishem.send('start').then((outcome) => outcomes.push(outcome))
          }}
        />
      )
      act(() => {
        root.render(<Renderer port={startWorld(baseModel()).output} views={tableOf({ ...sourceA, view: sendView })} />)
      })
      await act(async () => {
        container.querySelector('button')?.click()
        await Promise.resolve()
      })
      expect(outcomes).toHaveLength(2)
      expect(outcomes).toContainEqual(expect.objectContaining({ ok: false, reason: 'invalid' }))
      expect(outcomes).toContainEqual({ ok: false, reason: 'not-permitted', problems: [] })
    })

    it('gives the same wishem after a change of a value', async () => {
      const seen: ViewTools[] = []
      const { input, output } = startWorld(baseModel())
      render(output, tableOf(SEEN_VIEW_SOURCE(seen)), input)
      const first = seen[0]
      const renders = seen.length

      await act(async () => {
        await setTitle(input, E1, 'Changed')
      })

      expect(seen.length).toBeGreaterThan(renders)
      expect(new Set(seen).size).toBe(2)
      expect(seen.at(-1)).toBe(first)
    })

    it('gives a new wishem after a change of the definition: the tools refuse a name whose field is lost', async () => {
      vi.spyOn(console, 'warn').mockImplementation(() => undefined)
      const seen: ViewTools[] = []
      let model = baseModel()
      const listeners = new Set<() => void>()
      const port = {
        read: () => ({ store: model }),
        subscribe: (listener: () => void) => {
          listeners.add(listener)
          return () => listeners.delete(listener)
        },
      } as unknown as PortReader
      const submit = vi.fn(() => Promise.resolve({ ok: true as const, seq: 1 }))
      render(port, tableOf(SEEN_VIEW_SOURCE(seen)), { submit })
      const current = model

      model = {
        ...current,
        definitions: current.definitions.map((definition) =>
          definition.id === CT_A ? { ...definition, fields: [] } : definition,
        ),
      }
      act(() => {
        listeners.forEach((listener) => {
          listener()
        })
      })
      let outcome: Awaited<ReturnType<ViewTools['setField']>> | undefined
      await act(async () => {
        outcome = await (seen.at(-1) as ViewTools).setField('title', 'x')
      })

      expect(submit).not.toHaveBeenCalled()
      expect(outcome).toMatchObject({
        ok: false,
        reason: 'invalid',
        problems: [{ message: 'No field has the prop name "title"' }],
      })
    })

    it('gives a new wishem after a change of the input port', () => {
      const seen: ViewTools[] = []
      const { input, output } = startWorld(baseModel())
      const views = tableOf(SEEN_VIEW_SOURCE(seen))
      render(output, views, input)
      const first = seen.at(-1)
      render(output, views, startWorld(baseModel()).input)
      expect(seen.at(-1)).not.toBe(first)
    })

    it('gives a new wishem after a change of the prop map, and the same wishem for an equal map', () => {
      const seen: ViewTools[] = []
      const { input, output } = startWorld(baseModel())
      const views = tableOf(SEEN_VIEW_SOURCE(seen))
      render(output, views, input)
      const first = seen.at(-1)
      render(output, views, input)
      expect(seen.at(-1)).toBe(first)
      render(output, tableOf({ ...SEEN_VIEW_SOURCE(seen), props: { heading: FLD_TITLE } }), input)
      expect(seen.at(-1)).not.toBe(first)
    })

    it('gives a different wishem to each entity', () => {
      const seen: ViewTools[] = []
      render(startWorld(baseModel()).output, tableOf(SEEN_VIEW_SOURCE(seen)))
      expect(new Set(seen).size).toBe(2)
    })

    it('sends no input when the renderer draws two times and no view calls wishem', () => {
      const seen: ViewTools[] = []
      const { hub, input, output } = startWorld(baseModel())
      const views = tableOf(SEEN_VIEW_SOURCE(seen))
      const submit = vi.fn(input.submit.bind(input))
      render(output, views, { submit })
      render(output, tableOf(SEEN_VIEW_SOURCE(seen)), { submit })
      expect(submit).not.toHaveBeenCalled()
      expect(hub.record()).toEqual([])
    })

    it('sets a field: one input with the source of the input port, and the picture shows the new title', async () => {
      const hub = createHub({ subsystems: [createStore({ model: baseModel() }), counter] })
      hub.start()
      const input = hub.attach({ id: 'page-input', kind: 'input' })
      const output = hub.attach({ id: 'screen', kind: 'output' })
      const seen: ViewProps[] = []
      const views = tableOf({
        name: 'A',
        componentType: CT_A,
        view: (props: ViewProps) => {
          seen.push(props)
          return <span className='a'>{text(props.title)}</span>
        },
      })
      render(output, views, input)
      const first = seen.find((props) => props.title === 'One') as ViewProps

      await act(async () => {
        await first.wishem.setField('title', 'Hello')
      })

      expect(hub.record()).toEqual([
        expect.objectContaining({
          source: 'page-input',
          type: 'store/set-field',
          payload: { component: cid(E1, CT_A), field: FLD_TITLE, value: 'Hello' },
        }),
      ])
      expect(wrappers()[0]?.textContent).toBe('Hello')
    })

    it('gives not-permitted and sends no input when there is no input port', async () => {
      const seen: ViewProps[] = []
      const { hub, output } = startWorld(baseModel())
      render(
        output,
        tableOf({
          name: 'A',
          componentType: CT_A,
          view: (props: ViewProps) => {
            seen.push(props)
            return null
          },
        }),
      )
      const outcome = await seen[0].wishem.setField('title', 'Hello')
      expect(outcome).toEqual({ ok: false, reason: 'not-permitted', problems: [] })
      expect(hub.record()).toEqual([])
    })

    it('sends the input to the old port when a view calls wishem after the renderer is removed', async () => {
      const error = vi.spyOn(console, 'error').mockImplementation(() => undefined)
      const seen: ViewTools[] = []
      const { hub, input, output } = startWorld(baseModel())
      render(output, tableOf(SEEN_VIEW_SOURCE(seen)), input)
      const kept = seen[0]
      act(() => {
        root.render(null)
      })

      const outcome = await kept.setField('title', 'After')

      expect(outcome.ok).toBe(true)
      expect(hub.record()).toHaveLength(1)
      expect(error).not.toHaveBeenCalled()
    })

    it('keeps the port of its time for a call that waits, and uses the new port for the next call', async () => {
      const seen: ViewTools[] = []
      const resolvers: ((result: { ok: true; seq: number }) => void)[] = []
      const first: InputPort = {
        submit: () =>
          new Promise((resolve) => {
            resolvers.push(resolve)
          }),
      }
      const second = vi.fn(() => Promise.resolve({ ok: true as const, seq: 2 }))
      const { output } = startWorld(baseModel())
      const views = tableOf(SEEN_VIEW_SOURCE(seen))
      render(output, views, first)
      const waiting = seen[0].setField('title', 'a')
      render(output, views, { submit: second })

      resolvers[0]?.({ ok: true, seq: 1 })
      expect(await waiting).toEqual({ ok: true, seq: 1 })
      expect(second).not.toHaveBeenCalled()
      expect(await (seen.at(-1) as ViewTools).setField('title', 'b')).toEqual({ ok: true, seq: 2 })
      expect(second).toHaveBeenCalledTimes(1)
    })

    it('sends one input for one call under StrictMode', async () => {
      const seen: ViewTools[] = []
      const { hub, input, output } = startWorld(baseModel())
      render(output, tableOf(SEEN_VIEW_SOURCE(seen)), input, true)

      await act(async () => {
        await (seen.at(-1) as ViewTools).setField('title', 'Once')
      })

      expect(hub.record()).toHaveLength(1)
    })

    it('gives the view no prop for a reserved name of the map, and warns', () => {
      const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined)
      const seen: ViewProps[] = []
      render(
        startWorld(baseModel()).output,
        tableOf({
          name: 'A',
          componentType: CT_A,
          props: { wishem: FLD_TITLE, key: FLD_TITLE, title: FLD_TITLE },
          view: (props: ViewProps) => {
            seen.push(props)
            return null
          },
        }),
      )
      expect(typeof seen[0]?.wishem.setField).toBe('function')
      expect(Object.keys(seen[0] ?? {})).toEqual(['title', 'wishem'])
      expect(warn.mock.calls.map((call) => String(call[0]))).toEqual([
        'wishem: the sidecar A.view.json: the prop map has the reserved name "key". The view does not get that prop.',
        'wishem: the sidecar A.view.json: the prop map has the reserved name "wishem". The view does not get that prop.',
      ])
    })

    it('keeps the tools in setField after the label of the field changes to ???', async () => {
      const { hub, input, output } = startWorld(baseModel('One'))
      const seen: ViewProps[] = []
      render(
        output,
        tableOf({
          ...sourceA,
          view: (props: ViewProps) => {
            seen.push(props)
            return null
          },
        }),
        input,
      )
      const model = baseModel('One')
      await act(async () => {
        await input.submit(
          inputs.replaceModel({
            ...model,
            definitions: [
              { id: CT_A, label: 'A', fields: [{ id: FLD_TITLE, label: '???', type: 'string' }] },
              model.definitions[1],
            ],
          }),
        )
      })

      await act(async () => {
        await seen.at(-1)?.wishem.setField('title', 'Changed')
      })

      const entity = (hub.read().store as Model).entities.find(({ id }) => id === E2)
      expect(entity?.components.find((component) => component.type === CT_A)?.fields[FLD_TITLE]).toBe('Changed')
    })
  })

  describe('the order and the enabled flags', () => {
    const CT_LIST = 'ct_dddddddd-0000-4000-8000-000000000004'
    const FLD_FIRST = 'fld_dddddddd-0000-4000-8000-000000000015'
    const C1 = 'c_00000000-0000-4000-8000-0000000000e1'
    const C2 = 'c_00000000-0000-4000-8000-0000000000e2'
    const C3 = 'c_00000000-0000-4000-8000-0000000000e3'
    const part = (id: string, type: string, fields: Component['fields'], enabled = true): Component => ({
      id,
      type,
      enabled,
      fields,
    })
    const definitions = [
      { id: CT_A, label: 'A', fields: [{ id: FLD_TITLE, label: 'title', type: 'string' as const }] },
      { id: CT_B, label: 'B', fields: [{ id: FLD_OTHER, label: 'other', type: 'string' as const }] },
      { id: CT_LIST, label: 'List', fields: [{ id: FLD_FIRST, label: 'first', type: 'reference' as const }] },
    ]
    const twoColors = (enabled = true): Model => ({
      assets: [],
      definitions,
      entities: [
        {
          id: E1,
          enabled,
          components: [part(C1, CT_A, { [FLD_TITLE]: 'one' }), part(C2, CT_A, { [FLD_TITLE]: 'two' })],
        },
      ],
    })
    const viewB = ({ other }: ViewProps) => <span>{`other:${text(other)}`}</span>
    const sourceB: ViewSource = { name: 'B', componentType: CT_B, view: viewB }
    const listSource: ViewSource = {
      name: 'List',
      componentType: CT_LIST,
      view: ({ first }: ViewProps) => <section className='list'>{first as ReactNode}</section>,
    }
    const marks = () => wrappers().map((wrapper) => wrapper.dataset.wishemComponent)
    const texts = () => wrappers().map((wrapper) => wrapper.textContent)

    it('draws the components of an entity in their order, not in the order of the definitions', () => {
      const model: Model = {
        assets: [],
        definitions,
        entities: [
          {
            id: E1,
            enabled: true,
            components: [part(C1, CT_B, { [FLD_OTHER]: 'b' }), part(C2, CT_A, { [FLD_TITLE]: 'a' })],
          },
        ],
      }
      draw(startWorld(model).output, tableOf(sourceA, sourceB))
      expect(texts()).toEqual(['other:b', 'title:a'])
      expect(marks()).toEqual([C1, C2])
    })

    it('draws two pictures for two components of one type, each with its own mark', () => {
      draw(startWorld(twoColors()).output)
      expect(texts()).toEqual(['title:one', 'title:two'])
      expect(marks()).toEqual([C1, C2])
      expect(wrappers().map((wrapper) => wrapper.dataset.wishemEntity)).toEqual([E1, E1])
    })

    it('gives two components of one type different values through one prop map', () => {
      const seen: unknown[] = []
      draw(
        startWorld(twoColors()).output,
        tableOf({
          ...sourceA,
          view: ({ title }: ViewProps) => {
            seen.push(title)
            return null
          },
        }),
      )
      expect(seen).toEqual(['one', 'two'])
    })

    it('draws a component that is disabled and enabled again in its order', async () => {
      const { input, output } = startWorld(twoColors())
      draw(output)
      await act(async () => {
        await input.submit(inputs.setComponentEnabled({ component: C1, enabled: false }))
      })
      expect(marks()).toEqual([C2])
      await act(async () => {
        await input.submit(inputs.setComponentEnabled({ component: C1, enabled: true }))
      })
      expect(marks()).toEqual([C1, C2])
      expect(texts()).toEqual(['title:one', 'title:two'])
    })

    it('draws nothing for a disabled entity, and logs no error', () => {
      const error = vi.spyOn(console, 'error').mockImplementation(() => undefined)
      draw(startWorld(twoColors(false)).output)
      expect(wrappers()).toEqual([])
      expect(error).not.toHaveBeenCalled()
    })

    it('draws the picture of the entity again when an input enables it', async () => {
      const { input, output } = startWorld(twoColors(false))
      draw(output)
      await act(async () => {
        await input.submit(inputs.setEntityEnabled({ entity: E1, enabled: true }))
      })
      expect(marks()).toEqual([C1, C2])
    })

    describe('a held entity', () => {
      const task = (enabled: boolean, components?: Component[]): Entity => ({
        id: E1,
        enabled,
        components: components ?? [part(C1, CT_A, { [FLD_TITLE]: 'task' })],
      })
      const holder = (enabled: boolean): Entity => ({
        id: E2,
        enabled,
        components: [part(C3, CT_LIST, { [FLD_FIRST]: E1 })],
      })
      const topLevel = () => Array.from(container.children).map((child) => child.getAttribute('data-wishem-entity'))
      const views = () => tableOf(sourceA, listSource)

      it('draws a disabled held entity nowhere', () => {
        draw(startWorld({ assets: [], definitions, entities: [task(false), holder(true)] }).output, views())
        expect(topLevel()).toEqual([E2])
        expect(container.querySelector('.list')?.innerHTML).toBe('')
      })

      it('draws a held entity of a disabled holder nowhere', () => {
        draw(startWorld({ assets: [], definitions, entities: [task(true), holder(false)] }).output, views())
        expect(wrappers()).toEqual([])
      })

      it('draws the pictures of a held entity in the order of its components', () => {
        const components = [part(C1, CT_B, { [FLD_OTHER]: 'b' }), part(C2, CT_A, { [FLD_TITLE]: 'a' })]
        draw(
          startWorld({ assets: [], definitions, entities: [task(true, components), holder(true)] }).output,
          tableOf(sourceA, sourceB, listSource),
        )
        const inner = Array.from(container.querySelectorAll('.list [data-wishem-component]'))
        expect(inner.map((node) => node.getAttribute('data-wishem-component'))).toEqual([C1, C2])
      })

      it('holds the entity of a disabled holder, so that it does not move to the top level', async () => {
        const { input, output } = startWorld({ assets: [], definitions, entities: [task(true), holder(true)] })
        draw(output, views())
        await act(async () => {
          await input.submit(inputs.setEntityEnabled({ entity: E2, enabled: false }))
        })
        expect(wrappers()).toEqual([])
      })
    })

    describe('the tools of each component', () => {
      const render = (output: PortReader, input: InputPort, view: (props: ViewProps) => unknown) => {
        act(() => {
          root.render(<Renderer port={output} views={tableOf({ ...sourceA, view })} input={input} />)
        })
      }

      it('gives two components of one type different wishem objects', () => {
        const seen: ViewTools[] = []
        const { input, output } = startWorld(twoColors())
        render(output, input, ({ wishem }: ViewProps) => {
          seen.push(wishem)
          return null
        })
        expect(seen).toHaveLength(2)
        expect(seen[0]).not.toBe(seen[1])
      })

      it('keeps the object of each component after a change of a value', async () => {
        const seen = new Map<string, ViewTools[]>()
        const { input, output } = startWorld(twoColors())
        render(output, input, ({ title, wishem }: ViewProps) => {
          const key = text(title).replace(/^changed-/, '')
          seen.set(key, [...(seen.get(key) ?? []), wishem])
          return <span>{text(title)}</span>
        })
        const before = [seen.get('one')?.at(-1), seen.get('two')?.at(-1)]
        await act(async () => {
          const result = await input.submit(inputs.setField({ component: C2, field: FLD_TITLE, value: 'changed-two' }))
          expect(result.ok).toBe(true)
        })
        expect(seen.get('two')?.at(-1)).toBe(before[1])
        expect(seen.get('one')?.at(-1)).toBe(before[0])
        expect(before[0]).not.toBe(before[1])
      })

      it('sets the field of the second of two components of one type, by the field of the map and its ID', async () => {
        const { hub, input, output } = startWorld(twoColors())
        const seen: ViewProps[] = []
        render(output, input, (props: ViewProps) => {
          seen.push(props)
          return <span>{text(props.title)}</span>
        })
        const second = seen.find((props) => props.title === 'two') as ViewProps
        await act(async () => {
          await second.wishem.setField('title', 'second')
        })
        expect(hub.record()).toEqual([
          expect.objectContaining({
            type: 'store/set-field',
            payload: { component: C2, field: FLD_TITLE, value: 'second' },
          }),
        ])
        expect(texts()).toEqual(['one', 'second'])
      })
    })
  })

  describe('nested views', () => {
    const CT_LIST = 'ct_dddddddd-0000-4000-8000-000000000004'
    const FLD_FIRST = 'fld_dddddddd-0000-4000-8000-000000000015'
    const E3 = 'e_aaaaaaaa-0000-4000-8000-000000000023'
    const E4 = 'e_aaaaaaaa-0000-4000-8000-000000000024'

    const listView = ({ first }: ViewProps) => <section className='list'>{first as ReactNode}</section>
    const listSource: ViewSource = { name: 'List', componentType: CT_LIST, view: listView }

    const nested = (entities: Model['entities']): Model => ({
      assets: [],
      definitions: [
        { id: CT_A, label: 'A', fields: [{ id: FLD_TITLE, label: 'title', type: 'string' }] },
        { id: CT_LIST, label: 'List', fields: [{ id: FLD_FIRST, label: 'first', type: 'reference' }] },
      ],
      entities,
    })
    const task = (id: string, title: string): Entity => ({
      id,
      enabled: true,
      components: [comp(id, CT_A, { [FLD_TITLE]: title })],
    })
    const list = (id: string, first?: string): Entity => ({
      id,
      enabled: true,
      components: [comp(id, CT_LIST, first === undefined ? {} : { [FLD_FIRST]: first })],
    })
    const topLevel = () => Array.from(container.children).map((child) => child.getAttribute('data-wishem-entity'))
    const entityTexts = (parent: ParentNode) =>
      Array.from(parent.querySelectorAll('[data-wishem-entity]')).map(
        (wrapper) => `${wrapper.getAttribute('data-wishem-entity') ?? ''}:${wrapper.textContent}`,
      )

    describe('with a list of top-level entities', () => {
      it('draws only the entities of the list', () => {
        draw(startWorld(nested([task(E1, 'a'), task(E2, 'b')])).output, tableOf(sourceA), [E2])
        expect(entityTexts(container)).toEqual([`${E2}:title:b`])
      })

      it('draws the entities of the list in the order of the entities', () => {
        draw(startWorld(nested([task(E1, 'a'), task(E2, 'b'), task(E3, 'c')])).output, tableOf(sourceA), [E3, E1])
        expect(topLevel()).toEqual([E1, E3])
      })

      it('draws a held entity in the picture of its holder in the list', () => {
        const model = nested([task(E1, 'Task'), list(E2, E1), task(E3, 'Other')])
        draw(startWorld(model).output, tableOf(sourceA, listSource), [E2])
        expect(topLevel()).toEqual([E2])
        const held = container.querySelector(`[data-wishem-entity="${E2}"] [data-wishem-entity="${E1}"]`)
        expect(held?.textContent).toBe('title:Task')
      })

      it('draws nothing for a list of a held entity', () => {
        draw(startWorld(nested([task(E1, 'Task'), list(E2, E1)])).output, tableOf(sourceA, listSource), [E1])
        expect(container.innerHTML).toBe('')
      })

      it('draws a placed entity of the list in its box', () => {
        const model = nested([
          {
            id: E1,
            enabled: true,
            components: [
              comp(E1, POSITION_TYPE_ID, { [POSITION_X_FIELD_ID]: 30, [POSITION_Y_FIELD_ID]: 40 }),
              comp(E1, CT_A, { [FLD_TITLE]: 'placed' }),
            ],
          },
          task(E2, 'other'),
        ])
        const position = {
          id: POSITION_TYPE_ID,
          label: 'Position',
          fields: [
            { id: POSITION_X_FIELD_ID, label: 'x', type: 'number' as const },
            { id: POSITION_Y_FIELD_ID, label: 'y', type: 'number' as const },
          ],
        }
        draw(startWorld({ ...model, definitions: [position, ...model.definitions] }).output, tableOf(sourceA), [E1])
        expect(container.children).toHaveLength(1)
        const box = container.firstElementChild as HTMLElement
        expect(box.getAttribute('data-wishem-position')).toBe(E1)
        expect(box.style.position).toBe('absolute')
        expect(box.style.left).toBe('30px')
        expect(box.style.top).toBe('40px')
        expect(box.textContent).toBe('title:placed')
      })
    })

    it('draws a held entity in the picture of its holder, and not at the top level', () => {
      draw(startWorld(nested([task(E1, 'Task'), list(E2, E1)])).output, tableOf(sourceA, listSource))
      expect(topLevel()).toEqual([E2])
      const held = container.querySelector(`[data-wishem-entity="${E2}"] [data-wishem-entity="${E1}"]`)
      expect(held?.getAttribute('data-wishem-component-type')).toBe(CT_A)
      expect(held?.textContent).toBe('title:Task')
    })

    it('draws a held entity at the top level again when the table of views loses the view of its holder', () => {
      const { output } = startWorld(nested([task(E1, 'Task'), list(E2, E1)]))
      draw(output, tableOf(sourceA, listSource))
      expect(topLevel()).toEqual([E2])
      draw(output, tableOf(sourceA))
      expect(topLevel()).toEqual([E1])
    })

    it('holds an entity when the table of views gains the view of its holder', () => {
      const { output } = startWorld(nested([task(E1, 'Task'), list(E2, E1)]))
      draw(output, tableOf(sourceA))
      expect(topLevel()).toEqual([E1])
      draw(output, tableOf(sourceA, listSource))
      expect(topLevel()).toEqual([E2])
    })

    it('draws a held entity in the place of each of two holders', () => {
      draw(startWorld(nested([task(E1, 'Task'), list(E2, E1), list(E3, E1)])).output, tableOf(sourceA, listSource))
      expect(topLevel()).toEqual([E2, E3])
      expect(entityTexts(container.children[0])).toEqual([`${E1}:title:Task`])
      expect(entityTexts(container.children[1])).toEqual([`${E1}:title:Task`])
    })

    it('draws a held entity at the top level when its holder has no view', () => {
      draw(startWorld(nested([task(E1, 'Task'), list(E2, E1)])).output, tableOf(sourceA))
      expect(topLevel()).toEqual([E1])
    })

    it('draws one picture for each component of the held entity that has a view, in the order of its components', () => {
      const model: Model = {
        assets: [],
        definitions: [
          { id: CT_A, label: 'A', fields: [{ id: FLD_TITLE, label: 'title', type: 'string' }] },
          { id: CT_B, label: 'B', fields: [{ id: FLD_OTHER, label: 'other', type: 'string' }] },
          { id: CT_LIST, label: 'List', fields: [{ id: FLD_FIRST, label: 'first', type: 'reference' }] },
        ],
        entities: [
          {
            id: E1,
            enabled: true,
            components: [comp(E1, CT_B, { [FLD_OTHER]: 'b' }), comp(E1, CT_A, { [FLD_TITLE]: 'a' })],
          },
          list(E2, E1),
        ],
      }
      const viewB = ({ other }: ViewProps) => <span>{`other:${text(other)}`}</span>
      draw(startWorld(model).output, tableOf(sourceA, { name: 'B', componentType: CT_B, view: viewB }, listSource))
      expect(entityTexts(container.children[0])).toEqual([`${E1}:other:b`, `${E1}:title:a`])
    })

    it('gives the prop of a reference field no value when the component omits the field', () => {
      const seen: unknown[] = []
      draw(
        startWorld(nested([list(E2)])).output,
        tableOf({
          ...listSource,
          view: (props: ViewProps) => {
            seen.push(props.first)
            return null
          },
        }),
      )
      expect(seen).toEqual([undefined])
    })

    it('gives a picture that draws nothing for a held entity with no view', () => {
      const model = nested([{ id: E1, enabled: true, components: [] }, list(E2, E1)])
      draw(startWorld(model).output, tableOf(listSource))
      expect(container.querySelector('.list')?.innerHTML).toBe('')
      expect(topLevel()).toEqual([E2])
    })

    it('moves the held entity when an input changes the reference of the holder', async () => {
      const { input, output } = startWorld(nested([task(E1, 'Task'), task(E3, 'Other'), list(E2, E1)]))
      draw(output, tableOf(sourceA, listSource))
      expect(topLevel()).toEqual([E3, E2])

      await act(async () => {
        const result = await input.submit(inputs.setField({ component: cid(E2, CT_LIST), field: FLD_FIRST, value: E3 }))
        expect(result.ok).toBe(true)
      })

      expect(topLevel()).toEqual([E1, E2])
      expect(entityTexts(container.children[1])).toEqual([`${E3}:title:Other`])
    })

    it('draws the held entity at the top level when an input removes the holder', async () => {
      const { input, output } = startWorld(nested([task(E1, 'Task'), list(E2, E1)]))
      draw(output, tableOf(sourceA, listSource))
      expect(topLevel()).toEqual([E2])

      await act(async () => {
        expect((await input.submit(inputs.removeEntity(E2))).ok).toBe(true)
      })

      expect(topLevel()).toEqual([E1])
    })

    it('sends the input of a held view for the held entity, not the holder', async () => {
      const submit = vi.fn(() => Promise.resolve({ ok: true as const, seq: 1 }))
      const taskView = ({ wishem }: ViewProps) => (
        <button
          onClick={() => {
            void wishem.setField('title', 'Renamed')
          }}
        />
      )
      act(() => {
        root.render(
          <Renderer
            port={startWorld(nested([task(E1, 'Task'), list(E2, E1)])).output}
            views={tableOf({ ...sourceA, view: taskView }, listSource)}
            input={{ submit }}
          />,
        )
      })

      await act(async () => {
        container.querySelector('button')?.click()
        await Promise.resolve()
      })

      expect(submit).toHaveBeenCalledWith(
        inputs.setField({ component: cid(E1, CT_A), field: FLD_TITLE, value: 'Renamed' }),
      )
    })

    it('calls no view again after an input that leaves the part store the same object, also a held view', async () => {
      const { input, output } = startWorld(nested([task(E1, 'Task'), list(E2, E1)]))
      const calls = vi.fn()
      draw(
        output,
        tableOf(
          {
            ...sourceA,
            view: (props) => {
              calls()
              return viewA(props)
            },
          },
          listSource,
        ),
      )
      const before = calls.mock.calls.length
      expect(before).toBeGreaterThan(0)
      const store = output.read().store

      await act(async () => {
        await input.submit({ type: 'counter/add' })
      })

      expect(output.read().store).toBe(store)
      expect(calls.mock.calls.length).toBe(before)
    })

    describe('a reference-list field', () => {
      const CT_DECK = 'ct_eeeeeeee-0000-4000-8000-000000000005'
      const FLD_CARDS = 'fld_eeeeeeee-0000-4000-8000-000000000016'
      const deckView = ({ cards }: ViewProps) => <ol className='deck'>{cards as ReactNode}</ol>
      const deckSource: ViewSource = { name: 'Deck', componentType: CT_DECK, view: deckView }
      const deckModel = (
        cards: string[] | undefined,
        others: Entity[] = [task(E1, 'goat'), task(E3, 'owl')],
      ): Model => ({
        assets: [],
        definitions: [
          { id: CT_A, label: 'A', fields: [{ id: FLD_TITLE, label: 'title', type: 'string' }] },
          { id: CT_DECK, label: 'Deck', fields: [{ id: FLD_CARDS, label: 'cards', type: 'reference-list' }] },
        ],
        entities: [
          ...others,
          { id: E2, enabled: true, components: [comp(E2, CT_DECK, cards === undefined ? {} : { [FLD_CARDS]: cards })] },
        ],
      })
      const tableDeck = () => tableOf(sourceA, deckSource)

      it('gives a list of pictures in order, each in an element of its entity inside the deck', () => {
        const error = vi.spyOn(console, 'error').mockImplementation(() => undefined)
        draw(startWorld(deckModel([E1, E3])).output, tableDeck())
        expect(error).not.toHaveBeenCalled()
        expect(topLevel()).toEqual([E2])
        expect(entityTexts(container.children[0])).toEqual([`${E1}:title:goat`, `${E3}:title:owl`])
        const inner = Array.from(
          container.querySelectorAll(`[data-wishem-entity="${E2}"] > .deck > [data-wishem-entity]`),
        )
        expect(inner.map((node) => node.getAttribute('data-wishem-entity'))).toEqual([E1, E3])
      })

      it('gives the new order after set-field with a new order', async () => {
        const { input, output } = startWorld(deckModel([E1, E3]))
        draw(output, tableDeck())
        await act(async () => {
          const result = await input.submit(
            inputs.setField({ component: cid(E2, CT_DECK), field: FLD_CARDS, value: [E3, E1] }),
          )
          expect(result.ok).toBe(true)
        })
        const inner = Array.from(container.querySelectorAll(`.deck > [data-wishem-entity]`))
        expect(inner.map((node) => node.getAttribute('data-wishem-entity'))).toEqual([E3, E1])
      })

      it('gives the array of a field of another type as it is', () => {
        const base = deckModel([E1, E3])
        const typed: Model = {
          ...base,
          definitions: base.definitions.map((definition) =>
            definition.id === CT_DECK ?
              { ...definition, fields: [{ id: FLD_CARDS, label: 'cards', type: 'string' as const }] }
            : definition,
          ),
        }
        const port = { read: () => ({ store: typed }), subscribe: () => () => undefined } as unknown as PortReader
        const seen: unknown[] = []
        draw(
          port,
          tableOf(sourceA, {
            ...deckSource,
            view: (props: ViewProps) => {
              seen.push(props.cards)
              return null
            },
          }),
        )
        expect(seen).toEqual([[E1, E3]])
      })

      it('gives an empty list for an empty value', () => {
        const seen: unknown[] = []
        draw(
          startWorld(deckModel([])).output,
          tableOf(sourceA, {
            ...deckSource,
            view: (props: ViewProps) => {
              seen.push(props.cards)
              return null
            },
          }),
        )
        expect(seen).toEqual([[]])
        expect(topLevel()).toEqual([E1, E3, E2])
      })

      it('gives no value for an omitted field', () => {
        const seen: unknown[] = []
        draw(
          startWorld(deckModel(undefined)).output,
          tableOf(sourceA, {
            ...deckSource,
            view: (props: ViewProps) => {
              seen.push(props.cards)
              return null
            },
          }),
        )
        expect(seen).toEqual([undefined])
      })

      it('draws nothing for an item that names the holder, and warns one time', () => {
        const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined)
        const seen: unknown[] = []
        draw(
          startWorld(deckModel([E1, E2])).output,
          tableOf(sourceA, {
            ...deckSource,
            view: (props: ViewProps) => {
              seen.push(props.cards)
              return deckView(props)
            },
          }),
        )
        const cards = seen[0] as unknown[]
        expect(cards).toHaveLength(2)
        expect(cards[1]).toBeNull()
        expect(container.querySelectorAll('.deck > [data-wishem-entity]')).toHaveLength(1)
        expect(warn).toHaveBeenCalledTimes(1)
        const line = String(warn.mock.calls[0]?.[0])
        expect(line).toContain(E2)
        expect(line).toContain(FLD_CARDS)
      })

      it('draws goat at the top level after remove-reference', async () => {
        const { input, output } = startWorld(deckModel([E1, E3]))
        draw(output, tableDeck())
        expect(topLevel()).toEqual([E2])
        await act(async () => {
          const result = await input.submit(
            inputs.removeReference({ component: cid(E2, CT_DECK), field: FLD_CARDS, reference: E1 }),
          )
          expect(result.ok).toBe(true)
        })
        expect(topLevel()).toEqual([E1, E2])
        expect(
          Array.from(container.querySelectorAll('.deck > [data-wishem-entity]')).map((n) =>
            n.getAttribute('data-wishem-entity'),
          ),
        ).toEqual([E3])
      })
    })

    describe('a cycle', () => {
      it('draws each entity one time on its path, and warns one time', () => {
        const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined)
        draw(startWorld(nested([list(E1, E2), list(E2, E3), list(E3, E2)])).output, tableOf(listSource))

        expect(topLevel()).toEqual([E1])
        expect(entityTexts(container)).toEqual([E1, E2, E3].map((id) => `${id}:`))
        expect(warn).toHaveBeenCalledTimes(1)
        const text = String(warn.mock.calls[0]?.[0])
        expect(text).toContain(E3)
        expect(text).toContain(E2)
        expect(text).toContain(FLD_FIRST)
      })

      it('draws nothing for the reference of an entity that holds itself, and warns', () => {
        const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined)
        draw(startWorld(nested([list(E1, E1)])).output, tableOf(listSource))
        expect(entityTexts(container)).toEqual([`${E1}:`])
        expect(warn).toHaveBeenCalledTimes(1)
      })

      it('gives the view of an entity that names itself the prop null', () => {
        vi.spyOn(console, 'warn').mockImplementation(() => undefined)
        const seen: unknown[] = []
        draw(
          startWorld(nested([list(E1, E1)])).output,
          tableOf({
            ...listSource,
            view: (props: ViewProps) => {
              seen.push(props.first)
              return null
            },
          }),
        )
        expect(seen).toEqual([null])
      })

      it('draws neither entity of a cycle with no root, and warns one time', () => {
        const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined)
        draw(startWorld(nested([list(E1, E2), list(E2, E1)])).output, tableOf(listSource))
        expect(container.innerHTML).toBe('')
        expect(warn).toHaveBeenCalledTimes(1)
      })

      it('gives no new warning for a second input with the same cycle, and none after the cycle is corrected', async () => {
        const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined)
        const { input, output } = startWorld(nested([list(E1, E2), list(E2, E3), list(E3, E2), task(E4, 'x')]))
        draw(output, tableOf(sourceA, listSource))
        expect(warn).toHaveBeenCalledTimes(1)

        await act(async () => {
          await setTitle(input, E4, 'y')
        })
        expect(warn).toHaveBeenCalledTimes(1)

        await act(async () => {
          await input.submit(inputs.setField({ component: cid(E3, CT_LIST), field: FLD_FIRST, value: E4 }))
        })
        expect(warn).toHaveBeenCalledTimes(1)
        expect(entityTexts(container)).toContain(`${E4}:title:y`)
      })
    })
  })

  describe('an asset', () => {
    const ASSET = 'a_5f0e1d2c-3b4a-4c5d-9e8f-7a6b5c4d3e2f'
    const HASH = 'sha256-e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855'
    const FLD_IMAGE = 'fld_ffffffff-0000-4000-8000-000000000041'
    const FLD_BYTES = 'fld_ffffffff-0000-4000-8000-000000000042'
    const CT_MEDIA = 'ct_ffffffff-0000-4000-8000-000000000043'
    const assetComponent = comp(ASSET, CT_A, { [FLD_TITLE]: 'Asset' })
    const withAsset = (): Model => ({
      ...baseModel(),
      assets: [{ id: ASSET, enabled: true, components: [assetComponent] }],
    })

    it('draws one picture of the view for the entity and none for the asset', () => {
      draw(startWorld({ ...withAsset(), entities: [baseModel().entities[0]] }).output)
      expect(wrappers().map((wrapper) => wrapper.dataset.wishemComponent)).toEqual([cid(E1, CT_A)])
      expect(container.textContent).not.toContain('Asset')
    })

    it('keeps the pictures of the entities and reports no error when an input adds an asset', async () => {
      const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined)
      const error = vi.spyOn(console, 'error').mockImplementation(() => undefined)
      const { input, output } = startWorld(baseModel())
      draw(output)
      const before = container.innerHTML
      await act(async () => {
        const result = await input.submit(
          inputs.addAsset({
            id: ASSET,
            components: [{ id: assetComponent.id, type: CT_A, fields: { [FLD_TITLE]: 'Asset' } }],
          }),
        )
        expect(result.ok).toBe(true)
      })
      expect(container.innerHTML).toBe(before)
      expect(warn).not.toHaveBeenCalled()
      expect(error).not.toHaveBeenCalled()
    })

    const mediaModel = (fields: Component['fields']): Model => ({
      assets: [{ id: ASSET, enabled: true, components: [] }],
      definitions: [
        {
          id: CT_MEDIA,
          label: 'Media',
          fields: [
            { id: FLD_IMAGE, label: 'image', type: 'asset' },
            { id: FLD_BYTES, label: 'bytes', type: 'bytes', accept: ['image/*'] },
          ],
        },
      ],
      entities: [{ id: E1, enabled: true, components: [comp(E1, CT_MEDIA, fields)] }],
    })
    const mediaView = (received: ViewProps[]): ViewSource => ({
      name: 'Media',
      componentType: CT_MEDIA,
      props: { image: FLD_IMAGE, bytes: FLD_BYTES },
      view: (props) => {
        received.push(props)
        return null
      },
    })

    it('gives a view the ID of the asset and the hash as strings', () => {
      const received: ViewProps[] = []
      draw(startWorld(mediaModel({ [FLD_IMAGE]: ASSET, [FLD_BYTES]: HASH })).output, tableOf(mediaView(received)))
      expect(received.at(-1)).toMatchObject({ image: ASSET, bytes: HASH })
    })

    it('gives a view no value for a field with no value', () => {
      const received: ViewProps[] = []
      draw(startWorld(mediaModel({})).output, tableOf(mediaView(received)))
      expect(received.at(-1)?.image).toBeUndefined()
      expect(received.at(-1)?.bytes).toBeUndefined()
    })

    it('does not draw the asset that an asset field names', () => {
      const received: ViewProps[] = []
      draw(startWorld(mediaModel({ [FLD_IMAGE]: ASSET })).output, tableOf(mediaView(received), sourceA))
      expect(container.querySelectorAll('[data-wishem-entity]')).toHaveLength(1)
      expect(container.querySelector(`[data-wishem-entity="${ASSET}"]`)).toBeNull()
    })
  })

  describe('a component field', () => {
    const FLD_TARGET = 'fld_ffffffff-0000-4000-8000-000000000051'
    const CT_LINK = 'ct_ffffffff-0000-4000-8000-000000000052'
    const TARGET = 'c_9d8c7b6a-5f4e-4d3c-8b2a-1f0e9d8c7b6a'
    const linkModel = (fields: Component['fields']): Model => ({
      assets: [],
      definitions: [{ id: CT_LINK, label: 'Link', fields: [{ id: FLD_TARGET, label: 'target', type: 'component' }] }],
      entities: [{ id: E1, enabled: true, components: [comp(E1, CT_LINK, fields)] }],
    })
    const linkView = (received: ViewProps[]): ViewSource => ({
      name: 'Link',
      componentType: CT_LINK,
      props: { target: FLD_TARGET },
      view: (props) => {
        received.push(props)
        return null
      },
    })

    it('gives a view the ID of the component as a string', () => {
      const received: ViewProps[] = []
      draw(startWorld(linkModel({ [FLD_TARGET]: TARGET })).output, tableOf(linkView(received)))
      expect(received.at(-1)?.target).toBe(TARGET)
    })

    it('gives a view no value for a field with no value', () => {
      const received: ViewProps[] = []
      draw(startWorld(linkModel({})).output, tableOf(linkView(received)))
      expect(received.at(-1)?.target).toBeUndefined()
    })
  })

  describe('the calls of a view', () => {
    const countingTable = (calls: { a: number; b: number }) =>
      tableOf(
        { ...sourceA, view: (props) => (calls.a++, viewA(props)) },
        { name: 'B', componentType: CT_B, view: () => (calls.b++, null) },
      )

    it('calls a view again only when its props change', async () => {
      const calls = { a: 0, b: 0 }
      const { input, output } = startWorld(baseModel())
      draw(output, countingTable(calls))
      const before = { ...calls }
      await act(async () => {
        await setTitle(input, E1, 'Changed')
      })
      expect(calls.a).toBe(before.a + 1)
      expect(calls.b).toBe(before.b)
    })

    it('calls no view for an input that changes neither the store nor the tasks', async () => {
      const calls = { a: 0, b: 0 }
      const { input, output } = startWorld(baseModel())
      draw(output, countingTable(calls))
      const before = { ...calls }
      await act(async () => {
        await input.submit({ type: 'counter/add' })
      })
      expect(calls).toEqual(before)
    })

    it('calls only the views that changed after a rewind', async () => {
      const calls = { a: 0, b: 0 }
      const { input, output } = startWorld(baseModel())
      draw(output, countingTable(calls))
      await act(async () => {
        await setTitle(input, E1, 'Changed')
      })
      const before = { ...calls }
      await act(async () => {
        expect((await input.submit(hubInputs.rewind(0))).ok).toBe(true)
      })
      expect(calls.a).toBe(before.a + 1)
      expect(calls.b).toBe(before.b)
    })
  })
})
