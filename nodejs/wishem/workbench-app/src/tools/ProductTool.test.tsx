import type { Model } from '@thrashplay/wishem-core'
import { createStore, storeInputs } from '@thrashplay/wishem-core'
import { createHub, LinkClosedError, type Hub, type Port } from '@thrashplay/wishem-hub'
import type { InputPort } from '@thrashplay/wishem-renderer-react'
import { COLOR_FIELD, COLOR_TYPE, COUNT_FIELD, COUNTER_TYPE, SAMPLE_ENTITY } from '@thrashplay/wishem-sample-product'
import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import {
  PRODUCT_ADD_REFERENCE,
  PRODUCT_CLEAR_FIELD,
  PRODUCT_REMOVE_REFERENCE,
  PRODUCT_SET_COMPONENT_ENABLED,
  PRODUCT_SET_ENTITY_ENABLED,
  PRODUCT_SET_FIELD,
  ProductTool,
} from './ProductTool.js'
import { cid, comp } from '../test/components.js'
import { colorFault, connected, fakeStagePort, STAGE_OFF, updatePart } from '../test/stage.js'
import type { StageState } from './use-stage-link.js'

const SECOND_ENTITY = 'e_5f0c1d2e-aaaa-4bbb-8ccc-0123456789ab'

const productModel: Model = {
  assets: [],
  definitions: [
    { id: COLOR_TYPE, label: 'Color', fields: [{ id: COLOR_FIELD, label: 'color', type: 'string' }] },
    { id: COUNTER_TYPE, label: 'Counter', fields: [{ id: COUNT_FIELD, label: 'count', type: 'number' }] },
  ],
  entities: [
    {
      id: SAMPLE_ENTITY,
      enabled: true,
      components: [
        comp(SAMPLE_ENTITY, COLOR_TYPE, { [COLOR_FIELD]: '#1d4ed8' }),
        comp(SAMPLE_ENTITY, COUNTER_TYPE, { [COUNT_FIELD]: 0 }),
      ],
    },
    { id: SECOND_ENTITY, enabled: true, components: [comp(SECOND_ENTITY, COUNTER_TYPE, { [COUNT_FIELD]: 3 })] },
  ],
}

