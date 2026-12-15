import { describe, expect, it, vi } from 'vitest'
import { useRender } from '../test/render.js'
import { buttonOf, flush, inputOf, press, pressKey, typeInto } from '../test/secrets-dom.js'
import { ComponentTypePanel, type ComponentTypePanelProps, type TypeEditProps } from './ComponentTypePanel.js'
import { typeLabelError } from './type-edit.js'

type Edit = NonNullable<TypeEditProps['edit']>

const FIELDS = [{ id: 'fld_x', label: 'x', type: 'number' }] as const

const ok = () => Promise.resolve({ ok: true as const })

const makeEdit = (over: Partial<Edit> = {}) =>
  ({
    rename: vi.fn(ok),
    remove: vi.fn(ok),
    addField: vi.fn(ok),
    renameField: vi.fn(ok),
    removeField: vi.fn(ok),
    labelError: (label: string) =>
      typeLabelError(
        label,
        {
          assets: [],
          entities: [],
          definitions: [
            { id: 'ct_player', label: 'Player', fields: [] },
            { id: 'ct_enemy', label: 'Enemy', fields: [] },
          ],
        },
        'ct_player',
      ),
    fieldLabelError: () => undefined,
    values: () => ({ entities: 0, assets: 0 }),
    uses: { entities: 0, assets: 0 },
    ...over,
  }) satisfies Edit

