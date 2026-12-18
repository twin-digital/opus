import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createStore, nameOf, type Model } from '@thrashplay/wishem-core'
import { createHub, hubInputs } from '@thrashplay/wishem-hub'
import { COLOR_FIELD, COLOR_TYPE, COUNT_FIELD, COUNTER_TYPE, SAMPLE_ENTITY } from '@thrashplay/wishem-sample-product'
import { ProductPanel, type ProductPanelProps } from './ProductPanel.js'
import { cid, comp } from '../test/components.js'
import { pressElement } from '../test/press.js'
import type { EntityListProps } from './EntityList.js'

const listing: { props: unknown } = vi.hoisted(() => ({ props: undefined }))

vi.mock('./EntityList.js', async (importOriginal) => {
  const actual = await importOriginal<typeof import('./EntityList.js')>()
  return {
    ...actual,
    EntityList: (props: EntityListProps) => {
      listing.props = props
      return actual.EntityList(props)
    },
  }
})

const SWITCH_TYPE = 'ct_switch'
const TARGET_FIELD = 'fld_target'
const SWITCH_ENTITY = 'e_5f0c1d2e-bbbb-cccc'

const model: Model = {
  assets: [],
  definitions: [
    { id: COLOR_TYPE, label: 'Color', fields: [{ id: COLOR_FIELD, label: 'color', type: 'string' }] },
    { id: COUNTER_TYPE, label: 'Counter', fields: [{ id: COUNT_FIELD, label: 'count', type: 'number' }] },
    { id: SWITCH_TYPE, label: 'Switch', fields: [{ id: TARGET_FIELD, label: 'target', type: 'reference' }] },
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
    {
      id: SWITCH_ENTITY,
      enabled: true,
      components: [comp(SWITCH_ENTITY, SWITCH_TYPE, { [TARGET_FIELD]: SAMPLE_ENTITY })],
    },
  ],
}

