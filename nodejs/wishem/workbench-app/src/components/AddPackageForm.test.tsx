import { act } from 'react'
import { describe, expect, it, vi } from 'vitest'
import { pressElement } from '../test/press.js'
import { useRender } from '../test/render.js'
import { AddPackageForm, type AddPackageFormProps } from './AddPackageForm.js'

const VALUES = { name: 'noise', range: '^1.0.0', side: 'product' } as const

describe('AddPackageForm', () => {
  const view = useRender()
  const text = () => view.container.textContent
  const input = (label: string) =>
    view.container.querySelector<HTMLInputElement>(`input[id="${labelFor(label)}"]`) ?? undefined
  const labelFor = (label: string) =>
    Array.from(view.container.querySelectorAll('label')).find((l) => l.textContent === label)?.htmlFor ?? ''
  const submitButton = () =>
    Array.from(view.container.querySelectorAll('button')).find((b) => b.textContent.includes('Add package'))

  const draw = (props: Partial<AddPackageFormProps> = {}) => {
    const onChange = vi.fn()
    const onSubmit = vi.fn()
    view.draw(<AddPackageForm values={VALUES} onChange={onChange} onSubmit={onSubmit} {...props} />)
    return { onChange, onSubmit }
  }

  const type = (element: HTMLInputElement | undefined, value: string) => {
    act(() => {
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')?.set?.call(element, value)
      element?.dispatchEvent(new Event('input', { bubbles: true }))
    })
  }

  const enter = (element: HTMLInputElement | undefined) => {
    const event = new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true })
    act(() => {
      element?.dispatchEvent(event)
    })
    return event
  }

  it('shows the fields with their labels and the values', () => {
    draw()
    expect(input('Name')?.value).toBe('noise')
    expect(input('Range')?.value).toBe('^1.0.0')
    expect(view.container.textContent).toContain('Side')
    expect(view.container.querySelector('[role="combobox"]')?.textContent).toContain('Product')
    expect(submitButton()?.getAttribute('data-loading')).toBeNull()
  })

  it('reports each change with the whole value', () => {
    const { onChange } = draw()
    type(input('Name'), 'png')
    expect(onChange).toHaveBeenLastCalledWith({ name: 'png', range: '^1.0.0', side: 'product' })
    type(input('Range'), '~2')
    expect(onChange).toHaveBeenLastCalledWith({ name: 'noise', range: '~2', side: 'product' })
  })

  it('sends with the button', () => {
    const { onSubmit } = draw()
    pressElement(submitButton() ?? view.container)
    expect(onSubmit).toHaveBeenCalledOnce()
  })

  it.each(['Name', 'Range'])('sends with Enter in %s, one time', (label) => {
    const { onSubmit } = draw()
    const event = enter(input(label))
    expect(onSubmit).toHaveBeenCalledOnce()
    expect(event.defaultPrevented).toBe(true)
  })

  it('does not send with Enter while sending or disabled', () => {
    const sending = draw({ sending: true })
    enter(input('Name'))
    expect(sending.onSubmit).not.toHaveBeenCalled()
    const disabled = draw({ disabled: true })
    enter(input('Range'))
    expect(disabled.onSubmit).not.toHaveBeenCalled()
  })

  it('shows the problem of each field', () => {
    draw({ problems: { name: 'A name has a letter.', range: 'The range is not valid.' } })
    expect(text()).toContain('A name has a letter.')
    expect(text()).toContain('The range is not valid.')
    expect(input('Name')?.getAttribute('aria-invalid')).toBe('true')
    expect(input('Range')?.getAttribute('aria-invalid')).toBe('true')
  })

  it('shows the loading state of `Add package` while sending', () => {
    const { onSubmit } = draw({ sending: true })
    expect(submitButton()?.getAttribute('aria-busy')).toBe('true')
    pressElement(submitButton() ?? view.container)
    expect(onSubmit).not.toHaveBeenCalled()
  })

  it('shows the notice in the danger text', () => {
    draw({ notice: 'Not added. The name is not valid.' })
    const notice = Array.from(view.container.querySelectorAll('p')).find((p) => p.textContent.includes('Not added.'))
    expect(notice?.className).toContain('text-danger-text')
    expect(notice?.getAttribute('role')).toBe('alert')
  })

  it('disables each control and shows `Not connected` when disabled', () => {
    const { onSubmit } = draw({ disabled: true })
    expect(input('Name')?.disabled).toBe(true)
    expect(input('Range')?.disabled).toBe(true)
    expect(view.container.querySelector<HTMLButtonElement>('[role="combobox"]')?.disabled).toBe(true)
    expect(submitButton()?.disabled).toBe(true)
    expect(text()).toContain('Not connected')
    pressElement(submitButton() ?? view.container)
    expect(onSubmit).not.toHaveBeenCalled()
  })

  it('has the maker role on `Add package`', () => {
    draw()
    expect(submitButton()?.className).toContain('bg-maker')
    expect(submitButton()?.type).toBe('submit')
  })
})
