import { describe, expect, it, vi } from 'vitest'
import { useRender } from '../test/render.js'
import { buttonOf, flush, inputOf, press, pressKey, typeInto } from '../test/secrets-dom.js'
import type { ChangeOutcome } from './FieldRow.js'
import { LabelForm, type LabelFormProps } from './LabelForm.js'

const saved = (): Promise<ChangeOutcome> => Promise.resolve({ saved: true })

describe('LabelForm', () => {
  const view = useRender()
  const draw = (props: Partial<LabelFormProps> = {}) => {
    view.draw(
      <LabelForm
        label='Enemy'
        takenLabels={['Player']}
        takenText={(label) => `A component type has the label "${label}".`}
        onSave={saved}
        onCancel={vi.fn()}
        {...props}
      />,
    )
  }
  const field = () => inputOf(view.container, 'Label') as HTMLInputElement
  const alert = () => view.container.querySelector('[role="alert"]')?.textContent

  it('holds the label and has the focus', () => {
    draw()
    expect(field().value).toBe('Enemy')
    expect(document.activeElement).toBe(field())
    expect(buttonOf(view.container, 'Save')).toBeDefined()
    expect(buttonOf(view.container, 'Cancel')).toBeDefined()
  })

  it('saves the trimmed label with the button and with Enter', async () => {
    const onSave = vi.fn(saved)
    draw({ onSave })
    typeInto(field(), ' Hero ')
    press(view.container, 'Save')
    await flush()
    pressKey(field(), 'Enter')
    await flush()
    expect(onSave).toHaveBeenCalledTimes(2)
    expect(onSave).toHaveBeenCalledWith('Hero')
  })

  it('cancels on Escape and on Cancel with no save', () => {
    const onSave = vi.fn(saved)
    const onCancel = vi.fn()
    draw({ onSave, onCancel })
    typeInto(field(), 'Hero')
    pressKey(field(), 'Escape')
    press(view.container, 'Cancel')
    expect(onCancel).toHaveBeenCalledTimes(2)
    expect(onSave).not.toHaveBeenCalled()
  })

  it('closes with no call of onSave for the same label', () => {
    const onSave = vi.fn(saved)
    const onCancel = vi.fn()
    draw({ onSave, onCancel })
    typeInto(field(), ' Enemy ')
    press(view.container, 'Save')
    expect(onSave).not.toHaveBeenCalled()
    expect(onCancel).toHaveBeenCalledTimes(1)
  })

  it('disables Save for an empty label', () => {
    draw()
    typeInto(field(), '  ')
    expect(buttonOf(view.container, 'Save')?.disabled).toBe(true)
    pressKey(field(), 'Enter')
    expect(alert()).toBeUndefined()
  })

  it('shows the text of the caller for a label that is taken and sends nothing', () => {
    const onSave = vi.fn(saved)
    draw({ onSave })
    typeInto(field(), 'Player')
    press(view.container, 'Save')
    expect(onSave).not.toHaveBeenCalled()
    expect(alert()).toBe('A component type has the label "Player".')
    expect(field().getAttribute('aria-invalid')).toBe('true')
    typeInto(field(), 'Player2')
    expect(alert()).toBeUndefined()
  })

  it('keeps the text and shows the refusal of the store', async () => {
    draw({ onSave: () => Promise.resolve({ saved: false, reason: 'The store said no.' }) })
    typeInto(field(), 'Hero')
    press(view.container, 'Save')
    await flush()
    expect(alert()).toBe('The store said no.')
    expect(field().value).toBe('Hero')
  })

  it('shows the failure text when onSave rejects', async () => {
    const error = vi.spyOn(console, 'error').mockImplementation(() => undefined)
    draw({ onSave: () => Promise.reject(new Error('gone')) })
    typeInto(field(), 'Hero')
    press(view.container, 'Save')
    await flush()
    expect(alert()).toBe('The workbench failed to apply the change.')
    error.mockRestore()
  })

  it('shows Save as loading and saves once while it saves', async () => {
    let finish: (outcome: ChangeOutcome) => void = () => undefined
    const onSave = vi.fn(
      () =>
        new Promise<ChangeOutcome>((done) => {
          finish = done
        }),
    )
    draw({ onSave })
    typeInto(field(), 'Hero')
    press(view.container, 'Save')
    pressKey(field(), 'Enter')
    expect(onSave).toHaveBeenCalledTimes(1)
    expect(view.container.querySelector('button[data-loading]')?.textContent).toContain('Save')
    finish({ saved: true })
    await flush()
  })

  it('starts in a state that the style guide sets', () => {
    draw({ initial: { text: 'Player', state: 'exists' } })
    expect(field().value).toBe('Player')
    expect(alert()).toBe('A component type has the label "Player".')
  })

  it('starts with the refusal text', () => {
    draw({ initial: { text: 'Hero', state: 'refused', reason: 'No.' } })
    expect(alert()).toBe('No.')
  })

  it('starts with Save as loading', () => {
    draw({ initial: { text: 'Hero', state: 'saving' } })
    expect(view.container.querySelector('button[data-loading]')?.textContent).toContain('Save')
  })
})
