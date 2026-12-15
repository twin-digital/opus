import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { ComponentTypeDefinition } from '@thrashplay/wishem-core'
import {
  COLOR_COMPONENT,
  COLOR_FIELD,
  COLOR_TYPE,
  COUNT_FIELD,
  COUNTER_COMPONENT,
  COUNTER_TYPE,
  SAMPLE_ENTITY,
} from '@thrashplay/wishem-sample-product'
import { pressElement } from '../test/press.js'
import { EntityInspector, type EntityInspectorProps } from './EntityInspector.js'

const ASSET_HASH = `sha256-${'1'.repeat(64)}`

const color: ComponentTypeDefinition = {
  id: COLOR_TYPE,
  label: 'Color',
  fields: [{ id: COLOR_FIELD, label: 'color', type: 'string' }],
}
const counter: ComponentTypeDefinition = {
  id: COUNTER_TYPE,
  label: 'Counter',
  fields: [
    { id: COUNT_FIELD, label: 'count', type: 'number' },
    { id: 'fld_step', label: 'step', type: 'number' },
  ],
}

const entity: NonNullable<EntityInspectorProps['entity']> = {
  id: SAMPLE_ENTITY,
  name: 'Color, Counter',
  enabled: true,
  components: [
    { id: COLOR_COMPONENT, definition: color, enabled: true, values: { [COLOR_FIELD]: '#1d4ed8' } },
    { id: COUNTER_COMPONENT, definition: counter, enabled: true, values: { [COUNT_FIELD]: 0 } },
  ],
}
const short = (id: string) => id.slice(0, 10)