const base: ComponentTypePanelProps = {
  label: 'Player',
  target: 'product',
  fields: FIELDS,
  assetTypes: [],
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

describe('ComponentTypePanel, rename and remove of the type', () => {
  const view = useRender()
  const draw = (props: Partial<ComponentTypePanelProps> = {}) => {
    view.draw(<ComponentTypePanel {...base} {...props} />)
  }
  const el = (name: string) => buttonOf(view.container, name)
  const active = () => document.activeElement
  const label = () => inputOf(view.container, 'Label')
  const heading = () => view.container.querySelector('h2')
  const text = () => view.container.textContent

  it('shows Rename and Remove component type after the heading, before the rows', () => {
    draw({ edit: makeEdit() })
    const buttons = Array.from(view.container.querySelectorAll('button')).map((b) => b.textContent)
    expect(buttons.slice(0, 3)).toEqual(['‹Back to the product panel', 'Rename', 'Remove component type'])
    expect(heading()?.compareDocumentPosition(el('Rename') as Node)).toBe(Node.DOCUMENT_POSITION_FOLLOWING)
  })

  it('disables both buttons with no edit', () => {
    draw()
    expect(el('Rename')?.disabled).toBe(true)
    expect(el('Remove component type')?.disabled).toBe(true)
  })

  it('opens the rename form in the place of the heading with the focus on Label', () => {
    draw({ edit: makeEdit() })
    press(view.container, 'Rename')
    expect(heading()).toBeNull()
    expect(label()?.value).toBe('Player')
    expect(active()).toBe(label())
    expect(el('Save')).toBeDefined()
    expect(el('Cancel')).toBeDefined()
  })

  it('sends the trimmed label with Save and closes with the focus on Rename', async () => {
    const edit = makeEdit()
    draw({ edit })
    press(view.container, 'Rename')
    typeInto(label() as HTMLInputElement, '  Hero ')
    press(view.container, 'Save')
    await flush()
    expect(edit.rename).toHaveBeenCalledExactlyOnceWith('Hero')
    expect(label()).toBeUndefined()
    expect(active()).toBe(el('Rename'))
  })

  it('sends with Enter and cancels with Escape', async () => {
    const edit = makeEdit()
    draw({ edit })
    press(view.container, 'Rename')
    typeInto(label() as HTMLInputElement, 'Hero')
    pressKey(label() as HTMLInputElement, 'Enter')
    await flush()
    expect(edit.rename).toHaveBeenCalledExactlyOnceWith('Hero')
    press(view.container, 'Rename')
    typeInto(label() as HTMLInputElement, 'Zed')
    pressKey(label() as HTMLInputElement, 'Escape')
    expect(label()).toBeUndefined()
    expect(active()).toBe(el('Rename'))
    expect(edit.rename).toHaveBeenCalledTimes(1)
  })

  it('shows the label error of another type and sends nothing', async () => {
    const edit = makeEdit()
    draw({ edit })
    press(view.container, 'Rename')
    typeInto(label() as HTMLInputElement, ' Enemy ')
    press(view.container, 'Save')
    await flush()
    expect(text()).toContain('A component type has the label Enemy.')
    expect(label()?.getAttribute('aria-invalid')).toBe('true')
    expect(edit.rename).not.toHaveBeenCalled()
  })

  it('shows Type a label. for an empty label and sends nothing', async () => {
    const edit = makeEdit()
    draw({ edit })
    press(view.container, 'Rename')
    typeInto(label() as HTMLInputElement, '   ')
    press(view.container, 'Save')
    await flush()
    expect(text()).toContain('Type a label.')
    expect(edit.rename).not.toHaveBeenCalled()
  })

  it('closes with no send for the label that the type has', async () => {
    const edit = makeEdit()
    draw({ edit })
    press(view.container, 'Rename')
    typeInto(label() as HTMLInputElement, 'Player ')
    press(view.container, 'Save')
    await flush()
    expect(edit.rename).not.toHaveBeenCalled()
    expect(label()).toBeUndefined()
  })

  it('keeps the form open with the text of a refusal', async () => {
    const edit = makeEdit({
      rename: vi.fn(() => Promise.resolve({ ok: false as const, reason: 'The store says no.' })),
    })
    draw({ edit })
    press(view.container, 'Rename')
    typeInto(label() as HTMLInputElement, 'Hero')
    press(view.container, 'Save')
    await flush()
    expect(text()).toContain('The store says no.')
    expect(label()?.value).toBe('Hero')
  })

  it('shows the loading state of Save and disables the other edit controls while it sends', async () => {
    let finish: (value: { ok: true }) => void = () => undefined
    const edit = makeEdit({ rename: vi.fn(() => new Promise<{ ok: true }>((done) => (finish = done))) })
    draw({ edit })
    press(view.container, 'Rename')
    typeInto(label() as HTMLInputElement, 'Hero')
    press(view.container, 'Save')
    expect(el('Save')?.getAttribute('aria-busy')).toBe('true')
    expect(el('Remove component type')?.disabled).toBe(true)
    expect(el('Add field')?.disabled).toBe(true)
    finish({ ok: true })
    await flush()
    expect(el('Remove component type')?.disabled).toBe(false)
  })

  describe('Remove component type', () => {
    it('refuses a type in use with a danger callout and sends nothing', () => {
      const edit = makeEdit({ uses: { entities: 1, assets: 0 } })
      draw({ edit })
      press(view.container, 'Remove component type')
      expect(text()).toContain(
        'Player cannot be removed. 1 entity has a Player component. Remove these components first.',
      )
      expect(el('Remove')).toBeUndefined()
      expect(edit.remove).not.toHaveBeenCalled()
    })

    it('counts entities and assets and uses have for more than one owner', () => {
      draw({ edit: makeEdit({ uses: { entities: 1, assets: 1 } }) })
      press(view.container, 'Remove component type')
      expect(text()).toContain('1 entity and 1 asset have a Player component.')
    })

    it('shows the warning check of a type that nothing uses, with no script', () => {
      draw({ edit: makeEdit() })
      press(view.container, 'Remove component type')
      expect(text()).toContain('Remove the component type Player?')
      expect(text()).toContain('Its definition file is removed.')
      expect(text()).not.toContain('stays, and runs on no entity')
      expect(el('Cancel')).toBeDefined()
      expect(el('Remove')).toBeDefined()
    })

    it('names the script path in the check when the type has a script', () => {
      draw({
        edit: makeEdit(),
        info: { status: 'from-wish', codePath: 'scripts/Player.ts', views: [], secrets: [] },
      })
      press(view.container, 'Remove component type')
      expect(text()).toContain('The script scripts/Player.ts stays, and runs on no entity.')
    })

    it('Remove sends one remove', async () => {
      const edit = makeEdit()
      draw({ edit })
      press(view.container, 'Remove component type')
      press(view.container, 'Remove')
      await flush()
      expect(edit.remove).toHaveBeenCalledTimes(1)
    })

    it('Cancel closes the check and the focus goes back to Remove component type', () => {
      const edit = makeEdit()
      draw({ edit })
      press(view.container, 'Remove component type')
      press(view.container, 'Cancel')
      expect(text()).not.toContain('Remove the component type')
      expect(active()).toBe(el('Remove component type'))
      expect(edit.remove).not.toHaveBeenCalled()
    })

    it('keeps the check open with the text of a refusal', async () => {
      const edit = makeEdit({ remove: vi.fn(() => Promise.resolve({ ok: false as const, reason: 'In use now.' })) })
      draw({ edit })
      press(view.container, 'Remove component type')
      press(view.container, 'Remove')
      await flush()
      expect(text()).toContain('In use now.')
      expect(el('Remove')).toBeDefined()
    })

    it('shows the loading state of Remove while it sends', () => {
      const edit = makeEdit({ remove: vi.fn(() => new Promise<{ ok: true }>(() => undefined)) })
      draw({ edit })
      press(view.container, 'Remove component type')
      press(view.container, 'Remove')
      expect(el('Remove')?.getAttribute('aria-busy')).toBe('true')
      expect(el('Rename')?.disabled).toBe(true)
    })
  })
})
