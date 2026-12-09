import { describe, expect, it, vi } from 'vitest'
import { FIELD_TYPES } from '@thrashplay/wishem-core'
import { pressElement } from '../test/press.js'
import { useRender } from '../test/render.js'
import { buttonOf, flush, inputOf, press, pressKey, typeInto } from '../test/secrets-dom.js'
import { FieldForm, type FieldFormProps } from './FieldForm.js'
import type { ChangeOutcome } from './FieldRow.js'

const saved = (): Promise<ChangeOutcome> => Promise.resolve({ saved: true })
const TYPES = [
  { id: 'ct_image', label: 'Image' },
  { id: 'ct_player', label: 'Player' },
]

describe('FieldForm', () => {
  const view = useRender()
  const draw = (props: Partial<FieldFormProps> = {}) => {
    view.draw(<FieldForm takenLabels={['x']} types={TYPES} onAdd={saved} onCancel={vi.fn()} {...props} />)
  }
  const label = () => inputOf(view.container, 'Label') as HTMLInputElement
  const trigger = (name: string) =>
    Array.from(view.container.querySelectorAll('label')).find((candidate) => candidate.textContent === name)?.control ??
    undefined
  const choose = (name: string, option: string) => {
    pressElement(trigger(name) as HTMLElement)
    const choice = Array.from(document.querySelectorAll('[role="option"]')).find((item) => item.textContent === option)
    pressElement(choice as Element)
  }
  const options = (name: string) => {
    pressElement(trigger(name) as HTMLElement)
    return Array.from(document.querySelectorAll('[role="option"]')).map((item) => item.textContent)
  }
  const alert = () => view.container.querySelector('[role="alert"]')?.textContent

  it('shows Label, Type, Add, and Cancel, with the focus in Label', () => {
    draw()
    expect(document.activeElement).toBe(label())
    expect(trigger('Type')?.textContent).toBe('string')
    expect(buttonOf(view.container, 'Add')).toBeDefined()
    expect(buttonOf(view.container, 'Cancel')).toBeDefined()
  })

  it('offers the ten types in the order of FIELD_TYPES', () => {
    draw()
    expect(FIELD_TYPES).toHaveLength(10)
    expect(options('Type')).toEqual([...FIELD_TYPES])
  })

  it('disables Add for an empty label and for a blank label', () => {
    draw()
    expect(buttonOf(view.container, 'Add')?.disabled).toBe(true)
    typeInto(label(), '   ')
    expect(buttonOf(view.container, 'Add')?.disabled).toBe(true)
    typeInto(label(), 'y')
    expect(buttonOf(view.container, 'Add')?.disabled).toBe(false)
  })

  it('shows no extra control for a type that needs none and gives no accept and no requires', async () => {
    const onAdd = vi.fn(saved)
    draw({ onAdd })
    choose('Type', 'reference')
    expect(trigger('Media types')).toBeUndefined()
    expect(trigger('Required type')).toBeUndefined()
    typeInto(label(), ' target ')
    press(view.container, 'Add')
    await flush()
    expect(onAdd).toHaveBeenCalledExactlyOnceWith({ label: 'target', type: 'reference' })
  })

  it('shows Media types with image/* for bytes and splits the items', async () => {
    const onAdd = vi.fn(saved)
    draw({ onAdd })
    choose('Type', 'bytes')
    const media = inputOf(view.container, 'Media types') as HTMLInputElement
    expect(media.value).toBe('image/*')
    typeInto(media, 'audio/wav, audio/ogg')
    typeInto(label(), 'sound')
    press(view.container, 'Add')
    await flush()
    expect(onAdd).toHaveBeenCalledExactlyOnceWith({
      label: 'sound',
      type: 'bytes',
      accept: ['audio/wav', 'audio/ogg'],
    })
  })

  it('gives accept with the default text and drops the empty items', async () => {
    const onAdd = vi.fn(saved)
    draw({ onAdd })
    choose('Type', 'bytes')
    typeInto(label(), 'pic')
    press(view.container, 'Add')
    await flush()
    expect(onAdd).toHaveBeenLastCalledWith({ label: 'pic', type: 'bytes', accept: ['image/*'] })
    typeInto(inputOf(view.container, 'Media types') as HTMLInputElement, ' a/b ,, c/d, ')
    press(view.container, 'Add')
    await flush()
    expect(onAdd).toHaveBeenLastCalledWith({ label: 'pic', type: 'bytes', accept: ['a/b', 'c/d'] })
  })

  it.each(['asset', 'asset-list'])('shows Required type with Any and the types for %s', async (type) => {
    const onAdd = vi.fn(saved)
    draw({ onAdd })
    choose('Type', type)
    expect(trigger('Required type')?.textContent).toBe('Any')
    expect(options('Required type')).toEqual(['Any', 'Image', 'Player'])
    pressKey(document.querySelector('[role="listbox"]') as Element, 'Escape')
    typeInto(label(), 'sprite')
    press(view.container, 'Add')
    await flush()
    expect(onAdd).toHaveBeenCalledExactlyOnceWith({ label: 'sprite', type })
  })

  it('gives requires with the ID of the chosen type', async () => {
    const onAdd = vi.fn(saved)
    draw({ onAdd })
    choose('Type', 'asset')
    choose('Required type', 'Image')
    typeInto(label(), 'sprite')
    press(view.container, 'Add')
    await flush()
    expect(onAdd).toHaveBeenCalledExactlyOnceWith({ label: 'sprite', type: 'asset', requires: 'ct_image' })
  })

  it('gives no accept and no requires after a change from bytes to string', async () => {
    const onAdd = vi.fn(saved)
    draw({ onAdd })
    choose('Type', 'bytes')
    choose('Type', 'string')
    typeInto(label(), 's')
    press(view.container, 'Add')
    await flush()
    expect(onAdd).toHaveBeenCalledExactlyOnceWith({ label: 's', type: 'string' })
  })

  it('shows the text for a label that the type has and sends nothing', () => {
    const onAdd = vi.fn(saved)
    draw({ onAdd })
    typeInto(label(), ' x ')
    press(view.container, 'Add')
    expect(onAdd).not.toHaveBeenCalled()
    expect(alert()).toBe('The type has a field with the label "x".')
    expect(label().getAttribute('aria-invalid')).toBe('true')
    typeInto(label(), 'x2')
    expect(alert()).toBeUndefined()
  })

  it('keeps the values and shows the refusal of the store', async () => {
    draw({ onAdd: () => Promise.resolve({ saved: false, reason: 'The media type pictures is not correct.' }) })
    choose('Type', 'bytes')
    typeInto(label(), 'pic')
    typeInto(inputOf(view.container, 'Media types') as HTMLInputElement, 'pictures')
    press(view.container, 'Add')
    await flush()
    expect(alert()).toBe('The media type pictures is not correct.')
    expect(label().value).toBe('pic')
    expect((inputOf(view.container, 'Media types') as HTMLInputElement).value).toBe('pictures')
    expect(trigger('Type')?.textContent).toBe('bytes')
  })

  it('shows the failure text when onAdd rejects', async () => {
    const error = vi.spyOn(console, 'error').mockImplementation(() => undefined)
    draw({ onAdd: () => Promise.reject(new Error('gone')) })
    typeInto(label(), 'y')
    press(view.container, 'Add')
    await flush()
    expect(alert()).toBe('The workbench failed to apply the change.')
    error.mockRestore()
  })

  it('shows Add as loading and sends nothing a second time while it saves', async () => {
    let finish: (outcome: ChangeOutcome) => void = () => undefined
    const onAdd = vi.fn(
      () =>
        new Promise<ChangeOutcome>((done) => {
          finish = done
        }),
    )
    draw({ onAdd })
    typeInto(label(), 'y')
    press(view.container, 'Add')
    pressKey(label(), 'Enter')
    expect(onAdd).toHaveBeenCalledTimes(1)
    expect(view.container.querySelector('button[data-loading]')?.textContent).toContain('Add')
    finish({ saved: true })
    await flush()
  })

  it('sends on Enter in Label', async () => {
    const onAdd = vi.fn(saved)
    draw({ onAdd })
    typeInto(label(), 'y')
    pressKey(label(), 'Enter')
    await flush()
    expect(onAdd).toHaveBeenCalledExactlyOnceWith({ label: 'y', type: 'string' })
  })

  it('calls onCancel on Escape and on Cancel, and sends nothing', () => {
    const onAdd = vi.fn(saved)
    const onCancel = vi.fn()
    draw({ onAdd, onCancel })
    typeInto(label(), 'y')
    pressKey(label(), 'Escape')
    press(view.container, 'Cancel')
    expect(onCancel).toHaveBeenCalledTimes(2)
    expect(onAdd).not.toHaveBeenCalled()
  })

  it('starts in a state that the style guide sets', () => {
    draw({ initial: { label: 'x', type: 'bytes', media: 'pictures', state: 'refused', reason: 'No.' } })
    expect(label().value).toBe('x')
    expect((inputOf(view.container, 'Media types') as HTMLInputElement).value).toBe('pictures')
    expect(alert()).toBe('No.')
  })

  it('starts with the text for a label that the type has', () => {
    draw({ initial: { label: 'x', type: 'string', state: 'exists' } })
    expect(alert()).toBe('The type has a field with the label "x".')
  })

  it('starts with Add as loading', () => {
    draw({ initial: { label: 'x', type: 'string', state: 'saving' } })
    expect(view.container.querySelector('button[data-loading]')?.textContent).toContain('Add')
  })
})
