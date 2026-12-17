import { createCode, createStore, type Model } from '@thrashplay/wishem-core'
import { createHub, type Hub, type Port } from '@thrashplay/wishem-hub'
import { COLOR_FIELD, COLOR_TYPE } from '@thrashplay/wishem-sample-product'
import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { buttonOf, flush, inputOf, press, pressKey, typeInto } from '../test/secrets-dom.js'
import { STAGE_OFF } from '../test/stage.js'
import { ProductTool, type ProductToolProps } from './ProductTool.js'

const productModel: Model = {
  assets: [],
  definitions: [{ id: COLOR_TYPE, label: 'Color', fields: [{ id: COLOR_FIELD, label: 'color', type: 'string' }] }],
  entities: [],
}

describe('ProductTool, New component type', () => {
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
  })

  const setup = (withInput = true, onOpenType?: ProductToolProps['onOpenType'], refuse = false) => {
    const hub: Hub = createHub({
      subsystems: [
        createStore({ model: { definitions: [], entities: [] } }),
        createStore({ id: 'product', model: productModel }),
      ],
    })
    hub.start()
    const output: Port = hub.attach({ id: 'screen', kind: 'output' })
    const input: Port = hub.attach({ id: 'screen-input', kind: 'input' })
    act(() => {
      root.render(
        <ProductTool
          port={{ read: output.read, subscribe: output.subscribe, bytesUrl: (hash) => `/bytes/${hash}` }}
          input={
            refuse ? { submit: () => Promise.resolve({ ok: false, reason: 'not-running', problems: [] }) }
            : withInput ?
              input
            : undefined
          }
          stage={STAGE_OFF}
          onOpenType={onOpenType}
        />,
      )
    })
    return hub
  }
  const make = async (label: string) => {
    press(container, 'New component type')
    typeInto(inputOf(container, 'Label') as HTMLInputElement, label)
    press(container, 'Create')
    await flush()
  }
  const chooseWorkbench = () => {
    const trigger =
      inputOf(container, 'Model') ??
      (Array.from(container.querySelectorAll('label')).find((l) => l.textContent === 'Model') as HTMLLabelElement)
        .control
    const pointer = (element: Element) => {
      act(() => {
        for (const type of ['pointerdown', 'mousedown', 'pointerup', 'mouseup', 'click']) {
          element.dispatchEvent(new MouseEvent(type, { bubbles: true, cancelable: true, button: 0 }))
        }
      })
    }
    pointer(trigger as Element)
    pointer(
      Array.from(document.querySelectorAll('[role="option"]')).find(
        (o) => o.textContent === 'Workbench (tools)',
      ) as Element,
    )
  }
  const added = (hub: Hub) => hub.record().filter((entry) => entry.type.endsWith('/add-component-type'))

  it('sends one add-component-type to product with a ct_ ID, the trimmed label, and no field', async () => {
    const hub = setup()
    press(container, 'New component type')
    typeInto(inputOf(container, 'Label') as HTMLInputElement, '  Player ')
    pressKey(inputOf(container, 'Label') as HTMLInputElement, 'Enter')
    await flush()
    const sent = added(hub)
    expect(sent).toHaveLength(1)
    expect(sent[0].type).toBe('product/add-component-type')
    const payload = sent[0].payload as { componentType: { id: string; label: string; fields: unknown[] } }
    expect(payload.componentType.id).toMatch(/^ct_[0-9a-f-]{36}$/)
    expect(payload.componentType.label).toBe('Player')
    expect(payload.componentType.fields).toEqual([])
  })

  it('sends to the store with the select Model at Workbench (tools)', async () => {
    const hub = setup()
    chooseWorkbench()
    await make('Note')
    expect(added(hub).map((entry) => entry.type)).toEqual(['store/add-component-type'])
  })

  it('gives onOpenType the new ID with the origin new and no component on success', async () => {
    const onOpenType = vi.fn()
    const hub = setup(true, onOpenType)
    await make('Player')
    const id = (added(hub)[0].payload as { componentType: { id: string } }).componentType.id
    expect(onOpenType).toHaveBeenCalledExactlyOnceWith({ target: 'product', type: id, origin: 'new' })
  })

  it('opens the workbench type with the target workbench', async () => {
    const onOpenType = vi.fn()
    setup(true, onOpenType)
    chooseWorkbench()
    await make('Note')
    expect(onOpenType).toHaveBeenCalledWith(expect.objectContaining({ target: 'workbench', origin: 'new' }))
  })

  it('refuses a label of the model before the send, and keeps the form', async () => {
    const onOpenType = vi.fn()
    const hub = setup(true, onOpenType)
    await make('Color')
    expect(container.textContent).toContain('A component type has the label Color.')
    expect(added(hub)).toHaveLength(0)
    expect(onOpenType).not.toHaveBeenCalled()
  })

  it('keeps the form and shows the text when the store refuses, and opens nothing', async () => {
    const onOpenType = vi.fn()
    setup(true, onOpenType, true)
    await make('Player')
    expect(inputOf(container, 'Label')?.value).toBe('Player')
    expect(container.querySelector('[role="alert"]')?.textContent).toBe(
      'The workbench does not run. Start it, and try again.',
    )
    expect(onOpenType).not.toHaveBeenCalled()
  })

  it('disables the button with no input port', () => {
    setup(false)
    expect(buttonOf(container, 'New component type')?.disabled).toBe(true)
  })
})

