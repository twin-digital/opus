import { act } from 'react'
import { describe, expect, it } from 'vitest'
import { useRender } from '../test/render.js'
import { Field, useFieldControl } from './Field.js'

interface ProbeProps {
  id?: string
  invalid?: boolean
  'aria-describedby'?: string
}

/**
 * A control that takes its attributes from the field.
 */
const Probe = (props: ProbeProps) => {
  const control = useFieldControl(props)
  return (
    <input
      id={control.id}
      aria-describedby={control['aria-describedby']}
      aria-invalid={control['aria-invalid']}
      data-testid='probe'
    />
  )
}

describe('Field', () => {
  const view = useRender()

  const { draw } = view

  const probe = () => view.container.querySelector<HTMLInputElement>('[data-testid="probe"]')

  it('marks the error text as a shown error, and marks nothing with no error', () => {
    draw(
      <Field label='Speed' error='Use a number.'>
        <Probe />
      </Field>,
    )
    const marked = Array.from(view.container.querySelectorAll('[data-shown-error]'))
    expect(marked.map((item) => item.textContent)).toEqual(['Use a number.'])
    expect(marked[0]?.id).toBe(probe()?.getAttribute('aria-describedby'))
    draw(
      <Field label='Speed' error=''>
        <Probe />
      </Field>,
    )
    expect(view.container.querySelector('[data-shown-error]')).toBeNull()
  })

  it('names the control with the label', () => {
    draw(
      <Field label='Speed'>
        <Probe />
      </Field>,
    )
    const label = view.container.querySelector('label')
    expect(label?.textContent).toBe('Speed')
    expect(probe()?.id).toBeTruthy()
    expect(label?.htmlFor).toBe(probe()?.id)
    expect(probe()?.labels?.[0]).toBe(label)
  })

  it('passes a click on the label to the control, which the web browser focuses', () => {
    draw(
      <Field label='Speed'>
        <Probe />
      </Field>,
    )
    const clicks: Element[] = []
    probe()?.addEventListener('click', (event) => clicks.push(event.target as Element))
    act(() => {
      view.container.querySelector('label')?.click()
    })
    expect(clicks).toEqual([probe()])
  })

  it('describes the control with the error message and sets aria-invalid', () => {
    draw(
      <Field label='Speed' error='Enter a number.'>
        <Probe />
      </Field>,
    )
    const message = view.container.querySelector('p')
    expect(message?.textContent).toBe('Enter a number.')
    expect(probe()?.getAttribute('aria-describedby')).toBe(message?.id)
    expect(probe()?.getAttribute('aria-invalid')).toBe('true')
  })

  it('sets no description and no error state with no error message', () => {
    draw(
      <Field label='Speed'>
        <Probe />
      </Field>,
    )
    expect(view.container.querySelector('p')).toBeNull()
    expect(probe()?.hasAttribute('aria-describedby')).toBe(false)
    expect(probe()?.hasAttribute('aria-invalid')).toBe(false)
  })

  it('uses the id of the caller in the place of the id of the field', () => {
    draw(
      <Field label='Speed'>
        <Probe id='mine' />
      </Field>,
    )
    expect(probe()?.id).toBe('mine')
    expect(view.container.querySelector('label')?.htmlFor).not.toBe('mine')
  })

  it('keeps the description of the caller before the error message', () => {
    draw(
      <Field label='Speed' error='Enter a number.'>
        <Probe aria-describedby='hint' />
      </Field>,
    )
    const message = view.container.querySelector('p')
    expect(probe()?.getAttribute('aria-describedby')).toBe(`hint ${message?.id}`)
  })

  it('gives the error state for the invalid prop of a control in a field with no error message', () => {
    draw(
      <Field label='Speed'>
        <Probe invalid />
      </Field>,
    )
    expect(probe()?.getAttribute('aria-invalid')).toBe('true')
  })

  it('gives the error message an id that differs from the id of the control', () => {
    draw(
      <Field label='Speed' error='Enter a number.'>
        <Probe />
      </Field>,
    )
    expect(view.container.querySelector('p')?.id).toBeTruthy()
    expect(view.container.querySelector('p')?.id).not.toBe(probe()?.id)
  })

  it('treats an empty error message as no error message', () => {
    draw(
      <Field label='Speed' error=''>
        <Probe />
      </Field>,
    )
    expect(view.container.querySelector('p')).toBeNull()
    expect(probe()?.hasAttribute('aria-describedby')).toBe(false)
    expect(probe()?.hasAttribute('aria-invalid')).toBe(false)
  })

  it('sets no description for an empty description of the caller', () => {
    draw(
      <Field label='Speed'>
        <Probe aria-describedby='' />
      </Field>,
    )
    expect(probe()?.hasAttribute('aria-describedby')).toBe(false)
  })

  it('gives each field its own id', () => {
    draw(
      <>
        <Field label='A'>
          <Probe />
        </Field>
        <Field label='B'>
          <Probe />
        </Field>
      </>,
    )
    const ids = Array.from(view.container.querySelectorAll('input')).map((input) => input.id)
    expect(new Set(ids).size).toBe(2)
  })
})

describe('useFieldControl with no field', () => {
  const view = useRender()

  it('uses its own id and invalid', () => {
    view.draw(<Probe id='own' invalid />)
    const input = view.container.querySelector('input')
    expect(input?.id).toBe('own')
    expect(input?.getAttribute('aria-invalid')).toBe('true')
    expect(input?.hasAttribute('aria-describedby')).toBe(false)
  })

  it('sets nothing when the control has no id and is valid', () => {
    view.draw(<Probe />)
    const input = view.container.querySelector('input')
    expect(input?.hasAttribute('id')).toBe(false)
    expect(input?.hasAttribute('aria-invalid')).toBe(false)
  })
})
