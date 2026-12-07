import { describe, expect, it, vi } from 'vitest'
import { useRender } from '../test/render.js'
import { buttonOf, inputOf, pressKey, typeInto } from '../test/secrets-dom.js'
import { SecretKeyForm, type SecretKeyFormProps } from './SecretKeyForm.js'
import { pressElement } from '../test/press.js'

const noop = () => undefined

describe('SecretKeyForm', () => {
  const view = useRender()
  const base: SecretKeyFormProps = {
    name: 'fake-image',
    label: 'Key of fake-image',
    value: '',
    onChange: noop,
    onSubmit: noop,
  }
  const draw = (props: Partial<SecretKeyFormProps> = {}) => {
    view.draw(<SecretKeyForm {...base} {...props} />)
  }

  it('draws a password field with the attributes of a secret', () => {
    draw()
    const input = inputOf(view.container, 'Key of fake-image')
    expect(input?.type).toBe('password')
    expect(input?.getAttribute('autocomplete')).toBe('new-password')
    expect(input?.getAttribute('spellcheck')).toBe('false')
    expect(input?.getAttribute('autocapitalize')).toBe('off')
  })

  it('names the save button with the name of the secret', () => {
    draw()
    expect(buttonOf(view.container, 'Save key of fake-image')?.textContent).toBe('Save key')
  })

  it('uses the maker role for Save key', () => {
    draw()
    expect(buttonOf(view.container, 'Save key of fake-image')?.className).toContain('bg-maker')
  })

  it('reports the text as typed, with no trim', () => {
    const onChange = vi.fn()
    draw({ onChange })
    const input = inputOf(view.container, 'Key of fake-image') as HTMLInputElement
    typeInto(input, 'fake-key-5f2c ')
    expect(onChange).toHaveBeenCalledWith('fake-key-5f2c ')
  })

  it('sends on Enter in the field and on the button', () => {
    const onSubmit = vi.fn()
    draw({ onSubmit, value: 'fake-key-5f2c' })
    pressKey(inputOf(view.container, 'Key of fake-image') as HTMLInputElement, 'Enter')
    expect(onSubmit).toHaveBeenCalledTimes(1)
    pressElement(buttonOf(view.container, 'Save key of fake-image') as HTMLElement)
    expect(onSubmit).toHaveBeenCalledTimes(2)
  })

  it('sends nothing while it saves', () => {
    const onSubmit = vi.fn()
    draw({ onSubmit, saving: true })
    pressKey(inputOf(view.container, 'Key of fake-image') as HTMLInputElement, 'Enter')
    expect(onSubmit).not.toHaveBeenCalled()
    expect(buttonOf(view.container, 'Save key of fake-image')?.getAttribute('aria-busy')).toBe('true')
  })

  it('disables the field while it saves, and not otherwise', () => {
    draw({ saving: true })
    expect(inputOf(view.container, 'Key of fake-image')?.disabled).toBe(true)
    draw({ saving: false })
    expect(inputOf(view.container, 'Key of fake-image')?.disabled).toBe(false)
  })

  it('shows a refusal as an alert under the field and marks the field', () => {
    draw({ error: 'A secret value has 8 to 4096 characters and no line break or control character.' })
    const alert = view.container.querySelector('[role="alert"]')
    expect(alert?.textContent).toBe('A secret value has 8 to 4096 characters and no line break or control character.')
    const input = inputOf(view.container, 'Key of fake-image') as HTMLInputElement
    expect(input.getAttribute('aria-invalid')).toBe('true')
    expect(input.getAttribute('aria-describedby')).toBe(alert?.id)
  })

  it('shows a refusal with markup as plain text', () => {
    draw({ error: '<img src=x onerror="window.injected=1">' })
    expect(view.container.querySelector('img')).toBeNull()
    expect(view.container.querySelector('[role="alert"]')?.textContent).toBe('<img src=x onerror="window.injected=1">')
  })

  it('draws Cancel only with a handler, and Escape calls it', () => {
    draw()
    expect(buttonOf(view.container, 'Cancel')).toBeUndefined()
    const onCancel = vi.fn()
    draw({ onCancel })
    pressElement(buttonOf(view.container, 'Cancel') as HTMLElement)
    pressKey(inputOf(view.container, 'Key of fake-image') as HTMLInputElement, 'Escape')
    expect(onCancel).toHaveBeenCalledTimes(2)
  })

  it('calls Cancel on Escape from each control of the form', () => {
    const onCancel = vi.fn()
    draw({ onCancel })
    pressKey(inputOf(view.container, 'Key of fake-image') as HTMLInputElement, 'Escape')
    pressKey(buttonOf(view.container, 'Save key of fake-image') as HTMLElement, 'Escape')
    pressKey(buttonOf(view.container, 'Cancel') as HTMLElement, 'Escape')
    expect(onCancel).toHaveBeenCalledTimes(3)
  })

  it('does nothing on Escape without a Cancel handler', () => {
    draw()
    pressKey(buttonOf(view.container, 'Save key of fake-image') as HTMLElement, 'Escape')
    expect(view.container.querySelector('form')).not.toBeNull()
  })
})
