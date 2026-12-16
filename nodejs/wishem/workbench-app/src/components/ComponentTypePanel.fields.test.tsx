import { act } from 'react'
import { describe, expect, it, vi } from 'vitest'
import { pressElement } from '../test/press.js'
import { useRender } from '../test/render.js'
import { buttonOf, flush, inputOf, press, pressKey, typeInto } from '../test/secrets-dom.js'
import { ComponentTypePanel, type ComponentTypePanelProps, type TypeEditProps } from './ComponentTypePanel.js'
import { fieldLabelError } from './type-edit.js'

type Edit = NonNullable<TypeEditProps['edit']>

const FIELDS = [
  { id: 'fld_x', label: 'x', type: 'number' },
  { id: 'fld_title', label: 'title', type: 'string' },
] as const

const definition = (fields: TypeEditProps['fields'] = FIELDS) => ({
  id: 'ct_player',
  label: 'Player',
  fields: [...fields],
})

const ok = () => Promise.resolve({ ok: true as const })

const makeEdit = (fields: TypeEditProps['fields'] = FIELDS, over: Partial<Edit> = {}) =>
  ({
    rename: vi.fn(ok),
    remove: vi.fn(ok),
    labelError: () => undefined,
    uses: { entities: 0, assets: 0 },
    addField: vi.fn(ok),
    renameField: vi.fn(ok),
    removeField: vi.fn(ok),
    fieldLabelError: (label: string, self?: string) =>
      fieldLabelError(label, { ...definition(fields), fields: fields.map((f) => ({ ...f })) }, self),
    values: vi.fn(() => ({ entities: 0, assets: 0 })),
    ...over,
  }) satisfies Edit

const base: ComponentTypePanelProps = {
  label: 'Player',
  target: 'product',
  fields: FIELDS,
  assetTypes: [
    { id: 'ct_image', label: 'Image' },
    { id: 'ct_sound', label: 'Sound' },
  ],
  info: { status: 'none', views: [], secrets: [] },
  entityCount: 0,
  secrets: [],
  storedSecrets: { status: 'ready', names: [] },
  onSaveKey: () => Promise.resolve({ ok: true }),
  files: [],
  file: undefined,
  onFile: () => undefined,
  tab: 'wish',
  onTab: () => undefined,
  box: { key: 0, draft: '' },
  working: false,
  gone: false,
  onSend: () => undefined,
  onStop: () => undefined,
  onBack: () => undefined,
}