describe('ProductTool, the list of the component types', () => {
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
  })

  const sidecar = (type: string) => JSON.stringify({ componentType: type, props: {} })
  const draw = (onOpenType?: ProductToolProps['onOpenType']) => {
    const hub: Hub = createHub({
      subsystems: [
        createStore({
          model: {
            definitions: [{ id: 'ct_0ba40000-0000-4000-8000-00000000ba01', label: 'AppBar', fields: [] }],
            entities: [],
          },
        }),
        createStore({ id: 'product', model: productModel }),
        createCode({
          id: 'code',
          files: { 'scripts/AppBar.script.json': sidecar('ct_0ba40000-0000-4000-8000-00000000ba01') },
        }),
        createCode({ id: 'product-code', files: { 'scripts/Color.script.json': sidecar(COLOR_TYPE) } }),
      ],
    })
    hub.start()
    const output: Port = hub.attach({ id: 'screen', kind: 'output' })
    act(() => {
      root.render(
        <ProductTool
          port={{ read: output.read, subscribe: output.subscribe, bytesUrl: (hash) => `/bytes/${hash}` }}
          input={undefined}
          stage={STAGE_OFF}
          onOpenType={onOpenType}
        />,
      )
    })
  }
  const row = (type: string) => container.querySelector(`[data-type-row="${type}"]`)

  it('reads the part product-code for the source product', () => {
    draw()
    expect(row(COLOR_TYPE)?.textContent).toContain('Script')
    expect(row('ct_0ba40000-0000-4000-8000-00000000ba01')).toBeNull()
  })

  it('reads the part code for the source workbench', () => {
    draw()
    const trigger = (
      Array.from(container.querySelectorAll('label')).find((l) => l.textContent === 'Model') as HTMLLabelElement
    ).control as Element
    const pointer = (element: Element) => {
      act(() => {
        for (const type of ['pointerdown', 'mousedown', 'pointerup', 'mouseup', 'click']) {
          element.dispatchEvent(new MouseEvent(type, { bubbles: true, cancelable: true, button: 0 }))
        }
      })
    }
    pointer(trigger)
    pointer(
      Array.from(document.querySelectorAll('[role="option"]')).find(
        (o) => o.textContent === 'Workbench (tools)',
      ) as Element,
    )
    expect(row('ct_0ba40000-0000-4000-8000-00000000ba01')?.textContent).toContain('Script')
  })

  it('gives onOpenType the target, the type, and the origin list on a click of a row', () => {
    const onOpenType = vi.fn()
    draw(onOpenType)
    act(() => {
      ;(row(COLOR_TYPE) as HTMLElement).click()
    })
    expect(onOpenType).toHaveBeenCalledExactlyOnceWith({ target: 'product', type: COLOR_TYPE, origin: 'list' })
  })
})