describe('ProductPanel', () => {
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

  const draw = (props: Partial<ProductPanelProps> = {}) => {
    act(() => {
      root.render(
        <ProductPanel
          model={model}
          scope={[{ store: 'product', model }]}
          source='product'
          bytesUrl={(hash) => `/bytes/${hash}`}
          imports={{
            results: [],
            skipped: 0,
            onClear: () => undefined,
            onGenerate: () => undefined,
            renderNewImage: () => null,
          }}
          onSource={() => undefined}
          onSelect={() => undefined}
          {...props}
        />,
      )
    })
  }
  const items = () => Array.from(container.querySelectorAll('nav li button'))

  it('shows one item for each entity, in order, with its name and short ID', () => {
    draw()
    expect(items().map((item) => item.textContent)).toEqual(['Color, Countere_99969ed3', 'Switche_5f0c1d2e'])
  })

  it('names an entity with the labels of its components in order, one for each component', () => {
    const two: Model = {
      ...model,
      entities: [
        {
          id: SAMPLE_ENTITY,
          enabled: true,
          components: [
            comp(SAMPLE_ENTITY, COUNTER_TYPE),
            comp(SAMPLE_ENTITY, COLOR_TYPE),
            { ...comp(SAMPLE_ENTITY, COLOR_TYPE), id: 'c_second' },
          ],
        },
      ],
    }
    draw({ model: two, selected: SAMPLE_ENTITY })
    expect(items().map((item) => item.textContent)).toEqual(['Counter, Color, Colore_99969ed3'])
    expect(Array.from(container.querySelectorAll('legend')).map((legend) => legend.textContent)).toEqual([
      `Counter ${cid(SAMPLE_ENTITY, COUNTER_TYPE).slice(0, 10)}`,
      `Color ${cid(SAMPLE_ENTITY, COLOR_TYPE).slice(0, 10)}`,
      'Color c_second',
    ])
  })

  it('shows the badge Disabled for a disabled entity only', () => {
    const off: Model = { ...model, entities: [{ ...model.entities[0], enabled: false }, model.entities[1]] }
    draw({ model: off })
    expect(items().map((item) => item.textContent)).toEqual(['Color, CounterDisablede_99969ed3', 'Switche_5f0c1d2e'])
  })

  it('calls onChange with a set-entity-enabled payload', async () => {
    const onChange = vi.fn(() => Promise.resolve({ saved: true as const }))
    draw({ selected: SAMPLE_ENTITY, onChange })
    act(() => {
      container.querySelector<HTMLInputElement>('input[aria-label="Entity enabled"]')?.click()
    })
    await act(async () => {
      await Promise.resolve()
    })
    expect(onChange).toHaveBeenCalledExactlyOnceWith({
      operation: 'set-entity-enabled',
      payload: { entity: SAMPLE_ENTITY, enabled: false },
    })
  })

  it('calls onChange with a set-component-enabled payload', async () => {
    const onChange = vi.fn(() => Promise.resolve({ saved: true as const }))
    draw({ selected: SAMPLE_ENTITY, onChange })
    const id = cid(SAMPLE_ENTITY, COUNTER_TYPE)
    act(() => {
      container.querySelector<HTMLInputElement>(`input[aria-label="Counter ${id.slice(0, 10)} enabled"]`)?.click()
    })
    await act(async () => {
      await Promise.resolve()
    })
    expect(onChange).toHaveBeenCalledExactlyOnceWith({
      operation: 'set-component-enabled',
      payload: { component: id, enabled: false },
    })
  })

  it('disables the check boxes with no onChange', () => {
    draw({ selected: SAMPLE_ENTITY })
    expect(
      Array.from(container.querySelectorAll<HTMLInputElement>('input[type="checkbox"]')).every((box) => box.disabled),
    ).toBe(true)
  })

  it('shows the zero state of the inspector with no selection', () => {
    draw()
    expect(container.textContent).toContain('Select an entity or an asset to change it.')
    expect(container.querySelector('fieldset')).toBeNull()
  })

  it('marks the selected item and shows its inspector', () => {
    draw({ selected: SAMPLE_ENTITY })
    expect(items().map((item) => item.getAttribute('aria-current'))).toEqual(['true', null])
    expect(container.querySelector('h2')?.textContent).toBe('Color, Counter')
    expect(container.textContent).toContain(SAMPLE_ENTITY)
    expect(Array.from(container.querySelectorAll('legend')).map((legend) => legend.textContent)).toEqual([
      `Color ${cid(SAMPLE_ENTITY, COLOR_TYPE).slice(0, 10)}`,
      `Counter ${cid(SAMPLE_ENTITY, COUNTER_TYPE).slice(0, 10)}`,
    ])
  })

  it('shows the zero state when the selected ID is not an entity', () => {
    draw({ selected: 'e_missing' })
    expect(container.textContent).toContain('Select an entity or an asset to change it.')
  })

  it('gives a reference row one option for each entity, as name · short ID', () => {
    draw({ selected: SWITCH_ENTITY })
    const select = container.querySelector('select')
    expect(Array.from(select?.options ?? []).map((option) => option.textContent)).toEqual([
      'Color, Counter · e_99969ed3',
      'Switch · e_5f0c1d2e',
    ])
    expect(select?.value).toBe(SAMPLE_ENTITY)
  })

  it('calls onSelect with the ID of the clicked item', () => {
    const onSelect = vi.fn()
    draw({ onSelect })
    act(() => {
      ;(items()[1] as HTMLButtonElement).click()
    })
    expect(onSelect).toHaveBeenCalledExactlyOnceWith(SWITCH_ENTITY)
  })

  it('calls onChange with a SetFieldPayload', async () => {
    const onChange = vi.fn(() => Promise.resolve({ saved: true as const }))
    draw({ selected: SAMPLE_ENTITY, onChange })
    const input = Array.from(container.querySelectorAll<HTMLInputElement>('input[type="text"]')).find(
      (element) => element.labels?.[0]?.textContent === 'count',
    )
    act(() => {
      if (input) {
        Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')?.set?.call(input, '3')
        input.dispatchEvent(new Event('input', { bubbles: true }))
      }
    })
    act(() => {
      input?.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true }))
    })
    await act(async () => {
      await Promise.resolve()
    })
    expect(onChange).toHaveBeenCalledExactlyOnceWith({
      operation: 'set-field',
      payload: { component: cid(SAMPLE_ENTITY, COUNTER_TYPE), field: COUNT_FIELD, value: 3 },
    })
  })

  describe('a reference-list field', () => {
    const LIST_TYPE = 'ct_deck'
    const CARDS_FIELD = 'fld_cards'
    const DECK = 'e_deck'
    const CARD = 'e_card'
    const deckModel: Model = {
      assets: [],
      definitions: [
        { id: LIST_TYPE, label: 'Deck', fields: [{ id: CARDS_FIELD, label: 'Cards', type: 'reference-list' }] },
        { id: COLOR_TYPE, label: 'Color', fields: [{ id: COLOR_FIELD, label: 'color', type: 'string' }] },
      ],
      entities: [
        { id: DECK, enabled: true, components: [comp(DECK, LIST_TYPE, { [CARDS_FIELD]: [CARD] })] },
        { id: CARD, enabled: true, components: [comp(CARD, COLOR_TYPE, { [COLOR_FIELD]: 'red' })] },
      ],
    }
    const drawDeck = (onChange: ProductPanelProps['onChange']) => {
      act(() => {
        root.render(
          <ProductPanel
            model={deckModel}
            scope={[{ store: 'product', model: deckModel }]}
            source='product'
            bytesUrl={(hash) => `/bytes/${hash}`}
            imports={{
              results: [],
              skipped: 0,
              onClear: () => undefined,
              onGenerate: () => undefined,
              renderNewImage: () => null,
            }}
            onSource={() => undefined}
            selected={DECK}
            onSelect={() => undefined}
            onChange={onChange}
          />,
        )
      })
    }
    const press = async (selector: string) => {
      act(() => {
        container.querySelector<HTMLButtonElement>(selector)?.click()
      })
      await act(async () => {
        await Promise.resolve()
      })
    }

    it('calls onChange with add-reference and the three keys', async () => {
      const onChange = vi.fn(() => Promise.resolve({ saved: true as const }))
      drawDeck(onChange)
      await press('[role="group"] button:not([aria-label])')
      expect(onChange).toHaveBeenCalledExactlyOnceWith({
        operation: 'add-reference',
        payload: { component: cid(DECK, LIST_TYPE), field: CARDS_FIELD, reference: DECK },
      })
    })

    it('calls onChange with remove-reference and the three keys', async () => {
      const onChange = vi.fn(() => Promise.resolve({ saved: true as const }))
      drawDeck(onChange)
      await press('button[aria-label^="Remove Color"]')
      expect(onChange).toHaveBeenCalledExactlyOnceWith({
        operation: 'remove-reference',
        payload: { component: cid(DECK, LIST_TYPE), field: CARDS_FIELD, reference: CARD },
      })
    })
  })

  it('calls onClear with a ClearFieldPayload', async () => {
    const onClear = vi.fn(() => Promise.resolve({ saved: true as const }))
    draw({ selected: SAMPLE_ENTITY, onClear })
    act(() => {
      container.querySelector<HTMLButtonElement>('button[aria-label="Clear count"]')?.click()
    })
    await act(async () => {
      await Promise.resolve()
    })
    expect(onClear).toHaveBeenCalledExactlyOnceWith({
      component: cid(SAMPLE_ENTITY, COUNTER_TYPE),
      field: COUNT_FIELD,
    })
  })

  it('disables the controls with no onChange', () => {
    draw({ selected: SAMPLE_ENTITY })
    expect(container.querySelector<HTMLInputElement>('input[type="text"]')?.disabled).toBe(true)
    expect(container.querySelector('textarea')?.disabled).toBe(true)
  })

  describe('a script fault', () => {
    const colorComponent = cid(SAMPLE_ENTITY, COLOR_TYPE)
    const fault = {
      entity: SAMPLE_ENTITY,
      component: colorComponent,
      text: 'The script Color failed at the event start: boom',
    }

    it('marks the item of the entity of the fault, and shows the callout in the group of its component', () => {
      draw({ selected: SAMPLE_ENTITY, fault })
      expect(items().map((item) => item.textContent)).toEqual([
        'Color, CounterScript errore_99969ed3',
        'Switche_5f0c1d2e',
      ])
      const callouts = container.querySelectorAll('[data-slot="title"]')
      expect(callouts).toHaveLength(1)
      expect(callouts[0].parentElement?.textContent).toBe(
        'Script errorThe script Color failed at the event start: boom',
      )
      expect(callouts[0].closest('fieldset')?.querySelector('legend')?.textContent).toContain('Color')
    })

    it('marks the item with no entity selected, and shows no callout', () => {
      draw({ fault })
      expect(items()[0].textContent).toContain('Script error')
      expect(container.querySelector('[data-slot="title"]')).toBeNull()
    })

    it('shows no badge and no callout with no fault', () => {
      draw({ selected: SAMPLE_ENTITY })
      expect(container.textContent).not.toContain('Script error')
    })

    it('shows no badge and no callout for a fault with no entity', () => {
      draw({ selected: SAMPLE_ENTITY, fault: { entity: '', component: '', text: 'The script update failed' } })
      expect(container.textContent).not.toContain('Script error')
    })
  })

  describe('a script fault', () => {
    const colorComponent = cid(SAMPLE_ENTITY, COLOR_TYPE)
    const fault = {
      entity: SAMPLE_ENTITY,
      component: colorComponent,
      text: 'The script Color failed at the event start: boom',
    }

    it('marks the item of the entity of the fault, and shows the callout in the group of its component', () => {
      draw({ selected: SAMPLE_ENTITY, fault })
      expect(items().map((item) => item.textContent)).toEqual([
        'Color, CounterScript errore_99969ed3',
        'Switche_5f0c1d2e',
      ])
      const callouts = container.querySelectorAll('[data-slot="title"]')
      expect(callouts).toHaveLength(1)
      expect(callouts[0].parentElement?.textContent).toBe(
        'Script errorThe script Color failed at the event start: boom',
      )
      expect(callouts[0].closest('fieldset')?.querySelector('legend')?.textContent).toContain('Color')
    })

    it('marks the item with no entity selected, and shows no callout', () => {
      draw({ fault })
      expect(items()[0].textContent).toContain('Script error')
      expect(container.querySelector('[data-slot="title"]')).toBeNull()
    })

    it('shows no badge and no callout with no fault', () => {
      draw({ selected: SAMPLE_ENTITY })
      expect(container.textContent).not.toContain('Script error')
    })

    it('shows no badge and no callout for a fault with no entity', () => {
      draw({ selected: SAMPLE_ENTITY, fault: { entity: '', component: '', text: 'The script update failed' } })
      expect(container.textContent).not.toContain('Script error')
    })
  })

  describe('the select Model and the workbench model', () => {
    const SPRITE_TYPE = 'ct_7c1e2d3f-4a5b-4c6d-8e7f-9a0b1c2d3e4f'
    const IMAGE_FIELD = 'fld_8d2f3e4a-5b6c-4d7e-9f8a-0b1c2d3e4f5a'
    const CAPTION_TYPE = 'ct_9e3a4b5c-6d7e-4f8a-9b0c-1d2e3f4a5b6c'
    const CAPTION_FIELD = 'fld_0f4b5c6d-7e8f-4a9b-8c0d-2e3f4a5b6c7d'
    const GENERATOR_TYPE = 'ct_2b3c4d5e-6f7a-4b8c-9d0e-1f2a3b4c5d6e'
    const TARGET = 'fld_3c4d5e6f-7a8b-4c9d-8e0f-2a3b4c5d6e7f'
    const GENERATOR_ENTITY = 'e_5e6f7a8b-9c0d-4e1f-8a2b-4c5d6e7f8a9b'
    const GENERATOR_COMPONENT = 'c_4d5e6f7a-8b9c-4d0e-9f1a-3b4c5d6e7f8a'
    const SPRITE_COMPONENT = 'c_9d8c7b6a-5f4e-4d3c-8b2a-1f0e9d8c7b6a'
    const CAPTION_COMPONENT = 'c_1a2b3c4d-5e6f-4a7b-8c9d-0e1f2a3b4c5d'
    const SPRITE_TEXT = 'Sprite · c_9d8c7b6a in asset Sprite · a_5f0e1d2c'

    type Requires = { name: string; type: 'bytes' | 'string'; accept?: string }[]
    const generatorType = (requires: Requires) => ({
      id: GENERATOR_TYPE,
      label: 'Generator',
      fields: [{ id: TARGET, label: 'target', type: 'component' as const, requires }],
    })
    const workbench = (requires: Requires, value?: string): Model => ({
      assets: [],
      definitions: [generatorType(requires)],
      entities: [
        {
          id: GENERATOR_ENTITY,
          enabled: true,
          components: [
            {
              id: GENERATOR_COMPONENT,
              type: GENERATOR_TYPE,
              enabled: true,
              fields: value === undefined ? {} : { [TARGET]: value },
            },
          ],
        },
      ],
    })
    const product: Model = {
      assets: [
        {
          id: 'a_5f0e1d2c-3b4a-4c5d-9e8f-7a6b5c4d3e2f',
          enabled: true,
          components: [{ id: SPRITE_COMPONENT, type: SPRITE_TYPE, enabled: true, fields: {} }],
        },
      ],
      definitions: [
        {
          id: SPRITE_TYPE,
          label: 'Sprite',
          fields: [{ id: IMAGE_FIELD, label: 'image', type: 'bytes', accept: ['image/*'] }],
        },
        { id: CAPTION_TYPE, label: 'Caption', fields: [{ id: CAPTION_FIELD, label: 'image', type: 'string' }] },
        { id: COLOR_TYPE, label: 'Color', fields: [{ id: COLOR_FIELD, label: 'color', type: 'string' }] },
        { id: COUNTER_TYPE, label: 'Counter', fields: [{ id: COUNT_FIELD, label: 'count', type: 'number' }] },
      ],
      entities: [
        {
          id: SAMPLE_ENTITY,
          enabled: true,
          components: [
            comp(SAMPLE_ENTITY, COUNTER_TYPE, { [COUNT_FIELD]: 0 }),
            comp(SAMPLE_ENTITY, COLOR_TYPE, { [COLOR_FIELD]: '#1d4ed8' }),
            { id: CAPTION_COMPONENT, type: CAPTION_TYPE, enabled: true, fields: { [CAPTION_FIELD]: 'hero' } },
          ],
        },
      ],
    }
    const IMAGE: Requires = [{ name: 'image', type: 'bytes', accept: 'image/*' }]

    const drawWorkbench = (wb: Model, props: Partial<ProductPanelProps> = {}) => {
      draw({
        model: wb,
        scope: [
          { store: 'store', model: wb },
          { store: 'product', model: product },
        ],
        source: 'workbench',
        selected: GENERATOR_ENTITY,
        ...props,
      })
    }
    const labelled = (name: string) =>
      Array.from(container.querySelectorAll('label')).find((candidate) => candidate.textContent === name)?.control
    const modelTrigger = () => labelled('Model') as HTMLButtonElement | null | undefined
    const targetSelect = () => labelled('target') as HTMLSelectElement
    const groups = (select: HTMLSelectElement) =>
      Array.from(select.querySelectorAll('optgroup')).map((group) => ({
        label: group.label,
        options: Array.from(group.querySelectorAll('option')).map((option) => option.textContent),
      }))

    it('shows the select Model with the accessible name Model, at Game, above the list', () => {
      draw()
      const trigger = modelTrigger()
      expect(trigger?.getAttribute('role')).toBe('combobox')
      expect(trigger?.textContent).toBe('Game')
      const list = container.querySelector('nav')
      expect(list?.parentElement?.contains(trigger ?? null)).toBe(true)
      expect(trigger?.compareDocumentPosition(list as Element)).toBe(Node.DOCUMENT_POSITION_FOLLOWING)
    })

    it('offers Game and Workbench (tools), and reports the selection with onSource', () => {
      const onSource = vi.fn()
      draw({ onSource })
      pressElement(modelTrigger() as HTMLButtonElement)
      const choices = Array.from(document.querySelectorAll('[role="option"]'))
      expect(choices.map((option) => option.textContent)).toEqual(['Game', 'Workbench (tools)'])
      pressElement(choices[1])
      expect(onSource).toHaveBeenCalledExactlyOnceWith('workbench')
    })

    it('shows Workbench (tools) and the entities of the model of the panel when the source is workbench', () => {
      drawWorkbench(workbench(IMAGE))
      expect(modelTrigger()?.textContent).toBe('Workbench (tools)')
      expect(items().map((item) => item.textContent)).toEqual(['Generatore_5e6f7a8b'])
    })

    const warning = 'These are the entities of the workbench itself. A change here changes the tool and not the game.'

    it('shows the callout at the top of the panel when the source is workbench', () => {
      drawWorkbench(workbench(IMAGE))
      expect(container.firstElementChild?.firstElementChild?.textContent).toBe(warning)
    })

    it('shows no callout when the source is product', () => {
      draw()
      expect(container.textContent).not.toContain(warning)
    })

    it('shows the zero state of the inspector with no selection of the workbench model', () => {
      drawWorkbench(workbench(IMAGE), { selected: undefined })
      expect(container.textContent).toContain('Select an entity or an asset to change it.')
    })

    it('gives a field of the workbench the group Product with only the Sprite option', () => {
      drawWorkbench(workbench(IMAGE))
      expect(groups(targetSelect())).toEqual([{ label: 'Product', options: [SPRITE_TEXT] }])
    })

    it('gives the option of a component of an entity the name and the short ID of the entity', () => {
      drawWorkbench(workbench([{ name: 'image', type: 'string' }]))
      expect(groups(targetSelect())).toEqual([
        { label: 'Product', options: ['Caption · c_1a2b3c4d in Counter, Color, Caption · e_99969ed3'] },
      ])
    })

    it('shows the value of a component field as the selected option, with no error', () => {
      drawWorkbench(workbench(IMAGE, SPRITE_COMPONENT))
      const select = targetSelect()
      expect(select.value).toBe(SPRITE_COMPONENT)
      expect(select.hasAttribute('aria-invalid')).toBe(false)
    })

    it('shows the option No value for a component field with no value', () => {
      drawWorkbench(workbench(IMAGE))
      expect(targetSelect().selectedOptions[0].textContent).toBe('No value')
      expect(container.textContent).toContain('no value')
    })

    it('shows the error state for a value that names no component', () => {
      drawWorkbench(workbench(IMAGE, 'c_00000000-0000-4000-8000-000000000000'))
      expect(targetSelect().getAttribute('aria-invalid')).toBe('true')
      expect(container.textContent).toContain(
        'The reference is not valid: no component has the ID c_00000000-0000-4000-8000-000000000000. Select a different component.',
      )
    })

    it('shows the error state for a target that does not meet the requirement', () => {
      drawWorkbench(workbench([{ name: 'picture', type: 'bytes', accept: 'image/*' }], SPRITE_COMPONENT))
      expect(targetSelect().getAttribute('aria-invalid')).toBe('true')
      expect(container.textContent).toContain(
        'The reference is not valid: Sprite · c_9d8c7b6a has no field "picture" of the type "bytes" that accepts "image/*". Select a different component.',
      )
    })

    it('gives a field of the product no group label and only the components of the product', () => {
      const own: Model = {
        ...product,
        definitions: [...product.definitions, generatorType(IMAGE)],
        entities: [
          {
            id: GENERATOR_ENTITY,
            enabled: true,
            components: [{ id: GENERATOR_COMPONENT, type: GENERATOR_TYPE, enabled: true, fields: {} }],
          },
        ],
      }
      draw({ model: own, scope: [{ store: 'product', model: own }], source: 'product', selected: GENERATOR_ENTITY })
      expect(groups(targetSelect())).toEqual([])
      expect(Array.from(targetSelect().options).map((option) => option.textContent)).toEqual(['No value', SPRITE_TEXT])
    })

    it('builds the component fields of each component from its own value', () => {
      const wb = workbench(IMAGE, SPRITE_COMPONENT)
      const twice: Model = {
        ...wb,
        entities: [
          {
            ...wb.entities[0],
            components: [
              ...wb.entities[0].components,
              { id: 'c_4d5e6f7a-8b9c-4d0e-9f1a-3b4c5d6e7f99', type: GENERATOR_TYPE, enabled: true, fields: {} },
            ],
          },
        ],
      }
      drawWorkbench(twice)
      expect(Array.from(container.querySelectorAll('select')).map((select) => select.value)).toEqual([
        SPRITE_COMPONENT,
        '',
      ])
    })
  })

  describe('an asset field', () => {
    const FRAME_TYPE = 'ct_frame'
    const PICTURE = 'fld_picture'
    const ASSET = 'a_5f0e1d2c-3b4a-4c5d-9e8f-7a6b5c4d3e2f'
    const withAsset: Model = {
      assets: [{ id: ASSET, enabled: true, components: [comp(ASSET, FRAME_TYPE)] }],
      definitions: [{ id: FRAME_TYPE, label: 'Frame', fields: [{ id: PICTURE, label: 'picture', type: 'asset' }] }],
      entities: [
        { id: SWITCH_ENTITY, enabled: true, components: [comp(SWITCH_ENTITY, FRAME_TYPE, { [PICTURE]: ASSET })] },
      ],
    }

    it('gives the select of the field the assets of the model of the panel', () => {
      draw({ model: withAsset, scope: [{ store: 'product', model: withAsset }], selected: SWITCH_ENTITY })
      const select = container.querySelector('select')
      expect(Array.from(select?.options ?? []).map((option) => option.textContent)).toEqual(['Frame · a_5f0e1d2c'])
      expect(select?.selectedOptions[0]?.textContent).toBe('Frame · a_5f0e1d2c')
    })
  })

  describe('an asset-list field', () => {
    const GEN_TYPE = 'ct_generator'
    const IMG_TYPE = 'ct_img'
    const HASH = `sha256-${'5'.repeat(64)}`
    const ONE = 'a_5f0e1d2c-0001'
    const TWO = 'a_77aa12bc-0002'
    const SOUND_ONLY = 'a_99bb34de-0003'
    const image = (id: string, hash: string) => ({
      id,
      enabled: true,
      components: [{ id: `c_${id}`, type: IMG_TYPE, enabled: true, fields: { fld_b: hash } }],
    })
    const withList: Model = {
      definitions: [
        {
          id: IMG_TYPE,
          label: 'Image',
          fields: [{ id: 'fld_b', label: 'bytes', type: 'bytes', accept: ['image/png'] }],
        },
        { id: 'ct_sound', label: 'Sound', fields: [] },
        {
          id: GEN_TYPE,
          label: 'Generator',
          fields: [{ id: 'fld_outputs', label: 'outputs', type: 'asset-list', requires: IMG_TYPE }],
        },
      ],
      assets: [
        image(ONE, HASH),
        image(TWO, HASH),
        { id: SOUND_ONLY, enabled: true, components: [comp(SOUND_ONLY, 'ct_sound')] },
      ],
      entities: [
        { id: SWITCH_ENTITY, enabled: true, components: [comp(SWITCH_ENTITY, GEN_TYPE, { fld_outputs: [ONE] })] },
      ],
    }
    const drawList = (props: Partial<ProductPanelProps> = {}) => {
      draw({ model: withList, scope: [{ store: 'product', model: withList }], selected: SWITCH_ENTITY, ...props })
    }

    it('shows the item with its thumbnail and an option for each asset that meets requires', () => {
      drawList({ bytesUrl: (value) => `/probe/${value}` })
      const row = container.querySelector('[role="group"]')
      expect(row?.querySelector('[data-item] img')?.getAttribute('src')).toBe(`/probe/${HASH}`)
      expect(Array.from(row?.querySelectorAll('select option') ?? []).map((option) => option.textContent)).toEqual([
        'Image · a_77aa12bc',
      ])
    })

    it('reads the assets of the model of the panel, not of the last model of the scope', () => {
      const OTHER = 'a_c0ffee00-0004'
      const elsewhere: Model = { ...withList, assets: [image(OTHER, HASH)], entities: [] }
      drawList({
        scope: [
          { store: 'store', model: withList },
          { store: 'product', model: elsewhere },
        ],
        source: 'workbench',
      })
      const row = container.querySelector('[role="group"]')
      expect(Array.from(row?.querySelectorAll('select option') ?? []).map((option) => option.textContent)).toEqual([
        'Image · a_77aa12bc',
      ])
      expect(row?.querySelector('[data-item]')?.textContent).toContain('a_5f0e1d2c')
    })

    it('counts the list item as a use in the assets section', () => {
      drawList()
      const section = container.querySelector('section[aria-label="Assets"]')
      expect(section?.textContent).toContain('1 use')
    })

    it('calls onChange with add-reference and remove-reference and the three keys', async () => {
      const onChange = vi.fn(() => Promise.resolve({ saved: true as const }))
      drawList({ onChange })
      const comp0 = withList.entities[0]?.components[0]?.id
      act(() => {
        Array.from(container.querySelectorAll<HTMLButtonElement>('[role="group"] button'))
          .find((button) => button.textContent === 'Add')
          ?.click()
      })
      await act(async () => {
        await Promise.resolve()
      })
      expect(onChange).toHaveBeenLastCalledWith({
        operation: 'add-reference',
        payload: { component: comp0, field: 'fld_outputs', reference: TWO },
      })
      act(() => {
        container.querySelector<HTMLButtonElement>('[data-item] button')?.click()
      })
      await act(async () => {
        await Promise.resolve()
      })
      expect(onChange).toHaveBeenLastCalledWith({
        operation: 'remove-reference',
        payload: { component: comp0, field: 'fld_outputs', reference: ONE },
      })
    })
  })

  describe('the assets section', () => {
    it('is a section named Assets below the entity list, with the zero state for no asset', () => {
      draw()
      const section = container.querySelector('section[aria-label="Assets"]')
      expect(section?.hasAttribute('data-assets')).toBe(true)
      expect(container.querySelector('nav')?.compareDocumentPosition(section as Node)).toBe(
        Node.DOCUMENT_POSITION_FOLLOWING,
      )
      expect(section?.textContent).toContain('No assets yet.')
    })

    it('gives bytesUrl to the thumbnails', () => {
      const hash = `sha256-${'3'.repeat(64)}`
      const withAsset: Model = {
        ...model,
        definitions: [
          ...model.definitions,
          {
            id: 'ct_img',
            label: 'Image',
            fields: [{ id: 'fld_b', label: 'bytes', type: 'bytes', accept: ['image/*'] }],
          },
        ],
        assets: [
          {
            id: 'a_5f0e1d2c-0000',
            enabled: true,
            components: [{ id: 'c_img', type: 'ct_img', enabled: true, fields: { fld_b: hash } }],
          },
        ],
      }
      draw({ model: withAsset, bytesUrl: (value) => `/probe/${value}` })
      expect(container.querySelector('section[aria-label="Assets"] img')?.getAttribute('src')).toBe(`/probe/${hash}`)
    })

    it('shows the last 8 assets again after a change of source and back', () => {
      const long: Model = {
        ...model,
        assets: Array.from({ length: 10 }, (_, index) => ({ id: `a_${index}`, enabled: true, components: [] })),
      }
      const shown = () => container.querySelectorAll('section[aria-label="Assets"] li').length
      draw({ model: long, source: 'workbench' })
      pressElement(container.querySelector('button[aria-label="Show all 10 assets"]') as Element)
      expect(shown()).toBe(10)

      draw({ model: long, source: 'product' })
      expect(shown()).toBe(8)
      draw({ model: long, source: 'workbench' })
      expect(shown()).toBe(8)
    })
  })

  describe('the run-only assets', () => {
    const TEXT = 'An asset with the badge Added in run is in the running game only. Stop removes it.'
    const saved = (count: number): Model => ({
      ...model,
      assets: Array.from({ length: count }, (_, index) => ({ id: `a_${index + 1}`, enabled: true, components: [] })),
    })
    const glow = { id: 'a_glow', label: 'Glow', shortId: 'a_glow', enabled: true, uses: 1, runOnly: true as const }
    const section = () => container.querySelector('section[aria-label="Assets"]')
    const options = () => Array.from(section()?.querySelectorAll('[role="option"]') ?? [])

    it('shows the run-only items after the items of the model, and counts them', () => {
      draw({ model: saved(2), run: 'running', liveAssets: [glow] })
      expect(options()).toHaveLength(3)
      expect(options().at(-1)?.textContent).toContain('Glow')
      expect(options().at(-1)?.textContent).toContain('Added in run')
      expect(options()[0]?.textContent).not.toContain('Added in run')
      expect(section()?.textContent).toContain('3')
    })

    it('shows the last 8 of 8 saved assets and one run-only asset', () => {
      draw({ model: saved(8), run: 'running', liveAssets: [glow] })
      expect(options()).toHaveLength(8)
      expect(options().at(-1)?.textContent).toContain('Glow')
      expect(options()[0]?.textContent).not.toContain('a_1')
      expect(options()[0]?.textContent).toContain('a_2')
      expect(section()?.textContent).toContain('8 of 9 shown')
      expect(section()?.querySelector('button[aria-label="Show all 9 assets"]')).not.toBeNull()
    })

    it('shows no run-only item with the source `workbench`', () => {
      draw({ model: saved(2), run: 'running', liveAssets: [glow], source: 'workbench' })
      expect(options()).toHaveLength(2)
      expect(section()?.textContent).not.toContain('Added in run')
    })

    it('adds the text to the run mark with `run` and one run-only item', () => {
      draw({ model: saved(1), run: 'running', liveAssets: [glow] })
      expect(container.textContent).toContain(TEXT)
      draw({ model: saved(1), run: 'paused', liveAssets: [glow] })
      expect(container.textContent).toContain(TEXT)
    })

    it('adds no text with an empty `liveAssets`', () => {
      draw({ model: saved(1), run: 'running', liveAssets: [] })
      expect(container.textContent).not.toContain(TEXT)
      draw({ model: saved(1), run: 'running' })
      expect(container.textContent).not.toContain(TEXT)
    })

    it('adds no text and no item with no `run`', () => {
      draw({ model: saved(1), liveAssets: [glow] })
      expect(container.textContent).not.toContain(TEXT)
      expect(section()?.textContent).not.toContain('Added in run')
    })
  })

  describe('an image-list field', () => {
    const SNAP_TYPE = 'ct_snap'
    const IMG_TYPE = 'ct_img'
    const HASH = `sha256-${'5'.repeat(64)}`
    const OTHER_HASH = `sha256-${'6'.repeat(64)}`
    const ONE = 'a_5f0e1d2c-0001'
    const SOUND_ONLY = 'a_99bb34de-0003'
    const image = (id: string, hash: string) => ({
      id,
      enabled: true,
      components: [{ id: `c_${id}`, type: IMG_TYPE, enabled: true, fields: { fld_b: hash } }],
    })
    const withImages: Model = {
      definitions: [
        {
          id: IMG_TYPE,
          label: 'Image',
          fields: [{ id: 'fld_b', label: 'bytes', type: 'bytes', accept: ['image/png'] }],
        },
        { id: 'ct_sound', label: 'Sound', fields: [] },
        { id: SNAP_TYPE, label: 'Snap', fields: [{ id: 'fld_images', label: 'images', type: 'image-list' }] },
      ],
      assets: [image(ONE, HASH), { id: SOUND_ONLY, enabled: true, components: [comp(SOUND_ONLY, 'ct_sound')] }],
      entities: [
        {
          id: SWITCH_ENTITY,
          enabled: true,
          components: [
            comp(SWITCH_ENTITY, SNAP_TYPE, {
              fld_images: [
                { image: OTHER_HASH, candidate: ONE, notes: {} },
                { image: HASH, notes: { changed: 12 } },
              ],
            }),
          ],
        },
      ],
    }
    const drawImages = (props: Partial<ProductPanelProps> = {}) => {
      draw({
        model: withImages,
        scope: [{ store: 'product', model: withImages }],
        selected: SWITCH_ENTITY,
        bytesUrl: (value) => `/probe/${value}`,
        ...props,
      })
    }

    it('shows the items with their images, and the text of the candidate', () => {
      drawImages()
      const items = Array.from(container.querySelectorAll('ol [data-item]'))
      expect(items.map((item) => item.querySelector('img')?.getAttribute('src'))).toEqual([
        `/probe/${OTHER_HASH}`,
        `/probe/${HASH}`,
      ])
      expect(items[0]?.textContent).toContain('Image')
      expect(items[0]?.textContent).toContain('a_5f0e1d2c')
      expect(items[1]?.textContent).toContain('no candidate')
    })

    it('counts the candidate as a use in the assets section', () => {
      drawImages()
      const section = container.querySelector('section[aria-label="Assets"]')
      expect(section?.textContent).toContain('1 use')
    })

    it('calls onClear with the component and the field', async () => {
      const onClear = vi.fn(() => Promise.resolve({ saved: true as const }))
      drawImages({ onClear })
      act(() => {
        container.querySelector<HTMLButtonElement>('button[aria-label="Clear images"]')?.click()
      })
      await act(async () => {
        await Promise.resolve()
      })
      expect(onClear).toHaveBeenCalledTimes(1)
    })

    it('returns a long list to the last 8 items when the inspector shows another entity', () => {
      const OTHER_ENTITY = 'e_5f0c1d2e-dddd-eeee'
      const longList = (entity: string) => ({
        ...comp(entity, SNAP_TYPE, {
          fld_images: Array.from({ length: 20 }, () => ({ image: HASH, notes: {} })),
        }),
        id: 'c_shared_snap',
      })
      const longModel: Model = {
        ...withImages,
        entities: [
          { id: SWITCH_ENTITY, enabled: true, components: [longList(SWITCH_ENTITY)] },
          { id: OTHER_ENTITY, enabled: true, components: [longList(OTHER_ENTITY)] },
        ],
      }
      const toggle = () => container.querySelector<HTMLButtonElement>('button[aria-controls]')
      const count = () => container.querySelectorAll('ol [data-item]').length
      drawImages({ model: longModel, scope: [{ store: 'product', model: longModel }] })
      expect(count()).toBe(8)
      act(() => {
        toggle()?.click()
      })
      expect(count()).toBe(20)
      drawImages({ model: longModel, scope: [{ store: 'product', model: longModel }], selected: OTHER_ENTITY })
      expect(count()).toBe(8)
      expect(toggle()?.textContent).toBe('Show all 20')
      expect(toggle()?.getAttribute('aria-expanded')).toBe('false')
    })
  })

  describe('two coins with no name', () => {
    const COIN = 'ct_coin'
    const HOLDER = 'ct_holder'
    const COIN_1 = 'e_c0100001-aaaa'
    const COIN_2 = 'e_c0200002-bbbb'
    const HOLDER_1 = 'e_d0300003-cccc'
    const coins: Model = {
      assets: [],
      definitions: [
        { id: COIN, label: 'Coin', fields: [] },
        {
          id: HOLDER,
          label: 'Holder',
          fields: [
            { id: 'fld_one', label: 'one', type: 'reference' },
            { id: 'fld_many', label: 'many', type: 'reference-list' },
            { id: 'fld_part', label: 'part', type: 'component' },
          ],
        },
      ],
      entities: [
        { id: COIN_1, enabled: true, components: [comp(COIN_1, COIN)] },
        { id: COIN_2, enabled: true, components: [comp(COIN_2, COIN)] },
        { id: HOLDER_1, enabled: true, components: [comp(HOLDER_1, HOLDER, { fld_many: [COIN_2] })] },
      ],
    }
    const drawCoins = (selected: string) => {
      draw({
        model: coins,
        scope: [{ store: 'product', model: coins }],
        selected,
        onChange: () => Promise.resolve({ saved: true as const }),
      })
    }
    const control = (name: string) =>
      Array.from(container.querySelectorAll('label')).find((candidate) => candidate.textContent === name)
        ?.control as HTMLSelectElement
    const optionTexts = (select: HTMLSelectElement | null | undefined) =>
      Array.from(select?.options ?? []).map((option) => option.textContent)

    it('numbers the list and the heading', () => {
      drawCoins(COIN_2)
      expect(items().map((item) => item.textContent)).toEqual([
        'Coine_c0100001',
        'Coin 2e_c0200002',
        'Holdere_d0300003',
      ])
      expect(container.querySelector('h2')?.textContent).toBe('Coin 2')
    })

    it('numbers the options and the items of the reference fields and the owner of a component option', () => {
      drawCoins(HOLDER_1)
      expect(optionTexts(control('one'))).toContain('Coin · e_c0100001')
      expect(optionTexts(control('one'))).toContain('Coin 2 · e_c0200002')
      expect(optionTexts(container.querySelector<HTMLSelectElement>('[aria-label="Add to many"]'))).toEqual([
        'Coin · e_c0100001',
        'Holder · e_d0300003',
      ])
      expect(container.querySelector('[data-item]')?.textContent).toContain('Coin 2')
      expect(optionTexts(control('part'))).toContain(`Coin · ${cid(COIN_2, COIN).slice(0, 10)} in Coin 2 · e_c0200002`)
    })
  })

  describe('a component-list field', () => {
    const PIPELINE_TYPE = 'ct_pipeline'
    const FILE_TYPE = 'ct_file'
    const FLIP_TYPE = 'ct_flip'
    const PIPE_ENTITY = 'e_5f0c1d2e-eeee-ffff'
    const FILE_STAGE = cid(PIPE_ENTITY, FILE_TYPE)
    const FLIP_STAGE = cid(PIPE_ENTITY, FLIP_TYPE)
    const MISSING = 'c_00000000-0000-4000-8000-000000000000'
    const withStages: Model = {
      assets: [],
      definitions: [
        { id: FILE_TYPE, label: 'File', fields: [] },
        { id: FLIP_TYPE, label: 'Flip', fields: [] },
        {
          id: PIPELINE_TYPE,
          label: 'Pipeline',
          fields: [{ id: 'fld_stages', label: 'stages', type: 'component-list' }],
        },
      ],
      entities: [
        {
          id: PIPE_ENTITY,
          enabled: true,
          components: [
            comp(PIPE_ENTITY, FILE_TYPE),
            comp(PIPE_ENTITY, FLIP_TYPE),
            comp(PIPE_ENTITY, PIPELINE_TYPE, { fld_stages: [FILE_STAGE, FLIP_STAGE, MISSING] }),
          ],
        },
      ],
    }
    const drawStages = (props: Partial<ProductPanelProps> = {}) => {
      draw({
        model: withStages,
        scope: [{ store: 'product', model: withStages }],
        selected: PIPE_ENTITY,
        ...props,
      })
    }
    const lines = () => Array.from(container.querySelectorAll('ol li')).map((line) => line.textContent)
    const textOf = (type: string, label: string) =>
      `${label} · ${cid(PIPE_ENTITY, type).slice(0, 10)} in File, Flip, Pipeline · e_5f0c1d2e`

    it('shows the text of each of three components, and `Not found` for an ID with no component', () => {
      drawStages()
      expect(lines()).toEqual([textOf(FILE_TYPE, 'File'), textOf(FLIP_TYPE, 'Flip'), 'Not found'])
    })

    it('shows the texts of the items of the live value in the run mode', () => {
      drawStages({ run: 'running', live: { [cid(PIPE_ENTITY, PIPELINE_TYPE)]: { fld_stages: [FLIP_STAGE] } } })
      expect(lines()).toEqual([textOf(FLIP_TYPE, 'Flip')])
      expect(container.textContent).toContain('Saved value: 3 items')
    })
  })

  describe('names and asset files', () => {
    const ROOM = 'ct_room'
    const LINKS = 'ct_links'
    const FIRST_ROOM = 'e_0a1b2c3d-0001'
    const SECOND_ROOM = 'e_1b2c3d4e-0002'
    const RING = 'a_3d4e5f60-0003'
    const MOON = 'a_4e5f6071-0004'
    const HASH = `sha256-${'7'.repeat(64)}`
    const named: Model = {
      definitions: [
        { id: ROOM, label: 'Room', fields: [{ id: 'fld_name', label: 'Name', type: 'string' }] },
        { id: 'ct_image', label: 'Image', fields: [] },
        {
          id: LINKS,
          label: 'Links',
          fields: [
            { id: 'fld_rooms', label: 'rooms', type: 'reference-list' },
            { id: 'fld_next', label: 'next', type: 'reference' },
            { id: 'fld_picture', label: 'picture', type: 'asset' },
            { id: 'fld_outputs', label: 'outputs', type: 'asset-list' },
            { id: 'fld_images', label: 'images', type: 'image-list' },
            { id: 'fld_target', label: 'target', type: 'component' },
          ],
        },
      ],
      assets: [
        { id: RING, enabled: true, components: [comp(RING, 'ct_image')] },
        { id: MOON, enabled: true, components: [comp(MOON, 'ct_image')] },
      ],
      entities: [
        { id: FIRST_ROOM, enabled: true, components: [comp(FIRST_ROOM, ROOM, { fld_name: 'First room' })] },
        {
          id: SECOND_ROOM,
          enabled: true,
          components: [
            comp(SECOND_ROOM, ROOM, { fld_name: 'Second room' }),
            comp(SECOND_ROOM, LINKS, {
              fld_rooms: [FIRST_ROOM],
              fld_next: FIRST_ROOM,
              fld_picture: RING,
              fld_outputs: [RING],
              fld_images: [{ image: HASH, candidate: RING, notes: {} }],
            }),
          ],
        },
      ],
    }
    const files = { product: { [RING]: ['assets/ring.png'], [MOON]: ['assets/moon.png'] } }
    const drawNamed = (props: Partial<ProductPanelProps> = {}) => {
      draw({
        model: named,
        scope: [{ store: 'product', model: named }],
        selected: SECOND_ROOM,
        onChange: () => Promise.resolve({ saved: true as const }),
        files,
        ...props,
      })
    }
    const control = (name: string) =>
      Array.from(container.querySelectorAll('label')).find((candidate) => candidate.textContent === name)
        ?.control as HTMLSelectElement
    const optionTexts = (select: HTMLSelectElement | null | undefined) =>
      Array.from(select?.options ?? []).map((option) => option.textContent)
    const addTo = (field: string) => container.querySelector<HTMLSelectElement>(`[aria-label="Add to ${field}"]`)
    const labels = () =>
      Array.from(container.querySelectorAll('[data-asset-label]')).map((element) => element.textContent)

    it('shows the names in the list and the heading, and keeps the type labels of the groups', () => {
      drawNamed()
      expect(items().map((item) => item.textContent)).toEqual(['First roome_0a1b2c3d', 'Second roome_1b2c3d4e'])
      expect(container.querySelector('h2')?.textContent).toBe('Second room')
      expect(Array.from(container.querySelectorAll('legend')).map((legend) => legend.textContent)).toEqual([
        expect.stringContaining('Room'),
        expect.stringContaining('Links'),
      ])
      expect(container.querySelector('[aria-label^="Room "][aria-label$=" enabled"]')).not.toBeNull()
    })

    it('gives the Remove buttons the name or the text of the item', () => {
      drawNamed()
      expect(container.querySelector('button[aria-label="Remove First room · e_0a1b2c3d"]')).not.toBeNull()
      expect(container.querySelector('button[aria-label="Remove ring · a_3d4e5f60"]')).not.toBeNull()
    })

    it('gives the names to the reference options', () => {
      drawNamed()
      expect(optionTexts(control('next'))).toContain('First room · e_0a1b2c3d')
      expect(optionTexts(addTo('rooms'))).toEqual(['Second room · e_1b2c3d4e'])
    })

    it('gives the stems of the files to each place of an asset', () => {
      drawNamed()
      expect(labels()).toEqual(['ring', 'moon'])
      expect(optionTexts(control('picture'))).toEqual(['ring · a_3d4e5f60', 'moon · a_4e5f6071'])
      expect(optionTexts(addTo('outputs'))).toEqual(['moon · a_4e5f6071'])
      expect(container.querySelector('ol [data-item]')?.textContent).toContain('ring')
      expect(optionTexts(control('target'))).toContainEqual(expect.stringMatching(/in asset ring · a_3d4e5f60$/))
      expect(optionTexts(control('target'))).toContainEqual(expect.stringMatching(/in First room · e_0a1b2c3d$/))
    })

    it('takes the files of the store of the model of the panel', () => {
      drawNamed({
        scope: [{ store: 'store', model: named }],
        source: 'workbench',
        files: { ...files, store: { [RING]: ['assets/star.png'] } },
      })
      expect(labels()).toEqual(['star', 'Image'])
      expect(optionTexts(control('picture'))).toEqual(['star · a_3d4e5f60', 'Image · a_4e5f6071'])
    })

    it('shows the wait of a script together with the names of the entities and the assets', () => {
      drawNamed({ waiting: [{ componentType: LINKS, text: 'The script Links waits.' }] })
      expect(items().map((item) => item.querySelector('[data-entity-name]')?.textContent)).toEqual([
        'First room',
        'Second room',
      ])
      expect(items().map((item) => item.textContent.includes('Script waits'))).toEqual([false, true])
      const callout = container.querySelector('[data-slot="title"]')
      expect(callout?.parentElement?.textContent).toBe('Script waitsThe script Links waits.')
      expect(callout?.closest('fieldset')?.querySelector('legend')?.textContent).toContain('Links')
      expect(labels()).toEqual(['ring', 'moon'])
      expect(optionTexts(control('picture'))).toEqual(['ring · a_3d4e5f60', 'moon · a_4e5f6071'])
    })

    it('shows the labels of the component types with no prop files', () => {
      drawNamed({ files: undefined })
      expect(labels()).toEqual(['Image', 'Image'])
    })
  })

  describe('an asset selected', () => {
    const RING = 'a_3d4e5f60-0003'
    const MOON = 'a_4e5f6071-0004'
    const HASH = `sha256-${'7'.repeat(64)}`
    const IMAGE = 'ct_image'
    const BYTES = 'fld_bytes'
    const withAssets: Model = {
      ...model,
      definitions: [
        ...model.definitions,
        { id: IMAGE, label: 'Image', fields: [{ id: BYTES, label: 'bytes', type: 'bytes', accept: ['image/*'] }] },
      ],
      assets: [
        { id: RING, enabled: true, components: [comp(RING, IMAGE, { [BYTES]: HASH })] },
        { id: MOON, enabled: true, components: [comp(MOON, IMAGE)] },
      ],
    }
    const drawAsset = (props: Partial<ProductPanelProps> = {}) => {
      draw({
        model: withAssets,
        scope: [{ store: 'product', model: withAssets }],
        files: { product: { [RING]: ['assets/ring.png'] } },
        selectedAsset: RING,
        ...props,
      })
    }
    const options = () => Array.from(container.querySelectorAll('[role="option"]'))
    const settle = () =>
      act(async () => {
        await Promise.resolve()
      })

    it('shows the asset in the inspector with its label, full ID, header, and groups', () => {
      drawAsset({ assetEntry: { mediaType: 'image/png', size: 10, width: 2, height: 2 } })
      expect(container.querySelector('h2')?.textContent).toBe('ring')
      expect(container.querySelector('section[aria-label="ring"]')?.textContent).toContain(RING)
      expect(container.querySelector('dl')?.textContent).toContain('image/png')
      expect(container.querySelector('dl')?.textContent).toContain('2 \u00d7 2 px')
      expect(container.querySelector('input[aria-label="Asset enabled"]')).not.toBeNull()
      expect(Array.from(container.querySelectorAll('legend')).map((legend) => legend.textContent)).toEqual([
        `Image ${cid(RING, IMAGE).slice(0, 10)}`,
      ])
      expect(container.querySelector('[data-assets] img')?.getAttribute('src')).toBe(`/bytes/${HASH}`)
    })

    it('marks the option of the selected asset and no item of the entity list', () => {
      drawAsset()
      expect(options().map((option) => option.getAttribute('aria-selected'))).toEqual(['true', 'false'])
      expect(items().map((item) => item.getAttribute('aria-current'))).toEqual([null, null])
    })

    it('shows the zero state when the selected asset does not exist', () => {
      drawAsset({ selectedAsset: 'a_missing' })
      expect(container.textContent).toContain('Select an entity or an asset to change it.')
    })

    it('calls onSelectAsset with the ID of a clicked option', () => {
      const onSelectAsset = vi.fn()
      drawAsset({ selectedAsset: undefined, onSelectAsset })
      pressElement(options()[1])
      expect(onSelectAsset).toHaveBeenCalledExactlyOnceWith(MOON)
    })

    it('calls onChange with a set-asset-enabled payload', async () => {
      const onChange = vi.fn(() => Promise.resolve({ saved: true as const }))
      drawAsset({ onChange })
      act(() => {
        container.querySelector<HTMLInputElement>('input[aria-label="Asset enabled"]')?.click()
      })
      await settle()
      expect(onChange).toHaveBeenCalledExactlyOnceWith({
        operation: 'set-asset-enabled',
        payload: { asset: RING, enabled: false },
      })
    })

    it('calls onChange with a set-field payload of a component of the asset', async () => {
      const onChange = vi.fn(() => Promise.resolve({ saved: true as const }))
      drawAsset({ onChange })
      const input = Array.from(container.querySelectorAll<HTMLInputElement>('input[type="text"]')).find(
        (element) => element.labels?.[0]?.textContent === 'bytes',
      )
      expect(input).toBeDefined()
      act(() => {
        Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')?.set?.call(
          input,
          `sha256-${'8'.repeat(64)}`,
        )
        input?.dispatchEvent(new Event('input', { bubbles: true }))
      })
      act(() => {
        input?.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true }))
      })
      await settle()
      expect(onChange).toHaveBeenCalledExactlyOnceWith({
        operation: 'set-field',
        payload: { component: cid(RING, IMAGE), field: BYTES, value: `sha256-${'8'.repeat(64)}` },
      })
    })

    it('disables the check box and the rows with no onChange', () => {
      drawAsset()
      const controls = Array.from(container.querySelectorAll<HTMLInputElement>('section[aria-label="ring"] input'))
      expect(controls.length).toBeGreaterThan(1)
      expect(controls.every((control) => control.disabled)).toBe(true)
    })

    it('shows no callout of a script in the inspector of an asset', () => {
      drawAsset({
        fault: { entity: RING, component: cid(RING, IMAGE), text: 'boom' },
        waiting: [{ componentType: IMAGE, text: 'waits' }],
      })
      expect(container.querySelector('[data-slot="title"]')).toBeNull()
    })

    it('keys the inspector by the kind and the ID', async () => {
      const same: Model = {
        ...withAssets,
        entities: [{ id: RING, enabled: true, components: [] }],
      }
      const onChange = vi.fn(() => Promise.resolve({ saved: false as const, reason: 'No.' }))
      draw({
        model: same,
        scope: [{ store: 'product', model: same }],
        selected: RING,
        onChange,
      })
      act(() => {
        container.querySelector<HTMLInputElement>('input[aria-label="Entity enabled"]')?.click()
      })
      await settle()
      expect(container.querySelector('[role="alert"]')?.textContent).toContain('No.')
      draw({
        model: same,
        scope: [{ store: 'product', model: same }],
        selected: undefined,
        selectedAsset: RING,
        onChange,
      })
      expect(container.querySelector('input[aria-label="Asset enabled"]')).not.toBeNull()
      expect(container.querySelector('[role="alert"]')).toBeNull()
    })
  })

  it('keeps Delete in a string field of the inspector: it is not prevented and sends no input', () => {
    const NAME = 'fld_hero_name'
    const hero: Model = {
      assets: [],
      definitions: [{ id: 'ct_hero', label: 'Hero', fields: [{ id: NAME, label: 'name', type: 'string' }] }],
      entities: [
        { id: SAMPLE_ENTITY, enabled: true, components: [comp(SAMPLE_ENTITY, 'ct_hero', { [NAME]: 'Hero' })] },
        { id: SWITCH_ENTITY, enabled: true, components: [] },
      ],
    }
    const onChange = vi.fn(() => Promise.resolve({ saved: true as const }))
    draw({ model: hero, scope: [{ store: 'product', model: hero }], selected: SAMPLE_ENTITY, onChange })
    const input = Array.from(container.querySelectorAll<HTMLTextAreaElement>('textarea')).find(
      (element) => element.value === 'Hero',
    )
    expect(input).toBeDefined()
    act(() => {
      input?.focus()
      input?.setSelectionRange(2, 2)
    })
    const event = new KeyboardEvent('keydown', { key: 'Delete', bubbles: true, cancelable: true })
    act(() => {
      input?.dispatchEvent(event)
    })
    expect(event.defaultPrevented).toBe(false)
    expect(document.activeElement).toBe(input)
    expect(input?.value).toBe('Hero')
    expect(onChange).not.toHaveBeenCalled()
    expect(items()).toHaveLength(2)
  })

  describe('Ctrl+F', () => {
    const key = (target: Element, init: KeyboardEventInit): KeyboardEvent => {
      const event = new KeyboardEvent('keydown', { bubbles: true, cancelable: true, ...init })
      act(() => {
        target.dispatchEvent(event)
      })
      return event
    }
    const box = () => container.querySelector<HTMLInputElement>('input[aria-label="Filter entities"]')
    const field = () => container.querySelector<HTMLInputElement>('fieldset input[type="checkbox"]')

    it('puts the focus in the filter box from the inspector, selects its text, and prevents the default', () => {
      draw({ selected: SAMPLE_ENTITY })
      const input = box()
      expect(input).not.toBeNull()
      act(() => {
        const set = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')?.set
        set?.call(input, 'coin')
        input?.dispatchEvent(new Event('input', { bubbles: true }))
      })
      const target = field()
      expect(target).not.toBeNull()
      target?.focus()
      const event = key(target as Element, { key: 'f', ctrlKey: true })
      expect(event.defaultPrevented).toBe(true)
      expect(document.activeElement).toBe(box())
      expect(box()?.selectionStart).toBe(0)
      expect(box()?.selectionEnd).toBe(4)
    })

    it('does the same for Cmd+F and for a capital F', () => {
      draw({ selected: SAMPLE_ENTITY })
      for (const init of [
        { key: 'f', metaKey: true },
        { key: 'F', ctrlKey: true },
      ]) {
        ;(document.activeElement as HTMLElement | null)?.blur()
        const event = key(field() as Element, init)
        expect(event.defaultPrevented).toBe(true)
        expect(document.activeElement).toBe(box())
      }
    })

    it('does nothing with no entity, with no filter box', () => {
      draw({ model: { ...model, entities: [] }, scope: [{ store: 'product', model: { ...model, entities: [] } }] })
      expect(box()).toBeNull()
      const event = key(container.querySelector('section') as Element, { key: 'f', ctrlKey: true })
      expect(event.defaultPrevented).toBe(false)
    })

    it('does nothing with Shift or Alt, or with no Ctrl or Cmd, or with another key', () => {
      draw({ selected: SAMPLE_ENTITY })
      for (const init of [
        { key: 'f', ctrlKey: true, shiftKey: true },
        { key: 'f', ctrlKey: true, altKey: true },
        { key: 'f' },
        { key: 'g', ctrlKey: true },
      ]) {
        const event = key(field() as Element, init)
        expect(event.defaultPrevented).toBe(false)
        expect(document.activeElement).not.toBe(box())
      }
    })
  })

  describe('a waiting script', () => {
    const OTHER_ENTITY = 'e_7a7a7a7a-bbbb-cccc'
    const two: Model = {
      ...model,
      entities: [
        ...model.entities,
        { id: OTHER_ENTITY, enabled: true, components: [comp(OTHER_ENTITY, COLOR_TYPE, {})] },
      ],
    }
    const waiting = [{ componentType: COLOR_TYPE, text: 'The script Color waits.' }]

    it('marks each entity with a component of the type, and shows the callout in its group', () => {
      draw({ model: two, selected: SAMPLE_ENTITY, waiting })
      expect(items().map((item) => item.textContent.includes('Script waits'))).toEqual([true, false, true])
      const callouts = container.querySelectorAll('[data-slot="title"]')
      expect(callouts).toHaveLength(1)
      expect(callouts[0].parentElement?.textContent).toBe('Script waitsThe script Color waits.')
      expect(callouts[0].closest('fieldset')?.querySelector('legend')?.textContent).toContain('Color')
    })

    it('shows no badge and no callout with no wait', () => {
      draw({ model: two, selected: SAMPLE_ENTITY, waiting: [] })
      expect(container.textContent).not.toContain('Script waits')
    })
  })
  describe('the section Component types', () => {
    const section = () => container.querySelector('section[aria-label="Component types"]')

    it('is between the entity list and the section Assets, with the button New component type', () => {
      draw()
      const list = container.querySelector('nav') as Element
      const assets = container.querySelector('section[aria-label="Assets"]') as Element
      expect(section()).not.toBeNull()
      expect(list.compareDocumentPosition(section() as Node) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
      expect((section() as Element).compareDocumentPosition(assets) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
      expect(section()?.textContent).toContain('Component types')
      expect(section()?.querySelector('[data-new-type]')?.textContent).toBe('New component type')
    })

    it('disables the button with no newType', () => {
      draw()
      expect(section()?.querySelector<HTMLButtonElement>('[data-new-type]')?.disabled).toBe(true)
    })

    describe('the list of the component types', () => {
      const rowIds = () =>
        Array.from(section()?.querySelectorAll('[data-type-row]') ?? []).map((row) => row.textContent)
      const sidecar = (type: string) => JSON.stringify({ componentType: type, props: {} })

      it('orders the section: title row, the button, the rows, the group, then Assets', () => {
        draw({
          code: {
            'scripts/Color.script.json': sidecar(COLOR_TYPE),
            'scripts/Orphan.script.json': sidecar('ct_none'),
          },
        })
        const parts = Array.from(
          container.querySelectorAll('[data-type-count], [data-new-type], [data-type-row], [data-loose-files]'),
        ).map((element) => Object.keys((element as HTMLElement).dataset)[0])
        expect(parts[0]).toBe('typeCount')
        expect(parts[1]).toBe('newType')
        expect(parts.at(-1)).toBe('looseFiles')
        expect(parts.filter((part) => part === 'typeRow')).toHaveLength(3)
        const assets = container.querySelector('section[aria-label="Assets"]') as Element
        expect(
          (section()?.querySelector('[data-loose-files]') as Element).compareDocumentPosition(assets) &
            Node.DOCUMENT_POSITION_FOLLOWING,
        ).toBeTruthy()
      })

      it('shows a row for each type, with the mark of its script', () => {
        draw({ code: { 'scripts/Color.script.json': sidecar(COLOR_TYPE) } })
        expect(rowIds()).toHaveLength(3)
        const color = section()?.querySelector(`[data-type-row="${COLOR_TYPE}"]`)
        expect(color?.textContent).toContain('Script')
      })

      it('shows no mark and no group with no code', () => {
        draw()
        expect(section()?.textContent).not.toContain('Script')
        expect(section()?.querySelector('[data-loose-files]')).toBeNull()
      })

      it('calls onOpenListType with the type of the row', () => {
        const onOpenListType = vi.fn()
        draw({ onOpenListType })
        pressElement(section()?.querySelector(`[data-type-row="${COUNTER_TYPE}"]`) as Element)
        expect(onOpenListType).toHaveBeenCalledExactlyOnceWith(COUNTER_TYPE)
      })

      it('shows the row of a new definition with no new mount', () => {
        draw()
        const before = section()?.querySelector('[data-new-type]')
        draw({
          model: { ...model, definitions: [...model.definitions, { id: 'ct_new', label: 'Zed', fields: [] }] },
        })
        expect(rowIds()).toHaveLength(4)
        expect(section()?.querySelector('[data-new-type]')).toBe(before)
      })
    })

    describe('the filter of the component types', () => {
      const box = () => section()?.querySelector<HTMLInputElement>('input[aria-label="Filter component types"]')
      const type = (text: string) => {
        const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')?.set
        act(() => {
          setter?.call(box(), text)
          box()?.dispatchEvent(new Event('input', { bubbles: true }))
        })
      }

      it('orders the section: title row, New component type, the box, the rows', () => {
        draw()
        const parts = Array.from(
          (section() as Element).querySelectorAll(
            '[data-type-count], [data-new-type], input[type="search"], [data-type-row]',
          ),
        ).map((element) => (element.tagName === 'INPUT' ? 'box' : Object.keys((element as HTMLElement).dataset)[0]))
        expect(parts).toEqual(['typeCount', 'newType', 'box', 'typeRow', 'typeRow', 'typeRow'])
      })

      it('filters the rows by the label', () => {
        draw()
        type('count')
        expect(section()?.querySelectorAll('[data-type-row]')).toHaveLength(1)
        expect(section()?.querySelector(`[data-type-row="${COUNTER_TYPE}"]`)).not.toBeNull()
      })

      it('clears the text when the source changes', () => {
        draw()
        type('count')
        draw({ source: 'workbench' })
        expect(box()?.value).toBe('')
        expect(section()?.querySelectorAll('[data-type-row]')).toHaveLength(3)
      })
    })

    it('sends the new label through newType and shows its form', async () => {
      const create = vi.fn(() => Promise.resolve({ ok: true as const }))
      draw({ newType: { create, labelError: () => undefined } })
      pressElement(section()?.querySelector('[data-new-type]') as Element)
      const input = section()?.querySelector('input') as HTMLInputElement
      act(() => {
        Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')?.set?.call(input, 'Player')
        input.dispatchEvent(new Event('input', { bubbles: true }))
      })
      pressElement(
        Array.from(section()?.querySelectorAll('button') ?? []).find((b) => b.textContent === 'Create') as Element,
      )
      await act(async () => {
        await new Promise((done) => setTimeout(done, 0))
      })
      expect(create).toHaveBeenCalledExactlyOnceWith('Player')
    })
  })

  describe('the run mark and the live values', () => {
    const counterId = cid(SAMPLE_ENTITY, COUNTER_TYPE)
    const live = { [counterId]: { [COUNT_FIELD]: 7 } }
    const count = () =>
      Array.from(container.querySelectorAll<HTMLInputElement>('input[type="text"]')).find(
        (input) => input.labels?.[0]?.textContent === 'count',
      )
    const callout = () => container.querySelector('[role="status"], [role="note"], [data-callout]')

    it('shows the mark Running, the texts, the live value, and the border', () => {
      draw({ selected: SAMPLE_ENTITY, run: 'running', live })
      expect(container.textContent).toContain('Running')
      expect(container.textContent).toContain('Running: the inspector shows live values.')
      expect(container.textContent).toContain('An edit changes the saved model and the running game.')
      expect(count()?.value).toBe('7')
      expect(container.textContent).toContain('Saved value: 0')
      expect(container.querySelector('section[class*="border-info"]')).not.toBeNull()
      expect(callout()).not.toBeNull()
    })

    it('shows the mark Paused', () => {
      draw({ selected: SAMPLE_ENTITY, run: 'paused', live })
      expect(container.textContent).toContain('Paused: the inspector shows live values.')
      expect(container.textContent).not.toContain('Running: the inspector')
    })

    it('shows no mark, no live value, and no border with no `run`', () => {
      draw({ selected: SAMPLE_ENTITY })
      expect(container.textContent).not.toContain('the inspector shows live values')
      expect(count()?.value).toBe('0')
      expect(container.querySelector('section[class*="border-info"]')).toBeNull()
    })

    it('shows no mark and no live value with the source `workbench`', () => {
      draw({ selected: SAMPLE_ENTITY, run: 'running', live, source: 'workbench' })
      expect(container.textContent).not.toContain('the inspector shows live values')
      expect(count()?.value).toBe('0')
      expect(container.textContent).not.toContain('Saved value')
      expect(container.querySelector('section[class*="border-info"]')).toBeNull()
    })

    it('calls onKeepLive with the component, the field, and the live value', async () => {
      const onKeepLive = vi.fn(() => Promise.resolve({ saved: true as const }))
      draw({ selected: SAMPLE_ENTITY, run: 'running', live, onKeepLive })
      const button = Array.from(container.querySelectorAll('button')).find(
        (b) => b.ariaLabel === 'Keep live value of count',
      )
      pressElement(button as Element)
      await act(async () => {
        await Promise.resolve()
      })
      expect(onKeepLive).toHaveBeenCalledExactlyOnceWith({ component: counterId, field: COUNT_FIELD, value: 7 })
    })
  })

  describe('the structure controls', () => {
    const ok = () => Promise.resolve({ saved: true as const })
    const create = () => container.querySelector<HTMLButtonElement>('[data-create-entity]')
    const addRow = () => container.querySelector('[data-add-component]')
    const trigger = () => addRow()?.querySelector<HTMLButtonElement>('[role="combobox"]')
    const addButton = () => addRow()?.querySelector<HTMLButtonElement>('button:not([role="combobox"])')
    const choose = (label: string) => {
      pressElement(trigger() as Element)
      const option = Array.from(document.querySelectorAll('[role="option"]')).find((o) => o.textContent === label)
      pressElement(option as Element)
    }
    const flush = async () => {
      await act(async () => {
        await Promise.resolve()
      })
    }

    it('sends add-entity with the ID of makeId and an entity with no component, and no index', async () => {
      const onChange = vi.fn(ok)
      const makeId = vi.fn(() => 'e_fixed-0001')
      draw({ onChange, makeId })
      pressElement(create() as Element)
      await flush()
      expect(makeId).toHaveBeenCalledExactlyOnceWith('e')
      expect(onChange).toHaveBeenCalledExactlyOnceWith({
        operation: 'add-entity',
        payload: { entity: { id: 'e_fixed-0001', components: [] } },
      })
    })

    it('makes an ID e_<UUID> with no makeId', async () => {
      const onChange = vi.fn(ok)
      draw({ onChange })
      pressElement(create() as Element)
      await flush()
      const change = onChange.mock.calls[0] as unknown as [{ payload: { entity: { id: string } } }]
      expect(change[0].payload.entity.id).toMatch(/^e_[0-9a-f-]{36}$/)
    })

    it('calls onCreated with the new ID after the outcome saved, and not after a refusal', async () => {
      const onCreated = vi.fn()
      const outcomes = [{ saved: false as const, reason: 'No.' }, { saved: true as const }]
      const ids = ['e_one', 'e_two']
      const onChange = vi.fn(() => Promise.resolve(outcomes.shift() ?? { saved: true as const }))
      draw({ onChange, onCreated, makeId: () => ids.shift() ?? 'e_x' })
      pressElement(create() as Element)
      await flush()
      expect(onCreated).not.toHaveBeenCalled()
      expect(container.querySelector('[role="alert"]')?.textContent).toBe('The entity is not created. No.')
      pressElement(create() as Element)
      await flush()
      expect(onCreated).toHaveBeenCalledExactlyOnceWith('e_two')
    })

    it('shows Create entity in the zero state of a model with no entity', () => {
      draw({ model: { ...model, entities: [] }, onChange: ok })
      expect(create()?.disabled).toBe(false)
      expect(container.textContent).toContain('No entities yet.')
    })

    it('disables Create entity with no onChange', () => {
      draw()
      expect(create()?.disabled).toBe(true)
    })

    it('sends add-component with the entity, the selected type, an ID of makeId, no field value, and no index', async () => {
      const onChange = vi.fn(ok)
      const makeId = vi.fn(() => 'c_fixed-0001')
      draw({ selected: SAMPLE_ENTITY, onChange, makeId })
      choose('Switch')
      pressElement(addButton() as Element)
      await flush()
      expect(makeId).toHaveBeenCalledExactlyOnceWith('c')
      expect(onChange).toHaveBeenCalledExactlyOnceWith({
        operation: 'add-component',
        payload: { entity: SAMPLE_ENTITY, component: { id: 'c_fixed-0001', type: SWITCH_TYPE, fields: {} } },
      })
    })

    it('offers the types of the model in the order of the definitions', () => {
      draw({ selected: SAMPLE_ENTITY, onChange: ok })
      pressElement(trigger() as Element)
      expect(Array.from(document.querySelectorAll('[role="option"]')).map((o) => o.textContent)).toEqual([
        'Color',
        'Counter',
        'Switch',
      ])
    })

    it('offers the types of the workbench model with the model Workbench', () => {
      const wb: Model = {
        assets: [],
        definitions: [{ id: 'ct_generator', label: 'Generator', fields: [] }],
        entities: [{ id: 'e_gen', enabled: true, components: [] }],
      }
      draw({
        model: wb,
        scope: [
          { store: 'store', model: wb },
          { store: 'product', model },
        ],
        source: 'workbench',
        selected: 'e_gen',
        onChange: ok,
      })
      pressElement(trigger() as Element)
      expect(Array.from(document.querySelectorAll('[role="option"]')).map((o) => o.textContent)).toEqual(['Generator'])
    })

    it('shows no type and a disabled row for a model with no definition', () => {
      const empty: Model = { assets: [], definitions: [], entities: [{ id: 'e_a', enabled: true, components: [] }] }
      draw({ model: empty, scope: [{ store: 'product', model: empty }], selected: 'e_a', onChange: ok })
      expect(trigger()?.disabled).toBe(true)
      expect(addButton()?.disabled).toBe(true)
      expect(addRow()?.textContent).toContain('The model has no component types.')
    })

    it('disables the select and the button with no onChange', () => {
      draw({ selected: SAMPLE_ENTITY })
      expect(trigger()?.disabled).toBe(true)
      expect(addButton()?.disabled).toBe(true)
    })

    it('shows the alert of a refused add-component', async () => {
      draw({ selected: SAMPLE_ENTITY, onChange: () => Promise.resolve({ saved: false, reason: 'Refused.' }) })
      choose('Color')
      pressElement(addButton() as Element)
      await flush()
      expect(container.querySelector('[role="alert"]')?.textContent).toBe('The component is not added. Refused.')
    })
  })

  describe('the removal of an entity and of a component', () => {
    const NAME = 'fld_00000000-0000-4000-8000-000000000001'
    const TO = 'fld_00000000-0000-4000-8000-000000000002'
    const TARGET = 'fld_00000000-0000-4000-8000-000000000004'
    const LINK = 'ct_00000000-0000-4000-8000-000000000011'
    const GEN = 'ct_00000000-0000-4000-8000-000000000012'
    const E1 = 'e_a1000000-0000-4000-8000-000000000101'
    const E2 = 'e_a2000000-0000-4000-8000-000000000102'
    const E3 = 'e_a3000000-0000-4000-8000-000000000103'
    const E4 = 'e_a4000000-0000-4000-8000-000000000104'
    const EMPTY = 'e_a5000000-0000-4000-8000-000000000105'
    const CF = 'c_f1000000-0000-4000-8000-000000000301'
    const CG = 'c_f2000000-0000-4000-8000-000000000302'
    const CH = 'c_f3000000-0000-4000-8000-000000000303'
    const CY = 'c_f4000000-0000-4000-8000-000000000304'
    const CX = 'c_f5000000-0000-4000-8000-000000000305'
    const CZ = 'c_f6000000-0000-4000-8000-000000000306'
    const CW = 'c_f7000000-0000-4000-8000-000000000307'
    const WB = 'e_b1000000-0000-4000-8000-000000000401'
    const CWB = 'c_b2000000-0000-4000-8000-000000000402'

    const definitions = [
      {
        id: LINK,
        label: 'Link',
        fields: [
          { id: NAME, label: 'name', type: 'string' as const },
          { id: TO, label: 'to', type: 'reference' as const },
        ],
      },
      { id: GEN, label: 'Gen', fields: [{ id: TARGET, label: 'target', type: 'component' as const }] },
    ]
    const part = (id: string, type: string, fields: Record<string, string> = {}) => ({
      id,
      type,
      enabled: true,
      fields,
    })
    const removal: Model = {
      assets: [],
      definitions,
      entities: [
        { id: E1, enabled: true, components: [part(CF, LINK), part(CG, GEN), part(CH, LINK)] },
        { id: E2, enabled: true, components: [part(CY, LINK, { [TO]: E3 })] },
        { id: E3, enabled: true, components: [part(CX, LINK, { [NAME]: 'x' }), part(CZ, LINK, { [NAME]: 'z' })] },
        { id: E4, enabled: true, components: [part(CW, LINK, { [NAME]: 'w' })] },
        { id: EMPTY, enabled: true, components: [] },
      ],
    }
    const without = (m: Model, entity: string, component: string): Model => ({
      ...m,
      entities: m.entities.map((e) =>
        e.id === entity ? { ...e, components: e.components.filter((c) => c.id !== component) } : e,
      ),
    })
    const ok = () => Promise.resolve({ saved: true as const })
    const rm = (id: string) => container.querySelector<HTMLButtonElement>(`[data-remove-component="${id}"]`)
    const rmEntity = () => container.querySelector<HTMLButtonElement>('[data-remove-entity]')
    const cancel = () => container.querySelector<HTMLButtonElement>('[data-remove-check-cancel]')
    const checkRemove = () =>
      cancel()?.parentElement?.querySelector<HTMLButtonElement>('button:not([data-remove-check-cancel])')
    const checkText = () => cancel()?.parentElement?.parentElement?.textContent
    const flush = async () => {
      await act(async () => {
        await Promise.resolve()
      })
    }
    const drawR = (props: Partial<ProductPanelProps> = {}) => {
      draw({ model: removal, scope: [{ store: 'product', model: removal }], selected: E1, ...props })
    }
    const deferred = () => {
      let resolve: (outcome: { saved: boolean; reason?: string }) => void = () => undefined
      const promise = new Promise<{ saved: true } | { saved: false; reason: string }>(
        (done) => (resolve = done as typeof resolve),
      )
      return { promise, resolve }
    }
    const escape = (element: Element | null | undefined) => {
      act(() => {
        element?.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true }))
      })
    }

    it('sends remove-entity at once for an entity with no value and shows no check', async () => {
      const onChange = vi.fn(ok)
      drawR({ selected: EMPTY, onChange })
      pressElement(rmEntity() as Element)
      await flush()
      expect(onChange).toHaveBeenCalledExactlyOnceWith({ operation: 'remove-entity', payload: { entity: EMPTY } })
      expect(cancel()).toBeNull()
    })

    it('sends remove-component at once for a component with no value and shows no check', async () => {
      const onChange = vi.fn(ok)
      drawR({ onChange })
      pressElement(rm(CF) as Element)
      await flush()
      expect(onChange).toHaveBeenCalledExactlyOnceWith({ operation: 'remove-component', payload: { component: CF } })
      expect(cancel()).toBeNull()
    })

    it('shows the check for a component with a value, sends nothing, and puts the focus on Cancel', () => {
      const onChange = vi.fn(ok)
      drawR({ selected: E3, onChange })
      pressElement(rm(CX) as Element)
      expect(onChange).not.toHaveBeenCalled()
      expect(checkText()).toContain(`Remove the component Link · ${CX.slice(0, 10)}?`)
      expect(checkText()).toContain('It loses 1 value.')
      expect(document.activeElement).toBe(cancel())
      expect(container.querySelector('fieldset')?.contains(cancel())).toBe(true)
    })

    it('shows the check of the entity below the heading, and sends one remove-entity after Remove of the check', async () => {
      const onChange = vi.fn(ok)
      drawR({ selected: E4, onChange })
      pressElement(rmEntity() as Element)
      expect(onChange).not.toHaveBeenCalled()
      expect(checkText()).toContain(`Remove the entity w · ${E4.slice(0, 10)}?`)
      expect(container.querySelector('fieldset')?.contains(cancel())).toBe(false)
      pressElement(checkRemove() as Element)
      await flush()
      expect(onChange).toHaveBeenCalledExactlyOnceWith({ operation: 'remove-entity', payload: { entity: E4 } })
      expect(cancel()).toBeNull()
    })

    it('sends one remove-component after Remove of the check, and closes the check', async () => {
      const onChange = vi.fn(ok)
      drawR({ selected: E3, onChange })
      pressElement(rm(CX) as Element)
      pressElement(checkRemove() as Element)
      await flush()
      expect(onChange).toHaveBeenCalledExactlyOnceWith({ operation: 'remove-component', payload: { component: CX } })
      expect(cancel()).toBeNull()
    })

    it('opens the check for a component value of the other model that the removal breaks', async () => {
      const wb: Model = {
        assets: [],
        definitions,
        entities: [{ id: WB, enabled: true, components: [part(CWB, GEN, { [TARGET]: CF })] }],
      }
      const onChange = vi.fn(ok)
      drawR({
        onChange,
        holders: [
          { store: 'product', model: removal },
          { store: 'store', model: wb },
        ],
      })
      pressElement(rm(CF) as Element)
      expect(onChange).not.toHaveBeenCalled()
      expect(checkText()).toContain(`target of Gen · ${WB.slice(0, 10)} (Workbench)`)
      expect(checkText()).not.toContain('It loses')
      pressElement(checkRemove() as Element)
      await flush()
      expect(onChange).toHaveBeenCalledExactlyOnceWith({ operation: 'remove-component', payload: { component: CF } })
    })

    it('sends at once when the other model does not name the component', () => {
      const wb: Model = {
        assets: [],
        definitions,
        entities: [{ id: WB, enabled: true, components: [part(CWB, GEN, { [TARGET]: CG })] }],
      }
      const onChange = vi.fn(ok)
      drawR({
        onChange,
        holders: [
          { store: 'product', model: removal },
          { store: 'store', model: wb },
        ],
      })
      pressElement(rm(CF) as Element)
      expect(onChange).toHaveBeenCalledTimes(1)
      expect(cancel()).toBeNull()
    })

    it('uses the scope as the holders with no holders', () => {
      const wb: Model = {
        assets: [],
        definitions,
        entities: [{ id: WB, enabled: true, components: [part(CWB, GEN, { [TARGET]: CF })] }],
      }
      drawR({
        onChange: ok,
        scope: [
          { store: 'product', model: removal },
          { store: 'store', model: wb },
        ],
      })
      pressElement(rm(CF) as Element)
      expect(checkText()).toContain('(Workbench)')
    })

    it('names the Product model for a value of the product with the model Workbench', async () => {
      const wb: Model = {
        assets: [],
        definitions,
        entities: [{ id: WB, enabled: true, components: [part(CWB, LINK)] }],
      }
      const prod: Model = {
        assets: [],
        definitions,
        entities: [{ id: E1, enabled: true, components: [part(CF, GEN, { [TARGET]: CWB })] }],
      }
      const onChange = vi.fn(ok)
      draw({
        model: wb,
        scope: [{ store: 'store', model: wb }],
        holders: [
          { store: 'store', model: wb },
          { store: 'product', model: prod },
        ],
        source: 'workbench',
        selected: WB,
        onChange,
      })
      pressElement(rm(CWB) as Element)
      expect(checkText()).toContain(`target of Gen · ${E1.slice(0, 10)} (Product)`)
      pressElement(checkRemove() as Element)
      await flush()
      expect(onChange).toHaveBeenCalledExactlyOnceWith({ operation: 'remove-component', payload: { component: CWB } })
    })

    it('shows the field that blocks the removal, with no Remove, and selects the owner with its button', () => {
      const onSelect = vi.fn()
      const onChange = vi.fn(ok)
      drawR({ selected: E3, onChange, onSelect })
      pressElement(rmEntity() as Element)
      expect(checkText()).toContain('These fields name the entity. Clear each one first:')
      expect(checkRemove()).toBeNull()
      const owner = [...container.querySelectorAll<HTMLButtonElement>('button')].find(
        (button) => button.textContent === `to of Link · ${E2.slice(0, 10)}`,
      )
      expect(owner?.textContent).toBe(`to of Link · ${E2.slice(0, 10)}`)
      pressElement(owner as Element)
      expect(onSelect).toHaveBeenCalledExactlyOnceWith(E2)
      expect(cancel()).toBeNull()
      expect(onChange).not.toHaveBeenCalled()
    })

    it('closes the check with Cancel, sends nothing, and puts the focus on the button that opened it', () => {
      const onChange = vi.fn(ok)
      drawR({ selected: E3, onChange })
      pressElement(rm(CZ) as Element)
      pressElement(cancel() as Element)
      expect(cancel()).toBeNull()
      expect(onChange).not.toHaveBeenCalled()
      expect(document.activeElement).toBe(rm(CZ))
    })

    it('closes the check of a component with Escape and puts the focus on its Remove', () => {
      const onChange = vi.fn(ok)
      drawR({ selected: E3, onChange })
      pressElement(rm(CX) as Element)
      escape(cancel())
      expect(cancel()).toBeNull()
      expect(onChange).not.toHaveBeenCalled()
      expect(document.activeElement).toBe(rm(CX))
    })

    it('closes the check of the entity with Escape and puts the focus on Remove entity', () => {
      drawR({ selected: E4, onChange: ok })
      pressElement(rmEntity() as Element)
      escape(cancel())
      expect(cancel()).toBeNull()
      expect(document.activeElement).toBe(rmEntity())
    })

    it('shows one check at a time: a new press replaces the check', () => {
      drawR({ selected: E3, onChange: ok })
      pressElement(rm(CX) as Element)
      pressElement(rm(CZ) as Element)
      expect(container.querySelectorAll('[data-remove-check-cancel]')).toHaveLength(1)
      expect(rm(CZ)?.closest('fieldset')?.contains(cancel())).toBe(true)
      pressElement(rmEntity() as Element)
      expect(container.querySelectorAll('[data-remove-check-cancel]')).toHaveLength(1)
      expect(container.querySelector('fieldset')?.contains(cancel())).toBe(false)
    })

    it('closes the check when the selected entity changes', () => {
      drawR({ selected: E3, onChange: ok })
      pressElement(rm(CX) as Element)
      drawR({ selected: E4, onChange: ok })
      expect(cancel()).toBeNull()
    })

    it('disables each remove button with no onChange', () => {
      drawR()
      expect(rmEntity()?.disabled).toBe(true)
      expect(rm(CF)?.disabled).toBe(true)
    })

    describe('the state of the input', () => {
      it('shows the loading state of the button and sends nothing for a second press', async () => {
        const wait = deferred()
        const onChange = vi.fn(() => wait.promise)
        drawR({ onChange })
        pressElement(rm(CF) as Element)
        expect(rm(CF)?.getAttribute('aria-busy')).toBe('true')
        expect(rm(CF)?.disabled).toBe(false)
        pressElement(rm(CF) as Element)
        pressElement(rm(CG) as Element)
        expect(onChange).toHaveBeenCalledTimes(1)
        await act(async () => {
          wait.resolve({ saved: true })
          await Promise.resolve()
        })
        expect(rm(CF)?.getAttribute('aria-busy')).toBeNull()
      })

      it('shows the loading state of Remove of the check, and not of the button that opened it', async () => {
        const wait = deferred()
        const onChange = vi.fn(() => wait.promise)
        drawR({ selected: E3, onChange })
        pressElement(rm(CX) as Element)
        pressElement(checkRemove() as Element)
        expect(checkRemove()?.getAttribute('aria-busy')).toBe('true')
        expect(rm(CX)?.getAttribute('aria-busy')).toBeNull()
        pressElement(checkRemove() as Element)
        expect(onChange).toHaveBeenCalledTimes(1)
        await act(async () => {
          wait.resolve({ saved: true })
          await Promise.resolve()
        })
      })

      it('shows the alert of a refused component below its button, and clears it with the next press', async () => {
        const outcomes = [{ saved: false as const, reason: 'No.' }, { saved: true as const }]
        const onChange = vi.fn(() => Promise.resolve(outcomes.shift() ?? { saved: true as const }))
        drawR({ onChange })
        pressElement(rm(CF) as Element)
        await flush()
        const alert = rm(CF)?.closest('fieldset')?.querySelector('[role="alert"]')
        expect(alert?.textContent).toBe('The component is not removed. No.')
        expect(container.querySelectorAll('[role="alert"]')).toHaveLength(1)
        pressElement(rm(CF) as Element)
        expect(container.querySelector('[role="alert"]')).toBeNull()
        await flush()
      })

      it('shows the alert of a refused entity below its button', async () => {
        drawR({ selected: EMPTY, onChange: () => Promise.resolve({ saved: false, reason: 'Refused.' }) })
        pressElement(rmEntity() as Element)
        await flush()
        const alert = container.querySelector('[role="alert"]')
        expect(alert?.textContent).toBe('The entity is not removed. Refused.')
        expect(rmEntity()?.compareDocumentPosition(alert as Node)).toBe(Node.DOCUMENT_POSITION_FOLLOWING)
      })

      it('shows the alert of a refusal in the check, and keeps the check open', async () => {
        const onChange = vi.fn(() => Promise.resolve({ saved: false as const, reason: 'The entity is named.' }))
        drawR({ selected: E4, onChange })
        pressElement(rmEntity() as Element)
        pressElement(checkRemove() as Element)
        await flush()
        expect(cancel()).not.toBeNull()
        const alerts = container.querySelectorAll('[role="alert"]')
        expect(alerts).toHaveLength(1)
        expect(alerts[0].textContent).toBe('The entity is not removed. The entity is named.')
        expect(cancel()?.parentElement?.parentElement?.contains(alerts[0])).toBe(true)
        expect(checkRemove()?.getAttribute('aria-busy')).toBeNull()
      })

      it('shows the alert of a rejected input', async () => {
        const spy = vi.spyOn(console, 'error').mockImplementation(() => undefined)
        drawR({ onChange: () => Promise.reject(new Error('x')) })
        pressElement(rm(CF) as Element)
        await flush()
        expect(container.querySelector('[role="alert"]')?.textContent).toBe(
          'The component is not removed. The workbench failed to apply the change.',
        )
        spy.mockRestore()
      })
    })

    describe('the focus after the removal of a component', () => {
      const states = {
        first: { remove: CF, next: CG },
        middle: { remove: CG, next: CH },
        last: { remove: CH, next: CG },
      }
      it.each(Object.entries(states))(
        'the outcome first, %s: the focus goes to Remove of the group at the same place, else the last',
        async (_name, { remove, next }) => {
          const wait = deferred()
          const onChange = vi.fn(() => wait.promise)
          drawR({ onChange })
          pressElement(rm(remove) as Element)
          await act(async () => {
            wait.resolve({ saved: true })
            await Promise.resolve()
          })
          const after = without(removal, E1, remove)
          act(() => {
            ;(document.activeElement as HTMLElement | null)?.blur()
          })
          drawR({ model: after, scope: [{ store: 'product', model: after }], onChange })
          expect(document.activeElement).toBe(rm(next))
        },
      )

      it.each(Object.entries(states))(
        'the part first, %s: the focus moves when the outcome arrives',
        async (_name, { remove, next }) => {
          const wait = deferred()
          const onChange = vi.fn(() => wait.promise)
          drawR({ onChange })
          pressElement(rm(remove) as Element)
          const after = without(removal, E1, remove)
          drawR({ model: after, scope: [{ store: 'product', model: after }], onChange })
          expect(document.activeElement).not.toBe(rm(next))
          await act(async () => {
            wait.resolve({ saved: true })
            await Promise.resolve()
          })
          expect(document.activeElement).toBe(rm(next))
        },
      )

      it('goes to the select Component type after the removal of the last group, in each order', async () => {
        const single = without(without(removal, E1, CG), E1, CH)
        const none = without(single, E1, CF)
        for (const partFirst of [false, true]) {
          const wait = deferred()
          const onChange = vi.fn(() => wait.promise)
          drawR({ model: single, scope: [{ store: 'product', model: single }], onChange })
          pressElement(rm(CF) as Element)
          const settle = async () => {
            await act(async () => {
              wait.resolve({ saved: true })
              await Promise.resolve()
            })
          }
          const redraw = () => {
            act(() => {
              ;(document.activeElement as HTMLElement | null)?.blur()
            })
            drawR({ model: none, scope: [{ store: 'product', model: none }], onChange })
          }
          if (partFirst) {
            redraw()
            await settle()
          } else {
            await settle()
            redraw()
          }
          expect(document.activeElement).toBe(container.querySelector('[data-add-component] [role="combobox"]'))
          drawR({ model: single, scope: [{ store: 'product', model: single }], onChange: undefined })
        }
      })

      it('moves the focus after a removal from the check, in the same way', async () => {
        const wait = deferred()
        const onChange = vi.fn(() => wait.promise)
        drawR({ selected: E3, onChange })
        pressElement(rm(CX) as Element)
        pressElement(checkRemove() as Element)
        await act(async () => {
          wait.resolve({ saved: true })
          await Promise.resolve()
        })
        const after = without(removal, E3, CX)
        act(() => {
          ;(document.activeElement as HTMLElement | null)?.blur()
        })
        drawR({ selected: E3, model: after, scope: [{ store: 'product', model: after }], onChange })
        expect(document.activeElement).toBe(rm(CZ))
        expect(cancel()).toBeNull()
      })

      it('does not move the focus after a refusal', async () => {
        const onChange = vi.fn(() => Promise.resolve({ saved: false as const, reason: 'No.' }))
        drawR({ onChange })
        act(() => {
          rm(CG)?.focus()
        })
        pressElement(rm(CG) as Element)
        await flush()
        expect(document.activeElement).toBe(rm(CG))
      })

      it('does not move the focus when the model still holds the component', async () => {
        const onChange = vi.fn(ok)
        drawR({ onChange })
        act(() => {
          ;(container.querySelector('input') as HTMLElement).focus()
        })
        pressElement(rm(CG) as Element)
        act(() => {
          ;(container.querySelector('input') as HTMLElement | null)?.focus()
        })
        await flush()
        expect(document.activeElement).not.toBe(rm(CH))
      })
    })
    describe('the actions of the entity list', () => {
      const L1 = 'e_d1000000-0000-4000-8000-000000000501'
      const L2 = 'e_d2000000-0000-4000-8000-000000000502'
      const L3 = 'e_d3000000-0000-4000-8000-000000000503'
      const plain = (...entities: string[]): Model => ({
        assets: [],
        definitions,
        entities: entities.map((id) => ({ id, enabled: true, components: [] })),
      })
      const three = plain(L1, L2, L3)
      const actions = () => (listing.props as EntityListProps).actions
      const duplicateError = () => (listing.props as EntityListProps).duplicateError
      const call = (run: () => void) => {
        act(() => {
          run()
        })
      }
      const rowOf = (id: string) => container.querySelector<HTMLElement>(`[data-entity-row="${id}"]`)
      const drawModel = (m: Model, props: Partial<ProductPanelProps> = {}) => {
        draw({ model: m, scope: [{ store: 'product', model: m }], ...props })
      }
      const settle = async (wait: ReturnType<typeof deferred>) => {
        await act(async () => {
          wait.resolve({ saved: true })
          await Promise.resolve()
        })
      }
      const ids = () => {
        let count = 0
        return vi.fn((prefix: string) => (prefix === 'e' ? 'e_copy' : `c_copy_${++count}`))
      }

      it('gives no actions with no onChange', () => {
        drawR()
        expect(actions()).toBeUndefined()
      })

      it('duplicate sends one add-entity input with the copy directly after the original', async () => {
        const onChange = vi.fn(ok)
        drawR({ onChange, makeId: ids() })
        call(() => actions()?.duplicate(E3))
        await flush()
        expect(onChange).toHaveBeenCalledExactlyOnceWith({
          operation: 'add-entity',
          payload: {
            entity: {
              id: 'e_copy',
              enabled: true,
              components: [part('c_copy_1', LINK, { [NAME]: 'x' }), part('c_copy_2', LINK, { [NAME]: 'z' })],
            },
            index: 3,
          },
        })
      })

      it('duplicate calls onDuplicated with the ID of the copy after saved, and not after a refusal', async () => {
        const onDuplicated = vi.fn()
        const outcomes = [{ saved: false as const, reason: 'No.' }, { saved: true as const }]
        const onChange = vi.fn(() => Promise.resolve(outcomes.shift() ?? { saved: true as const }))
        drawR({ onChange, onDuplicated, makeId: ids() })
        call(() => actions()?.duplicate(E2))
        await flush()
        expect(onDuplicated).not.toHaveBeenCalled()
        call(() => actions()?.duplicate(E2))
        await flush()
        expect(onDuplicated).toHaveBeenCalledExactlyOnceWith('e_copy')
      })

      it('duplicate shows the alert after a refusal, and the next action clears it', async () => {
        const onChange = vi.fn(() => Promise.resolve({ saved: false as const, reason: 'The ID is in use.' }))
        drawR({ onChange })
        call(() => actions()?.duplicate(E2))
        await flush()
        expect(container.querySelector('[role="alert"]')?.textContent).toBe(
          'The entity is not duplicated. The ID is in use.',
        )
        expect(duplicateError()).toBe('The entity is not duplicated. The ID is in use.')
        call(() => actions()?.duplicate(E2))
        expect(container.querySelector('[role="alert"]')).toBeNull()
        await flush()
        expect(container.querySelectorAll('[role="alert"]')).toHaveLength(1)
      })

      it('duplicate sends no second input while one waits', async () => {
        const wait = deferred()
        const onChange = vi.fn(() => wait.promise)
        drawR({ onChange })
        call(() => actions()?.duplicate(E2))
        call(() => actions()?.duplicate(E2))
        call(() => actions()?.duplicate(E3))
        expect(onChange).toHaveBeenCalledTimes(1)
        await settle(wait)
        call(() => actions()?.duplicate(E2))
        expect(onChange).toHaveBeenCalledTimes(2)
      })

      it('remove sends remove-entity at once when the removal has no impact', async () => {
        const onChange = vi.fn(ok)
        drawR({ selected: EMPTY, onChange })
        call(() => actions()?.remove(EMPTY))
        await flush()
        expect(onChange).toHaveBeenCalledExactlyOnceWith({ operation: 'remove-entity', payload: { entity: EMPTY } })
        expect(cancel()).toBeNull()
      })

      it('remove opens the check when the removal has an impact, with the focus on Cancel', () => {
        const onChange = vi.fn(ok)
        drawR({ selected: E3, onChange })
        call(() => actions()?.remove(E3))
        expect(onChange).not.toHaveBeenCalled()
        expect(cancel()).not.toBeNull()
        expect(document.activeElement).toBe(cancel())
      })

      it('remove selects the entity of the row when it is not selected', () => {
        const onSelect = vi.fn()
        drawR({ selected: E1, onChange: ok, onSelect })
        call(() => actions()?.remove(EMPTY))
        expect(onSelect).toHaveBeenCalledWith(EMPTY)
      })

      it('Escape in a check that the list opened puts the focus on the row', () => {
        drawR({ selected: E3, onChange: ok })
        call(() => actions()?.remove(E3))
        escape(cancel())
        expect(cancel()).toBeNull()
        expect(document.activeElement).toBe(rowOf(E3))
      })

      it('Cancel in a check that the list opened puts the focus on the row', () => {
        const onChange = vi.fn(ok)
        drawR({ selected: E3, onChange })
        call(() => actions()?.remove(E3))
        pressElement(cancel() as Element)
        expect(cancel()).toBeNull()
        expect(document.activeElement).toBe(rowOf(E3))
        expect(onChange).not.toHaveBeenCalled()
      })

      it('Escape in a check that Remove entity of the inspector opened keeps the focus on that button', () => {
        drawR({ selected: E3, onChange: ok })
        pressElement(rmEntity() as Element)
        escape(cancel())
        expect(document.activeElement).toBe(rmEntity())
      })

      it.each([
        ['the first', L1, L2],
        ['a middle', L2, L3],
        ['the last', L3, L2],
      ])(
        'after a saved removal of %s entity, the next entity is selected and its row has the focus',
        async (_n, gone, next) => {
          const wait = deferred()
          const onChange = vi.fn(() => wait.promise)
          const onSelect = vi.fn()
          drawModel(three, { selected: gone, onChange, onSelect })
          call(() => actions()?.remove(gone))
          expect(onChange).toHaveBeenCalledTimes(1)
          expect(onSelect).not.toHaveBeenCalled()
          await settle(wait)
          expect(onSelect).toHaveBeenLastCalledWith(next)
          const after = plain(...three.entities.map((e) => e.id).filter((id) => id !== gone))
          act(() => {
            ;(document.activeElement as HTMLElement | null)?.blur()
          })
          drawModel(after, { selected: next, onChange, onSelect })
          expect(document.activeElement).toBe(rowOf(next))
        },
      )

      describe('with a filter that hides an entity', () => {
        const K1 = 'e_keep-0000-4000-8000-000000000601'
        const HID = 'e_hide-0000-4000-8000-000000000602'
        const K2 = 'e_keep-0000-4000-8000-000000000603'
        const mixed = plain(K1, HID, K2)
        const filterBy = (text: string) => {
          const input = container.querySelector<HTMLInputElement>('input[aria-label="Filter entities"]')
          const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')?.set
          act(() => {
            setter?.call(input, text)
            input?.dispatchEvent(new Event('input', { bubbles: true }))
          })
        }

        it.each([
          ['the first shown', K1, K2],
          ['the last shown', K2, K1],
        ])('selects the next shown entity after the removal of %s', async (_n, gone, next) => {
          const wait = deferred()
          const onChange = vi.fn(() => wait.promise)
          const onSelect = vi.fn()
          drawModel(mixed, { selected: gone, onChange, onSelect })
          filterBy('keep')
          call(() => actions()?.remove(gone))
          await settle(wait)
          expect(onSelect).toHaveBeenLastCalledWith(next)
        })

        it('selects no entity and focuses Create entity after the removal of the only shown entity', async () => {
          const wait = deferred()
          const onChange = vi.fn(() => wait.promise)
          const onSelect = vi.fn()
          drawModel(plain(K1, HID), { selected: K1, onChange, onSelect })
          filterBy('keep')
          call(() => actions()?.remove(K1))
          await settle(wait)
          expect(onSelect).not.toHaveBeenCalled()
          drawModel(plain(HID), { onChange, onSelect })
          expect(document.activeElement).toBe(container.querySelector('[data-create-entity]'))
        })
      })

      it('the part first: the focus moves when the outcome arrives', async () => {
        const wait = deferred()
        const onChange = vi.fn(() => wait.promise)
        drawModel(three, { selected: L1, onChange })
        call(() => actions()?.remove(L1))
        drawModel(plain(L2, L3), { selected: L2, onChange })
        expect(document.activeElement).not.toBe(rowOf(L2))
        await settle(wait)
        expect(document.activeElement).toBe(rowOf(L2))
      })

      it('does not move the focus after a refusal', async () => {
        const onChange = vi.fn(() => Promise.resolve({ saved: false as const, reason: 'No.' }))
        drawModel(three, { selected: L1, onChange })
        act(() => {
          rowOf(L1)?.focus()
        })
        call(() => actions()?.remove(L1))
        await flush()
        expect(document.activeElement).toBe(rowOf(L1))
      })

      it('after the removal of the last entity, the focus goes to Create entity', async () => {
        const wait = deferred()
        const onChange = vi.fn(() => wait.promise)
        const onSelect = vi.fn()
        drawModel(plain(L1), { selected: L1, onChange, onSelect })
        call(() => actions()?.remove(L1))
        await settle(wait)
        expect(onSelect).not.toHaveBeenCalled()
        drawModel(plain(), { onChange, onSelect })
        expect(document.activeElement).toBe(container.querySelector('[data-create-entity]'))
      })

      it('after a removal from the check that the list opened, the same focus rule holds', async () => {
        const wait = deferred()
        const onChange = vi.fn(() => wait.promise)
        const onSelect = vi.fn()
        drawR({ selected: E4, onChange, onSelect })
        call(() => actions()?.remove(E4))
        pressElement(checkRemove() as Element)
        await settle(wait)
        expect(onSelect).toHaveBeenLastCalledWith(EMPTY)
        const after = { ...removal, entities: removal.entities.filter((e) => e.id !== E4) }
        act(() => {
          ;(document.activeElement as HTMLElement | null)?.blur()
        })
        drawR({ model: after, scope: [{ store: 'product', model: after }], selected: EMPTY, onChange })
        expect(document.activeElement).toBe(rowOf(EMPTY))
      })

      it('addComponent selects the entity and puts the focus on the select Component type', () => {
        const onSelect = vi.fn()
        drawR({ selected: E1, onChange: ok, onSelect })
        call(() => actions()?.addComponent(E3))
        expect(onSelect).toHaveBeenCalledWith(E3)
        drawR({ selected: E3, onChange: ok, onSelect })
        expect(document.activeElement).toBe(container.querySelector('[data-add-component] [role="combobox"]'))
      })

      it('addComponent on the selected entity puts the focus at once and sends no input', () => {
        const onChange = vi.fn(ok)
        drawR({ selected: E3, onChange })
        call(() => actions()?.addComponent(E3))
        expect(document.activeElement).toBe(container.querySelector('[data-add-component] [role="combobox"]'))
        expect(onChange).not.toHaveBeenCalled()
      })
    })
  })

  describe('the removal of an asset', () => {
    const SPRITE = 'fld_sprite'
    const PIC = 'fld_pic'
    const USER = 'ct_user'
    const IMAGE = 'ct_image'
    const HERO = 'a_5f0e1d2c-0001'
    const GOLD = 'a_6a0e1d2c-0002'
    const PLAYER = 'e_1a2b3c4d-0001'
    const ENEMY = 'e_5e6f7a8b-0002'
    const HASH = `sha256-${'7'.repeat(64)}`
    const withHero: Model = {
      definitions: [
        { id: USER, label: 'User', fields: [{ id: SPRITE, label: 'sprite', type: 'asset' }] },
        { id: IMAGE, label: 'Image', fields: [{ id: PIC, label: 'bytes', type: 'bytes', accept: ['image/*'] }] },
      ],
      entities: [
        { id: PLAYER, enabled: true, components: [comp(PLAYER, USER, { [SPRITE]: HERO })] },
        { id: ENEMY, enabled: true, components: [comp(ENEMY, USER, { [SPRITE]: HERO })] },
      ],
      assets: [
        { id: HERO, enabled: true, components: [comp(HERO, IMAGE, { [PIC]: HASH })] },
        { id: GOLD, enabled: true, components: [comp(GOLD, IMAGE)] },
      ],
    }
    const ok = () => Promise.resolve({ saved: true as const })
    const drawA = (props: Partial<ProductPanelProps> = {}) => {
      draw({
        model: withHero,
        scope: [{ store: 'product', model: withHero }],
        selectedAsset: HERO,
        onSelectAsset: () => undefined,
        ...props,
      })
    }
    const rmAsset = () => container.querySelector<HTMLButtonElement>('[data-remove-asset]')
    const cancel = () => container.querySelector<HTMLButtonElement>('[data-remove-check-cancel]')
    const checkRemove = () =>
      cancel()?.parentElement?.querySelector<HTMLButtonElement>('button:not([data-remove-check-cancel])')
    const checkText = () => cancel()?.parentElement?.parentElement?.textContent
    const optionOf = (id: string) => container.querySelector<HTMLElement>(`[data-asset-option="${id}"]`)
    const flush = async () => {
      await act(async () => {
        await Promise.resolve()
      })
    }
    const key = (element: Element | null | undefined, name: string) => {
      act(() => {
        element?.dispatchEvent(new KeyboardEvent('keydown', { key: name, bubbles: true, cancelable: true }))
      })
    }

    it('shows Remove asset for an asset and Remove entity for an entity only', () => {
      drawA({ onChange: ok })
      expect(rmAsset()).not.toBeNull()
      expect(container.querySelector('[data-remove-entity]')).toBeNull()
      draw({ onChange: ok, selected: SAMPLE_ENTITY })
      expect(rmAsset()).toBeNull()
      expect(container.querySelector('[data-remove-entity]')).not.toBeNull()
    })

    it('opens the check for an asset with no use, sends nothing, and puts the focus on Cancel', () => {
      const onChange = vi.fn(ok)
      drawA({ onChange, selectedAsset: GOLD })
      pressElement(rmAsset() as Element)
      expect(onChange).not.toHaveBeenCalled()
      expect(checkText()).toContain(`${GOLD.slice(0, 10)}?`)
      expect(checkText()).toContain('Remove the asset')
      expect(checkText()).not.toContain('It clears')
      expect(document.activeElement).toBe(cancel())
    })

    it('shows the uses, and sends one remove-asset with clear after Remove', async () => {
      const onChange = vi.fn(ok)
      drawA({ onChange })
      pressElement(rmAsset() as Element)
      expect(checkText()).toContain('It clears 2 uses.')
      expect(checkText()).toContain(`sprite of User · ${PLAYER.slice(0, 10)}`)
      pressElement(checkRemove() as Element)
      await flush()
      expect(onChange).toHaveBeenCalledExactlyOnceWith({
        operation: 'remove-asset',
        payload: { asset: HERO, clear: true },
      })
      expect(cancel()).toBeNull()
    })

    it('closes the check and selects the entity of a use', () => {
      const onSelect = vi.fn()
      drawA({ onChange: ok, onSelect })
      pressElement(rmAsset() as Element)
      const holder = [...container.querySelectorAll<HTMLButtonElement>('button')].find(
        (button) => button.textContent === `sprite of User · ${PLAYER.slice(0, 10)}`,
      )
      pressElement(holder as Element)
      expect(onSelect).toHaveBeenCalledExactlyOnceWith(PLAYER)
      expect(cancel()).toBeNull()
    })

    it('puts the focus on Remove asset after Cancel and after Escape, and sends nothing', () => {
      const onChange = vi.fn(ok)
      drawA({ onChange })
      pressElement(rmAsset() as Element)
      pressElement(cancel() as Element)
      expect(cancel()).toBeNull()
      expect(document.activeElement).toBe(rmAsset())
      pressElement(rmAsset() as Element)
      key(cancel(), 'Escape')
      expect(cancel()).toBeNull()
      expect(document.activeElement).toBe(rmAsset())
      expect(onChange).not.toHaveBeenCalled()
    })

    it('selects the asset and opens the check on Delete on an option, with no input', () => {
      const onSelectAsset = vi.fn()
      const onChange = vi.fn(ok)
      drawA({ onChange, onSelectAsset, selectedAsset: GOLD })
      act(() => {
        optionOf(HERO)?.focus()
      })
      key(optionOf(HERO), 'Delete')
      expect(onSelectAsset).toHaveBeenCalledWith(HERO)
      expect(onChange).not.toHaveBeenCalled()
    })

    it('shows the check of the asset of the option after Delete, and returns the focus to the option on Escape', () => {
      const onChange = vi.fn(ok)
      drawA({ onChange })
      act(() => {
        optionOf(HERO)?.focus()
      })
      key(optionOf(HERO), 'Delete')
      expect(checkText()).toContain('It clears 2 uses.')
      expect(document.activeElement).toBe(cancel())
      key(cancel(), 'Escape')
      expect(cancel()).toBeNull()
      expect(document.activeElement).toBe(optionOf(HERO))
      expect(onChange).not.toHaveBeenCalled()
    })

    it('does nothing on Delete with no onChange', () => {
      drawA()
      act(() => {
        optionOf(HERO)?.focus()
      })
      key(optionOf(HERO), 'Delete')
      expect(cancel()).toBeNull()
    })

    it('shows the loading state of Remove and drops a second press', async () => {
      let done: (outcome: { saved: true }) => void = () => undefined
      const onChange = vi.fn(
        () =>
          new Promise<{ saved: true }>((resolve) => {
            done = resolve
          }),
      )
      drawA({ onChange })
      pressElement(rmAsset() as Element)
      pressElement(checkRemove() as Element)
      expect(checkRemove()?.getAttribute('aria-busy')).toBe('true')
      pressElement(checkRemove() as Element)
      expect(onChange).toHaveBeenCalledTimes(1)
      done({ saved: true })
      await flush()
      expect(cancel()).toBeNull()
    })

    it('keeps the check open with the alert of a refusal', async () => {
      const onChange = vi.fn(() => Promise.resolve({ saved: false as const, reason: 'No such asset.' }))
      drawA({ onChange })
      pressElement(rmAsset() as Element)
      pressElement(checkRemove() as Element)
      await flush()
      expect(cancel()).not.toBeNull()
      expect(container.querySelector('[role="alert"]')?.textContent).toBe('The asset is not removed. No such asset.')
      expect(checkRemove()?.getAttribute('aria-busy')).toBeNull()
    })

    it('disables Remove asset with no onChange', () => {
      drawA()
      expect(rmAsset()?.disabled).toBe(true)
    })

    it('closes the check when a different asset is selected', () => {
      drawA({ onChange: ok })
      pressElement(rmAsset() as Element)
      drawA({ onChange: ok, selectedAsset: GOLD })
      expect(cancel()).toBeNull()
    })
  })

  describe('Replace image', () => {
    const IMAGE = 'ct_image'
    const PIC = 'fld_pic'
    const HERO = 'a_5f0e1d2c-0001'
    const BARE = 'a_6a0e1d2c-0002'
    const HASH = `sha256-${'7'.repeat(64)}`
    const modelOf = (accept: string[]): Model => ({
      definitions: [{ id: IMAGE, label: 'Image', fields: [{ id: PIC, label: 'bytes', type: 'bytes', accept }] }],
      entities: [],
      assets: [
        { id: HERO, enabled: true, components: [comp(HERO, IMAGE, { [PIC]: HASH })] },
        { id: BARE, enabled: true, components: [] },
      ],
    })
    const drawR = (props: Partial<ProductPanelProps> = {}, accept = ['image/*']) => {
      const assets = modelOf(accept)
      draw({
        model: assets,
        scope: [{ store: 'product', model: assets }],
        selectedAsset: HERO,
        onSelectAsset: () => undefined,
        ...props,
      })
    }
    const replace = () =>
      Array.from(container.querySelectorAll<HTMLButtonElement>('button')).find(
        (button) => button.textContent === 'Replace image',
      )
    const picker = () => container.querySelector<HTMLInputElement>('input[data-replace-picker]')
    const choose = async (file: File) => {
      Object.defineProperty(picker(), 'files', { value: [file], configurable: true })
      await act(async () => {
        picker()?.dispatchEvent(new Event('change', { bubbles: true }))
        await Promise.resolve()
      })
    }
    const gold = new File([new Uint8Array([1])], 'gold.png')

    it('is enabled with onReplaceImage, and the picker accepts the types of the field', () => {
      drawR({ onReplaceImage: () => Promise.resolve({ saved: true }) })
      expect(replace()?.disabled).toBe(false)
      expect(picker()?.accept).toBe('image/png,image/jpeg,image/webp')
    })

    it('limits the accept of the picker to the types that the field accepts', () => {
      drawR({ onReplaceImage: () => Promise.resolve({ saved: true }) }, ['image/png'])
      expect(picker()?.accept).toBe('image/png')
    })

    it('is disabled with no onReplaceImage', () => {
      drawR()
      expect(replace()?.disabled).toBe(true)
    })

    it('is disabled for an asset with no image field', () => {
      drawR({ onReplaceImage: () => Promise.resolve({ saved: true }), selectedAsset: BARE })
      expect(replace()?.disabled).toBe(true)
    })

    it('gives the asset and the file to onReplaceImage and shows the loading state', async () => {
      let done: (outcome: { saved: true }) => void = () => undefined
      const onReplaceImage = vi.fn(
        () =>
          new Promise<{ saved: true }>((resolve) => {
            done = resolve
          }),
      )
      drawR({ onReplaceImage })
      await choose(gold)
      expect(onReplaceImage).toHaveBeenCalledExactlyOnceWith(HERO, gold)
      expect(replace()?.getAttribute('aria-busy')).toBe('true')
      await act(async () => {
        done({ saved: true })
        await Promise.resolve()
      })
      expect(replace()?.getAttribute('aria-busy')).toBeNull()
    })

    it('shows the alert of a refusal, and the next press clears it', async () => {
      drawR({ onReplaceImage: () => Promise.resolve({ saved: false, reason: 'The file is empty.' }) })
      await choose(gold)
      expect(container.querySelector('[role="alert"]')?.textContent).toBe(
        'The image is not replaced. The file is empty.',
      )
      pressElement(replace() as Element)
      expect(container.querySelector('[role="alert"]')).toBeNull()
    })
  })

  describe('the rename of an asset', () => {
    const SPRITE = 'fld_sprite'
    const PIC = 'fld_pic'
    const USER = 'ct_user'
    const IMAGE = 'ct_image'
    const NAME_TYPE = 'ct_name'
    const NAME_FIELD = 'fld_name'
    const HERO = 'a_5f0e1d2c-0001'
    const PLAYER = 'e_1a2b3c4d-0001'
    const HASH = `sha256-${'7'.repeat(64)}`
    const base: Model = {
      definitions: [
        { id: USER, label: 'User', fields: [{ id: SPRITE, label: 'sprite', type: 'asset' }] },
        { id: IMAGE, label: 'Image', fields: [{ id: PIC, label: 'bytes', type: 'bytes', accept: ['image/*'] }] },
      ],
      entities: [{ id: PLAYER, enabled: true, components: [comp(PLAYER, USER, { [SPRITE]: HERO })] }],
      assets: [{ id: HERO, enabled: true, components: [comp(HERO, IMAGE, { [PIC]: HASH })] }],
    }
    const named: Model = {
      ...base,
      definitions: [
        ...base.definitions,
        { id: NAME_TYPE, label: 'Name', fields: [{ id: NAME_FIELD, label: 'Name', type: 'string' }] },
      ],
      assets: [
        {
          id: HERO,
          enabled: true,
          components: [comp(HERO, IMAGE, { [PIC]: HASH }), comp('c_name', NAME_TYPE, { [NAME_FIELD]: 'Hero' })],
        },
      ],
    }
    const ok = () => Promise.resolve({ saved: true as const })
    const drawA = (props: Partial<ProductPanelProps> = {}) => {
      draw({
        model: base,
        scope: [{ store: 'product', model: base }],
        selectedAsset: HERO,
        onSelectAsset: () => undefined,
        ...props,
      })
    }
    const optionOf = (id: string) => container.querySelector<HTMLElement>(`[data-asset-option="${id}"]`)
    const nameInput = () => container.querySelector<HTMLInputElement>('[data-asset-name-form] input')
    const key = (element: Element | null | undefined, name: string) => {
      act(() => {
        element?.dispatchEvent(new KeyboardEvent('keydown', { key: name, bubbles: true, cancelable: true }))
      })
    }
    const type = (text: string) => {
      act(() => {
        const input = nameInput()
        if (input) {
          Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')?.set?.call(input, text)
          input.dispatchEvent(new Event('input', { bubbles: true }))
        }
      })
    }
    const flush = async () => {
      await act(async () => {
        await Promise.resolve()
      })
    }
    const open = () => {
      act(() => {
        optionOf(HERO)?.focus()
      })
      key(optionOf(HERO), 'F2')
    }

    it('sends one set-asset-name with the name and three IDs of makeId on Enter', async () => {
      const onChange = vi.fn(ok)
      const makeId = vi.fn((prefix: string) => `${prefix}_new`)
      drawA({ onChange, makeId })
      open()
      expect(nameInput()?.value).toBe('Image')
      type('Hero')
      key(nameInput(), 'Enter')
      await flush()
      expect(onChange).toHaveBeenCalledExactlyOnceWith({
        operation: 'set-asset-name',
        payload: { asset: HERO, name: 'Hero', ids: { componentType: 'ct_new', field: 'fld_new', component: 'c_new' } },
      })
      expect(makeId.mock.calls.map(([prefix]) => prefix).sort()).toEqual(['c', 'ct', 'fld'])
    })

    it('opens the form with the name of the asset, and sends nothing for an unchanged text', () => {
      const onChange = vi.fn(ok)
      drawA({ model: named, scope: [{ store: 'product', model: named }], onChange })
      open()
      expect(nameInput()?.value).toBe('Hero')
      key(nameInput(), 'Enter')
      expect(onChange).not.toHaveBeenCalled()
      expect(nameInput()).toBeNull()
    })

    it('does nothing on F2 with no onChange', () => {
      drawA()
      open()
      expect(nameInput()).toBeNull()
    })

    it('shows the new name in the row, the heading, and the select and options of an asset field', () => {
      draw({ model: base, scope: [{ store: 'product', model: base }], selectedAsset: HERO })
      expect(container.querySelector('[data-asset-label]')?.textContent).toBe('Image')
      draw({ model: named, scope: [{ store: 'product', model: named }], selectedAsset: HERO })
      expect(container.querySelector('[data-asset-label]')?.textContent).toBe('Hero')
      expect(container.querySelector('h2')?.textContent).toBe('Hero')
      draw({ model: named, scope: [{ store: 'product', model: named }], selected: PLAYER })
      const select = container.querySelector('select')
      expect(select?.selectedOptions[0]?.textContent).toBe('Hero · a_5f0e1d2c')
      expect(Array.from(select?.options ?? []).map((option) => option.textContent)).toEqual(['Hero · a_5f0e1d2c'])
    })
  })

  describe('the row menu of an asset', () => {
    const IMAGE = 'ct_image'
    const PIC = 'fld_pic'
    const HERO = 'a_5f0e1d2c-0001'
    const BARE = 'a_6a0e1d2c-0002'
    const MOON = 'a_7b0e1d2c-0003'
    const HASH = `sha256-${'7'.repeat(64)}`
    const assetModel: Model = {
      definitions: [
        { id: IMAGE, label: 'Image', fields: [{ id: PIC, label: 'bytes', type: 'bytes', accept: ['image/*'] }] },
      ],
      entities: [],
      assets: [
        { id: HERO, enabled: true, components: [comp(HERO, IMAGE, { [PIC]: HASH })] },
        { id: BARE, enabled: true, components: [] },
        { id: MOON, enabled: true, components: [comp(MOON, IMAGE, { [PIC]: HASH })] },
      ],
    }
    const ok = () => Promise.resolve({ saved: true as const })
    const drawM = (props: Partial<ProductPanelProps> = {}) => {
      draw({
        model: assetModel,
        scope: [{ store: 'product', model: assetModel }],
        selectedAsset: HERO,
        onSelectAsset: () => undefined,
        onChange: ok,
        ...props,
      })
    }
    const optionOf = (id: string) => container.querySelector<HTMLElement>(`[data-asset-option="${id}"]`) as HTMLElement
    const menuItems = () => Array.from(document.querySelectorAll<HTMLElement>('[role="menuitem"]'))
    const itemOf = (label: string) => menuItems().find((item) => item.textContent.startsWith(label)) as HTMLElement
    const settle = async () => {
      await act(async () => {
        for (let frame = 0; frame < 6; frame++) {
          await new Promise((resolve) => requestAnimationFrame(resolve))
        }
      })
    }
    const rightClick = (element: Element) => {
      act(() => {
        element.dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, cancelable: true, button: 2 }))
      })
    }
    const chooseItem = (label: string) => {
      act(() => {
        for (const type of ['pointerdown', 'mousedown', 'pointerup', 'mouseup', 'click']) {
          itemOf(label).dispatchEvent(new MouseEvent(type, { bubbles: true, cancelable: true, button: 0 }))
        }
      })
    }
    const nameInput = () => container.querySelector<HTMLInputElement>('[data-asset-name-form] input')

    it('opens the name form of the asset and puts the focus in its input for Rename', async () => {
      drawM()
      act(() => {
        optionOf(MOON).focus()
      })
      rightClick(optionOf(MOON))
      await settle()
      chooseItem('Rename')
      await settle()
      expect(nameInput()).not.toBeNull()
      expect(document.activeElement).toBe(nameInput())
    })

    it('enables Replace image for an asset with an image field when onReplaceImage is set', async () => {
      drawM({ onReplaceImage: ok })
      rightClick(optionOf(MOON))
      await settle()
      expect(itemOf('Replace image').hasAttribute('data-disabled')).toBe(false)
    })

    it('disables Replace image for an asset with no image field', async () => {
      drawM({ onReplaceImage: ok })
      rightClick(optionOf(BARE))
      await settle()
      expect(itemOf('Replace image').hasAttribute('data-disabled')).toBe(true)
    })

    it('disables Replace image when the panel shows Workbench (tools)', async () => {
      drawM({ source: 'workbench' })
      expect(container.textContent).toContain('Workbench (tools)')
      rightClick(optionOf(HERO))
      await settle()
      expect(itemOf('Replace image').hasAttribute('data-disabled')).toBe(true)
    })

    it('selects the asset and opens the picker of its header for Replace image', async () => {
      const onSelectAsset = vi.fn()
      drawM({ onReplaceImage: ok, onSelectAsset, selectedAsset: HERO })
      const click = vi.spyOn(HTMLInputElement.prototype, 'click').mockImplementation(() => undefined)
      rightClick(optionOf(MOON))
      await settle()
      chooseItem('Replace image')
      await settle()
      expect(onSelectAsset).toHaveBeenCalledWith(MOON)
      // The parent holds the selection: draw it as the parent does.
      drawM({ onReplaceImage: ok, onSelectAsset, selectedAsset: MOON })
      await settle()
      expect(click).toHaveBeenCalledTimes(1)
      expect((click.mock.contexts[0] as HTMLInputElement).hasAttribute('data-replace-picker')).toBe(true)
      click.mockRestore()
    })

    it('opens the picker at once when the asset is already selected', async () => {
      drawM({ onReplaceImage: ok, selectedAsset: MOON })
      const click = vi.spyOn(HTMLInputElement.prototype, 'click').mockImplementation(() => undefined)
      rightClick(optionOf(MOON))
      await settle()
      chooseItem('Replace image')
      await settle()
      expect(click).toHaveBeenCalledTimes(1)
      click.mockRestore()
    })
  })

  describe('the entity filter', () => {
    const box = () => container.querySelector<HTMLInputElement>('input[aria-label="Filter entities"]')
    const type = (text: string) => {
      const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')?.set
      act(() => {
        setter?.call(box(), text)
        box()?.dispatchEvent(new Event('input', { bubbles: true }))
      })
    }

    it('matches the full ID of an entity, not only its short ID', () => {
      draw()
      type('bbbb-cccc')
      expect(items().map((item) => item.textContent)).toEqual(['Switche_5f0c1d2e'])
    })

    it('matches the label of a component type', () => {
      draw()
      type('counter')
      expect(items().map((item) => item.textContent)).toEqual(['Color, Countere_99969ed3'])
    })

    it('keeps a hidden selected entity in the inspector', () => {
      draw({ selected: SWITCH_ENTITY })
      type('color')
      expect(items()).toHaveLength(1)
      expect(container.querySelector('h2')?.textContent).toBe('Switch')
    })

    it('clears the text when the source changes', () => {
      draw()
      type('color')
      draw({ source: 'workbench' })
      expect(box()?.value).toBe('')
      expect(items()).toHaveLength(2)
    })
  })
  describe('the rename of an entity', () => {
    const ok = () => Promise.resolve({ saved: true as const })
    const rowOf = (id: string) => container.querySelector<HTMLElement>(`[data-entity-row="${id}"]`)
    const nameBox = () => container.querySelector<HTMLInputElement>('input[aria-label^="Name of"]')
    const keyOn = (element: Element | null | undefined, name: string) => {
      act(() => {
        element?.dispatchEvent(new KeyboardEvent('keydown', { key: name, bubbles: true, cancelable: true }))
      })
    }
    const typeName = (text: string) => {
      act(() => {
        const input = nameBox()
        if (input) {
          Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')?.set?.call(input, text)
          input.dispatchEvent(new Event('input', { bubbles: true }))
        }
      })
    }
    const settle = async () => {
      await act(async () => {
        await Promise.resolve()
      })
    }
    const rename = async (id: string, text: string) => {
      act(() => {
        rowOf(id)?.focus()
      })
      keyOn(rowOf(id), 'F2')
      typeName(text)
      keyOn(nameBox(), 'Enter')
      await settle()
    }

    it('sends one set-entity-name with the name and three IDs of makeId on Enter', async () => {
      const onChange = vi.fn(ok)
      const makeId = vi.fn((prefix: string) => `${prefix}_new`)
      draw({ onChange, makeId })
      await rename(SWITCH_ENTITY, 'Gold coin')
      expect(onChange).toHaveBeenCalledExactlyOnceWith({
        operation: 'set-entity-name',
        payload: {
          entity: SWITCH_ENTITY,
          name: 'Gold coin',
          ids: { componentType: 'ct_new', field: 'fld_new', component: 'c_new' },
        },
      })
      expect(makeId.mock.calls.map(([prefix]) => prefix).sort()).toEqual(['c', 'ct', 'fld'])
    })

    it('does nothing on F2 with no onChange', () => {
      draw()
      act(() => {
        rowOf(SWITCH_ENTITY)?.focus()
      })
      keyOn(rowOf(SWITCH_ENTITY), 'F2')
      expect(nameBox()).toBeNull()
    })

    it('shows the reason of a refusal and keeps the text', async () => {
      draw({ onChange: () => Promise.resolve({ saved: false as const, reason: 'No Name field.' }) })
      await rename(SWITCH_ENTITY, 'Gold coin')
      expect(container.querySelector('[role="alert"]')?.textContent).toBe('The name is not saved. No Name field.')
      expect(nameBox()?.value).toBe('Gold coin')
    })

    it('restores the name of an entity with one rewind, with a different name at each step', async () => {
      const ENT = 'e_c0d5e6f1-7a82-4b93-a104-5d6e7f8091a2'
      const hubModel: Model = {
        assets: [],
        definitions: [
          {
            id: 'ct_3f2a9c1e-8b47-4d0a-9e51-6c2f7a1b0d34',
            label: 'Switch',
            fields: [{ id: 'fld_b81d04e7-2c6f-4a39-8d15-0e9a7f3c5b62', label: 'on', type: 'boolean' }],
          },
        ],
        entities: [
          {
            id: ENT,
            enabled: true,
            components: [
              {
                id: 'c_7a1e4b2d-9c3f-4e58-b6a0-1d2c3e4f5a6b',
                type: 'ct_3f2a9c1e-8b47-4d0a-9e51-6c2f7a1b0d34',
                enabled: true,
                fields: {},
              },
            ],
          },
        ],
      }
      const hub = createHub({ subsystems: [createStore({ id: 'product', model: hubModel })] })
      const form = hub.attach({ id: 'form', kind: 'input' })
      hub.start()
      const current = () => hub.read().product as Model
      const onChange = async (change: { operation: string; payload: unknown }) => {
        const outcome = await form.submit({ type: `product/${change.operation}`, payload: change.payload })
        return outcome.ok ? { saved: true as const } : { saved: false as const, reason: 'refused' }
      }
      const show = () => {
        draw({ model: current(), scope: [{ store: 'product', model: current() }], onChange })
      }
      show()
      const rowText = () => rowOf(ENT)?.querySelector('[data-entity-name]')?.textContent
      const stored = () => nameOf(current().entities[0], current().definitions)
      expect(rowText()).toBe('Switch')
      await rename(ENT, 'Gold coin')
      show()
      expect(rowText()).toBe('Gold coin')
      await rename(ENT, 'Silver coin')
      show()
      expect(rowText()).toBe('Silver coin')
      await act(async () => {
        await form.submit(hubInputs.rewind(1))
      })
      show()
      expect(stored()).toBe('Gold coin')
      expect(rowText()).toBe('Gold coin')
      await act(async () => {
        await form.submit(hubInputs.rewind(0))
      })
      show()
      expect(stored()).toBeUndefined()
      expect(rowText()).toBe('Switch')
    })
  })

  describe('a model that is not correct', () => {
    const selectModel = () =>
      Array.from(container.querySelectorAll('label')).find((item) => item.textContent === 'Model')

    it('keeps the select Model and shows the message in place of the lists', () => {
      draw({ notCorrect: true })
      expect(selectModel()?.control?.textContent).toBe('Game')
      expect(container.querySelector('section[aria-label="Product model"]')).not.toBeNull()
      expect(container.textContent).toContain('The model on the disk is not correct')
      expect(container.querySelector('nav[aria-label="Entities"]')).toBeNull()
      expect(container.querySelector('nav')).toBeNull()
      expect(container.querySelector('section[aria-label="Assets"]')).toBeNull()
      expect(container.querySelector('section[aria-label="Component types"]')).toBeNull()
      expect(container.querySelector('[data-component-types]')).toBeNull()
    })

    it('calls onShowProblems with the button Show problems, after the select Model', () => {
      const onShowProblems = vi.fn()
      draw({ notCorrect: true, onShowProblems })
      const button = Array.from(container.querySelectorAll('button')).find(
        (item) => item.textContent === 'Show problems',
      )
      expect(button).toBeDefined()
      expect(selectModel()?.control?.compareDocumentPosition(button as Node)).toBe(Node.DOCUMENT_POSITION_FOLLOWING)
      pressElement(button as HTMLButtonElement)
      expect(onShowProblems).toHaveBeenCalledOnce()
    })

    it('shows the lists and no message with notCorrect false', () => {
      draw({ notCorrect: false })
      expect(container.querySelector('section[aria-label="Product model"]')).toBeNull()
      expect(container.querySelector('nav[aria-label="Entities"]')).not.toBeNull()
      expect(container.querySelector('section[aria-label="Assets"]')).not.toBeNull()
    })

    it('shows the workbench model as before with the source workbench', () => {
      draw({ notCorrect: true, source: 'workbench' })
      expect(container.querySelector('section[aria-label="Product model"]')).toBeNull()
      expect(container.querySelector('nav[aria-label="Entities"]')).not.toBeNull()
      expect(container.querySelector('section[aria-label="Assets"]')).not.toBeNull()
      expect(container.textContent).toContain('These are the entities of the workbench itself.')
    })
  })
})
