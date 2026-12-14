import { storeInputs, type ComponentTypeDefinition, type Model } from '@thrashplay/wishem-core'
import {
  collectViews,
  guardViews,
  Renderer,
  type InputPort,
  type PortReader,
  type ViewProps,
  type ViewTable,
} from '@thrashplay/wishem-renderer-react'
import { act, useEffect, useLayoutEffect, type ComponentType } from 'react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { comp } from '../test/components.js'
import { useRender } from '../test/render.js'
import { paidViews } from './paid-views.js'

/**
 * jsdom gives no trusted event: the test says which clicks are trusted. The disposed listeners are counted.
 */
const clicks = vi.hoisted(() => ({ trusted: true, disposed: 0 }))

vi.mock('./view-click.js', async (original) => {
  const real = await original<typeof import('./view-click.js')>()
  return {
    viewClick: (element: HTMLElement) => {
      const click = real.viewClick(element, () => clicks.trusted)
      return {
        isActive: click.isActive,
        dispose: () => {
          clicks.disposed += 1
          click.dispose()
        },
      }
    },
  }
})

const PLAIN = 'ct_plain'
const PAID = 'ct_paid'
const definitions: ComponentTypeDefinition[] = [
  { id: PLAIN, label: 'Plain', fields: [] },
  { id: PAID, label: 'Paid', fields: [] },
]
const sidecar = (componentType: string, secrets?: string[]) =>
  JSON.stringify({ componentType, props: {}, ...(secrets === undefined ? {} : { secrets }) })
const code = {
  'scripts/Plain.script.json': sidecar(PLAIN),
  'scripts/Plain.ts': 'export default {}\n',
  'scripts/Paid.script.json': sidecar(PAID, ['fake-image']),
  'scripts/Paid.ts': 'export default {}\n',
}

const model: Model = {
  definitions,
  assets: [],
  entities: [
    { id: 'e_tool', enabled: true, components: [comp('e_tool', PLAIN, {})] },
    { id: 'e_paid', enabled: true, components: [comp('e_paid', PAID, {})] },
  ],
}
const plainComponent = model.entities[0].components[0].id
const paidComponent = model.entities[1].components[0].id

const state = { store: model, code, tasks: {} }
const port: PortReader = { read: () => state, subscribe: () => () => undefined }

const tableOf = (componentType: string, view: ComponentType<ViewProps>): ViewTable =>
  collectViews(
    { './views/A.view.json': { default: { kind: 'react', componentType, props: {} } } },
    { './views/A.tsx': { default: view } },
  )

const inEffect =
  (call: (props: ViewProps) => unknown, effect: typeof useEffect): ComponentType<ViewProps> =>
  (props) => {
    effect(() => {
      void call(props)
    }, [props])
    return <p data-view=''>view</p>
  }

describe('paidViews', () => {
  const screen = useRender()
  const submit = vi.fn(() => Promise.resolve({ ok: true as const, seq: 1 }))
  const input: InputPort = { submit }
  const errors = vi.fn((_file: string, _message: string) => undefined)

  beforeEach(() => {
    clicks.trusted = true
    clicks.disposed = 0
    submit.mockClear()
    errors.mockClear()
    vi.spyOn(console, 'error').mockImplementation(() => undefined)
  })

  const draw = (componentType: string, view: ComponentType<ViewProps>) => {
    const views = paidViews(guardViews(tableOf(componentType, view), errors), port)
    screen.draw(<Renderer port={port} input={input} views={views} />)
  }

  const sent = () => submit.mock.calls.map((call) => (call as unknown[])[0])
  const sendRun = ({ wishem }: ViewProps) => wishem.send('run')
  const submitRun =
    (component: string) =>
    ({ wishem }: ViewProps) =>
      wishem.submit({ type: 'update/send', payload: { component, name: 'run' } })

  it.each([
    ['useEffect', useEffect],
    ['useLayoutEffect', useLayoutEffect],
  ])('sends no update/send for a send in %s with no click, and the view fails', (_name, effect) => {
    draw(PAID, inEffect(sendRun, effect))
    expect(submit).not.toHaveBeenCalled()
    expect(errors).toHaveBeenCalledWith(
      'A.tsx',
      expect.stringContaining('A run that costs money starts only from a click.'),
    )
  })

  it.each([
    ['useEffect', useEffect],
    ['useLayoutEffect', useLayoutEffect],
  ])('sends a send in %s of a view of a script with no secret', (_name, effect) => {
    draw(PLAIN, inEffect(sendRun, effect))
    expect(sent()).toEqual([{ type: 'update/send', payload: { component: plainComponent, name: 'run' } }])
  })

  it('checks the component that a submit names, not the component of the view', () => {
    draw(PLAIN, inEffect(submitRun(paidComponent), useEffect))
    expect(submit).not.toHaveBeenCalled()
    expect(errors).toHaveBeenCalled()
  })

  it('sends no update/send with no click for a component that the model does not have', () => {
    draw(PLAIN, inEffect(submitRun('c_later'), useEffect))
    expect(submit).not.toHaveBeenCalled()
  })

  it('sends each other input of submit with no click', () => {
    const remove = storeInputs().removeComponent({ component: paidComponent })
    draw(
      PLAIN,
      inEffect(({ wishem }) => wishem.submit(remove), useEffect),
    )
    expect(sent()).toEqual([remove])
  })

  const Buttons = ({ wishem }: ViewProps) => (
    <button
      type='button'
      onClick={() => {
        try {
          void wishem.send('run')
        } catch (error) {
          errors('click', String(error))
        }
      }}
    >
      Run
    </button>
  )
  const press = () => {
    act(() => {
      screen.container.querySelector('button')?.click()
    })
  }

  it('sends from a trusted click inside the view', () => {
    draw(PAID, Buttons)
    press()
    expect(sent()).toEqual([{ type: 'update/send', payload: { component: paidComponent, name: 'run' } }])
  })

  it('sends nothing from a click that is not trusted', () => {
    clicks.trusted = false
    draw(PAID, Buttons)
    press()
    expect(submit).not.toHaveBeenCalled()
    expect(errors).toHaveBeenCalled()
  })

  it('gives one view one wrapper for each port, so that a new table keeps the state of the view', () => {
    const table = tableOf(PAID, Buttons)
    const first = paidViews(table, port).get(PAID)?.view
    expect(paidViews(new Map(table), port).get(PAID)?.view).toBe(first)
    expect(paidViews(table, { ...port }).get(PAID)?.view).not.toBe(first)
  })

  it('removes the listener of a view that goes away', () => {
    draw(PAID, Buttons)
    screen.draw(null)
    expect(clicks.disposed).toBe(1)
  })
})
