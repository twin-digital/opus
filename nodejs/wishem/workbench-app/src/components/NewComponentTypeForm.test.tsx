import { describe, expect, it, vi } from 'vitest'
import { useRender } from '../test/render.js'
import { buttonOf, flush, inputOf, press, pressKey, typeInto } from '../test/secrets-dom.js'
import type { ChangeOutcome } from './FieldRow.js'
import { NewComponentTypeForm, type NewComponentTypeFormProps } from './NewComponentTypeForm.js'

const saved = (): Promise<ChangeOutcome> => Promise.resolve({ saved: true })

describe('NewComponentTypeForm', () => {
  const view = useRender()
  const draw = (props: Partial<NewComponentTypeFormProps> = {}) => {
    view.draw(<NewComponentTypeForm takenLabels={['Player']} disabled={false} onMake={saved} {...props} />)
  }
  const open = () => {
    press(view.container, 'New component type')
  }
  const field = () => inputOf(view.container, 'Label') as HTMLInputElement
  const alert = () => view.container.querySelector('[role="alert"]')?.textContent

  it('shows only the button New component type when closed', () => {
    draw()
    const button = buttonOf(view.container, 'New component type')
    expect(button?.hasAttribute('data-new-type')).toBe(true)
    expect(button?.disabled).toBe(false)
    expect(field()).toBeUndefined()
  })

  it('shows Label, Make, and Cancel when open, and moves the focus to the field', () => {
    draw()
    open()
    expect(field()).toBeDefined()
    expect(document.activeElement).toBe(field())
    expect(buttonOf(view.container, 'Make')).toBeDefined()
    expect(buttonOf(view.container, 'Cancel')).toBeDefined()
    expect(buttonOf(view.container, 'New component type')).toBeUndefined()
  })

  it('disables Make for an empty label and for a blank label', () => {
    draw()
    open()
    expect(buttonOf(view.container, 'Make')?.disabled).toBe(true)
    typeInto(field(), '   ')
    expect(buttonOf(view.container, 'Make')?.disabled).toBe(true)
    typeInto(field(), 'Door')
    expect(buttonOf(view.container, 'Make')?.disabled).toBe(false)
  })

  it('sends the trimmed label to onMake and closes when it is saved', async () => {
    const onMake = vi.fn(saved)
    draw({ onMake })
    open()
    typeInto(field(), '  Door ')
    press(view.container, 'Make')
    await flush()
    expect(onMake).toHaveBeenCalledExactlyOnceWith('Door')
    expect(field()).toBeUndefined()
    expect(buttonOf(view.container, 'New component type')).toBeDefined()
  })

  it('shows the label-exists text and sends nothing for a label that a type has', () => {
    const onMake = vi.fn(saved)
    draw({ onMake })
    open()
    typeInto(field(), ' Player ')
    press(view.container, 'Make')
    expect(onMake).not.toHaveBeenCalled()
    expect(alert()).toBe('A component type has the label "Player".')
    expect(field().getAttribute('aria-invalid')).toBe('true')
    typeInto(field(), 'Player2')
    expect(alert()).toBeUndefined()
  })

  it('stays open with the text and shows the refusal of the store', async () => {
    draw({ onMake: () => Promise.resolve({ saved: false, reason: 'The store refused the label.' }) })
    open()
    typeInto(field(), 'Door')
    press(view.container, 'Make')
    await flush()
    expect(field().value).toBe('Door')
    expect(alert()).toBe('The store refused the label.')
  })

  it('shows the failure text when onMake rejects', async () => {
    const error = vi.spyOn(console, 'error').mockImplementation(() => undefined)
    draw({ onMake: () => Promise.reject(new Error('gone')) })
    open()
    typeInto(field(), 'Door')
    press(view.container, 'Make')
    await flush()
    expect(alert()).toBe('The workbench failed to apply the change.')
    expect(field().value).toBe('Door')
    error.mockRestore()
  })

  it('shows Make as loading, and sends nothing a second time, while it saves', async () => {
    let finish: (outcome: ChangeOutcome) => void = () => undefined
    const onMake = vi.fn(
      () =>
        new Promise<ChangeOutcome>((done) => {
          finish = done
        }),
    )
    draw({ onMake })
    open()
    typeInto(field(), 'Door')
    press(view.container, 'Make')
    pressKey(field(), 'Enter')
    expect(onMake).toHaveBeenCalledTimes(1)
    expect(view.container.querySelector('button[data-loading]')?.textContent).toContain('Make')
    finish({ saved: true })
    await flush()
  })

  it('sends on Enter in the field', async () => {
    const onMake = vi.fn(saved)
    draw({ onMake })
    open()
    typeInto(field(), 'Door')
    pressKey(field(), 'Enter')
    await flush()
    expect(onMake).toHaveBeenCalledExactlyOnceWith('Door')
  })

  it('sends nothing on Enter with a blank label', () => {
    const onMake = vi.fn(saved)
    draw({ onMake })
    open()
    typeInto(field(), '  ')
    pressKey(field(), 'Enter')
    expect(onMake).not.toHaveBeenCalled()
  })

  it('closes on Escape with no call and moves the focus to New component type', () => {
    const onMake = vi.fn(saved)
    draw({ onMake })
    open()
    typeInto(field(), 'Door')
    pressKey(field(), 'Escape')
    expect(onMake).not.toHaveBeenCalled()
    expect(field()).toBeUndefined()
    expect(document.activeElement).toBe(buttonOf(view.container, 'New component type'))
  })

  it('closes on Cancel and moves the focus to New component type', () => {
    draw()
    open()
    press(view.container, 'Cancel')
    expect(document.activeElement).toBe(buttonOf(view.container, 'New component type'))
  })

  it('moves the focus to New component type after a save', async () => {
    draw()
    open()
    typeInto(field(), 'Door')
    press(view.container, 'Make')
    await flush()
    expect(document.activeElement).toBe(buttonOf(view.container, 'New component type'))
  })

  it('starts with an empty field after a close', () => {
    draw()
    open()
    typeInto(field(), 'Door')
    press(view.container, 'Cancel')
    open()
    expect(field().value).toBe('')
  })

  it('disables the button when disabled', () => {
    draw({ disabled: true })
    expect(buttonOf(view.container, 'New component type')?.disabled).toBe(true)
  })

  it('starts in a state that the style guide sets', () => {
    draw({ initial: { text: 'Player', state: 'exists' } })
    expect(field().value).toBe('Player')
    expect(alert()).toBe('A component type has the label "Player".')
  })
})