describe('ComponentTypePanel, the fields', () => {
  const view = useRender()
  const draw = (props: Partial<ComponentTypePanelProps> = {}) => {
    view.draw(<ComponentTypePanel {...base} {...props} />)
  }
  const el = (name: string) => buttonOf(view.container, name)
  const active = () => document.activeElement
  const label = () => inputOf(view.container, 'Label')
  const fieldsRow = () => view.container.querySelector('dt')?.nextElementSibling
  const pick = (trigger: string, option: string) => {
    const select = view.container.querySelector<HTMLElement>(`button[role="combobox"][id="${labelFor(trigger)}"]`)
    pressElement(select as Element)
    const item = Array.from(document.querySelectorAll('[role="option"]')).find((o) => o.textContent === option)
    pressElement(item as Element)
  }
  const labelFor = (text: string) =>
    Array.from(view.container.querySelectorAll('label')).find((l) => l.textContent === text)?.htmlFor ?? ''

  it('shows each field with Rename and Remove, then Add field, with the accessible names', () => {
    draw({ edit: makeEdit() })
    const names = Array.from(fieldsRow()?.querySelectorAll('button') ?? []).map((b) => b.getAttribute('aria-label'))
    expect(names).toEqual(['Rename field x', 'Remove field x', 'Rename field title', 'Remove field title', null])
    expect(fieldsRow()?.textContent).toContain('x · number')
    expect(fieldsRow()?.textContent).toContain('title · string')
    expect(fieldsRow()?.textContent.endsWith('Add field')).toBe(true)
    expect(Array.from(fieldsRow()?.querySelectorAll('button') ?? []).map((b) => b.textContent)).toEqual([
      'Rename',
      'Remove',
      'Rename',
      'Remove',
      'Add field',
    ])
  })

  it('shows No fields and Add field for a type with no field', () => {
    draw({ fields: [], edit: makeEdit([]) })
    expect(fieldsRow()?.textContent).toBe('No fieldsAdd field')
  })

  it('disables each control with no edit', () => {
    draw()
    const buttons = Array.from(fieldsRow()?.querySelectorAll('button') ?? [])
    expect(buttons).toHaveLength(5)
    expect(buttons.every((b) => b.disabled)).toBe(true)
  })

  describe('Add field', () => {
    it('opens the form in the place of the button with the focus on Label and the type string', () => {
      draw({ edit: makeEdit() })
      press(view.container, 'Add field')
      expect(el('Add field')).toBeUndefined()
      expect(active()).toBe(label())
      expect(view.container.querySelector('button[role="combobox"]')?.textContent).toBe('string')
      expect(el('Add')).toBeDefined()
      expect(el('Cancel')).toBeDefined()
      expect(inputOf(view.container, 'Accepted media types')).toBeUndefined()
    })

    it('lists each field type in the select', () => {
      draw({ edit: makeEdit() })
      press(view.container, 'Add field')
      pressElement(view.container.querySelector('button[role="combobox"]') as Element)
      const names = Array.from(document.querySelectorAll('[role="option"]')).map((o) => o.textContent)
      expect(names).toContain('string')
      expect(names).toContain('bytes')
      expect(names).toContain('asset-list')
    })

    it('shows Accepted media types with image/* for bytes', () => {
      draw({ edit: makeEdit() })
      press(view.container, 'Add field')
      pick('Type', 'bytes')
      expect(inputOf(view.container, 'Accepted media types')?.value).toBe('image/*')
    })

    it('shows Asset type with Any asset and each type of the model for asset and asset-list', () => {
      draw({ edit: makeEdit() })
      press(view.container, 'Add field')
      for (const type of ['asset', 'asset-list']) {
        pick('Type', type)
        const trigger = view.container.querySelector<HTMLElement>(
          `button[role="combobox"][id="${labelFor('Asset type')}"]`,
        )
        expect(trigger?.textContent).toBe('Any asset')
        pressElement(trigger as Element)
        expect(Array.from(document.querySelectorAll('[role="option"]')).map((o) => o.textContent)).toEqual([
          'Any asset',
          'Image',
          'Sound',
        ])
        pressElement(document.querySelector('[role="option"]') as Element)
      }
    })

    it('sends a number field with the trimmed label and closes with the focus on Add field', async () => {
      const edit = makeEdit()
      draw({ edit })
      press(view.container, 'Add field')
      typeInto(label() as HTMLInputElement, '  z  ')
      pick('Type', 'number')
      press(view.container, 'Add')
      await flush()
      expect(edit.addField).toHaveBeenCalledExactlyOnceWith({
        label: 'z',
        type: 'number',
        accept: 'image/*',
        assetType: '',
      })
      expect(label()).toBeUndefined()
      expect(active()).toBe(el('Add field'))
    })

    it('sends the draft of a bytes field and of an asset field with its type', async () => {
      const edit = makeEdit()
      draw({ edit })
      press(view.container, 'Add field')
      typeInto(label() as HTMLInputElement, 'picture')
      pick('Type', 'bytes')
      typeInto(inputOf(view.container, 'Accepted media types') as HTMLInputElement, 'image/png, image/webp')
      press(view.container, 'Add')
      await flush()
      expect(edit.addField).toHaveBeenLastCalledWith({
        label: 'picture',
        type: 'bytes',
        accept: 'image/png, image/webp',
        assetType: '',
      })
      press(view.container, 'Add field')
      typeInto(label() as HTMLInputElement, 'sprite')
      pick('Type', 'asset')
      pick('Asset type', 'Image')
      press(view.container, 'Add')
      await flush()
      expect(edit.addField).toHaveBeenLastCalledWith(
        expect.objectContaining({ label: 'sprite', type: 'asset', assetType: 'ct_image' }),
      )
    })

    it('submits with Enter in a text input', async () => {
      const edit = makeEdit()
      draw({ edit })
      press(view.container, 'Add field')
      typeInto(label() as HTMLInputElement, 'z')
      pressKey(label() as Element, 'Enter')
      await flush()
      expect(edit.addField).toHaveBeenCalledTimes(1)
    })

    it('closes with Escape and with Cancel, sends nothing, and puts the focus on Add field', () => {
      const edit = makeEdit()
      draw({ edit })
      press(view.container, 'Add field')
      pressKey(label() as Element, 'Escape')
      expect(label()).toBeUndefined()
      expect(active()).toBe(el('Add field'))
      press(view.container, 'Add field')
      press(view.container, 'Cancel')
      expect(label()).toBeUndefined()
      expect(active()).toBe(el('Add field'))
      expect(edit.addField).not.toHaveBeenCalled()
    })

    it('shows Type a label. for an empty label and sends nothing', async () => {
      const edit = makeEdit()
      draw({ edit })
      press(view.container, 'Add field')
      typeInto(label() as HTMLInputElement, '   ')
      press(view.container, 'Add')
      await flush()
      expect(view.container.textContent).toContain('Type a label.')
      expect(label()?.getAttribute('aria-invalid')).toBe('true')
      expect(edit.addField).not.toHaveBeenCalled()
    })

    it('shows the error of a label that the type has and sends nothing', async () => {
      const edit = makeEdit()
      draw({ edit })
      press(view.container, 'Add field')
      typeInto(label() as HTMLInputElement, 'x')
      press(view.container, 'Add')
      await flush()
      expect(view.container.textContent).toContain('The type Player has a field with the label x.')
      expect(edit.addField).not.toHaveBeenCalled()
    })

    it('shows Type one media type or more. on Accepted media types and sends nothing', async () => {
      const edit = makeEdit()
      draw({ edit })
      press(view.container, 'Add field')
      typeInto(label() as HTMLInputElement, 'picture')
      pick('Type', 'bytes')
      typeInto(inputOf(view.container, 'Accepted media types') as HTMLInputElement, ' , ')
      press(view.container, 'Add')
      await flush()
      expect(view.container.textContent).toContain('Type one media type or more.')
      expect(inputOf(view.container, 'Accepted media types')?.getAttribute('aria-invalid')).toBe('true')
      expect(label()?.getAttribute('aria-invalid')).toBeNull()
      expect(edit.addField).not.toHaveBeenCalled()
    })

    it('clears the error when the label changes', async () => {
      draw({ edit: makeEdit() })
      press(view.container, 'Add field')
      press(view.container, 'Add')
      await flush()
      expect(view.container.textContent).toContain('Type a label.')
      typeInto(label() as HTMLInputElement, 'z')
      expect(view.container.textContent).not.toContain('Type a label.')
    })

    it('keeps the form with its values and the text of a refused outcome', async () => {
      const edit = makeEdit(FIELDS, {
        addField: vi.fn(() => Promise.resolve({ ok: false as const, reason: 'The media type png is not valid.' })),
      })
      draw({ edit })
      press(view.container, 'Add field')
      typeInto(label() as HTMLInputElement, 'picture')
      pick('Type', 'bytes')
      typeInto(inputOf(view.container, 'Accepted media types') as HTMLInputElement, 'png')
      press(view.container, 'Add')
      await flush()
      expect(view.container.textContent).toContain('The media type png is not valid.')
      expect(label()?.value).toBe('picture')
      expect(inputOf(view.container, 'Accepted media types')?.value).toBe('png')
    })

    it('shows the loading state, disables the other controls, and sends once during a send', async () => {
      let finish: (value: { ok: true }) => void = () => undefined
      const edit = makeEdit(FIELDS, {
        addField: vi.fn(
          () =>
            new Promise<{ ok: true }>((done) => {
              finish = done
            }),
        ),
      })
      draw({ edit })
      press(view.container, 'Add field')
      typeInto(label() as HTMLInputElement, 'z')
      press(view.container, 'Add')
      expect(el('Add')?.getAttribute('aria-busy')).toBe('true')
      expect(el('Cancel')?.disabled).toBe(true)
      expect(el('Rename field x')?.disabled).toBe(true)
      expect(el('Remove field title')?.disabled).toBe(true)
      pressKey(label() as Element, 'Enter')
      expect(edit.addField).toHaveBeenCalledTimes(1)
      await act(async () => {
        finish({ ok: true })
        await Promise.resolve()
      })
      expect(el('Rename field x')?.disabled).toBe(false)
    })
  })

  describe('Rename', () => {
    it('replaces the label with the form, with the current label and the focus on it', () => {
      draw({ edit: makeEdit() })
      press(view.container, 'Rename field title')
      expect(el('Rename field title')).toBeUndefined()
      expect(label()?.value).toBe('title')
      expect(active()).toBe(label())
      expect(fieldsRow()?.textContent).not.toContain('title · string')
      expect(el('Save')).toBeDefined()
      expect(el('Cancel')).toBeDefined()
    })

    it('sends the trimmed label with Save and puts the focus on Rename of the row', async () => {
      const edit = makeEdit()
      draw({ edit })
      press(view.container, 'Rename field x')
      typeInto(label() as HTMLInputElement, ' posX ')
      press(view.container, 'Save')
      await flush()
      expect(edit.renameField).toHaveBeenCalledExactlyOnceWith('fld_x', 'posX')
      expect(active()).toBe(el('Rename field x'))
    })

    it('sends nothing for the same label and closes', async () => {
      const edit = makeEdit()
      draw({ edit })
      press(view.container, 'Rename field x')
      typeInto(label() as HTMLInputElement, ' x ')
      pressKey(label() as Element, 'Enter')
      await flush()
      expect(edit.renameField).not.toHaveBeenCalled()
      expect(label()).toBeUndefined()
      expect(active()).toBe(el('Rename field x'))
    })

    it('closes with Escape and Cancel and puts the focus on Rename of the row', () => {
      const edit = makeEdit()
      draw({ edit })
      press(view.container, 'Rename field title')
      pressKey(label() as Element, 'Escape')
      expect(active()).toBe(el('Rename field title'))
      press(view.container, 'Rename field title')
      press(view.container, 'Cancel')
      expect(active()).toBe(el('Rename field title'))
      expect(edit.renameField).not.toHaveBeenCalled()
    })

    it('shows the label errors and sends nothing', async () => {
      const edit = makeEdit()
      draw({ edit })
      press(view.container, 'Rename field title')
      typeInto(label() as HTMLInputElement, 'x')
      press(view.container, 'Save')
      await flush()
      expect(view.container.textContent).toContain('The type Player has a field with the label x.')
      typeInto(label() as HTMLInputElement, '')
      press(view.container, 'Save')
      await flush()
      expect(view.container.textContent).toContain('Type a label.')
      expect(edit.renameField).not.toHaveBeenCalled()
    })

    it('keeps the form with the text of a refused outcome', async () => {
      const edit = makeEdit(FIELDS, {
        renameField: vi.fn(() => Promise.resolve({ ok: false as const, reason: 'The hub is not connected.' })),
      })
      draw({ edit })
      press(view.container, 'Rename field x')
      typeInto(label() as HTMLInputElement, 'posX')
      press(view.container, 'Save')
      await flush()
      expect(view.container.textContent).toContain('The hub is not connected.')
      expect(label()?.value).toBe('posX')
    })
  })

  describe('Remove', () => {
    it('sends at once for a field with no value, and puts the focus on Rename of the next row', async () => {
      const edit = makeEdit()
      draw({ edit })
      press(view.container, 'Remove field x')
      await flush()
      expect(edit.values).toHaveBeenCalledWith('fld_x')
      expect(edit.removeField).toHaveBeenCalledExactlyOnceWith('fld_x')
      expect(active()).toBe(el('Rename field title'))
    })

    it('puts the focus on Add field after the removal of the last row', async () => {
      const edit = makeEdit()
      draw({ edit })
      press(view.container, 'Remove field title')
      await flush()
      expect(edit.removeField).toHaveBeenCalledExactlyOnceWith('fld_title')
      expect(active()).toBe(el('Add field'))
    })

    it('shows the check with the counts and sends nothing until Remove', async () => {
      const edit = makeEdit(FIELDS, { values: vi.fn(() => ({ entities: 2, assets: 0 })) })
      draw({ edit })
      press(view.container, 'Remove field x')
      await flush()
      const text = view.container.textContent
      expect(text).toContain('Remove the field x?')
      expect(text).toContain('2 entities have a value for x. The values are removed with the field.')
      expect(edit.removeField).not.toHaveBeenCalled()
      expect(el('Remove field x')).toBeUndefined()
      expect(el('Remove')?.dataset.disabled).toBeUndefined()
      press(view.container, 'Remove')
      await flush()
      expect(edit.removeField).toHaveBeenCalledExactlyOnceWith('fld_x')
      expect(active()).toBe(el('Rename field title'))
    })

    it('counts entities and assets in the check', () => {
      const edit = makeEdit(FIELDS, { values: vi.fn(() => ({ entities: 1, assets: 1 })) })
      draw({ edit })
      press(view.container, 'Remove field x')
      expect(view.container.textContent).toContain('1 entity and 1 asset have a value for x.')
    })

    it('closes the check with Cancel, with the focus on Remove of the row', () => {
      const edit = makeEdit(FIELDS, { values: vi.fn(() => ({ entities: 1, assets: 0 })) })
      draw({ edit })
      press(view.container, 'Remove field title')
      press(view.container, 'Cancel')
      expect(view.container.textContent).not.toContain('Remove the field title?')
      expect(active()).toBe(el('Remove field title'))
      expect(edit.removeField).not.toHaveBeenCalled()
    })

    it('shows the text of a refused outcome in the check, which stays open', async () => {
      const edit = makeEdit(FIELDS, {
        values: vi.fn(() => ({ entities: 1, assets: 0 })),
        removeField: vi.fn(() => Promise.resolve({ ok: false as const, reason: 'The hub is not connected.' })),
      })
      draw({ edit })
      press(view.container, 'Remove field x')
      press(view.container, 'Remove')
      await flush()
      expect(view.container.textContent).toContain('Remove the field x?')
      expect(view.container.textContent).toContain('The hub is not connected.')
    })

    it('shows the text of a refused removal with no check in the row', async () => {
      const edit = makeEdit(FIELDS, {
        removeField: vi.fn(() => Promise.resolve({ ok: false as const, reason: 'The hub is not connected.' })),
      })
      draw({ edit })
      press(view.container, 'Remove field x')
      await flush()
      expect(view.container.textContent).toContain('The hub is not connected.')
      expect(el('Remove field x')).toBeDefined()
    })

    it('shows the loading state of Remove in the check during the send', () => {
      const edit = makeEdit(FIELDS, {
        values: vi.fn(() => ({ entities: 1, assets: 0 })),
        removeField: vi.fn(() => new Promise<never>(() => undefined)),
      })
      draw({ edit })
      press(view.container, 'Remove field x')
      press(view.container, 'Remove')
      expect(el('Remove')?.getAttribute('aria-busy')).toBe('true')
      expect(el('Cancel')?.disabled).toBe(true)
      expect(el('Add field')?.disabled).toBe(true)
    })
  })
})