describe('EntityInspector', () => {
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

  const draw = (props: Partial<EntityInspectorProps> = {}) => {
    act(() => {
      root.render(<EntityInspector entity={entity} options={[]} types={[]} {...props} />)
    })
  }
  const text = (name: string) =>
    Array.from(container.querySelectorAll<HTMLInputElement>('input[type="text"], textarea')).find(
      (input) => input.labels?.[0]?.textContent === name,
    )
  const type = (input: HTMLInputElement, value: string) => {
    act(() => {
      Object.getOwnPropertyDescriptor(Object.getPrototypeOf(input), 'value')?.set?.call(input, value)
      input.dispatchEvent(new Event('input', { bubbles: true }))
    })
    act(() => {
      input.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true }))
    })
  }

  it('shows the name as a heading 2, and the full ID as a mono label in fg-muted', () => {
    draw()
    expect(container.querySelector('h2')?.textContent).toBe('Color, Counter')
    const id = Array.from(container.querySelectorAll('.font-mono')).find(
      (element) => element.textContent === SAMPLE_ENTITY,
    )
    expect(id?.classList.contains('text-fg-muted')).toBe(true)
  })

  it('is a section named by the entity', () => {
    draw()
    const section = container.querySelector('section')
    expect(section?.getAttribute('aria-label') ?? section?.getAttribute('aria-labelledby')).toBeTruthy()
    expect(section?.getAttribute('aria-label')).toBe('Color, Counter')
  })

  it('shows one fieldset for each component, in order, with its legend', () => {
    draw()
    const sets = Array.from(container.querySelectorAll('fieldset'))
    expect(sets.map((set) => set.querySelector('legend')?.textContent)).toEqual([
      `Color ${short(COLOR_COMPONENT)}`,
      `Counter ${short(COUNTER_COMPONENT)}`,
    ])
  })

  it('shows the short ID of a component in its legend as a mono label in fg-muted', () => {
    draw()
    const id = container.querySelector('legend .font-mono')
    expect(id?.textContent).toBe(short(COLOR_COMPONENT))
    expect(id?.classList.contains('text-fg-muted')).toBe(true)
  })

  describe('the type button', () => {
    const typeButtons = () => Array.from(container.querySelectorAll<HTMLButtonElement>('legend button'))

    it('keeps the legend as text with no onOpenType', () => {
      draw()
      expect(typeButtons()).toHaveLength(0)
    })

    it('makes the label a quiet button with a name and a description, and keeps the name of the group', () => {
      draw({ onOpenType: vi.fn() })
      const buttons = typeButtons()
      expect(buttons.map((b) => b.textContent)).toEqual(['Color', 'Counter'])
      const first = buttons[0]
      expect(first.classList.contains('text-fg-muted')).toBe(true)
      expect(first.getAttribute('data-type-button')).toBe(COLOR_COMPONENT)
      const description = document.getElementById(first.getAttribute('aria-describedby') ?? '')
      expect(description?.textContent).toBe('Opens the component type panel')
      const sets = Array.from(container.querySelectorAll('fieldset'))
      expect(sets.map((set) => set.querySelector('legend')?.textContent)).toEqual([
        `Color ${short(COLOR_COMPONENT)}`,
        `Counter ${short(COUNTER_COMPONENT)}`,
      ])
    })

    it('gives each inspector its own description ids for the same component', () => {
      const other = document.createElement('div')
      document.body.append(other)
      const otherRoot = createRoot(other)
      draw({ onOpenType: vi.fn() })
      act(() => {
        otherRoot.render(<EntityInspector entity={entity} options={[]} types={[]} onOpenType={vi.fn()} />)
      })
      const ids = [container, other].flatMap((box) =>
        Array.from(box.querySelectorAll('legend button')).map((b) => b.getAttribute('aria-describedby')),
      )
      expect(new Set(ids).size).toBe(ids.length)
      for (const id of ids) {
        expect(document.querySelectorAll(`[id="${id}"]`)).toHaveLength(1)
      }
      act(() => {
        otherRoot.unmount()
      })
      other.remove()
    })

    it('shows a label with markup as plain text in the type button', () => {
      const html = '<img src=x onerror="window.injected=1"><b>bold</b>'
      draw({
        onOpenType: vi.fn(),
        entity: {
          ...entity,
          components: [{ ...entity.components[0], definition: { ...color, label: html } }],
        },
      })
      expect(typeButtons()[0].textContent).toBe(html)
      expect(container.querySelectorAll('legend img, legend b')).toHaveLength(0)
    })

    it('calls onOpenType with the component and its type', () => {
      const onOpenType = vi.fn()
      draw({ onOpenType })
      pressElement(typeButtons()[1])
      expect(onOpenType).toHaveBeenCalledExactlyOnceWith(COUNTER_COMPONENT, COUNTER_TYPE)
    })
  })

  describe('the check boxes Enabled', () => {
    const boxes = () => Array.from(container.querySelectorAll<HTMLInputElement>('input[type="checkbox"]'))
    const box = (name: string) => boxes().find((input) => input.getAttribute('aria-label') === name)
    const flush = () =>
      act(async () => {
        await Promise.resolve()
      })

    it('shows the box of the entity and the box of each component in its group, with the visible label Enabled', () => {
      draw()
      expect(boxes().map((input) => input.getAttribute('aria-label'))).toEqual([
        'Entity enabled',
        `Color ${short(COLOR_COMPONENT)} enabled`,
        `Counter ${short(COUNTER_COMPONENT)} enabled`,
      ])
      for (const input of boxes()) {
        expect(input.labels?.[0]?.textContent).toBe('Enabled')
      }
      const sets = Array.from(container.querySelectorAll('fieldset'))
      expect(sets.map((set) => set.querySelectorAll('input[type="checkbox"]').length)).toEqual([1, 1])
    })

    it('shows the flags', () => {
      draw({
        entity: {
          ...entity,
          enabled: false,
          components: [entity.components[0], { ...entity.components[1], enabled: false }],
        },
      })
      expect(box('Entity enabled')?.checked).toBe(false)
      expect(box(`Color ${short(COLOR_COMPONENT)} enabled`)?.checked).toBe(true)
      expect(box(`Counter ${short(COUNTER_COMPONENT)} enabled`)?.checked).toBe(false)
    })

    it('keeps the rows of a disabled component active', () => {
      draw({
        onChange: () => Promise.resolve({ saved: true }),
        entity: { ...entity, components: [{ ...entity.components[0], enabled: false }, entity.components[1]] },
      })
      expect(text('color')?.disabled).toBe(false)
      expect(text('color')?.closest('fieldset')?.className).not.toContain('opacity')
    })

    it('shows two groups of one type, each with its own ID and value', () => {
      draw({
        entity: {
          ...entity,
          components: [
            entity.components[0],
            { id: 'c_5e0c2f6a-1d4b', definition: color, enabled: true, values: { [COLOR_FIELD]: '#b91c1c' } },
          ],
        },
      })
      const sets = Array.from(container.querySelectorAll('fieldset'))
      expect(sets.map((set) => set.querySelector('legend')?.textContent)).toEqual([
        `Color ${short(COLOR_COMPONENT)}`,
        'Color c_5e0c2f6a',
      ])
      expect(sets.map((set) => set.querySelector('textarea')?.value)).toEqual(['#1d4ed8', '#b91c1c'])
    })

    it('calls onSetEntityEnabled with the new value', async () => {
      const onSetEntityEnabled = vi.fn(() => Promise.resolve({ saved: true as const }))
      draw({ onSetEntityEnabled })
      act(() => {
        box('Entity enabled')?.click()
      })
      await flush()
      expect(onSetEntityEnabled).toHaveBeenCalledExactlyOnceWith(false)
    })

    it('calls onSetComponentEnabled with the component ID and the new value', async () => {
      const onSetComponentEnabled = vi.fn(() => Promise.resolve({ saved: true as const }))
      draw({ onSetComponentEnabled })
      act(() => {
        box(`Color ${short(COLOR_COMPONENT)} enabled`)?.click()
      })
      await flush()
      expect(onSetComponentEnabled).toHaveBeenCalledExactlyOnceWith(COLOR_COMPONENT, false)
    })

    it('disables each box with no change function', () => {
      draw()
      expect(boxes().map((input) => input.disabled)).toEqual([true, true, true])
    })

    it('is disabled and busy while the change waits, and keeps the focus after an accepted change', async () => {
      let accept: (outcome: { saved: true }) => void = () => undefined
      const onSetComponentEnabled = vi.fn(
        () =>
          new Promise<{ saved: true }>((done) => {
            accept = done
          }),
      )
      draw({ onSetComponentEnabled })
      const input = box(`Color ${short(COLOR_COMPONENT)} enabled`)
      act(() => {
        input?.focus()
        input?.click()
      })
      expect(input?.disabled).toBe(true)
      expect(input?.getAttribute('aria-busy')).toBe('true')
      expect(box('Entity enabled')?.hasAttribute('aria-busy')).toBe(false)
      await act(async () => {
        accept({ saved: true })
        await Promise.resolve()
      })
      expect(input?.disabled).toBe(false)
      expect(input?.hasAttribute('aria-busy')).toBe(false)
      expect(document.activeElement).toBe(input)
      expect(container.querySelector('[role="alert"]')).toBeNull()
    })

    it('shows the flag of the part and the alert line after a rejection, and keeps the focus', async () => {
      const onSetEntityEnabled = vi.fn(() =>
        Promise.resolve({ saved: false as const, reason: 'The workbench does not run. Start it, and try again.' }),
      )
      draw({ onSetEntityEnabled })
      const input = box('Entity enabled')
      act(() => {
        input?.focus()
        input?.click()
      })
      await flush()
      expect(input?.checked).toBe(true)
      expect(input?.disabled).toBe(false)
      const alert = container.querySelector('[role="alert"]')
      expect(alert?.textContent).toBe('The change is not saved. The workbench does not run. Start it, and try again.')
      expect(alert?.classList.contains('text-danger-text')).toBe(true)
      expect(document.activeElement).toBe(input)
    })

    it('shows the alert after a call that throws, and removes it with the next change', async () => {
      vi.spyOn(console, 'error').mockImplementation(() => undefined)
      const onSetEntityEnabled = vi
        .fn<(enabled: boolean) => Promise<{ saved: true }>>()
        .mockRejectedValueOnce(new Error('x'))
        .mockResolvedValue({ saved: true })
      draw({ onSetEntityEnabled })
      act(() => {
        box('Entity enabled')?.click()
      })
      await flush()
      expect(container.querySelector('[role="alert"]')?.textContent).toBe(
        'The change is not saved. The workbench failed to apply the change.',
      )
      act(() => {
        box('Entity enabled')?.click()
      })
      await flush()
      expect(container.querySelector('[role="alert"]')).toBeNull()
    })
  })

  it('shows one row for each field, also for a field with no value', () => {
    draw()
    const sets = Array.from(container.querySelectorAll('fieldset'))
    const labels = sets.map((set) =>
      Array.from(set.querySelectorAll('label'))
        .filter((label) => label.textContent !== 'Enabled')
        .map((label) => label.textContent),
    )
    expect(labels).toEqual([['color'], ['count', 'step']])
    expect(text('color')?.value).toBe('#1d4ed8')
    expect(text('count')?.value).toBe('0')
    expect(text('step')?.value).toBe('')
  })

  it('gives each row its options for a reference field', () => {
    const link: ComponentTypeDefinition = {
      id: 'ct_link',
      label: 'Link',
      fields: [{ id: 'fld_target', label: 'target', type: 'reference' }],
    }
    draw({
      entity: {
        id: 'e_1',
        name: 'Link',
        enabled: true,
        components: [{ id: 'c_link', definition: link, enabled: true, values: { fld_target: 'e_2' } }],
      },
      options: [
        { id: 'e_1', text: 'Link · e_1' },
        { id: 'e_2', text: 'Switch · e_2' },
      ],
    })
    const select = container.querySelector('select')
    expect(Array.from(select?.options ?? []).map((option) => option.textContent)).toEqual([
      'Link · e_1',
      'Switch · e_2',
    ])
    expect(select?.value).toBe('e_2')
  })

  it('calls onChange with the component ID, the field, and the value', async () => {
    const onChange = vi.fn(() => Promise.resolve({ saved: true as const }))
    draw({ onChange })
    const input = text('count')
    expect(input).toBeDefined()
    if (input) {
      type(input, '5')
    }
    await act(async () => {
      await Promise.resolve()
    })
    expect(onChange).toHaveBeenCalledExactlyOnceWith(COUNTER_COMPONENT, COUNT_FIELD, {
      operation: 'set-field',
      value: 5,
    })
  })

  it('disables the controls with no onChange', () => {
    draw()
    expect(text('count')?.disabled).toBe(true)
  })

  it('calls onClear with the component ID and the field', async () => {
    const onClear = vi.fn(() => Promise.resolve({ saved: true as const }))
    draw({ onClear })
    const button = container.querySelector<HTMLButtonElement>('button[aria-label="Clear count"]')
    act(() => {
      button?.click()
    })
    await act(async () => {
      await Promise.resolve()
    })
    expect(onClear).toHaveBeenCalledExactlyOnceWith(COUNTER_COMPONENT, COUNT_FIELD)
  })

  it('disables Clear with no onClear', () => {
    draw()
    expect(container.querySelector('button[aria-label="Clear count"]')?.getAttribute('aria-disabled')).toBe('true')
  })

  describe('a reference-list field', () => {
    const deck: ComponentTypeDefinition = {
      id: 'ct_deck',
      label: 'Deck',
      fields: [
        { id: 'fld_cards', label: 'Cards', type: 'reference-list' },
        { id: 'fld_name', label: 'name', type: 'string' },
      ],
    }
    const options = [
      { id: 'e_1', text: 'Deck · e_1' },
      { id: 'e_2', text: 'Card · e_2' },
      { id: 'e_3', text: 'Card · e_3' },
    ]
    const drawDeck = (onChange: EntityInspectorProps['onChange']) => {
      draw({
        entity: {
          id: 'e_1',
          name: 'Deck',
          enabled: true,
          components: [
            { id: 'c_deck', definition: deck, enabled: true, values: { fld_cards: ['e_2'], fld_name: 'x' } },
          ],
        },
        options,
        onChange,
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

    it('passes add-reference with the component type, the field, and the reference', async () => {
      const onChange = vi.fn(() => Promise.resolve({ saved: true as const }))
      drawDeck(onChange)
      await press('[role="group"] button:not([aria-label])')
      expect(onChange).toHaveBeenCalledExactlyOnceWith('c_deck', 'fld_cards', {
        operation: 'add-reference',
        reference: 'e_1',
      })
    })

    it('passes remove-reference with the component type, the field, and the reference', async () => {
      const onChange = vi.fn(() => Promise.resolve({ saved: true as const }))
      drawDeck(onChange)
      await press('button[aria-label="Remove Card · e_2"]')
      expect(onChange).toHaveBeenCalledExactlyOnceWith('c_deck', 'fld_cards', {
        operation: 'remove-reference',
        reference: 'e_2',
      })
    })

    it('still passes set-field for the other rows', async () => {
      const onChange = vi.fn(() => Promise.resolve({ saved: true as const }))
      drawDeck(onChange)
      const input = text('name')
      expect(input).toBeDefined()
      if (input) {
        type(input, 'y')
      }
      await act(async () => {
        await Promise.resolve()
      })
      expect(onChange).toHaveBeenCalledExactlyOnceWith('c_deck', 'fld_name', { operation: 'set-field', value: 'y' })
    })

    it('disables the list control with no onChange', () => {
      drawDeck(undefined)
      expect(container.querySelector('select')?.disabled).toBe(true)
    })
  })

  describe('an asset-list field', () => {
    const HASH = `sha256-${'4'.repeat(64)}`
    const generator: ComponentTypeDefinition = {
      id: 'ct_generator',
      label: 'Generator',
      fields: [{ id: 'fld_outputs', label: 'outputs', type: 'asset-list' }],
    }
    const drawGenerator = (onChange: EntityInspectorProps['onChange'], bytesUrl?: EntityInspectorProps['bytesUrl']) => {
      draw({
        entity: {
          id: 'e_1',
          name: 'Generator',
          enabled: true,
          components: [
            {
              id: 'c_gen',
              definition: generator,
              enabled: true,
              values: { fld_outputs: ['a_one'] },
              targetFields: {
                fld_outputs: {
                  assets: [
                    { id: 'a_one', text: 'Image · a_one', hash: HASH },
                    { id: 'a_two', text: 'Image · a_two', hash: HASH },
                  ],
                },
              },
            },
          ],
        },
        onChange,
        bytesUrl,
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

    it('gives the row the assets of its field as the options and the items', () => {
      drawGenerator(undefined, (hash) => `/probe/${hash}`)
      expect(Array.from(container.querySelectorAll('select option')).map((option) => option.textContent)).toEqual([
        'Image · a_two',
      ])
      expect(container.querySelector('[data-item] img')?.getAttribute('src')).toBe(`/probe/${HASH}`)
    })

    it('passes add-reference with the component, the field, and the asset', async () => {
      const onChange = vi.fn(() => Promise.resolve({ saved: true as const }))
      drawGenerator(onChange, (hash) => hash)
      await press('[role="group"] button:not([aria-label])')
      expect(onChange).toHaveBeenCalledExactlyOnceWith('c_gen', 'fld_outputs', {
        operation: 'add-reference',
        reference: 'a_two',
      })
    })

    it('passes remove-reference with the component, the field, and the asset', async () => {
      const onChange = vi.fn(() => Promise.resolve({ saved: true as const }))
      drawGenerator(onChange, (hash) => hash)
      await press('button[aria-label="Remove Image · a_one"]')
      expect(onChange).toHaveBeenCalledExactlyOnceWith('c_gen', 'fld_outputs', {
        operation: 'remove-reference',
        reference: 'a_one',
      })
    })
  })

  it('shows the zero state with no entity', () => {
    draw({ entity: undefined })
    expect(container.textContent).toContain('Inspector')
    expect(container.textContent).toContain('Select an entity or an asset to change it.')
    expect(container.querySelector('fieldset')).toBeNull()
    expect(container.querySelector('h2')).toBeNull()
  })

  describe('a script fault', () => {
    const fault = { component: COLOR_COMPONENT, text: 'The script Color failed at the event time/advance: boom' }
    const groups = () => Array.from(container.querySelectorAll('fieldset'))

    it('shows the callout Script error in the group of the component of the fault only', () => {
      draw({ fault })
      const [colorGroup, counterGroup] = groups()
      const callout = colorGroup.querySelector('[data-slot="title"]')?.parentElement
      expect(callout?.textContent).toBe('Script errorThe script Color failed at the event time/advance: boom')
      expect(callout?.className).toContain('border-s-danger')
      expect(counterGroup.querySelector('[data-slot="title"]')).toBeNull()
      expect(container.querySelectorAll('[data-slot="title"]')).toHaveLength(1)
    })

    it('puts the callout after the check box Enabled and before the rows', () => {
      draw({ fault })
      const group = groups()[0]
      const box = group.querySelector('input[type="checkbox"]') as Element
      const callout = group.querySelector('[data-slot="title"]')?.parentElement as Element
      const row = group.querySelector('textarea') as Element
      expect(box.compareDocumentPosition(callout) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
      expect(callout.compareDocumentPosition(row) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    })

    it('shows no callout with no fault, or with a fault of a component that the entity does not have', () => {
      draw()
      expect(container.querySelector('[data-slot="title"]')).toBeNull()
      draw({ fault: { component: 'c_other', text: 'x' } })
      expect(container.querySelector('[data-slot="title"]')).toBeNull()
    })
  })

  describe('a script fault', () => {
    const fault = { component: COLOR_COMPONENT, text: 'The script Color failed at the event time/advance: boom' }
    const groups = () => Array.from(container.querySelectorAll('fieldset'))

    it('shows the callout Script error in the group of the component of the fault only', () => {
      draw({ fault })
      const [colorGroup, counterGroup] = groups()
      const callout = colorGroup.querySelector('[data-slot="title"]')?.parentElement
      expect(callout?.textContent).toBe('Script errorThe script Color failed at the event time/advance: boom')
      expect(callout?.className).toContain('border-s-danger')
      expect(counterGroup.querySelector('[data-slot="title"]')).toBeNull()
      expect(container.querySelectorAll('[data-slot="title"]')).toHaveLength(1)
    })

    it('puts the callout after the check box Enabled and before the rows', () => {
      draw({ fault })
      const group = groups()[0]
      const box = group.querySelector('input[type="checkbox"]') as Element
      const callout = group.querySelector('[data-slot="title"]')?.parentElement as Element
      const row = group.querySelector('textarea') as Element
      expect(box.compareDocumentPosition(callout) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
      expect(callout.compareDocumentPosition(row) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    })

    it('shows no callout with no fault, or with a fault of a component that the entity does not have', () => {
      draw()
      expect(container.querySelector('[data-slot="title"]')).toBeNull()
      draw({ fault: { component: 'c_other', text: 'x' } })
      expect(container.querySelector('[data-slot="title"]')).toBeNull()
    })
  })

  describe('a component field', () => {
    const TARGET = 'fld_target'
    const SPRITE = 'c_9d8c7b6a-5f4e-4d3c-8b2a-1f0e9d8c7b6a'
    const OTHER = 'c_1a2b3c4d-5e6f-4a7b-8c9d-0e1f2a3b4c5d'
    const SPRITE_TEXT = 'Sprite · c_9d8c7b6a in asset Sprite · a_5f0e1d2c'
    const generator: ComponentTypeDefinition = {
      id: 'ct_generator',
      label: 'Generator',
      fields: [{ id: TARGET, label: 'target', type: 'component' }],
    }
    const targetFields = {
      [TARGET]: {
        groups: [
          {
            label: 'Product' as const,
            options: [
              { id: SPRITE, text: SPRITE_TEXT },
              { id: OTHER, text: 'Caption · c_1a2b3c4d in Counter · e_99969ed3' },
            ],
          },
        ],
        reference: { text: SPRITE_TEXT, problem: 'The reference is not valid: test.' },
      },
    }

    const withTarget: NonNullable<EntityInspectorProps['entity']> = {
      ...entity,
      components: [
        {
          id: 'c_generator',
          definition: generator,
          enabled: true,
          values: { [TARGET]: SPRITE },
          targetFields,
        },
      ],
    }

    it('gives the row the groups and the state of its field', () => {
      draw({ entity: withTarget })
      const select = container.querySelector('select')
      expect(container.querySelector('optgroup')?.label).toBe('Product')
      expect(select?.getAttribute('aria-invalid')).toBe('true')
      expect(container.textContent).toContain('The reference is not valid: test.')
    })

    it('commits a selection as a set-field of the component and the field', () => {
      const onChange = vi.fn(() => Promise.resolve({ saved: true as const }))
      draw({ entity: withTarget, onChange })
      act(() => {
        const select = container.querySelector('select')
        if (select) {
          Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, 'value')?.set?.call(select, OTHER)
          select.dispatchEvent(new Event('change', { bubbles: true }))
        }
      })
      expect(onChange).toHaveBeenCalledExactlyOnceWith('c_generator', TARGET, { operation: 'set-field', value: OTHER })
    })

    describe('an asset field', () => {
      const PICTURE = 'fld_picture'
      const ASSET = 'a_5f0e1d2c-3b4a-4c5d-9e8f-7a6b5c4d3e2f'
      const OTHER_ASSET = 'a_77aa12bc-3b4a-4c5d-9e8f-7a6b5c4d3e2f'
      const ASSET_TEXT = 'Image · a_5f0e1d2c'
      const frame: ComponentTypeDefinition = {
        id: 'ct_frame',
        label: 'Frame',
        fields: [{ id: PICTURE, label: 'picture', type: 'asset' }],
      }
      const withPicture: NonNullable<EntityInspectorProps['entity']> = {
        ...entity,
        components: [
          {
            id: 'c_frame',
            definition: frame,
            enabled: true,
            values: { [PICTURE]: ASSET },
            targetFields: {
              [PICTURE]: {
                groups: [
                  {
                    options: [
                      { id: ASSET, text: ASSET_TEXT },
                      { id: OTHER_ASSET, text: 'Sound · a_77aa12bc' },
                    ],
                  },
                ],
                reference: { text: ASSET_TEXT },
              },
            },
          },
        ],
      }

      it('gives the row the options of its field', () => {
        draw({ entity: withPicture })
        expect(container.querySelector('select')?.selectedOptions[0]?.textContent).toBe(ASSET_TEXT)
        expect(Array.from(container.querySelectorAll('option')).map((option) => option.textContent)).toEqual([
          ASSET_TEXT,
          'Sound · a_77aa12bc',
        ])
        expect(container.querySelector('input[type="text"], textarea')).toBeNull()
      })
    })
  })

  describe('an image-list field', () => {
    const HASH = `sha256-${'4'.repeat(64)}`
    const snap: ComponentTypeDefinition = {
      id: 'ct_snap',
      label: 'Snap',
      fields: [{ id: 'fld_images', label: 'images', type: 'image-list' }],
    }
    const drawSnap = (onClear?: EntityInspectorProps['onClear'], bytesUrl?: EntityInspectorProps['bytesUrl']) => {
      draw({
        entity: {
          id: 'e_1',
          name: 'Snap',
          enabled: true,
          components: [
            {
              id: 'c_snap',
              definition: snap,
              enabled: true,
              values: { fld_images: [{ image: HASH, candidate: 'a_one', notes: { changed: 12 } }] },
              targetFields: { fld_images: { assets: [{ id: 'a_one', text: 'Image · a_one', hash: HASH }] } },
            },
          ],
        },
        onClear,
        bytesUrl,
      })
    }

    it('gives the row the assets of its field as the text of the candidate', () => {
      drawSnap(undefined, (hash) => `/probe/${hash}`)
      const item = container.querySelector('[data-item]')
      expect(item?.textContent).toContain('Image')
      expect(item?.textContent).toContain('a_one')
      expect(item?.querySelector('img')?.getAttribute('src')).toBe(`/probe/${HASH}`)
    })

    it('passes the clear with the component and the field', async () => {
      const onClear = vi.fn(() => Promise.resolve({ saved: true as const }))
      drawSnap(onClear, (hash) => hash)
      act(() => {
        container.querySelector<HTMLButtonElement>('button[aria-label="Clear images"]')?.click()
      })
      await act(async () => {
        await Promise.resolve()
      })
      expect(onClear).toHaveBeenCalledExactlyOnceWith('c_snap', 'fld_images')
    })
  })

  describe('a waiting script', () => {
    const waits = { [COLOR_COMPONENT]: 'The script Color waits.' }
    const fault = { component: COLOR_COMPONENT, text: 'The script Color failed at the event time/advance: boom' }
    const groups = () => Array.from(container.querySelectorAll('fieldset'))
    const titles = (group: Element) => Array.from(group.querySelectorAll('[data-slot="title"]'))

    it('shows the callout Script waits in the groups of the waiting components only, with no alert', () => {
      draw({ waits })
      const [colorGroup, counterGroup] = groups()
      const [title] = titles(colorGroup)
      expect(title.parentElement?.textContent).toBe('Script waitsThe script Color waits.')
      expect(title.parentElement?.className).toContain('border-s-warning')
      expect(titles(counterGroup)).toHaveLength(0)
      expect(container.querySelector('[role="alert"]')).toBeNull()
    })

    it('puts the callout after the check box Enabled and before the rows', () => {
      draw({ waits })
      const group = groups()[0]
      const box = group.querySelector('input[type="checkbox"]') as Element
      const callout = titles(group)[0].parentElement as Element
      const row = group.querySelector('textarea') as Element
      expect(box.compareDocumentPosition(callout) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
      expect(callout.compareDocumentPosition(row) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    })

    it('puts the callout Script waits after the callout Script error', () => {
      draw({ waits, fault })
      expect(titles(groups()[0]).map((title) => title.textContent)).toEqual(['Script error', 'Script waits'])
    })
  })

  describe('Add component', () => {
    const types = [
      { id: COLOR_TYPE, label: 'Color' },
      { id: COUNTER_TYPE, label: 'Counter' },
    ]
    const row = () => container.querySelector('[data-add-component]')
    const trigger = () => row()?.querySelector<HTMLButtonElement>('[role="combobox"]')
    const add = () => row()?.querySelector<HTMLButtonElement>('button:not([role="combobox"])')
    const options = () => Array.from(document.querySelectorAll('[role="option"]')).map((option) => option.textContent)
    // A click closes the menu and returns the focus to the select.
    const choose = (label: string) => {
      act(() => {
        trigger()?.click()
      })
      const option = Array.from(document.querySelectorAll<HTMLElement>('[role="option"]')).find(
        (o) => o.textContent === label,
      )
      act(() => {
        option?.click()
      })
    }
    const settle = async () => {
      await vi.waitFor(
        () => {
          expect(document.activeElement).toBe(trigger())
        },
        { timeout: 2000 },
      )
    }
    const flush = async () => {
      await act(async () => {
        await Promise.resolve()
      })
    }

    it('ends the inspector, after the last group, with the field Component type and the button Add component', () => {
      draw({ types, onAddComponent: () => Promise.resolve({ saved: true }) })
      const last = Array.from(container.querySelectorAll('fieldset')).at(-1)
      expect(last?.compareDocumentPosition(row() as Node)).toBe(Node.DOCUMENT_POSITION_FOLLOWING)
      expect(container.querySelector('section')?.lastElementChild).toBe(row())
      expect(row()?.querySelector('label')?.textContent).toBe('Component type')
      expect(trigger()?.labels[0]?.textContent).toBe('Component type')
      expect(trigger()?.textContent).toBe('Select a type')
      expect(add()?.textContent).toBe('Add component')
    })

    it('disables the button while the select has no value', () => {
      draw({ types, onAddComponent: () => Promise.resolve({ saved: true }) })
      expect(trigger()?.disabled).toBe(false)
      expect(add()?.disabled).toBe(true)
      choose('Counter')
      expect(add()?.disabled).toBe(false)
    })

    it('offers one option for each type, in the order of the definitions', () => {
      draw({
        types: [
          { id: COUNTER_TYPE, label: 'Counter' },
          { id: COLOR_TYPE, label: 'Color' },
          { id: 'ct_switch', label: 'Switch' },
        ],
        onAddComponent: () => Promise.resolve({ saved: true }),
      })
      pressElement(trigger() as Element)
      expect(options()).toEqual(['Counter', 'Color', 'Switch'])
    })

    it('adds the short ID of the type to two types with one label only', () => {
      draw({
        types: [
          { id: 'ct_d85ac71e-0000', label: 'Color' },
          { id: 'ct_aaaaaaaa-0000', label: 'Color' },
          { id: COUNTER_TYPE, label: 'Counter' },
        ],
        onAddComponent: () => Promise.resolve({ saved: true }),
      })
      pressElement(trigger() as Element)
      expect(options()).toEqual(['Color · ct_d85ac71', 'Color · ct_aaaaaaa', 'Counter'])
    })

    it('shows the text and disables the select and the button when the model has no type', () => {
      draw({ types: [], onAddComponent: () => Promise.resolve({ saved: true }) })
      expect(trigger()?.disabled).toBe(true)
      expect(add()?.disabled).toBe(true)
      expect(row()?.textContent).toContain('The model has no component types.')
      const note = Array.from(row()?.querySelectorAll('p') ?? []).find((p) => p.textContent.startsWith('The model'))
      expect(note?.classList.contains('text-fg-muted')).toBe(true)
    })

    it('shows no text when the model has types', () => {
      draw({ types, onAddComponent: () => Promise.resolve({ saved: true }) })
      expect(row()?.textContent).not.toContain('The model has no component types.')
    })

    it('disables the select and the button with no onAddComponent', () => {
      draw({ types })
      expect(trigger()?.disabled).toBe(true)
      expect(add()?.disabled).toBe(true)
    })

    it('is not in the zero state with no entity', () => {
      draw({ entity: undefined, types })
      expect(row()).toBeNull()
    })

    it('calls onAddComponent once with the ID of the selected type', async () => {
      const onAddComponent = vi.fn(() => Promise.resolve({ saved: true as const }))
      draw({ types, onAddComponent })
      choose('Counter')
      pressElement(add() as Element)
      await flush()
      expect(onAddComponent).toHaveBeenCalledExactlyOnceWith(COUNTER_TYPE)
    })

    it('keeps the value and the focus after the outcome, so a second press adds a second component', async () => {
      const onAddComponent = vi.fn(() => Promise.resolve({ saved: true as const }))
      draw({ types, onAddComponent })
      choose('Color')
      await settle()
      act(() => {
        add()?.focus()
      })
      pressElement(add() as Element)
      await flush()
      expect(trigger()?.textContent).toBe('Color')
      expect(document.activeElement).toBe(add())
      pressElement(add() as Element)
      await flush()
      expect(onAddComponent.mock.calls).toEqual([[COLOR_TYPE], [COLOR_TYPE]])
    })

    it('shows the loading state while the input waits, keeps the focus, and sends nothing for a second press', async () => {
      let finish: (outcome: { saved: true }) => void = () => undefined
      const onAddComponent = vi.fn(() => new Promise<{ saved: true }>((resolve) => (finish = resolve)))
      draw({ types, onAddComponent })
      choose('Color')
      await settle()
      act(() => {
        add()?.focus()
      })
      pressElement(add() as Element)
      expect(add()?.getAttribute('aria-busy')).toBe('true')
      expect(add()?.disabled).toBe(false)
      expect(document.activeElement).toBe(add())
      pressElement(add() as Element)
      expect(onAddComponent).toHaveBeenCalledTimes(1)
      await act(async () => {
        finish({ saved: true })
        await Promise.resolve()
      })
      expect(add()?.hasAttribute('aria-busy')).toBe(false)
      expect(document.activeElement).toBe(add())
    })

    it('shows the alert in danger-text below the row after a refusal, and the next press clears it', async () => {
      const outcomes = [{ saved: false as const, reason: 'The type is unknown.' }, { saved: true as const }]
      const onAddComponent = vi.fn(() => Promise.resolve(outcomes.shift() ?? { saved: true as const }))
      draw({ types, onAddComponent })
      choose('Color')
      pressElement(add() as Element)
      await flush()
      const alert = container.querySelector('[role="alert"]')
      expect(alert?.textContent).toBe('The component is not added. The type is unknown.')
      expect(alert?.classList.contains('text-danger-text')).toBe(true)
      expect(add()?.compareDocumentPosition(alert as Node)).toBe(Node.DOCUMENT_POSITION_FOLLOWING)
      pressElement(add() as Element)
      expect(container.querySelector('[role="alert"]')).toBeNull()
      await flush()
      expect(container.querySelector('[role="alert"]')).toBeNull()
    })

    it('shows the alert for a rejected input', async () => {
      const spy = vi.spyOn(console, 'error').mockImplementation(() => undefined)
      draw({ types, onAddComponent: () => Promise.reject(new Error('x')) })
      choose('Color')
      pressElement(add() as Element)
      await flush()
      expect(container.querySelector('[role="alert"]')?.textContent).toBe(
        'The component is not added. The workbench failed to apply the change.',
      )
      spy.mockRestore()
    })
    it('shows the first state waiting of the style guide', () => {
      draw({ types, onAddComponent: () => Promise.resolve({ saved: true }), initialAdd: { state: 'waiting' } })
      expect(add()?.getAttribute('aria-busy')).toBe('true')
    })

    it('shows the first state refused of the style guide', () => {
      draw({
        types,
        onAddComponent: () => Promise.resolve({ saved: true }),
        initialAdd: { state: 'refused', reason: 'The type is unknown.' },
      })
      expect(container.querySelector('[role="alert"]')?.textContent).toBe(
        'The component is not added. The type is unknown.',
      )
    })
  })

  describe('the remove buttons', () => {
    const entityButton = () => container.querySelector<HTMLButtonElement>('[data-remove-entity]')
    const componentButton = (id: string) =>
      container.querySelector<HTMLButtonElement>(`[data-remove-component="${id}"]`)

    it('shows the quiet button Remove entity at the end of the heading line, with the name, the entity and the short ID', () => {
      draw({ onRemoveEntity: () => undefined })
      const button = entityButton()
      expect(button?.textContent).toBe('Remove entity')
      expect(button?.getAttribute('aria-label')).toBe(`Remove entity Color, Counter ${short(SAMPLE_ENTITY)}`)
      expect(button?.classList.contains('text-fg-muted')).toBe(true)
      const heading = container.querySelector('h2')
      expect(heading?.parentElement?.contains(button ?? null)).toBe(true)
      expect(heading?.compareDocumentPosition(button as Node)).toBe(Node.DOCUMENT_POSITION_FOLLOWING)
    })

    it('shows the quiet button Remove for each group after its legend, with the type label and the short ID', () => {
      draw({ onRemoveComponent: () => undefined })
      const sets = Array.from(container.querySelectorAll('fieldset'))
      const ids = [COLOR_COMPONENT, COUNTER_COMPONENT]
      const labels = ['Color', 'Counter']
      sets.forEach((set, index) => {
        const button = set.querySelector<HTMLButtonElement>('[data-remove-component]')
        expect(button?.getAttribute('data-remove-component')).toBe(ids[index])
        expect(button?.textContent).toBe('Remove')
        expect(button?.getAttribute('aria-label')).toBe(`Remove the component ${labels[index]} ${short(ids[index])}`)
        expect(button?.classList.contains('text-fg-muted')).toBe(true)
        expect(set.querySelector('legend')?.compareDocumentPosition(button as Node)).toBe(
          Node.DOCUMENT_POSITION_FOLLOWING,
        )
        expect(set.querySelector('legend')?.contains(button)).toBe(false)
      })
      expect(sets).toHaveLength(2)
    })

    it('keeps the text of each legend', () => {
      draw({ onRemoveComponent: () => undefined })
      expect(Array.from(container.querySelectorAll('legend')).map((legend) => legend.textContent)).toEqual([
        `Color ${short(COLOR_COMPONENT)}`,
        `Counter ${short(COUNTER_COMPONENT)}`,
      ])
    })

    it('calls onRemoveEntity once and onRemoveComponent once with the ID of the group', () => {
      const onRemoveEntity = vi.fn()
      const onRemoveComponent = vi.fn()
      draw({ onRemoveEntity, onRemoveComponent })
      pressElement(entityButton() as Element)
      expect(onRemoveEntity).toHaveBeenCalledTimes(1)
      expect(onRemoveComponent).not.toHaveBeenCalled()
      pressElement(componentButton(COUNTER_COMPONENT) as Element)
      expect(onRemoveComponent).toHaveBeenCalledExactlyOnceWith(COUNTER_COMPONENT)
      expect(onRemoveEntity).toHaveBeenCalledTimes(1)
    })

    it('disables each remove button with no handler', () => {
      draw()
      expect(entityButton()?.disabled).toBe(true)
      expect(componentButton(COLOR_COMPONENT)?.disabled).toBe(true)
      expect(componentButton(COUNTER_COMPONENT)?.disabled).toBe(true)
    })

    it('shows the loading state of the button that removing names, and of no other', () => {
      const handlers = { onRemoveEntity: vi.fn(), onRemoveComponent: vi.fn() }
      draw({ ...handlers, removing: 'entity' })
      expect(entityButton()?.getAttribute('aria-busy')).toBe('true')
      expect(entityButton()?.disabled).toBe(false)
      expect(componentButton(COLOR_COMPONENT)?.getAttribute('aria-busy')).toBeNull()
      draw({ ...handlers, removing: COUNTER_COMPONENT })
      expect(entityButton()?.getAttribute('aria-busy')).toBeNull()
      expect(componentButton(COLOR_COMPONENT)?.getAttribute('aria-busy')).toBeNull()
      expect(componentButton(COUNTER_COMPONENT)?.getAttribute('aria-busy')).toBe('true')
      expect(componentButton(COUNTER_COMPONENT)?.disabled).toBe(false)
    })

    it('sends nothing for a press while the button loads', () => {
      const onRemoveEntity = vi.fn()
      draw({ onRemoveEntity, removing: 'entity' })
      pressElement(entityButton() as Element)
      expect(onRemoveEntity).not.toHaveBeenCalled()
    })

    it('shows the alert of the entity below its button, and no alert for a group', () => {
      draw({
        onRemoveEntity: () => undefined,
        removeError: { target: 'entity', text: 'The entity is not removed. The store refuses it.' },
      })
      const alerts = container.querySelectorAll('[role="alert"]')
      expect(alerts).toHaveLength(1)
      expect(alerts[0].textContent).toBe('The entity is not removed. The store refuses it.')
      expect(alerts[0].classList.contains('text-danger-text')).toBe(true)
      expect(entityButton()?.compareDocumentPosition(alerts[0])).toBe(Node.DOCUMENT_POSITION_FOLLOWING)
      expect(container.querySelector('fieldset [role="alert"]')).toBeNull()
      expect(alerts[0].compareDocumentPosition(container.querySelector('fieldset') as Node)).toBe(
        Node.DOCUMENT_POSITION_FOLLOWING,
      )
    })

    it('shows the alert of a component in its group, below its button', () => {
      draw({
        onRemoveComponent: () => undefined,
        removeError: { target: COUNTER_COMPONENT, text: 'The component is not removed. No.' },
      })
      const sets = Array.from(container.querySelectorAll('fieldset'))
      expect(sets[0]?.querySelector('[role="alert"]')).toBeNull()
      const alert = sets[1]?.querySelector('[role="alert"]')
      expect(alert?.textContent).toBe('The component is not removed. No.')
      expect(componentButton(COUNTER_COMPONENT)?.compareDocumentPosition(alert as Node)).toBe(
        Node.DOCUMENT_POSITION_FOLLOWING,
      )
    })

    it('shows the check of the entity below the heading and before the check box Enabled', () => {
      draw({ onRemoveEntity: () => undefined, entityCheck: <div data-testid='entity-check'>question</div> })
      const check = container.querySelector('[data-testid="entity-check"]')
      expect(check).not.toBeNull()
      expect(container.querySelector('h2')?.compareDocumentPosition(check as Node)).toBe(
        Node.DOCUMENT_POSITION_FOLLOWING,
      )
      expect(
        check?.compareDocumentPosition(container.querySelector('input[aria-label="Entity enabled"]') as Node),
      ).toBe(Node.DOCUMENT_POSITION_FOLLOWING)
      expect(container.querySelector('fieldset')?.contains(check)).toBe(false)
    })

    it('shows the check of a component in its group, below its button and before its fields', () => {
      draw({
        onRemoveComponent: () => undefined,
        componentCheck: { component: COUNTER_COMPONENT, node: <div data-testid='component-check'>question</div> },
      })
      const sets = Array.from(container.querySelectorAll('fieldset'))
      expect(sets[0]?.querySelector('[data-testid="component-check"]')).toBeNull()
      const check = sets[1]?.querySelector('[data-testid="component-check"]')
      expect(check).not.toBeNull()
      expect(componentButton(COUNTER_COMPONENT)?.compareDocumentPosition(check as Node)).toBe(
        Node.DOCUMENT_POSITION_FOLLOWING,
      )
      expect(check?.compareDocumentPosition(sets[1]?.querySelector('input') as Node)).toBe(
        Node.DOCUMENT_POSITION_FOLLOWING,
      )
    })

    it('shows no check with no slot value', () => {
      draw({ onRemoveEntity: () => undefined, onRemoveComponent: () => undefined })
      expect(container.querySelector('[data-testid]')).toBeNull()
    })

    it('shows no remove button in the zero state', () => {
      draw({ entity: undefined, onRemoveEntity: () => undefined })
      expect(container.querySelector('[data-remove-entity]')).toBeNull()
    })

    it('keeps each remove button name distinct for two groups of one type', () => {
      draw({
        onRemoveComponent: () => undefined,
        entity: {
          ...entity,
          components: [
            { id: 'c_aaaaaaaaaa-1', definition: color, enabled: true, values: {} },
            { id: 'c_bbbbbbbbbb-2', definition: color, enabled: true, values: {} },
          ],
        },
      })
      const names = Array.from(container.querySelectorAll('[data-remove-component]')).map((b) =>
        b.getAttribute('aria-label'),
      )
      expect(new Set(names).size).toBe(2)
    })
  })

  describe('an asset', () => {
    const asset: NonNullable<EntityInspectorProps['asset']> = {
      hash: ASSET_HASH,
      bytesUrl: (hash) => `/bytes/${hash}`,
      entry: { mediaType: 'image/png', size: 70, width: 2, height: 2 },
      uses: 1,
    }
    const assetEntity = { ...entity, id: 'a_5f0e1d2c-aaaa', name: 'hero' }
    const boxes = () => Array.from(container.querySelectorAll<HTMLInputElement>('input[type="checkbox"]'))
    const box = (name: string) => boxes().find((input) => input.getAttribute('aria-label') === name)

    it('shows the label as the heading, the full ID, and then the header', () => {
      draw({ entity: assetEntity, asset })
      expect(container.querySelector('h2')?.textContent).toBe('hero')
      expect(container.querySelector('p.font-mono')?.textContent).toBe('a_5f0e1d2c-aaaa')
      const section = container.querySelector('section')
      const dl = section?.querySelector('dl')
      expect(dl?.textContent).toContain('image/png')
      expect(dl?.textContent).toContain('2 \u00d7 2 px')
      expect(dl?.textContent).toContain('1 use')
      const heading = section?.querySelector('h2') as Node
      const header = dl?.parentElement as Node
      const flag = box('Asset enabled') as Node
      expect(heading.compareDocumentPosition(header) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
      expect(header.compareDocumentPosition(flag) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    })

    it('names the check box of the asset Asset enabled and keeps the groups', () => {
      draw({ entity: assetEntity, asset })
      expect(boxes().map((input) => input.getAttribute('aria-label'))).toEqual([
        'Asset enabled',
        `Color ${short(COLOR_COMPONENT)} enabled`,
        `Counter ${short(COUNTER_COMPONENT)} enabled`,
      ])
      expect(container.querySelectorAll('fieldset')).toHaveLength(2)
    })

    it('calls onSetEntityEnabled with the new flag', async () => {
      const onSetEntityEnabled = vi.fn(() => Promise.resolve({ saved: true as const }))
      draw({ entity: assetEntity, asset, onSetEntityEnabled })
      act(() => {
        box('Asset enabled')?.click()
      })
      await act(async () => {
        await Promise.resolve()
      })
      expect(onSetEntityEnabled).toHaveBeenCalledExactlyOnceWith(false)
    })

    it('disables the check box with no change function', () => {
      draw({ entity: assetEntity, asset })
      expect(box('Asset enabled')?.disabled).toBe(true)
    })

    it('shows the saving state and the not-saved state of the check box', async () => {
      let reject: (outcome: { saved: false; reason: string }) => void = () => undefined
      const onSetEntityEnabled = vi.fn(
        () =>
          new Promise<{ saved: false; reason: string }>((done) => {
            reject = done
          }),
      )
      draw({ entity: assetEntity, asset, onSetEntityEnabled })
      act(() => {
        box('Asset enabled')?.click()
      })
      expect(box('Asset enabled')?.disabled).toBe(true)
      expect(box('Asset enabled')?.getAttribute('aria-busy')).toBe('true')
      await act(async () => {
        reject({ saved: false, reason: 'The workbench does not run.' })
        await Promise.resolve()
      })
      expect(container.querySelector('[role="alert"]')?.textContent).toBe(
        'The change is not saved. The workbench does not run.',
      )
    })

    it('shows the first states of the check box from initialFlag', () => {
      draw({ entity: assetEntity, asset, initialFlag: { state: 'saving' } })
      expect(box('Asset enabled')?.getAttribute('aria-busy')).toBe('true')
    })

    it('shows no callout, also with a fault and with waits', () => {
      draw({
        entity: assetEntity,
        asset,
        fault: { component: COLOR_COMPONENT, text: 'boom' },
        waits: { [COUNTER_COMPONENT]: 'waits' },
      })
      expect(container.textContent).not.toContain('Script error')
      expect(container.textContent).not.toContain('Script waits')
    })

    it('shows Remove asset on the heading line, with the label and the short ID, and no Remove entity', () => {
      draw({ entity: assetEntity, asset, onRemoveAsset: () => undefined })
      const button = container.querySelector<HTMLButtonElement>('[data-remove-asset]')
      expect(button?.textContent).toBe('Remove asset')
      expect(button?.getAttribute('aria-label')).toBe(`Remove asset hero ${short(assetEntity.id)}`)
      expect(button?.classList.contains('text-fg-muted')).toBe(true)
      expect(button?.disabled).toBe(false)
      expect(container.querySelector('h2')?.parentElement?.contains(button ?? null)).toBe(true)
      expect(container.querySelector('[data-remove-entity]')).toBeNull()
    })

    it('calls onRemoveAsset when Remove asset is pressed', () => {
      const onRemoveAsset = vi.fn()
      draw({ entity: assetEntity, asset, onRemoveAsset })
      pressElement(container.querySelector('[data-remove-asset]') as HTMLElement)
      expect(onRemoveAsset).toHaveBeenCalledTimes(1)
    })

    it('disables Remove asset with no onRemoveAsset', () => {
      draw({ entity: assetEntity, asset })
      expect(container.querySelector<HTMLButtonElement>('[data-remove-asset]')?.disabled).toBe(true)
    })

    it('shows the loading state and the alert of Remove asset, and the check below the heading line', () => {
      draw({
        entity: assetEntity,
        asset,
        onRemoveAsset: () => undefined,
        removing: 'asset',
        removeError: { target: 'asset', text: 'The asset is not removed. No.' },
        entityCheck: <p data-check=''>check</p>,
      })
      expect(container.querySelector('[data-remove-asset]')?.getAttribute('aria-busy')).toBe('true')
      expect(container.querySelector('[role="alert"]')?.textContent).toBe('The asset is not removed. No.')
      expect(container.querySelector('[data-check]')).not.toBeNull()
    })

    it('shows no Remove asset for an entity', () => {
      draw({ onRemoveEntity: () => undefined })
      expect(container.querySelector('[data-remove-asset]')).toBeNull()
      expect(container.querySelector('[data-remove-entity]')).not.toBeNull()
    })

    const pixelView = () => container.querySelector('[data-pixel-view]')
    const pixelSize = () => pixelView()?.querySelector('[data-pixel-label]')?.textContent

    it('shows the pixel view directly after the header and before the check box Asset enabled', () => {
      draw({ entity: assetEntity, asset })
      const view = pixelView()
      const header = container.querySelector('dl')?.parentElement?.parentElement
      expect(view).not.toBeNull()
      expect(header?.nextElementSibling).toBe(view)
      expect((view as Element).compareDocumentPosition(box('Asset enabled') as Node)).toBe(
        Node.DOCUMENT_POSITION_FOLLOWING,
      )
      expect(pixelSize()).toContain('2 × 2 px')
    })

    it('changes the size text of the pixel view with a new hash and entry', () => {
      draw({ entity: assetEntity, asset })
      draw({
        entity: assetEntity,
        asset: { ...asset, hash: `sha256-${'2'.repeat(64)}`, entry: { ...asset.entry!, width: 3, height: 1 } },
      })
      expect(pixelSize()).toContain('3 × 1 px')
    })

    it('keeps the size text of the pixel view when the entry of the hash does not change', () => {
      draw({ entity: assetEntity, asset })
      draw({ entity: { ...assetEntity, name: 'other' }, asset: { ...asset, uses: 2 } })
      expect(pixelSize()).toContain('2 × 2 px')
    })

    it('shows no header and no pixel view for an entity', () => {
      draw()
      expect(container.querySelector('dl')).toBeNull()
      expect(pixelView()).toBeNull()
      expect(box('Entity enabled')).toBeDefined()
    })
  })
  describe('the run mode', () => {
    const description = (element: Element | null | undefined) =>
      (element?.getAttribute('aria-describedby') ?? '')
        .split(' ')
        .filter((part) => part !== '')
        .map((part) => document.getElementById(part)?.textContent ?? '')
        .join(' ')
    const live = { [COUNTER_COMPONENT]: { [COUNT_FIELD]: 7 } }
    const section = () => container.querySelector('section')

    it('shows the live value, the saved value, and the description of a row with a different live value', () => {
      draw({ live, run: 'running' })
      expect(text('count')?.value).toBe('7')
      expect(container.textContent).toContain('Saved value: 0')
      expect(description(text('count'))).toBe('Live value Saved value: 0')
    })

    it('gives an equal live value the description `Live value` and no saved line', () => {
      draw({ live: { [COUNTER_COMPONENT]: { [COUNT_FIELD]: 0 } }, run: 'running' })
      expect(text('count')?.value).toBe('0')
      expect(container.textContent).not.toContain('Saved value')
      expect(description(text('count'))).toBe('Live value')
    })

    it('shows the saved value of a component that the live model does not hold, with no description', () => {
      draw({ live, run: 'running' })
      expect(text('color')?.value).toBe('#1d4ed8')
      expect(text('color')?.hasAttribute('aria-describedby')).toBe(false)
    })

    it('shows a field that the live component does not hold as its saved value', () => {
      draw({ live: { [COUNTER_COMPONENT]: {} }, run: 'running' })
      expect(text('count')?.value).toBe('')
      expect(container.textContent).toContain('Saved value: 0')
    })

    it('calls onKeepLive with the component, the field, and the live value', async () => {
      const onKeepLive = vi.fn(() => Promise.resolve({ saved: true as const }))
      draw({ live, run: 'running', onKeepLive })
      const button = Array.from(container.querySelectorAll('button')).find(
        (b) => b.ariaLabel === 'Keep live value of count',
      )
      pressElement(button as Element)
      await act(async () => {
        await Promise.resolve()
      })
      expect(onKeepLive).toHaveBeenCalledExactlyOnceWith(COUNTER_COMPONENT, COUNT_FIELD, 7)
    })

    it('has the border `border-s-4 border-info` with `run`, and no border with no `run`', () => {
      draw({ live, run: 'paused' })
      expect(section()?.className).toContain('border-s-4')
      expect(section()?.className).toContain('border-info')
      draw({ live })
      expect(section()?.className).not.toContain('border-info')
    })

    it('is the same as before with no `live`', () => {
      draw()
      expect(container.textContent).not.toContain('Saved value')
      expect(container.textContent).not.toContain('Keep live value')
      expect(text('count')?.value).toBe('0')
      expect(text('count')?.hasAttribute('aria-describedby')).toBe(false)
      expect(section()?.className).not.toContain('border-')
    })
  })

  describe('the places of a go-to', () => {
    const scrolled: Element[] = []
    beforeEach(() => {
      scrolled.length = 0
      Element.prototype.scrollIntoView = function (this: Element, options?: boolean | ScrollIntoViewOptions) {
        expect(options).toEqual({ block: 'nearest' })
        scrolled.push(this)
      }
    })
    afterEach(() => {
      Reflect.deleteProperty(Element.prototype, 'scrollIntoView')
    })
    const marked = () => Array.from(container.querySelectorAll('[data-problem-mark]'))

    it('has data-component on each component and data-field on each field row', () => {
      draw()
      expect(
        Array.from(container.querySelectorAll('[data-component]')).map((node) => node.getAttribute('data-component')),
      ).toEqual([COLOR_COMPONENT, COUNTER_COMPONENT])
      expect(
        Array.from(container.querySelectorAll('[data-field]')).map((node) => node.getAttribute('data-field')),
      ).toEqual([
        `${COLOR_COMPONENT}:${COLOR_FIELD}`,
        `${COUNTER_COMPONENT}:${COUNT_FIELD}`,
        `${COUNTER_COMPONENT}:fld_step`,
      ])
      expect(marked()).toEqual([])
    })

    it('marks the field row of a mark and scrolls to it', () => {
      draw({ mark: { component: COUNTER_COMPONENT, field: COUNT_FIELD, severity: 'error', n: 1 } })
      expect(marked().map((node) => node.getAttribute('data-field'))).toEqual([`${COUNTER_COMPONENT}:${COUNT_FIELD}`])
      expect(marked()[0]?.className).toContain('outline-2')
      expect(marked()[0]?.className).toContain('outline-offset-2')
      expect(marked()[0]?.className).toContain('outline-danger-text')
      expect(scrolled).toEqual(marked())
    })

    it('moves the mark to the field of the next mark', () => {
      draw({ mark: { component: COUNTER_COMPONENT, field: COUNT_FIELD, severity: 'error', n: 1 } })
      draw({ mark: { component: COLOR_COMPONENT, field: COLOR_FIELD, severity: 'warning', n: 2 } })
      expect(marked().map((node) => node.getAttribute('data-field'))).toEqual([`${COLOR_COMPONENT}:${COLOR_FIELD}`])
      expect(marked()[0]?.className).toContain('outline-warning-text')
      expect(scrolled.map((node) => node.getAttribute('data-field'))).toEqual([
        `${COUNTER_COMPONENT}:${COUNT_FIELD}`,
        `${COLOR_COMPONENT}:${COLOR_FIELD}`,
      ])
    })

    it('marks the field of a mark with n 0 and does not scroll', () => {
      draw({ mark: { component: COUNTER_COMPONENT, field: COUNT_FIELD, severity: 'warning', n: 0 } })
      expect(marked()).toHaveLength(1)
      expect(scrolled).toEqual([])
    })

    it('marks the component when the mark has no field, in the role of the severity', () => {
      draw({ mark: { component: COUNTER_COMPONENT, severity: 'message', n: 1 } })
      expect(marked().map((node) => node.getAttribute('data-component'))).toEqual([COUNTER_COMPONENT])
      expect(marked()[0]?.className).toContain('outline-info-text')
    })

    it('marks nothing for a mark of a component that the entity does not hold', () => {
      draw({ mark: { component: 'c_gone', severity: 'error', n: 1 } })
      expect(marked()).toEqual([])
      expect(scrolled).toEqual([])
    })
  })
})