describe('ProductTool', () => {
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

  const setup = (withProduct = true) => {
    const hub: Hub = createHub({
      subsystems: [
        createStore({ model: { definitions: [], entities: [] } }),
        ...(withProduct ? [createStore({ id: 'product', model: productModel })] : []),
      ],
    })
    hub.start()
    const output: Port = hub.attach({ id: 'screen', kind: 'output' })
    const input: Port = hub.attach({ id: 'screen-input', kind: 'input' })
    return { hub, output, input }
  }

  const draw = (
    output: Pick<Port, 'read' | 'subscribe'>,
    input: InputPort | undefined,
    stage: StageState = STAGE_OFF,
  ) => {
    act(() => {
      root.render(<ProductTool port={output} input={input} stage={stage} />)
    })
  }
  const items = () => Array.from(container.querySelectorAll<HTMLButtonElement>('nav button'))
  const select = (index: number) => {
    act(() => {
      items()[index]?.click()
    })
  }
  const textbox = (name: string) => {
    const label = Array.from(container.querySelectorAll('label')).find((candidate) => candidate.textContent === name)
    return label?.control as HTMLInputElement
  }
  const type = (input: HTMLInputElement, value: string) => {
    act(() => {
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')?.set?.call(input, value)
      input.dispatchEvent(new Event('input', { bubbles: true }))
    })
  }
  const enter = async (input: HTMLInputElement) => {
    await act(async () => {
      input.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true }))
      await new Promise((done) => setTimeout(done, 0))
    })
  }

  it('draws nothing when the port reads no part product', () => {
    const { output, input } = setup(false)
    draw(output, input)
    expect(container.innerHTML).toBe('')
  })

  it('shows one item for each entity and no selection at the start', () => {
    const { output, input } = setup()
    draw(output, input)
    expect(items().map((item) => item.getAttribute('aria-current'))).toEqual([null, null])
    expect(container.textContent).toContain('Select an entity to change it.')
  })

  it('selects an entity and shows its inspector', () => {
    const { output, input } = setup()
    draw(output, input)
    select(0)
    expect(items()[0]?.getAttribute('aria-current')).toBe('true')
    expect(textbox('count').value).toBe('0')
  })

  it('has the input type of the store `product`', () => {
    expect(PRODUCT_SET_FIELD).toBe(
      storeInputs('product').setField({ component: cid('e', 'c'), field: 'f', value: 1 }).type,
    )
  })

  it('has the clear input type of the store `product`', () => {
    expect(PRODUCT_CLEAR_FIELD).toBe(storeInputs('product').clearField({ component: cid('e', 'c'), field: 'f' }).type)
  })

  it('has the add-reference and remove-reference input types of the store `product`', () => {
    const payload = { component: cid('e', 'c'), field: 'f', reference: 'r' }
    expect(PRODUCT_ADD_REFERENCE).toBe(storeInputs('product').addReference(payload).type)
    expect(PRODUCT_REMOVE_REFERENCE).toBe(storeInputs('product').removeReference(payload).type)
  })

  it('has the flag input types of the store `product`', () => {
    expect(PRODUCT_SET_ENTITY_ENABLED).toBe(
      storeInputs('product').setEntityEnabled({ entity: SAMPLE_ENTITY, enabled: false }).type,
    )
    expect(PRODUCT_SET_COMPONENT_ENABLED).toBe(
      storeInputs('product').setComponentEnabled({ component: cid('e', 'c'), enabled: false }).type,
    )
  })

  describe('the check boxes Enabled', () => {
    const colorId = cid(SAMPLE_ENTITY, COLOR_TYPE)
    const click = async (name: string) => {
      await act(async () => {
        container.querySelector<HTMLInputElement>(`input[aria-label="${name}"]`)?.click()
        await new Promise((done) => setTimeout(done, 0))
      })
    }
    const sample = (output: Port) => (output.read().product as Model).entities[0]

    it('sends one product/set-component-enabled with the ID of the component and the new value', async () => {
      const { hub, output, input } = setup()
      draw(output, input)
      select(0)
      await click(`Color ${colorId.slice(0, 10)} enabled`)
      const record = hub.record()
      expect(record).toHaveLength(1)
      expect(record[0]).toMatchObject({
        type: PRODUCT_SET_COMPONENT_ENABLED,
        source: 'screen-input',
        payload: { component: colorId, enabled: false },
      })
      expect(sample(output).components.map((component) => component.enabled)).toEqual([false, true])
      expect(
        container.querySelector<HTMLInputElement>(`input[aria-label="Color ${colorId.slice(0, 10)} enabled"]`)?.checked,
      ).toBe(false)
      expect(container.querySelector('[role="alert"]')).toBeNull()
    })

    it('sends one product/set-entity-enabled with the ID of the entity and the new value, and shows the badge', async () => {
      const { hub, output, input } = setup()
      draw(output, input)
      select(0)
      await click('Entity enabled')
      const record = hub.record()
      expect(record).toHaveLength(1)
      expect(record[0]).toMatchObject({
        type: PRODUCT_SET_ENTITY_ENABLED,
        source: 'screen-input',
        payload: { entity: SAMPLE_ENTITY, enabled: false },
      })
      expect(sample(output).enabled).toBe(false)
      expect(items()[0]?.textContent).toContain('Disabled')
    })

    it('shows the alert after a rejection, and the box shows the flag of the part', async () => {
      const { output } = setup()
      const input: InputPort = { submit: () => Promise.resolve({ ok: false, reason: 'not-running', problems: [] }) }
      draw(output, input)
      select(0)
      await click(`Color ${colorId.slice(0, 10)} enabled`)
      expect(container.querySelector('[role="alert"]')?.textContent).toBe(
        'The change is not saved. The workbench does not run. Start it, and try again.',
      )
      expect(
        container.querySelector<HTMLInputElement>(`input[aria-label="Color ${colorId.slice(0, 10)} enabled"]`)?.checked,
      ).toBe(true)
    })

    it('names the flag in the text for the outcome unknown', async () => {
      const { output } = setup()
      const input: InputPort = { submit: () => Promise.reject(new LinkClosedError()) }
      draw(output, input)
      select(0)
      await click('Entity enabled')
      expect(container.querySelector('[role="alert"]')?.textContent).toContain('Look at the flag after it connects.')
    })

    it('disables each box when there is no input port', () => {
      const { output } = setup()
      draw(output, undefined)
      select(0)
      expect(
        Array.from(container.querySelectorAll<HTMLInputElement>('input[type="checkbox"]')).every((box) => box.disabled),
      ).toBe(true)
    })
  })

  describe('a reference-list field', () => {
    const DECK_TYPE = 'ct_4a1b2c3d-5e6f-4a7b-8c9d-0e1f2a3b4c5d'
    const CARDS_FIELD = 'fld_5b2c3d4e-6f7a-4b8c-9d0e-1f2a3b4c5d6e'
    const DECK = 'e_1f2a3b4c-5d6e-4f7a-8b9c-0d1e2f3a4b5c'
    const listModel: Model = {
      assets: [],
      definitions: [
        { id: DECK_TYPE, label: 'Deck', fields: [{ id: CARDS_FIELD, label: 'Cards', type: 'reference-list' }] },
        ...productModel.definitions,
      ],
      entities: [
        { id: DECK, enabled: true, components: [comp(DECK, DECK_TYPE, { [CARDS_FIELD]: [SAMPLE_ENTITY] })] },
        ...productModel.entities,
      ],
    }
    const setupList = () => {
      const hub: Hub = createHub({
        subsystems: [
          createStore({ model: { definitions: [], entities: [] } }),
          createStore({ id: 'product', model: listModel }),
        ],
      })
      hub.start()
      const output: Port = hub.attach({ id: 'screen', kind: 'output' })
      const input: Port = hub.attach({ id: 'screen-input', kind: 'input' })
      return { hub, output, input }
    }
    const press = async (selector: string) => {
      await act(async () => {
        container.querySelector<HTMLButtonElement>(selector)?.click()
        await new Promise((done) => setTimeout(done, 0))
      })
    }
    const cards = (output: Port) =>
      (output.read().product as Model).entities[0]?.components.find((component) => component.type === DECK_TYPE)
        ?.fields[CARDS_FIELD]

    it('sends one product/add-reference with the four keys, and shows the new item', async () => {
      const { hub, output, input } = setupList()
      draw(output, input)
      select(0)
      await press('[role="group"] button:not([aria-label])')
      const record = hub.record()
      expect(record).toHaveLength(1)
      expect(record[0]).toMatchObject({
        type: PRODUCT_ADD_REFERENCE,
        source: 'screen-input',
        payload: { component: cid(DECK, DECK_TYPE), field: CARDS_FIELD, reference: DECK },
      })
      expect(cards(output)).toEqual([SAMPLE_ENTITY, DECK])
      expect(container.querySelectorAll('[role="group"] li')).toHaveLength(2)
      expect(container.querySelector('[role="alert"]')).toBeNull()
    })

    it('sends one product/remove-reference with the four keys, and shows no item', async () => {
      const { hub, output, input } = setupList()
      draw(output, input)
      select(0)
      await press('button[aria-label^="Remove "]')
      const record = hub.record()
      expect(record).toHaveLength(1)
      expect(record[0]).toMatchObject({
        type: PRODUCT_REMOVE_REFERENCE,
        payload: { component: cid(DECK, DECK_TYPE), field: CARDS_FIELD, reference: SAMPLE_ENTITY },
      })
      expect(cards(output)).toEqual([])
      expect(container.textContent).toContain('empty list')
    })

    it('sends product/set-field for another row', async () => {
      const { hub, output, input } = setupList()
      draw(output, input)
      select(1)
      type(textbox('color'), 'red')
      await enter(textbox('color'))
      expect(hub.record().map((entry) => entry.type)).toEqual([PRODUCT_SET_FIELD])
    })

    it('shows the text of outcomeText after a refused list change', async () => {
      const { output } = setupList()
      const input: InputPort = { submit: () => Promise.resolve({ ok: false, reason: 'not-running', problems: [] }) }
      draw(output, input)
      select(0)
      await press('[role="group"] button:not([aria-label])')
      expect(container.querySelector('[role="alert"]')?.textContent).toBe(
        'The value is not saved. The workbench does not run. Start it, and try again.',
      )
    })

    it('disables the list control when there is no input port', () => {
      const { output } = setupList()
      draw(output, undefined)
      select(0)
      expect(container.querySelector('select')?.disabled).toBe(true)
    })
  })

  const clickClear = async (name: string) => {
    await act(async () => {
      container.querySelector<HTMLButtonElement>(`button[aria-label="${name}"]`)?.click()
      await new Promise((done) => setTimeout(done, 0))
    })
  }

  describe('a bytes field and an asset field', () => {
    const MEDIA_TYPE = 'ct_5f0c1d2e-bbbb-4bbb-8ccc-0123456789ab'
    const IMAGE_FIELD = 'fld_5f0c1d2e-bbbb-4bbb-8ccc-0123456789ac'
    const BYTES_FIELD = 'fld_5f0c1d2e-bbbb-4bbb-8ccc-0123456789ad'
    const RING = 'a_5f0e1d2c-3b4a-4c5d-9e8f-7a6b5c4d3e2f'
    const MISSING = 'a_00000000-0000-4000-8000-000000000000'
    const HASH = 'sha256-e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855'
    const mediaModel: Model = {
      assets: [{ id: RING, enabled: true, components: [] }],
      definitions: [
        {
          id: MEDIA_TYPE,
          label: 'Media',
          fields: [
            { id: IMAGE_FIELD, label: 'image', type: 'asset' },
            { id: BYTES_FIELD, label: 'bytes', type: 'bytes', accept: ['image/*'] },
          ],
        },
      ],
      entities: [
        {
          id: SAMPLE_ENTITY,
          enabled: true,
          components: [comp(SAMPLE_ENTITY, MEDIA_TYPE, { [IMAGE_FIELD]: RING })],
        },
      ],
    }
    const setupMedia = () => {
      const hub: Hub = createHub({
        subsystems: [
          createStore({ model: { assets: [], definitions: [], entities: [] } }),
          createStore({ id: 'product', model: mediaModel }),
        ],
      })
      hub.start()
      return {
        hub,
        output: hub.attach({ id: 'screen', kind: 'output' }),
        input: hub.attach({ id: 'screen-input', kind: 'input' }),
      }
    }
    const alertText = () => container.querySelector('[role="alert"]')?.textContent

    it('shows the ID of the asset in a text field', () => {
      const { output, input } = setupMedia()
      draw(output, input)
      select(0)
      expect(textbox('image').value).toBe(RING)
      expect(textbox('image').type).toBe('text')
    })

    it('sends one product/set-field with the string of a bytes field', async () => {
      const { hub, output, input } = setupMedia()
      draw(output, input)
      select(0)
      type(textbox('bytes'), HASH)
      await enter(textbox('bytes'))
      expect(hub.record()).toHaveLength(1)
      expect(hub.record()[0]).toMatchObject({
        type: PRODUCT_SET_FIELD,
        payload: { component: cid(SAMPLE_ENTITY, MEDIA_TYPE), field: BYTES_FIELD, value: HASH },
      })
      expect(alertText()).toBeUndefined()
    })

    it('shows the problem of the store for an asset that does not exist', async () => {
      const { hub, output, input } = setupMedia()
      const submit = vi.spyOn(input, 'submit')
      draw(output, input)
      select(0)
      type(textbox('image'), MISSING)
      await enter(textbox('image'))
      expect(submit).toHaveBeenCalledTimes(1)
      expect(submit).toHaveBeenCalledWith(expect.objectContaining({ type: PRODUCT_SET_FIELD }))
      expect(hub.record()).toHaveLength(0)
      expect(alertText()).toMatch(/^The value is not saved\. /)
      expect(alertText()).toContain(MISSING)
      expect(textbox('image').value).toBe(MISSING)
    })

    it('shows the problem of the store for a hash that is not correct', async () => {
      const { hub, output, input } = setupMedia()
      draw(output, input)
      select(0)
      type(textbox('bytes'), 'sha256-abc')
      await enter(textbox('bytes'))
      expect(hub.record()).toHaveLength(0)
      expect(alertText()).toMatch(/^The value is not saved\. .*sha256-abc/)
    })
  })

  it('sends one product/clear-field through the input port and shows no value', async () => {
    const { hub, output, input } = setup()
    draw(output, input)
    select(0)
    await clickClear('Clear count')
    const record = hub.record()
    expect(record).toHaveLength(1)
    expect(record[0]).toMatchObject({
      type: PRODUCT_CLEAR_FIELD,
      source: 'screen-input',
      payload: { component: cid(SAMPLE_ENTITY, COUNTER_TYPE), field: COUNT_FIELD },
    })
    expect(
      (output.read().product as Model).entities[0]?.components.find((component) => component.type === COUNTER_TYPE)
        ?.fields,
    ).toEqual({})
    expect(textbox('count').value).toBe('')
    expect(container.querySelector('[role="alert"]')).toBeNull()
  })

  it('shows the text of outcomeText for the outcome not-running after a clear', async () => {
    const { output } = setup()
    const input: InputPort = { submit: () => Promise.resolve({ ok: false, reason: 'not-running', problems: [] }) }
    draw(output, input)
    select(0)
    await clickClear('Clear count')
    expect(container.querySelector('[role="alert"]')?.textContent).toBe(
      'The value is not cleared. The workbench does not run. Start it, and try again.',
    )
  })

  it('disables Clear when there is no input port', () => {
    const { output } = setup()
    draw(output, undefined)
    select(0)
    expect(container.querySelector('button[aria-label="Clear count"]')?.getAttribute('aria-disabled')).toBe('true')
  })

  it('sends one input through the input port and the hub records the source of that port', async () => {
    const { hub, output, input } = setup()
    draw(output, input)
    select(0)
    type(textbox('count'), '7')
    await enter(textbox('count'))
    const record = hub.record()
    expect(record).toHaveLength(1)
    expect(record[0]).toMatchObject({
      type: PRODUCT_SET_FIELD,
      source: 'screen-input',
      payload: { component: cid(SAMPLE_ENTITY, COUNTER_TYPE), field: COUNT_FIELD, value: 7 },
    })
    expect(
      (output.read().product as Model).entities[0]?.components.find((component) => component.type === COUNTER_TYPE)
        ?.fields,
    ).toEqual({ [COUNT_FIELD]: 7 })
    expect(textbox('count').value).toBe('7')
    expect(container.querySelector('[role="alert"]')).toBeNull()
  })

  it('shows the text of the specification for the outcome not-running', async () => {
    const { output } = setup()
    const input: InputPort = { submit: () => Promise.resolve({ ok: false, reason: 'not-running', problems: [] }) }
    draw(output, input)
    select(0)
    type(textbox('count'), '7')
    await enter(textbox('count'))
    expect(container.querySelector('[role="alert"]')?.textContent).toBe(
      'The value is not saved. The workbench does not run. Start it, and try again.',
    )
    expect(textbox('count').value).toBe('7')
  })

  it('names the value in the text for the outcome unknown', async () => {
    const { output } = setup()
    const input: InputPort = { submit: () => Promise.reject(new LinkClosedError()) }
    draw(output, input)
    select(0)
    type(textbox('count'), '7')
    await enter(textbox('count'))
    expect(container.querySelector('[role="alert"]')?.textContent).toContain('Look at the value after it connects.')
  })

  it('disables each control when there is no input port', () => {
    const { output } = setup()
    draw(output, undefined)
    select(0)
    expect(textbox('count').disabled).toBe(true)
  })

  it('keeps the selection while the entity exists and follows a change of the part', async () => {
    const { output, input } = setup()
    draw(output, input)
    select(1)
    await act(async () => {
      await input.submit(
        storeInputs('product').setField({
          component: cid(SAMPLE_ENTITY, COUNTER_TYPE),
          field: COUNT_FIELD,
          value: 9,
        }),
      )
    })
    expect(items()[1]?.getAttribute('aria-current')).toBe('true')
    expect(textbox('count').value).toBe('3')
  })

  it('clears the selection and moves the focus to the list when the selected entity is removed', async () => {
    const { output, input } = setup()
    draw(output, input)
    select(1)
    act(() => {
      textbox('count').focus()
    })
    expect(document.activeElement).toBe(textbox('count'))
    await act(async () => {
      await input.submit(storeInputs('product').removeEntity(SECOND_ENTITY))
    })
    expect(items()).toHaveLength(1)
    expect(items()[0]?.getAttribute('aria-current')).toBeNull()
    expect(container.textContent).toContain('Select an entity to change it.')
    expect(document.activeElement).toBe(container.querySelector('nav'))
  })

  it('does not move the focus when the focus is not in the inspector', async () => {
    const { output, input } = setup()
    draw(output, input)
    select(1)
    act(() => {
      items()[0]?.focus()
    })
    await act(async () => {
      await input.submit(storeInputs('product').removeEntity(SECOND_ENTITY))
    })
    expect(document.activeElement).toBe(items()[0])
  })

  it('reads no part other than product', () => {
    const { output, input } = setup()
    const accessed: string[] = []
    const proxy = new Proxy(output.read(), {
      get: (target, key) => {
        accessed.push(String(key))
        return Reflect.get(target, key) as unknown
      },
    })
    draw({ read: () => proxy, subscribe: (listener) => output.subscribe(listener) }, input)
    select(0)
    expect(accessed.length).toBeGreaterThan(0)
    expect(new Set(accessed)).toEqual(new Set(['product']))
  })

  describe('a script fault of the stage link', () => {
    const COLOR_COMPONENT = cid(SAMPLE_ENTITY, COLOR_TYPE)
    const fault = colorFault({ entity: SAMPLE_ENTITY, component: COLOR_COMPONENT })
    const callouts = () => Array.from(container.querySelectorAll('[data-slot="title"]'))

    it('shows the badge on the item and the callout in the group of the component of the fault only', () => {
      const { output } = setup()
      const stage = fakeStagePort({ update: updatePart(fault) })
      draw(output, undefined, connected(stage))
      expect(items()[0].textContent).toContain('Script error')
      expect(items()[1].textContent).not.toContain('Script error')
      select(0)
      expect(callouts()).toHaveLength(1)
      expect(callouts()[0].parentElement?.textContent).toBe(
        'Script errorThe script Color failed at the event time/advance: boom',
      )
      expect(callouts()[0].closest('fieldset')?.querySelector('legend')?.textContent).toContain('Color')
    })

    it('shows the fault again from the last part while the link is down', () => {
      const { output } = setup()
      const stage = fakeStagePort({ update: updatePart(fault) })
      draw(output, undefined, { state: 'down', port: stage })
      expect(items()[0].textContent).toContain('Script error')
    })

    it('removes the badge and the callout when the fault goes', () => {
      const { output } = setup()
      const stage = fakeStagePort({ update: updatePart(fault) })
      draw(output, undefined, connected(stage))
      select(0)
      act(() => {
        stage.set({ update: updatePart(null) })
      })
      expect(callouts()).toHaveLength(0)
      expect(container.textContent).not.toContain('Script error')
    })

    it('shows nothing with no stage link', () => {
      const { output } = setup()
      draw(output, undefined, STAGE_OFF)
      select(0)
      expect(container.textContent).not.toContain('Script error')
      draw(output, undefined, { state: 'connecting' })
      expect(container.textContent).not.toContain('Script error')
    })

    it('shows nothing when the stage port has no part update', () => {
      const { output } = setup()
      draw(output, undefined, connected(fakeStagePort({})))
      select(0)
      expect(container.textContent).not.toContain('Script error')
    })
  })
})
