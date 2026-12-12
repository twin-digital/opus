import { describe, expect, it, vi } from 'vitest'
import { useRender } from '../test/render.js'
import { buttonOf, flush, inputOf, press, pressKey, typeInto } from '../test/secrets-dom.js'
import type { EditOutcome } from './ComponentTypePanel.js'
import { NewTypeForm, type NewType } from './NewTypeForm.js'
import { typeLabelError } from './type-edit.js'

const model = { assets: [], entities: [], definitions: [{ id: 'ct_color', label: 'Color', fields: [] }] }

const ok = (): Promise<EditOutcome> => Promise.resolve({ ok: true })

const makeNew = (create: NewType['create'] = vi.fn(ok)): NewType => ({
  create,
  labelError: (label) => typeLabelError(label, model),
})

describe('NewTypeForm', () => {
  const view = useRender()
  const draw = (newType?: NewType) => {
    view.draw(<NewTypeForm newType={newType} />)
  }
  const label = () => inputOf(view.container, 'Label')
  const open = () => buttonOf(view.container, 'New component type')

  it('shows the button New component type, and no form', () => {
    draw(makeNew())
    expect(open()?.disabled).toBe(false)
    expect(label()).toBeUndefined()
  })

  it('disables the button with no newType', () => {
    draw()
    expect(open()?.disabled).toBe(true)
  })

  it('opens the form with the focus on Label, Create, and Cancel', () => {
    draw(makeNew())
    press(view.container, 'New component type')
    expect(document.activeElement).toBe(label())
    expect(buttonOf(view.container, 'Create')).toBeDefined()
    expect(buttonOf(view.container, 'Cancel')).toBeDefined()
  })

  it('sends the trimmed label with Create and closes the form', async () => {
    const newType = makeNew()
    draw(newType)
    press(view.container, 'New component type')
    typeInto(label() as HTMLInputElement, '  Player ')
    press(view.container, 'Create')
    await flush()
    expect(newType.create).toHaveBeenCalledExactlyOnceWith('Player')
    expect(label()).toBeUndefined()
  })

  it('sends with Enter', async () => {
    const newType = makeNew()
    draw(newType)
    press(view.container, 'New component type')
    typeInto(label() as HTMLInputElement, 'Player')
    pressKey(label() as HTMLInputElement, 'Enter')
    await flush()
    expect(newType.create).toHaveBeenCalledExactlyOnceWith('Player')
  })

  it('closes with Escape and with Cancel, sends nothing, and moves the focus to the button', () => {
    const newType = makeNew()
    draw(newType)
    press(view.container, 'New component type')
    typeInto(label() as HTMLInputElement, 'Player')
    pressKey(label() as HTMLInputElement, 'Escape')
    expect(label()).toBeUndefined()
    expect(document.activeElement).toBe(open())
    press(view.container, 'New component type')
    expect(label()?.value).toBe('')
    press(view.container, 'Cancel')
    expect(label()).toBeUndefined()
    expect(document.activeElement).toBe(open())
    expect(newType.create).not.toHaveBeenCalled()
  })

  it('shows Type a label. for an empty label, with the focus on Label and no send', () => {
    const newType = makeNew()
    draw(newType)
    press(view.container, 'New component type')
    typeInto(label() as HTMLInputElement, '   ')
    press(view.container, 'Create')
    expect(view.container.textContent).toContain('Type a label.')
    expect(label()?.getAttribute('aria-invalid')).toBe('true')
    expect(newType.create).not.toHaveBeenCalled()
  })

  it('shows the label of another type, and clears the error at the next key', () => {
    const newType = makeNew()
    draw(newType)
    press(view.container, 'New component type')
    typeInto(label() as HTMLInputElement, 'Color')
    press(view.container, 'Create')
    expect(view.container.textContent).toContain('A component type has the label Color.')
    expect(newType.create).not.toHaveBeenCalled()
    typeInto(label() as HTMLInputElement, 'Colors')
    expect(view.container.textContent).not.toContain('A component type has the label')
  })

  it('keeps the form with the text of a refusal', async () => {
    const newType = makeNew(vi.fn(() => Promise.resolve({ ok: false, reason: 'The workbench does not run.' })))
    draw(newType)
    press(view.container, 'New component type')
    typeInto(label() as HTMLInputElement, 'Player')
    press(view.container, 'Create')
    await flush()
    expect(label()?.value).toBe('Player')
    expect(view.container.querySelector('[role="alert"]')?.textContent).toBe('The workbench does not run.')
    expect(document.activeElement).toBe(label())
  })

  it('shows the busy button and locks the form while the send runs', async () => {
    let finish: (outcome: EditOutcome) => void = () => undefined
    const newType = makeNew(
      vi.fn(
        () =>
          new Promise<EditOutcome>((done) => {
            finish = done
          }),
      ),
    )
    draw(newType)
    press(view.container, 'New component type')
    typeInto(label() as HTMLInputElement, 'Player')
    press(view.container, 'Create')
    expect(buttonOf(view.container, 'Create')?.getAttribute('aria-busy')).toBe('true')
    expect(label()?.disabled).toBe(true)
    pressKey(label() as HTMLInputElement, 'Escape')
    expect(label()).toBeDefined()
    finish({ ok: true })
    await flush()
    expect(label()).toBeUndefined()
  })
})
