import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, it, vi, type MockInstance } from 'vitest'
import type { FieldDefinition, FieldValue, ImageItem } from '@thrashplay/wishem-core'
import { FieldRow, type ChangeOutcome, type FieldRowProps, type ListChange } from './FieldRow.js'

interface Deferred {
  promise: Promise<ChangeOutcome>
  resolve: (outcome: ChangeOutcome) => void
}

const defer = (): Deferred => {
  let resolve: Deferred['resolve'] = () => undefined
  const promise = new Promise<ChangeOutcome>((done) => {
    resolve = done
  })
  return { promise, resolve }
}

const count: FieldDefinition = { id: 'f_count', label: 'count', type: 'number' }
const color: FieldDefinition = { id: 'f_color', label: 'color', type: 'string' }
const bytes: FieldDefinition = { id: 'f_bytes', label: 'bytes', type: 'bytes', accept: ['image/*'] }
const image: FieldDefinition = { id: 'f_image', label: 'image', type: 'asset' }
const on: FieldDefinition = { id: 'f_on', label: 'on', type: 'boolean' }
const target: FieldDefinition = { id: 'f_target', label: 'target', type: 'reference' }
const options = [
  { id: 'e_a', text: 'Color, Counter · e_a' },
  { id: 'e_b', text: 'Switch · e_b' },
]

const saved: ChangeOutcome = { saved: true }
const rejected = (reason: string): ChangeOutcome => ({ saved: false, reason })
const accept = () => Promise.resolve(saved)

describe('FieldRow', () => {
  let container: HTMLDivElement
  let root: Root
  let errors: MockInstance<typeof console.error>

  beforeEach(() => {
    ;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true
    errors = vi.spyOn(console, 'error').mockImplementation(() => undefined)
    container = document.createElement('div')
    document.body.append(container)
    root = createRoot(container)
  })

  afterEach(() => {
    act(() => {
      root.unmount()
    })
    container.remove()
    const calls = errors.mock.calls.length
    errors.mockRestore()
    expect(calls).toBe(0)
  })

  const draw = (props: FieldRowProps) => {
    act(() => {
      root.render(<FieldRow {...props} />)
    })
  }
  const text = () => container.querySelector<HTMLInputElement>('input[type="text"]')
  const area = () => container.querySelector('textarea')
  /**
   * The control that takes text: an input, or the text area of a `string` field.
   */
  const entry = () => text() ?? area()
  const box = () => container.querySelector<HTMLInputElement>('input[type="checkbox"]')
  const select = () => container.querySelector<HTMLSelectElement>('select')
  const alert = () => container.querySelector('[role="alert"]')
  const type = (value: string) => {
    act(() => {
      const input = entry()
      if (input) {
        Object.getOwnPropertyDescriptor(Object.getPrototypeOf(input), 'value')?.set?.call(input, value)
        input.dispatchEvent(new Event('input', { bubbles: true }))
      }
    })
  }
  const press = (key: string) => {
    act(() => {
      entry()?.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true }))
    })
  }
  const choose = (id: string) => {
    act(() => {
      const element = select()
      if (element) {
        Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, 'value')?.set?.call(element, id)
        element.dispatchEvent(new Event('change', { bubbles: true }))
      }
    })
  }
  const flush = async () => {
    await act(async () => {
      await Promise.resolve()
    })
  }

  describe('a string with line breaks', () => {
    const notes: FieldDefinition = { id: 'f_notes', label: 'notes', type: 'string' }
    const lines = 'abc\ndef\nghi'
    const typeArea = (value: string) => {
      act(() => {
        const element = area()
        if (element) {
          Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value')?.set?.call(element, value)
          element.dispatchEvent(new Event('input', { bubbles: true }))
        }
      })
    }
    const pressArea = (key: string, shiftKey = false) => {
      const event = new KeyboardEvent('keydown', { key, shiftKey, bubbles: true, cancelable: true })
      act(() => {
        area()?.dispatchEvent(event)
      })
      return event
    }

    it('shows the value in a text area named by the label', () => {
      draw({ field: notes, value: lines, onChange: accept })
      expect(area()?.value).toBe(lines)
      expect(area()?.labels[0]?.textContent).toBe('notes')
      expect(text()).toBeNull()
    })

    it('commits an edit of one character with Enter and keeps each line break', async () => {
      const onChange = vi.fn(accept)
      draw({ field: notes, value: lines, onChange })
      typeArea('abc\ndXf\nghi')
      expect(pressArea('Enter').defaultPrevented).toBe(true)
      await flush()
      expect(onChange).toHaveBeenCalledExactlyOnceWith('abc\ndXf\nghi')
    })

    it('commits when the focus leaves the text area', async () => {
      const onChange = vi.fn(accept)
      draw({ field: notes, value: lines, onChange })
      act(() => {
        area()?.focus()
      })
      typeArea('abc\ndXf\nghi')
      act(() => {
        area()?.blur()
      })
      await flush()
      expect(onChange).toHaveBeenCalledExactlyOnceWith('abc\ndXf\nghi')
    })

    it('leaves Shift+Enter to the text area and sends nothing', () => {
      const onChange = vi.fn(accept)
      draw({ field: notes, value: lines, onChange })
      typeArea(`${lines}\n`)
      expect(pressArea('Enter', true).defaultPrevented).toBe(false)
      expect(onChange).not.toHaveBeenCalled()
    })

    it('restores the value with Escape', () => {
      const onChange = vi.fn(accept)
      draw({ field: notes, value: lines, onChange })
      typeArea('x')
      pressArea('Escape')
      expect(area()?.value).toBe(lines)
      expect(onChange).not.toHaveBeenCalled()
    })

    it('keeps CR LF line breaks', async () => {
      const onChange = vi.fn(accept)
      draw({ field: notes, value: 'abc\r\ndef', onChange })
      typeArea('abc\ndXf')
      pressArea('Enter')
      await flush()
      expect(onChange).toHaveBeenCalledExactlyOnceWith('abc\r\ndXf')
    })

    it('sends nothing for CR LF text that is equal to the value', () => {
      const onChange = vi.fn(accept)
      draw({ field: notes, value: 'abc\r\ndef', onChange })
      typeArea('abc\ndeX')
      typeArea('abc\ndef')
      pressArea('Enter')
      expect(onChange).not.toHaveBeenCalled()
    })

    it('sends nothing for a lone CR value after an edit that is reverted', () => {
      const onChange = vi.fn(accept)
      draw({ field: notes, value: 'abc\rdef', onChange })
      typeArea('abc\ndeX')
      typeArea('abc\ndef')
      pressArea('Enter')
      expect(onChange).not.toHaveBeenCalled()
    })

    it('writes CR LF for an edit of a value with LF and CR LF line breaks', async () => {
      const onChange = vi.fn(accept)
      draw({ field: notes, value: 'a\nb\r\nc', onChange })
      typeArea('a\nb\nX')
      pressArea('Enter')
      await flush()
      expect(onChange).toHaveBeenCalledExactlyOnceWith('a\r\nb\r\nX')
    })

    it('has one row for each line of the value, from 1 to 12 rows', () => {
      draw({ field: notes, value: 'abc', onChange: accept })
      expect(area()?.rows).toBe(1)
      draw({ field: notes, value: lines, onChange: accept })
      expect(area()?.rows).toBe(3)
      draw({ field: notes, value: 'x\n'.repeat(20), onChange: accept })
      expect(area()?.rows).toBe(12)
    })

    it('adds the first line break with Shift+Enter and commits it with Enter', async () => {
      const onChange = vi.fn(accept)
      draw({ field: notes, value: 'abc', onChange })
      expect(area()).not.toBeNull()
      expect(pressArea('Enter', true).defaultPrevented).toBe(false)
      // jsdom does not insert the break of the key.
      typeArea('abc\ndef')
      pressArea('Enter')
      await flush()
      expect(onChange).toHaveBeenCalledExactlyOnceWith('abc\ndef')
    })

    it('keeps the line break of a paste into an empty field', async () => {
      const onChange = vi.fn(accept)
      draw({ field: notes, value: undefined, onChange })
      typeArea('ab\ncd')
      pressArea('Enter')
      await flush()
      expect(onChange).toHaveBeenCalledExactlyOnceWith('ab\ncd')
    })

    it('keeps the same text area after a rerender with a value of one line', () => {
      draw({ field: notes, value: 'abc', onChange: accept })
      const first = area()
      expect(first).not.toBeNull()
      draw({ field: notes, value: 'xyz', onChange: accept })
      expect(area()).toBe(first)
      expect(area()?.value).toBe('xyz')
    })
  })

  describe('controls', () => {
    it('shows the label, the mono type, and a text field named by the label for a number', () => {
      draw({ field: count, value: 0, onChange: accept })
      const mono = container.querySelector('.font-mono')
      expect(mono?.textContent).toBe('number')
      expect(mono?.classList.contains('text-fg-muted')).toBe(true)
      expect(text()?.labels?.[0]?.textContent).toBe('count')
      expect(text()?.value).toBe('0')
      expect(text()?.getAttribute('inputmode')).toBe('decimal')
    })

    it('shows a string value in a text area', () => {
      draw({ field: color, value: '#1d4ed8', onChange: accept })
      expect(area()?.value).toBe('#1d4ed8')
      expect(area()?.getAttribute('inputmode')).toBeNull()
    })

    it('shows a boolean as a check box named by the label', () => {
      draw({ field: on, value: true, onChange: accept })
      expect(box()?.checked).toBe(true)
      expect(box()?.labels?.[0]?.textContent).toBe('on')
    })

    it('shows a reference as a select with an option for each entity, named by the label', () => {
      draw({ field: target, value: 'e_b', options, onChange: accept })
      expect(select()?.labels[0]?.textContent).toBe('target')
      expect(select()?.value).toBe('e_b')
      expect(Array.from(select()?.options ?? []).map((option) => option.text)).toEqual(options.map((o) => o.text))
    })

    it('shows the mono label no value for a field with no value, and an empty field', () => {
      draw({ field: color, value: undefined, onChange: accept })
      expect(container.textContent).toContain('no value')
      expect(area()?.value).toBe('')
    })

    it('shows no label no value for a field with a value', () => {
      draw({ field: color, value: 'x', onChange: accept })
      expect(container.textContent).not.toContain('no value')
    })

    it('gives a reference with no value a first option No value that is disabled and selected', () => {
      draw({ field: target, value: undefined, options, onChange: accept })
      const first = select()?.options[0]
      expect(first?.text).toBe('No value')
      expect(first?.disabled).toBe(true)
      expect(select()?.selectedIndex).toBe(0)
    })

    it('gives a reference to no entity the option No value', () => {
      draw({ field: target, value: 'e_gone', options, onChange: accept })
      expect(select()?.options[0]?.text).toBe('No value')
      expect(select()?.selectedIndex).toBe(0)
    })

    it('disables each control with no change function and shows the value', () => {
      draw({ field: color, value: 'x' })
      expect(area()?.disabled).toBe(true)
      expect(area()?.value).toBe('x')
      draw({ field: on, value: true })
      expect(box()?.disabled).toBe(true)
      expect(box()?.checked).toBe(true)
      draw({ field: target, value: 'e_a', options })
      expect(select()?.disabled).toBe(true)
    })
  })

  describe('text commit', () => {
    it('commits the typed text once on Enter, with no trim, and keeps the focus', async () => {
      const onChange = vi.fn(accept)
      draw({ field: color, value: 'a', onChange })
      act(() => {
        area()?.focus()
      })
      type(' b ')
      press('Enter')
      await flush()
      expect(onChange).toHaveBeenCalledTimes(1)
      expect(onChange).toHaveBeenCalledWith(' b ')
      expect(document.activeElement).toBe(area())
    })

    it('commits once when Enter is followed by the move of the focus', async () => {
      const onChange = vi.fn(accept)
      draw({ field: color, value: 'a', onChange })
      act(() => {
        area()?.focus()
      })
      type('b')
      press('Enter')
      await flush()
      act(() => {
        area()?.blur()
      })
      await flush()
      expect(onChange).toHaveBeenCalledTimes(1)
    })

    it('commits when the focus leaves the field', async () => {
      const onChange = vi.fn(accept)
      draw({ field: color, value: 'a', onChange })
      act(() => {
        area()?.focus()
      })
      type('b')
      act(() => {
        area()?.blur()
      })
      await flush()
      expect(onChange).toHaveBeenCalledTimes(1)
      expect(onChange).toHaveBeenCalledWith('b')
    })

    it('sends Number(text) for a number', async () => {
      const onChange = vi.fn(accept)
      draw({ field: count, value: 0, onChange })
      type(' 7.5 ')
      press('Enter')
      await flush()
      expect(onChange).toHaveBeenCalledWith(7.5)
    })

    it('restores the value on Escape, keeps the focus, and sends nothing', () => {
      const onChange = vi.fn(accept)
      draw({ field: color, value: 'a', onChange })
      act(() => {
        area()?.focus()
      })
      type('zzz')
      press('Escape')
      expect(area()?.value).toBe('a')
      expect(document.activeElement).toBe(area())
      act(() => {
        area()?.blur()
      })
      expect(onChange).not.toHaveBeenCalled()
    })

    it('sends nothing for the same value', () => {
      const onChange = vi.fn(accept)
      draw({ field: count, value: 0, onChange })
      type('0')
      press('Enter')
      type('0.0')
      press('Enter')
      expect(onChange).not.toHaveBeenCalled()
      expect(alert()).toBeNull()
    })

    it('sends nothing for an empty text in a field with no value', () => {
      const onChange = vi.fn(accept)
      draw({ field: color, value: undefined, onChange })
      type('x')
      type('')
      press('Enter')
      expect(onChange).not.toHaveBeenCalled()
    })

    it.each(['', '   ', 'ten', 'Infinity', '-Infinity', 'NaN'])(
      'gives Type a number. for %j, with no call',
      (value) => {
        const onChange = vi.fn(accept)
        draw({ field: count, value: 3, onChange })
        type(value)
        press('Enter')
        expect(onChange).not.toHaveBeenCalled()
        expect(alert()?.textContent).toBe('The value is not saved. Type a number.')
        expect(text()?.value).toBe(value)
      },
    )

    it('shows the value that the prop gives while the designer has no draft', () => {
      draw({ field: color, value: 'a', onChange: accept })
      draw({ field: color, value: 'b', onChange: accept })
      expect(area()?.value).toBe('b')
    })

    it('keeps a draft when the prop value changes', () => {
      draw({ field: color, value: 'a', onChange: accept })
      type('mine')
      draw({ field: color, value: 'b', onChange: accept })
      expect(area()?.value).toBe('mine')
    })

    it('shows the value of the part after an accepted change', async () => {
      draw({ field: color, value: 'a', onChange: accept })
      type('b')
      press('Enter')
      await flush()
      draw({ field: color, value: 'c', onChange: accept })
      expect(area()?.value).toBe('c')
    })
  })

  describe('check box and select', () => {
    it('calls onChange at each change of a check box', async () => {
      const onChange = vi.fn(accept)
      draw({ field: on, value: false, onChange })
      act(() => {
        box()?.click()
      })
      await flush()
      expect(onChange).toHaveBeenCalledTimes(1)
      expect(onChange).toHaveBeenLastCalledWith(true)
    })

    it('calls onChange with the ID of the option at each change of a select', async () => {
      const onChange = vi.fn(accept)
      draw({ field: target, value: 'e_a', options, onChange })
      choose('e_b')
      await flush()
      expect(onChange).toHaveBeenCalledTimes(1)
      expect(onChange).toHaveBeenCalledWith('e_b')
    })
  })

  describe('the state of a change', () => {
    it('is saving: read-only, busy, and with the label Saving, until the outcome', async () => {
      const pending = defer()
      draw({ field: color, value: 'a', onChange: () => pending.promise })
      type('b')
      press('Enter')
      expect(area()?.readOnly).toBe(true)
      expect(area()?.getAttribute('aria-busy')).toBe('true')
      expect(container.textContent).toContain('Saving')
      pending.resolve(saved)
      await flush()
      expect(area()?.readOnly).toBe(false)
      expect(area()?.getAttribute('aria-busy')).toBeNull()
      expect(container.textContent).not.toContain('Saving')
    })

    it('does nothing for Enter and Escape while it saves', () => {
      const onChange = vi.fn(() => defer().promise)
      draw({ field: color, value: 'a', onChange })
      type('b')
      press('Enter')
      press('Enter')
      press('Escape')
      expect(onChange).toHaveBeenCalledTimes(1)
      expect(area()?.value).toBe('b')
    })

    it('disables a check box and a select while they save', () => {
      draw({ field: on, value: false, onChange: () => defer().promise })
      act(() => {
        box()?.click()
      })
      expect(box()?.disabled).toBe(true)
      expect(box()?.getAttribute('aria-busy')).toBe('true')
      draw({ field: target, value: 'e_a', options, onChange: () => defer().promise })
      choose('e_b')
      expect(select()?.disabled).toBe(true)
      expect(select()?.getAttribute('aria-busy')).toBe('true')
    })

    it('is not saved after a rejection: an alert with the reason, and the value of the designer stays', async () => {
      draw({ field: color, value: 'a', onChange: () => Promise.resolve(rejected('The workbench does not run.')) })
      type('mine')
      press('Enter')
      await flush()
      expect(alert()?.textContent).toBe('The value is not saved. The workbench does not run.')
      expect(area()?.value).toBe('mine')
      expect(area()?.readOnly).toBe(false)
    })

    it('shows the value of the model in a check box after a rejection', async () => {
      draw({ field: on, value: false, onChange: () => Promise.resolve(rejected('No.')) })
      act(() => {
        box()?.click()
      })
      await flush()
      expect(box()?.checked).toBe(false)
      expect(alert()?.textContent).toBe('The value is not saved. No.')
    })

    it('shows the value of the model in a check box when onChange rejects', async () => {
      draw({ field: on, value: true, onChange: () => Promise.reject(new Error('boom')) })
      act(() => {
        box()?.click()
      })
      await flush()
      expect(box()?.checked).toBe(true)
      expect(errors).toHaveBeenCalledOnce()
      errors.mockClear()
    })

    it.each<[string, FieldDefinition]>([
      ['reference', target],
      ['component', { id: 'f_part', label: 'part', type: 'component' }],
    ])('shows the value of the model in a %s select after a rejection', async (_name, field) => {
      draw({
        field,
        value: 'e_a',
        options,
        groups: [{ options }],
        onChange: () => Promise.resolve(rejected('No.')),
      })
      choose('e_b')
      await flush()
      expect(select()?.value).toBe('e_a')
      expect(alert()?.textContent).toBe('The value is not saved. No.')
    })

    /**
     * jsdom keeps the focus on a disabled control. A browser removes it.
     */
    const loseFocus = (control: HTMLInputElement | HTMLSelectElement) => {
      act(() => {
        control.disabled = false
        control.blur()
        control.disabled = true
      })
    }

    describe.each<[string, FieldDefinition, FieldValue, () => HTMLInputElement | HTMLSelectElement | null]>([
      ['a check box', on, false, box],
      ['a reference select', target, 'e_a', select],
      ['a component select', { id: 'f_part', label: 'part', type: 'component' }, 'e_a', select],
      ['an asset select', { id: 'f_asset', label: 'asset', type: 'asset' }, 'e_a', select],
    ])('the focus of %s', (_name, field, value, find) => {
      const change = (outcome: Promise<ChangeOutcome>, focused: boolean) => {
        draw({ field, value, options, groups: [{ options }], onChange: () => outcome })
        const control = find()
        if (!control) {
          throw new Error('No control.')
        }
        act(() => {
          if (focused) {
            control.focus()
          }
          if (control instanceof HTMLSelectElement) {
            choose('e_b')
          } else {
            control.click()
          }
        })
        expect(control.disabled).toBe(true)
        loseFocus(control)
        return control
      }

      it.each([
        ['an accepted', saved],
        ['a refused', rejected('No.')],
      ])('returns after %s change', async (_outcome, outcome) => {
        const pending = defer()
        const control = change(pending.promise, true)
        expect(document.activeElement).toBe(document.body)
        pending.resolve(outcome)
        await flush()
        expect(document.activeElement).toBe(control)
      })

      it('stays on an element that took it while the change saved', async () => {
        const pending = defer()
        change(pending.promise, true)
        const outside = document.createElement('button')
        container.append(outside)
        outside.focus()
        pending.resolve(rejected('No.'))
        await flush()
        expect(document.activeElement).toBe(outside)
      })

      it('does not return after a different element took it and lost it', async () => {
        const pending = defer()
        change(pending.promise, true)
        const outside = document.createElement('button')
        container.append(outside)
        outside.focus()
        outside.blur()
        expect(document.activeElement).toBe(document.body)
        pending.resolve(rejected('No.'))
        await flush()
        expect(document.activeElement).toBe(document.body)
      })

      it('does not return to a row that went away', async () => {
        const pending = defer()
        change(pending.promise, true)
        act(() => {
          root.render(<div />)
        })
        pending.resolve(rejected('No.'))
        await flush()
        expect(document.activeElement).toBe(document.body)
        const outside = document.createElement('button')
        container.append(outside)
        expect(() => {
          outside.focus()
          outside.blur()
        }).not.toThrow()
      })

      it('does not go to a control that did not have it', async () => {
        const pending = defer()
        change(pending.promise, false)
        pending.resolve(rejected('No.'))
        await flush()
        expect(document.activeElement).toBe(document.body)
      })
    })

    it('shows No value again in a select with no value after a rejection', async () => {
      draw({ field: target, value: undefined, options, onChange: () => Promise.resolve(rejected('No.')) })
      choose('e_b')
      await flush()
      expect(select()?.value).toBe('')
    })

    it('puts a backslash before each quote and backslash of a refused text in the alert', async () => {
      draw({ field: color, value: 'a', onChange: () => Promise.resolve(rejected('No.')) })
      act(() => {
        entry()?.focus()
      })
      type('a "b" \\c')
      act(() => {
        entry()?.blur()
      })
      await flush()
      expect(alert()?.textContent).toBe('"a \\"b\\" \\\\c" is not saved. No.')
    })

    it('commits again after a rejection and clears the alert on success', async () => {
      const onChange = vi
        .fn<(value: FieldValue) => Promise<ChangeOutcome>>()
        .mockResolvedValueOnce(rejected('No.'))
        .mockResolvedValueOnce(saved)
      draw({ field: color, value: 'a', onChange })
      type('b')
      press('Enter')
      await flush()
      press('Enter')
      await flush()
      expect(onChange).toHaveBeenCalledTimes(2)
      expect(alert()).toBeNull()
    })

    it('clears the alert on Escape', async () => {
      draw({ field: color, value: 'a', onChange: () => Promise.resolve(rejected('No.')) })
      type('b')
      press('Enter')
      await flush()
      press('Escape')
      expect(alert()).toBeNull()
      expect(area()?.value).toBe('a')
    })

    it('shows a general line when onChange rejects', async () => {
      draw({ field: color, value: 'a', onChange: () => Promise.reject(new Error('boom')) })
      type('b')
      press('Enter')
      await flush()
      expect(alert()?.textContent).toBe('The value is not saved. The workbench failed to apply the change.')
      expect(errors).toHaveBeenCalledTimes(1)
      errors.mockClear()
    })

    it('gives no error when the row is removed while it saves', async () => {
      const pending = defer()
      draw({ field: color, value: 'a', onChange: () => pending.promise })
      type('b')
      press('Enter')
      act(() => {
        root.render(<div />)
      })
      pending.resolve(rejected('late'))
      await flush()
      expect(container.textContent).toBe('')
    })
  })

  describe('a bytes field', () => {
    const HASH = 'sha256-e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855'

    it('shows the value in a text field named by the label', () => {
      draw({ field: bytes, value: HASH, onChange: accept })
      expect(text()?.value).toBe(HASH)
      expect(text()?.labels?.[0]?.textContent).toBe('bytes')
      expect(text()?.getAttribute('inputmode')).toBeNull()
      expect(container.querySelector('.font-mono')?.textContent).toBe('bytes')
      expect(select()).toBeNull()
    })

    it('commits the text as a string, with no trim', async () => {
      const onChange = vi.fn(accept)
      draw({ field: bytes, value: undefined, onChange })
      type(` ${HASH} `)
      press('Enter')
      await flush()
      expect(onChange).toHaveBeenCalledExactlyOnceWith(` ${HASH} `)
    })

    it('commits the text with mixed case unchanged', async () => {
      const onChange = vi.fn(accept)
      draw({ field: bytes, value: undefined, onChange })
      type('Sha256-ABC')
      press('Enter')
      await flush()
      expect(onChange).toHaveBeenCalledExactlyOnceWith('Sha256-ABC')
    })

    it('shows the problem of the store after a refusal', async () => {
      draw({ field: bytes, value: 'old', onChange: () => Promise.resolve(rejected('The hash is not correct.')) })
      type(HASH)
      press('Enter')
      await flush()
      expect(alert()?.textContent).toBe('The value is not saved. The hash is not correct.')
      expect(text()?.value).toBe(HASH)
    })
  })

  describe('an asset field', () => {
    const A1 = 'a_5f0e1d2c-3b4a-4c5d-9e8f-7a6b5c4d3e2f'
    const A2 = 'a_77aa12bc-3b4a-4c5d-9e8f-7a6b5c4d3e2f'
    const A1_TEXT = 'Image · a_5f0e1d2c'
    const A2_TEXT = 'Image, Sound · a_77aa12bc'
    const groups = [
      {
        options: [
          { id: A1, text: A1_TEXT },
          { id: A2, text: A2_TEXT },
        ],
      },
    ]
    const selectedOption = () => select()?.selectedOptions[0]
    const optionTexts = () => Array.from(container.querySelectorAll('option')).map((option) => option.textContent)

    it('shows the mono label asset and a select named by the label, with one option for each asset', () => {
      draw({ field: image, value: A1, groups, reference: { text: A1_TEXT }, onChange: accept })
      expect(container.querySelector('.font-mono')?.textContent).toBe('asset')
      expect(text()).toBeNull()
      expect(container.querySelector('optgroup')).toBeNull()
      expect(container.querySelector('label')?.getAttribute('for')).toBe(select()?.id)
      expect(optionTexts()).toEqual([A1_TEXT, A2_TEXT])
      expect(selectedOption()?.textContent).toBe(A1_TEXT)
      expect(select()?.getAttribute('aria-invalid')).toBeNull()
    })

    it('cuts the closed asset select with an ellipsis, and gives it no title', () => {
      draw({ field: image, value: A2, groups, reference: { text: A2_TEXT }, onChange: accept })
      expect(select()?.classList.contains('truncate')).toBe(true)
      expect(select()?.hasAttribute('title')).toBe(false)
    })

    it('sends one change with the ID of the selected asset', async () => {
      const onChange = vi.fn(accept)
      draw({ field: image, value: A1, groups, reference: { text: A1_TEXT }, onChange })
      choose(A2)
      await flush()
      expect(onChange).toHaveBeenCalledExactlyOnceWith(A2)
    })

    it('shows the disabled option No value for no value', () => {
      draw({ field: image, value: undefined, groups, onChange: accept })
      expect(selectedOption()?.textContent).toBe('No value')
      expect(selectedOption()?.disabled).toBe(true)
      expect(container.textContent).toContain('no value')
    })

    it('shows the problem of the store after a refusal, and keeps the stored value', async () => {
      draw({
        field: image,
        value: A1,
        groups,
        reference: { text: A1_TEXT },
        onChange: () => Promise.resolve(rejected('No asset has that ID.')),
      })
      choose(A2)
      await flush()
      expect(alert()?.textContent).toBe('The value is not saved. No asset has that ID.')
      expect(select()?.value).toBe(A1)
    })

    it('shows a string that names no asset as a disabled selected option with its short ID', () => {
      draw({
        field: image,
        value: 'a_99bb34de-3b4a-4c5d-9e8f-7a6b5c4d3e2f',
        groups,
        reference: { text: 'a_99bb34de' },
        onChange: accept,
      })
      expect(selectedOption()?.textContent).toBe('a_99bb34de')
      expect(selectedOption()?.disabled).toBe(true)
      expect(optionTexts()).toEqual(['a_99bb34de', A1_TEXT, A2_TEXT])
      expect(select()?.getAttribute('aria-invalid')).toBeNull()
    })

    it('shows an asset that does not meet the requirement with the text of the reference', () => {
      const SOUND = 'a_aa11cc22-3b4a-4c5d-9e8f-7a6b5c4d3e2f'
      draw({ field: image, value: SOUND, groups, reference: { text: 'Sound · a_aa11cc22' }, onChange: accept })
      expect(selectedOption()?.textContent).toBe('Sound · a_aa11cc22')
      expect(selectedOption()?.disabled).toBe(true)
    })

    it('has no option and no group for no asset', () => {
      draw({ field: image, value: undefined, groups: [], onChange: accept })
      expect(optionTexts()).toEqual(['No value'])
    })

    describe('the closed text layer', () => {
      const layer = () => container.querySelector<HTMLElement>('[data-closed-text]')
      const SHORT = 'font-mono text-label font-medium text-fg-muted uppercase'
      const parts = () => {
        const spans = Array.from(layer()?.children ?? [])
        return { name: spans.at(0), short: spans.at(1) }
      }

      it('shows the name and the short ID of a listed value over a transparent select', () => {
        draw({ field: image, value: A2, groups, reference: { text: A2_TEXT }, onChange: accept })
        expect(container.querySelectorAll('[data-closed-text]')).toHaveLength(1)
        expect(layer()?.getAttribute('aria-hidden')).toBe('true')
        expect(parts().name?.textContent).toBe('Image, Sound')
        expect(parts().short?.textContent).toBe('a_77aa12bc')
        expect(parts().short?.className).toContain(SHORT)
        expect(select()?.classList.contains('[-webkit-text-fill-color:transparent]')).toBe(true)
        for (const option of Array.from(container.querySelectorAll('option'))) {
          expect(option.classList.contains('[-webkit-text-fill-color:currentcolor]')).toBe(true)
        }
        expect(select()?.value).toBe(A2)
        expect(selectedOption()?.textContent).toBe(A2_TEXT)
      })

      it('shows the name in fg-muted for a disabled row', () => {
        draw({ field: image, value: A1, groups, reference: { text: A1_TEXT } })
        expect(parts().name?.classList.contains('text-fg-muted')).toBe(true)
      })

      it('shows the name in fg for an enabled row', () => {
        draw({ field: image, value: A1, groups, reference: { text: A1_TEXT }, onChange: accept })
        expect(parts().name?.classList.contains('text-fg')).toBe(true)
      })

      it.each([
        ['no value', { value: undefined as string | undefined, reference: undefined }],
        ['a string with no option and no reference text', { value: 'a_99bb34de-3b4a-4c5d-9e8f-7a6b5c4d3e2f' }],
        ['an invalid value', { value: A1, reference: { text: A1_TEXT, problem: 'No asset has that ID.' } }],
      ])('has no layer and no transparent class for %s', (_name, props) => {
        draw({ field: image, groups, onChange: accept, ...props })
        expect(layer()).toBeNull()
        expect(select()?.classList.contains('[-webkit-text-fill-color:transparent]')).toBe(false)
      })

      it('shows the reference text of a value that no option has', () => {
        draw({
          field: image,
          value: 'a_5f0e1d2c-3b4a-4c5d-9e8f-7a6b5c4d3e2f',
          groups: [],
          reference: { text: 'Image · a_5f0e1d2c' },
          onChange: accept,
        })
        expect(parts().name?.textContent).toBe('Image')
        expect(parts().short?.textContent).toBe('a_5f0e1d2c')
      })

      it('follows a change of the value', () => {
        draw({ field: image, value: A1, groups, reference: { text: A1_TEXT }, onChange: accept })
        expect(parts().short?.textContent).toBe('a_5f0e1d2c')
        draw({ field: image, value: A2, groups, reference: { text: A2_TEXT }, onChange: accept })
        expect(parts().name?.textContent).toBe('Image, Sound')
        expect(parts().short?.textContent).toBe('a_77aa12bc')
      })
    })

    it('disables the select for a row with no input port', () => {
      draw({ field: image, value: A1, groups, reference: { text: A1_TEXT } })
      expect(select()?.disabled).toBe(true)
    })
  })

  describe('the button Clear', () => {
    const clearButton = () =>
      Array.from(container.querySelectorAll('button')).find((button) => button.textContent === 'Clear')
    const clickClear = () => {
      act(() => {
        clearButton()?.click()
      })
    }

    it.each([
      ['number', count, 0, 'Clear count'],
      ['string', color, '#1d4ed8', 'Clear color'],
      ['boolean', on, true, 'Clear on'],
      ['reference', target, 'e_a', 'Clear target'],
    ] as const)('shows the button for a %s with the name Clear <label>', (_type, field, value, name) => {
      draw({ field, value, options, onChange: accept, onClear: accept })
      expect(clearButton()?.getAttribute('aria-label')).toBe(name)
      expect(clearButton()?.getAttribute('aria-disabled')).toBeNull()
    })

    it('disables the button with no value, and keeps the focus on it', () => {
      draw({ field: color, value: undefined, onChange: accept, onClear: accept })
      expect(clearButton()?.getAttribute('aria-disabled')).toBe('true')
      act(() => {
        clearButton()?.focus()
      })
      expect(document.activeElement).toBe(clearButton())
    })

    it('disables the button with no onClear', () => {
      draw({ field: color, value: 'x', onChange: accept })
      expect(clearButton()?.getAttribute('aria-disabled')).toBe('true')
    })

    it('calls onClear once for a click', () => {
      const onClear = vi.fn(() => defer().promise)
      draw({ field: color, value: 'x', onChange: accept, onClear })
      clickClear()
      expect(onClear).toHaveBeenCalledTimes(1)
    })

    it('calls onClear once for Enter and for Space (a button turns each key into a click)', () => {
      for (const key of ['Enter', ' ']) {
        const onClear = vi.fn(() => defer().promise)
        draw({ field: color, value: 'x', onChange: accept, onClear })
        act(() => {
          const button = clearButton()
          button?.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true }))
          button?.click()
        })
        expect(onClear).toHaveBeenCalledTimes(1)
        act(() => {
          root.render(<div />)
        })
      }
    })

    it('shows Saving and aria-busy while it waits, and disables the button', async () => {
      const pending = defer()
      draw({ field: color, value: 'x', onChange: accept, onClear: () => pending.promise })
      clickClear()
      expect(container.textContent).toContain('Saving')
      expect(area()?.getAttribute('aria-busy')).toBe('true')
      expect(clearButton()?.getAttribute('aria-disabled')).toBe('true')
      pending.resolve(saved)
      await flush()
      expect(container.textContent).not.toContain('Saving')
    })

    it('disables a check box and a select while a clear waits', () => {
      draw({ field: on, value: true, onChange: accept, onClear: () => defer().promise })
      clickClear()
      expect(box()?.disabled).toBe(true)
      draw({ field: target, value: 'e_a', options, onChange: accept, onClear: () => defer().promise })
      clickClear()
      expect(select()?.disabled).toBe(true)
    })

    it('ends with no draft and no alert after an accepted clear, and keeps the focus on the button', async () => {
      draw({ field: color, value: 'x', onChange: accept, onClear: accept })
      act(() => {
        clearButton()?.focus()
      })
      clickClear()
      await flush()
      draw({ field: color, value: undefined, onChange: accept, onClear: accept })
      expect(alert()).toBeNull()
      expect(area()?.value).toBe('')
      expect(clearButton()?.getAttribute('aria-disabled')).toBe('true')
      expect(document.activeElement).toBe(clearButton())
    })

    it('shows The value is not cleared. and the reason with the role alert after a rejection', async () => {
      draw({
        field: color,
        value: 'x',
        onChange: accept,
        onClear: () => Promise.resolve(rejected('The workbench does not run.')),
      })
      clickClear()
      await flush()
      expect(alert()?.textContent).toBe('The value is not cleared. The workbench does not run.')
      expect(area()?.value).toBe('x')
      expect(clearButton()?.getAttribute('aria-disabled')).toBeNull()
    })

    it('removes the alert after an accepted change', async () => {
      draw({ field: color, value: 'x', onChange: accept, onClear: () => Promise.resolve(rejected('No.')) })
      clickClear()
      await flush()
      type('y')
      press('Enter')
      await flush()
      expect(alert()).toBeNull()
    })

    it('removes the alert after an accepted clear', async () => {
      const onClear = vi
        .fn<() => Promise<ChangeOutcome>>()
        .mockResolvedValueOnce(rejected('No.'))
        .mockResolvedValueOnce(saved)
      draw({ field: color, value: 'x', onChange: accept, onClear })
      clickClear()
      await flush()
      clickClear()
      await flush()
      expect(alert()).toBeNull()
    })

    it('names the save, not the clear, for a rejected change after a rejected clear', async () => {
      draw({
        field: color,
        value: 'x',
        onChange: () => Promise.resolve(rejected('Bad.')),
        onClear: () => Promise.resolve(rejected('No.')),
      })
      clickClear()
      await flush()
      type('y')
      press('Enter')
      await flush()
      expect(alert()?.textContent).toBe('The value is not saved. Bad.')
    })

    it('clears a refused draft and removes its alert', async () => {
      const onClear = vi.fn(accept)
      draw({ field: count, value: 3, onChange: accept, onClear })
      type('ten')
      press('Enter')
      expect(alert()?.textContent).toBe('The value is not saved. Type a number.')
      clickClear()
      await flush()
      expect(onClear).toHaveBeenCalledTimes(1)
      expect(alert()).toBeNull()
      draw({ field: count, value: undefined, onChange: accept, onClear })
      expect(text()?.value).toBe('')
    })

    it('shows a general line when onClear rejects', async () => {
      draw({ field: color, value: 'x', onChange: accept, onClear: () => Promise.reject(new Error('boom')) })
      clickClear()
      await flush()
      expect(alert()?.textContent).toBe('The value is not cleared. The workbench failed to apply the change.')
      expect(errors).toHaveBeenCalledTimes(1)
      errors.mockClear()
    })

    it('gives no error when the row is removed while a clear waits', async () => {
      const pending = defer()
      draw({ field: color, value: 'x', onChange: accept, onClear: () => pending.promise })
      clickClear()
      act(() => {
        root.render(<div />)
      })
      pending.resolve(rejected('late'))
      await flush()
      expect(container.textContent).toBe('')
    })

    it('keeps the button disabled while a text draft commits on the blur', async () => {
      const pending = defer()
      const onClear = vi.fn(accept)
      draw({ field: color, value: 'a', onChange: () => pending.promise, onClear })
      act(() => {
        area()?.focus()
      })
      type('b')
      act(() => {
        area()?.blur()
      })
      expect(clearButton()?.getAttribute('aria-disabled')).toBe('true')
      clickClear()
      expect(onClear).not.toHaveBeenCalled()
      pending.resolve(saved)
      await flush()
    })

    it('starts not cleared with the reason', () => {
      draw({
        field: count,
        value: 0,
        onChange: accept,
        onClear: accept,
        initial: { state: 'not-cleared', reason: 'The workbench does not run. Start it, and try again.' },
      })
      expect(alert()?.textContent).toBe(
        'The value is not cleared. The workbench does not run. Start it, and try again.',
      )
      expect(text()?.value).toBe('0')
    })
  })

  describe('the list control of a reference-list field', () => {
    const cards: FieldDefinition = { id: 'f_cards', label: 'Cards', type: 'reference-list' }
    const deck = [
      { id: 'e_d', text: 'Deck · e_d' },
      { id: 'e_a', text: 'Card · e_a' },
      { id: 'e_b', text: 'Card · e_b' },
      { id: 'e_c', text: 'Card · e_c' },
    ]
    const group = () => container.querySelector<HTMLElement>('[role="group"]')
    const removes = () =>
      Array.from(container.querySelectorAll<HTMLButtonElement>('button')).filter((button) =>
        button.getAttribute('aria-label')?.startsWith('Remove '),
      )
    const add = () => Array.from(container.querySelectorAll('button')).find((button) => button.textContent === 'Add')
    const click = (button: HTMLElement | undefined) => {
      act(() => {
        button?.click()
      })
    }
    const optionIds = () => Array.from(select()?.options ?? []).map((option) => option.value)
    const listProps = (value: FieldRowProps['value'], onListChange?: FieldRowProps['onListChange']): FieldRowProps => ({
      field: cards,
      value,
      options: deck,
      onListChange,
    })

    it('shows the items in order, with the name and the short ID, and the type label', () => {
      draw(listProps(['e_b', 'e_a'], accept))
      expect(container.querySelector('.font-mono')?.textContent).toBe('reference-list')
      const items = Array.from(container.querySelectorAll('[role="group"] li'))
      expect(items.map((item) => item.textContent)).toEqual(['Carde_bRemove', 'Carde_aRemove'])
    })

    it('has no text field, no check box, and a group named by the label', () => {
      draw(listProps(['e_a'], accept))
      expect(text()).toBeNull()
      expect(box()).toBeNull()
      const labelled = group()?.getAttribute('aria-labelledby')
      expect(labelled).toBeTruthy()
      expect(document.getElementById(labelled ?? '')?.textContent).toBe('Cards')
    })

    it('names each button Remove <name> · <short ID> and the select Add to <label>', () => {
      draw(listProps(['e_a', 'e_b'], accept))
      expect(removes().map((button) => button.getAttribute('aria-label'))).toEqual([
        'Remove Card · e_a',
        'Remove Card · e_b',
      ])
      expect(select()?.getAttribute('aria-label')).toBe('Add to Cards')
    })

    it('lists the entities that the list does not hold, with the entity of the row, and selects the first', () => {
      draw(listProps(['e_a', 'e_b'], accept))
      expect(optionIds()).toEqual(['e_d', 'e_c'])
      expect(select()?.value).toBe('e_d')
    })

    it('has the tab order Remove of each item, then the select, then Add', () => {
      draw(listProps(['e_a', 'e_b'], accept))
      const order = Array.from(group()?.querySelectorAll('button, select') ?? []).map(
        (element) => element.getAttribute('aria-label') ?? element.textContent,
      )
      expect(order).toEqual(['Remove Card · e_a', 'Remove Card · e_b', 'Add to Cards', 'Add'])
    })

    it('shows the label empty list for an empty list and no items', () => {
      draw(listProps([], accept))
      expect(container.textContent).toContain('empty list')
      expect(container.textContent).not.toContain('no value')
      expect(removes()).toHaveLength(0)
      expect(optionIds()).toEqual(['e_d', 'e_a', 'e_b', 'e_c'])
    })

    it('shows the label no value for no value, and enables the select and Add', () => {
      draw(listProps(undefined, accept))
      expect(container.textContent).toContain('no value')
      expect(container.textContent).not.toContain('empty list')
      expect(add()?.getAttribute('aria-disabled')).toBeNull()
      expect(select()?.disabled).toBe(false)
    })

    it('disables the select and Add when the list holds each entity', () => {
      draw(listProps(['e_d', 'e_a', 'e_b', 'e_c'], accept))
      expect(optionIds()).toEqual([])
      expect(select()?.disabled).toBe(true)
      expect(add()?.getAttribute('aria-disabled')).toBe('true')
    })

    it('sends add-reference with the selected entity, and never calls onChange', async () => {
      const onListChange = vi.fn((_change: ListChange) => accept())
      const onChange = vi.fn(accept)
      draw({ ...listProps(['e_a'], onListChange), onChange })
      choose('e_c')
      click(add())
      await flush()
      expect(onListChange).toHaveBeenCalledExactlyOnceWith({ operation: 'add-reference', reference: 'e_c' })
      expect(onChange).not.toHaveBeenCalled()
    })

    it('sends add-reference for the first option when the designer chose none', async () => {
      const onListChange = vi.fn((_change: ListChange) => accept())
      draw(listProps(['e_a'], onListChange))
      click(add())
      await flush()
      expect(onListChange).toHaveBeenCalledExactlyOnceWith({ operation: 'add-reference', reference: 'e_d' })
    })

    it('sends remove-reference with the item of the button', async () => {
      const onListChange = vi.fn((_change: ListChange) => accept())
      draw(listProps(['e_a', 'e_b'], onListChange))
      click(removes()[1])
      await flush()
      expect(onListChange).toHaveBeenCalledExactlyOnceWith({ operation: 'remove-reference', reference: 'e_b' })
    })

    it('does not call onChange when the select changes', () => {
      const onChange = vi.fn(accept)
      draw({ ...listProps(['e_a'], accept), onChange })
      choose('e_c')
      expect(onChange).not.toHaveBeenCalled()
    })

    it('is saving: each button and the select are disabled, the group is busy, and Saving shows', async () => {
      const waiting = defer()
      const onListChange = vi.fn((_change: ListChange) => waiting.promise)
      draw(listProps(['e_a', 'e_b'], onListChange))
      click(add())
      expect(group()?.getAttribute('aria-busy')).toBe('true')
      expect(select()?.disabled).toBe(true)
      expect(add()?.getAttribute('aria-disabled')).toBe('true')
      expect(removes().every((button) => button.getAttribute('aria-disabled') === 'true')).toBe(true)
      expect(container.textContent).toContain('Saving')
      click(add())
      click(removes()[0])
      expect(onListChange).toHaveBeenCalledTimes(1)
      waiting.resolve(saved)
      await flush()
      expect(group()?.getAttribute('aria-busy')).toBeNull()
      expect(container.textContent).not.toContain('Saving')
    })

    it('is not saved after a rejection: the alert with the reason, the items, and the focus on Add', async () => {
      draw(listProps(['e_a', 'e_b'], () => Promise.resolve(rejected('The workbench does not run.'))))
      act(() => {
        add()?.focus()
      })
      click(add())
      await flush()
      expect(alert()?.textContent).toBe('The value is not saved. The workbench does not run.')
      expect(removes()).toHaveLength(2)
      expect(document.activeElement).toBe(add())
    })

    it('keeps the focus on the button Remove after a rejection', async () => {
      draw(listProps(['e_a', 'e_b'], () => Promise.resolve(rejected('No.'))))
      act(() => {
        removes()[0]?.focus()
      })
      click(removes()[0])
      await flush()
      expect(alert()).not.toBeNull()
      expect(document.activeElement).toBe(removes()[0])
    })

    it('shows a general line when onListChange rejects', async () => {
      draw(listProps(['e_a'], () => Promise.reject(new Error('x'))))
      click(add())
      await flush()
      expect(alert()?.textContent).toBe('The value is not saved. The workbench failed to apply the change.')
      expect(errors).toHaveBeenCalledTimes(1)
      errors.mockClear()
    })

    it('clears the alert after an accepted change', async () => {
      const outcomes = [rejected('No.'), saved]
      draw(listProps(['e_a'], () => Promise.resolve(outcomes.shift() ?? saved)))
      click(add())
      await flush()
      expect(alert()).not.toBeNull()
      click(add())
      await flush()
      expect(alert()).toBeNull()
    })

    it('disables each button and the select with no onListChange, and shows the items', () => {
      draw(listProps(['e_a', 'e_b']))
      expect(container.querySelectorAll('[role="group"] li')).toHaveLength(2)
      expect(removes().every((button) => button.getAttribute('aria-disabled') === 'true')).toBe(true)
      expect(select()?.disabled).toBe(true)
      expect(add()?.getAttribute('aria-disabled')).toBe('true')
    })

    it('moves the focus to the button Remove of the next item after an accepted removal', async () => {
      draw(listProps(['e_a', 'e_b', 'e_c'], accept))
      act(() => {
        removes()[0]?.focus()
      })
      click(removes()[0])
      await flush()
      draw(listProps(['e_b', 'e_c'], accept))
      expect(document.activeElement).toBe(removes()[0])
      expect(document.activeElement?.getAttribute('aria-label')).toBe('Remove Card · e_b')
    })

    it('moves the focus to the button Remove of the previous item when the last item is removed', async () => {
      draw(listProps(['e_a', 'e_b'], accept))
      act(() => {
        removes()[1]?.focus()
      })
      click(removes()[1])
      await flush()
      draw(listProps(['e_a'], accept))
      expect(document.activeElement).toBe(removes()[0])
    })

    it('moves the focus to the select when the removal empties the list', async () => {
      draw(listProps(['e_a'], accept))
      act(() => {
        removes()[0]?.focus()
      })
      click(removes()[0])
      await flush()
      draw(listProps([], accept))
      expect(document.activeElement).toBe(select())
    })

    it('moves the focus to the button Remove that takes the place of a removed middle item', async () => {
      draw(listProps(['e_a', 'e_b', 'e_c'], accept))
      act(() => {
        removes()[1]?.focus()
      })
      click(removes()[1])
      await flush()
      draw(listProps(['e_a', 'e_c'], accept))
      expect(document.activeElement).toBe(removes()[1])
      expect(document.activeElement?.getAttribute('aria-label')).toBe('Remove Card · e_c')
    })

    it('moves the focus to the last button Remove when the last of three items is removed', async () => {
      draw(listProps(['e_a', 'e_b', 'e_c'], accept))
      act(() => {
        removes()[2]?.focus()
      })
      click(removes()[2])
      await flush()
      draw(listProps(['e_a', 'e_b'], accept))
      expect(document.activeElement).toBe(removes()[1])
    })

    it.each([0, 1, 2])('sends remove-reference with the item at position %i', async (position) => {
      const onListChange = vi.fn((_change: ListChange) => accept())
      const ids = ['e_a', 'e_b', 'e_c']
      draw(listProps(ids, onListChange))
      click(removes()[position])
      await flush()
      expect(onListChange).toHaveBeenCalledExactlyOnceWith({ operation: 'remove-reference', reference: ids[position] })
    })

    it('moves the focus when the part arrives before the outcome', async () => {
      const waiting = defer()
      draw(listProps(['e_a', 'e_b'], () => waiting.promise))
      act(() => {
        removes()[0]?.focus()
      })
      click(removes()[0])
      draw(listProps(['e_b'], () => waiting.promise))
      waiting.resolve(saved)
      await flush()
      expect(document.activeElement).toBe(removes()[0])
    })

    it('keeps the focus on Add after an accepted addition', async () => {
      draw(listProps(['e_a'], accept))
      act(() => {
        add()?.focus()
      })
      click(add())
      await flush()
      draw(listProps(['e_a', 'e_d'], accept))
      expect(document.activeElement).toBe(add())
    })

    it('moves the focus to the last button Remove when the addition fills the list', async () => {
      draw(listProps(['e_a', 'e_b', 'e_c'], accept))
      act(() => {
        add()?.focus()
      })
      click(add())
      await flush()
      draw(listProps(['e_a', 'e_b', 'e_c', 'e_d'], accept))
      expect(document.activeElement).toBe(removes()[3])
    })

    it('shows an item whose entity is not an option by its ID', () => {
      draw(listProps(['e_gone'], accept))
      expect(removes()[0]?.getAttribute('aria-label')).toBe('Remove e_gone')
      expect(container.querySelector('li')?.textContent).toBe('e_goneRemove')
    })

    it('starts saving', () => {
      draw({ ...listProps(['e_a'], accept), initial: { state: 'saving' } })
      expect(group()?.getAttribute('aria-busy')).toBe('true')
      expect(select()?.disabled).toBe(true)
    })

    it('starts not saved with the reason', () => {
      draw({ ...listProps(['e_a'], accept), initial: { state: 'not-saved', reason: 'No.' } })
      expect(alert()?.textContent).toBe('The value is not saved. No.')
    })

    it('keeps the button Clear and calls onClear', async () => {
      const onClear = vi.fn(accept)
      draw({ ...listProps(['e_a'], accept), onClear })
      click(container.querySelector<HTMLElement>('button[aria-label="Clear Cards"]') ?? undefined)
      await flush()
      expect(onClear).toHaveBeenCalledTimes(1)
    })
  })

  describe('the list control of an asset-list field', () => {
    const outputs: FieldDefinition = { id: 'f_outputs', label: 'outputs', type: 'asset-list' }
    const H1 = `sha256-${'1'.repeat(64)}`
    const H2 = `sha256-${'2'.repeat(64)}`
    const assets = [
      { id: 'a_first', text: 'Image, Generation · a_5f0e1d2c', hash: H1 },
      { id: 'a_second', text: 'Image · a_77aa12bc', hash: H2 },
      { id: 'a_third', text: 'Image · a_99bb34de', hash: H2 },
      { id: 'a_bare', text: 'Sound · a_aa11cc22' },
    ]
    const bytesUrl = (hash: string) => `/bytes/${hash}`
    const group = () => container.querySelector<HTMLElement>('[role="group"]')
    const removes = () =>
      Array.from(container.querySelectorAll<HTMLButtonElement>('button')).filter((button) =>
        button.getAttribute('aria-label')?.startsWith('Remove '),
      )
    const add = () => Array.from(container.querySelectorAll('button')).find((button) => button.textContent === 'Add')
    const click = (button: HTMLElement | undefined) => {
      act(() => {
        button?.click()
      })
    }
    const optionIds = () => Array.from(select()?.options ?? []).map((option) => option.value)
    const listProps = (value: FieldRowProps['value'], onListChange?: FieldRowProps['onListChange']): FieldRowProps => ({
      field: outputs,
      value,
      assets,
      bytesUrl,
      onListChange,
    })

    it('shows the type label and an item with a thumbnail, the text, and Remove', () => {
      draw(listProps(['a_first', 'a_second'], accept))
      expect(container.querySelector('.font-mono')?.textContent).toBe('asset-list')
      const items = Array.from(container.querySelectorAll('[data-item]'))
      expect(items.map((item) => item.textContent)).toEqual([
        'Image, Generationa_5f0e1d2cRemove',
        'Imagea_77aa12bcRemove',
      ])
      expect(items.map((item) => item.querySelector('img')?.getAttribute('src'))).toEqual([
        `/bytes/${H1}`,
        `/bytes/${H2}`,
      ])
    })

    it('shows the text of an item as plain text', () => {
      const markup = '<img src=x onerror=alert(1)>'
      draw({ ...listProps(['a_first'], accept), assets: [{ id: 'a_first', text: `${markup} · a_5f0e1d2c`, hash: H1 }] })
      const item = container.querySelector('[data-item]')
      expect(item?.textContent).toBe(`${markup}a_5f0e1d2cRemove`)
      expect(item?.querySelectorAll('img')).toHaveLength(1)
      expect(item?.querySelector('img')?.getAttribute('src')).toBe(`/bytes/${H1}`)
    })

    it('has a decorative thumbnail that is not in the tab order', () => {
      draw(listProps(['a_first'], accept))
      const img = container.querySelector('[data-item] img')
      expect(img?.getAttribute('alt')).toBe('')
      expect(container.querySelector('[data-item] [tabindex]')).toBeNull()
    })

    it('names each button and the select', () => {
      draw(listProps(['a_first', 'a_second'], accept))
      expect(removes().map((button) => button.getAttribute('aria-label'))).toEqual([
        'Remove Image, Generation · a_5f0e1d2c',
        'Remove Image · a_77aa12bc',
      ])
      expect(select()?.getAttribute('aria-label')).toBe('Add to outputs')
    })

    it('lists the assets that the list does not hold, and selects the first', () => {
      draw(listProps(['a_first', 'a_second'], accept))
      expect(optionIds()).toEqual(['a_third', 'a_bare'])
      expect(select()?.value).toBe('a_third')
      expect(Array.from(select()?.options ?? []).map((option) => option.textContent)).toEqual([
        'Image · a_99bb34de',
        'Sound · a_aa11cc22',
      ])
    })

    it('has the tab order Remove of each item, then the select, then Add', () => {
      draw(listProps(['a_first', 'a_second'], accept))
      const order = Array.from(group()?.querySelectorAll('button, select') ?? []).map(
        (element) => element.getAttribute('aria-label') ?? element.textContent,
      )
      expect(order).toEqual([
        'Remove Image, Generation · a_5f0e1d2c',
        'Remove Image · a_77aa12bc',
        'Add to outputs',
        'Add',
      ])
    })

    it('shows empty list for an empty list', () => {
      draw(listProps([], accept))
      expect(container.textContent).toContain('empty list')
      expect(container.textContent).not.toContain('no value')
      expect(removes()).toHaveLength(0)
      expect(optionIds()).toEqual(['a_first', 'a_second', 'a_third', 'a_bare'])
    })

    it('shows no value for no value, and enables the select and Add', () => {
      draw(listProps(undefined, accept))
      expect(container.textContent).toContain('no value')
      expect(container.textContent).not.toContain('empty list')
      expect(select()?.disabled).toBe(false)
      expect(add()?.getAttribute('aria-disabled')).toBeNull()
    })

    it('disables the select and Add when the list holds each option', () => {
      draw(listProps(['a_first', 'a_second', 'a_third', 'a_bare'], accept))
      expect(optionIds()).toEqual([])
      expect(select()?.disabled).toBe(true)
      expect(add()?.getAttribute('aria-disabled')).toBe('true')
    })

    it('sends add-reference with the selected asset, and never calls onChange', async () => {
      const onListChange = vi.fn((_change: ListChange) => accept())
      const onChange = vi.fn(accept)
      draw({ ...listProps(['a_first'], onListChange), onChange })
      choose('a_bare')
      click(add())
      await flush()
      expect(onListChange).toHaveBeenCalledExactlyOnceWith({ operation: 'add-reference', reference: 'a_bare' })
      expect(onChange).not.toHaveBeenCalled()
    })

    it('sends remove-reference with the item of the button', async () => {
      const onListChange = vi.fn((_change: ListChange) => accept())
      draw(listProps(['a_first', 'a_second'], onListChange))
      click(removes()[1])
      await flush()
      expect(onListChange).toHaveBeenCalledExactlyOnceWith({ operation: 'remove-reference', reference: 'a_second' })
    })

    it('is saving: each control is disabled, the group is busy, and Saving shows', async () => {
      const waiting = defer()
      draw(listProps(['a_first', 'a_second'], () => waiting.promise))
      click(add())
      expect(group()?.getAttribute('aria-busy')).toBe('true')
      expect(select()?.disabled).toBe(true)
      expect(add()?.getAttribute('aria-disabled')).toBe('true')
      expect(removes().every((button) => button.getAttribute('aria-disabled') === 'true')).toBe(true)
      expect(container.textContent).toContain('Saving')
      waiting.resolve(saved)
      await flush()
      expect(group()?.getAttribute('aria-busy')).toBeNull()
    })

    it('is not saved after a rejection: the alert and the items stay', async () => {
      draw(listProps(['a_first', 'a_second'], () => Promise.resolve(rejected('The workbench does not run.'))))
      click(add())
      await flush()
      expect(alert()?.textContent).toBe('The value is not saved. The workbench does not run.')
      expect(removes()).toHaveLength(2)
    })

    it('disables each control with no onListChange, and shows the items', () => {
      draw(listProps(['a_first', 'a_second']))
      expect(container.querySelectorAll('[data-item]')).toHaveLength(2)
      expect(removes().every((button) => button.getAttribute('aria-disabled') === 'true')).toBe(true)
      expect(select()?.disabled).toBe(true)
      expect(add()?.getAttribute('aria-disabled')).toBe('true')
    })

    it('shows an item that is not an option by its short ID and no image', () => {
      draw(listProps(['a_gone-0000-1111'], accept))
      const item = container.querySelector('[data-item]')
      expect(item?.textContent).toContain('a_gone-000')
      expect(item?.textContent).toContain('no image')
      expect(removes()[0]?.getAttribute('aria-label')).toBe('Remove a_gone-000')
    })

    it('shows no image for an item whose option has no hash', () => {
      draw(listProps(['a_bare'], accept))
      expect(container.querySelector('[data-item] img')).toBeNull()
      expect(container.querySelector('[data-item]')?.textContent).toContain('no image')
    })

    it('shows the first state of the thumbnail of an option', () => {
      draw({
        ...listProps(['a_first'], accept),
        assets: [{ id: 'a_first', text: 'Image · a_5f0e1d2c', hash: H1, initial: 'not-shown' }],
      })
      expect(container.querySelector('[data-item] img')).toBeNull()
      expect(container.querySelector('[data-item]')?.textContent).toContain('not shown')
    })

    it('moves the focus to the Remove of the next item after an accepted removal', async () => {
      draw(listProps(['a_first', 'a_second', 'a_third'], accept))
      act(() => {
        removes()[0]?.focus()
      })
      click(removes()[0])
      await flush()
      draw(listProps(['a_second', 'a_third'], accept))
      expect(document.activeElement).toBe(removes()[0])
      expect(document.activeElement?.getAttribute('aria-label')).toBe('Remove Image · a_77aa12bc')
    })

    it('moves the focus to the select when the removal empties the list', async () => {
      draw(listProps(['a_first'], accept))
      act(() => {
        removes()[0]?.focus()
      })
      click(removes()[0])
      await flush()
      draw(listProps([], accept))
      expect(document.activeElement).toBe(select())
    })

    it('moves the focus to the Remove that takes the place of a removed middle item', async () => {
      draw(listProps(['a_first', 'a_second', 'a_third'], accept))
      act(() => {
        removes()[1]?.focus()
      })
      click(removes()[1])
      await flush()
      draw(listProps(['a_first', 'a_third'], accept))
      expect(document.activeElement).toBe(removes()[1])
      expect(document.activeElement?.getAttribute('aria-label')).toBe('Remove Image · a_99bb34de')
    })

    it('moves the focus to the previous Remove when the last item is removed', async () => {
      draw(listProps(['a_first', 'a_second', 'a_third'], accept))
      act(() => {
        removes()[2]?.focus()
      })
      click(removes()[2])
      await flush()
      draw(listProps(['a_first', 'a_second'], accept))
      expect(document.activeElement).toBe(removes()[1])
      expect(document.activeElement?.getAttribute('aria-label')).toBe('Remove Image · a_77aa12bc')
    })

    it.each([0, 1, 2])('sends remove-reference with the item at position %i', async (position) => {
      const onListChange = vi.fn((_change: ListChange) => accept())
      const ids = ['a_first', 'a_second', 'a_third']
      draw(listProps(ids, onListChange))
      click(removes()[position])
      await flush()
      expect(onListChange).toHaveBeenCalledExactlyOnceWith({ operation: 'remove-reference', reference: ids[position] })
    })

    it('keeps the focus on Add after an accepted addition that leaves options', async () => {
      draw(listProps(['a_first'], accept))
      act(() => {
        add()?.focus()
      })
      click(add())
      await flush()
      draw(listProps(['a_first', 'a_second'], accept))
      expect(document.activeElement).toBe(add())
    })

    it('shows a repeated ID with no console error', () => {
      draw(listProps(['a_first', 'a_first', 'a_second'], accept))
      expect(container.querySelectorAll('[data-item]')).toHaveLength(3)
      expect(errors).not.toHaveBeenCalled()
    })

    it('moves the focus to the last Remove when the addition empties the select', async () => {
      draw(listProps(['a_first', 'a_second', 'a_third'], accept))
      choose('a_bare')
      act(() => {
        add()?.focus()
      })
      click(add())
      await flush()
      draw(listProps(['a_first', 'a_second', 'a_third', 'a_bare'], accept))
      expect(document.activeElement).toBe(removes()[3])
    })

    it('keeps the button Clear and calls onClear', async () => {
      const onClear = vi.fn(accept)
      draw({ ...listProps(['a_first'], accept), onClear })
      click(container.querySelector<HTMLElement>('button[aria-label="Clear outputs"]') ?? undefined)
      await flush()
      expect(onClear).toHaveBeenCalledTimes(1)
    })
  })

  describe('a text that is not saved, after the focus leaves', () => {
    const enter = () => {
      act(() => {
        entry()?.focus()
      })
    }
    const leave = () => {
      act(() => {
        entry()?.blur()
      })
    }
    const refuseNumber = () => {
      const onChange = vi.fn(accept)
      draw({ field: count, value: 3, onChange })
      enter()
      type('abc')
      leave()
      return onChange
    }

    it('shows the value of the model, and an alert that names the text', () => {
      const onChange = refuseNumber()
      expect(text()?.value).toBe('3')
      expect(alert()?.textContent).toBe('"abc" is not saved. Type a number.')
      expect(onChange).not.toHaveBeenCalled()
    })

    it('keeps the text while the focus is in the field', () => {
      draw({ field: count, value: 3, onChange: accept })
      enter()
      type('abc')
      press('Enter')
      expect(text()?.value).toBe('abc')
      expect(alert()?.textContent).toBe('The value is not saved. Type a number.')
      leave()
      expect(text()?.value).toBe('3')
      expect(alert()?.textContent).toBe('"abc" is not saved. Type a number.')
    })

    it('keeps the alert after a second visit with no edit', () => {
      refuseNumber()
      enter()
      leave()
      expect(alert()?.textContent).toBe('"abc" is not saved. Type a number.')
    })

    it('removes the alert on Escape', () => {
      refuseNumber()
      enter()
      press('Escape')
      expect(text()?.value).toBe('3')
      expect(alert()).toBeNull()
    })

    it('removes the alert at the next edit, and saves the next valid value', async () => {
      const onChange = refuseNumber()
      enter()
      type('7')
      expect(alert()).toBeNull()
      leave()
      await flush()
      expect(onChange).toHaveBeenCalledExactlyOnceWith(7)
      expect(alert()).toBeNull()
    })

    it.each([
      ['string', color],
      ['bytes', bytes],
    ])('does the same for a %s field that the store refuses after the focus left', async (_type, field) => {
      draw({ field, value: 'a', onChange: () => Promise.resolve(rejected('No.')) })
      enter()
      type('mine')
      leave()
      await flush()
      expect(entry()?.value).toBe('a')
      expect(alert()?.textContent).toBe('"mine" is not saved. No.')
    })

    it('keeps the text when the focus is back before the rejection', async () => {
      const pending = defer()
      draw({ field: color, value: 'a', onChange: () => pending.promise })
      enter()
      type('mine')
      leave()
      enter()
      await act(async () => {
        pending.resolve(rejected('No.'))
        await pending.promise
      })
      expect(area()?.value).toBe('mine')
      expect(alert()?.textContent).toBe('The value is not saved. No.')
    })
  })

  describe('the first state', () => {
    it('starts saving with the draft', () => {
      draw({ field: count, value: 0, onChange: () => defer().promise, initial: { state: 'saving', draft: '7' } })
      expect(text()?.value).toBe('7')
      expect(text()?.readOnly).toBe(true)
      expect(container.textContent).toContain('Saving')
    })

    it('starts not saved with the draft and the reason', () => {
      draw({
        field: count,
        value: 0,
        onChange: accept,
        initial: { state: 'not-saved', draft: 'ten', reason: 'Type a number.' },
      })
      expect(text()?.value).toBe('ten')
      expect(alert()?.textContent).toBe('The value is not saved. Type a number.')
    })

    it('starts saving with a boolean draft', () => {
      draw({ field: on, value: false, onChange: () => defer().promise, initial: { state: 'saving', draft: true } })
      expect(box()?.checked).toBe(true)
      expect(box()?.disabled).toBe(true)
    })
  })

  describe('a component field', () => {
    const component: FieldDefinition = { id: 'f_component', label: 'target', type: 'component' }
    const SPRITE = 'c_9d8c7b6a-5f4e-4d3c-8b2a-1f0e9d8c7b6a'
    const OTHER = 'c_1a2b3c4d-5e6f-4a7b-8c9d-0e1f2a3b4c5d'
    const SPRITE_TEXT = 'Sprite · c_9d8c7b6a in asset Sprite · a_5f0e1d2c'
    const OTHER_TEXT = 'Caption · c_1a2b3c4d in Counter · e_99969ed3'
    const groups = [
      { label: 'Workbench', options: [{ id: OTHER, text: OTHER_TEXT }] },
      { label: 'Product', options: [{ id: SPRITE, text: SPRITE_TEXT }] },
    ] as const
    const REASON = 'The reference is not valid: no component has the ID c_00000000. Select a different component.'
    const selectedText = () => {
      const element = select()
      return element?.selectedOptions[0]?.textContent
    }
    const reasonLine = () => {
      const describedby = select()?.getAttribute('aria-describedby')
      return describedby ? container.querySelector(`[id="${describedby}"]`) : null
    }

    it('shows the mono label COMPONENT and a select named by the label, with its groups and options', () => {
      draw({ field: component, value: SPRITE, groups, reference: { text: SPRITE_TEXT }, onChange: accept })
      expect(container.querySelector('.font-mono')?.textContent).toBe('component')
      const labels = Array.from(container.querySelectorAll('optgroup')).map((group) => group.label)
      expect(labels).toEqual(['Workbench', 'Product'])
      expect(Array.from(container.querySelectorAll('option')).map((option) => option.textContent)).toEqual([
        OTHER_TEXT,
        SPRITE_TEXT,
      ])
      expect(container.querySelector('label')?.getAttribute('for')).toBe(select()?.id)
      expect(selectedText()).toBe(SPRITE_TEXT)
      expect(select()?.getAttribute('aria-invalid')).toBeNull()
      expect(select()?.getAttribute('aria-describedby')).toBeNull()
    })

    it('shows the options of a group with no label as plain options', () => {
      draw({
        field: component,
        value: SPRITE,
        groups: [{ options: groups[1].options }],
        reference: { text: SPRITE_TEXT },
      })
      expect(container.querySelector('optgroup')).toBeNull()
      expect(container.querySelectorAll('option')).toHaveLength(1)
    })

    it('shows the disabled option No value, and the text no value, for no value', () => {
      draw({ field: component, value: undefined, groups, onChange: accept })
      expect(selectedText()).toBe('No value')
      expect(container.querySelector<HTMLOptionElement>('option[value=""]')?.disabled).toBe(true)
      expect(container.textContent).toContain('no value')
    })

    it('shows a reference that is not valid as the selected disabled option, with the error state', () => {
      draw({
        field: component,
        value: 'c_00000000-0000-4000-8000-000000000000',
        groups,
        reference: { text: 'c_00000000', problem: REASON },
        onChange: accept,
      })
      expect(selectedText()).toBe('c_00000000 (not valid)')
      expect(select()?.selectedOptions[0]?.disabled).toBe(true)
      expect(select()?.getAttribute('aria-invalid')).toBe('true')
      expect(select()?.className).toContain('aria-invalid:border-danger-text')
      expect(reasonLine()?.textContent).toBe(REASON)
      expect(reasonLine()?.getAttribute('role')).toBeNull()
      expect(alert()).toBeNull()
    })

    it('has data-shown-error on the reason line of a reference that is not valid', () => {
      draw({
        field: component,
        value: 'c_00000000-0000-4000-8000-000000000000',
        groups,
        reference: { text: 'c_00000000', problem: REASON },
        onChange: accept,
      })
      expect(reasonLine()?.hasAttribute('data-shown-error')).toBe(true)
    })

    it('shows the alert line of a rejected clear below the reason line', async () => {
      draw({
        field: component,
        value: OTHER,
        groups,
        reference: { text: OTHER_TEXT, problem: REASON },
        onChange: accept,
        onClear: () => Promise.resolve(rejected('The workbench does not run.')),
      })
      act(() => {
        Array.from(container.querySelectorAll('button'))
          .find((button) => button.textContent === 'Clear')
          ?.click()
      })
      await flush()
      expect(alert()?.textContent).toBe('The value is not cleared. The workbench does not run.')
      expect(reasonLine()?.textContent).toBe(REASON)
      expect(reasonLine()?.compareDocumentPosition(alert() as Node)).toBe(Node.DOCUMENT_POSITION_FOLLOWING)
    })

    it('shows the chosen valid option as valid while a repair waits', () => {
      const pending = defer()
      draw({
        field: component,
        value: OTHER,
        groups,
        reference: { text: OTHER_TEXT, problem: REASON },
        onChange: () => pending.promise,
      })
      choose(SPRITE)
      expect(selectedText()).toBe(SPRITE_TEXT)
      const options = Array.from(container.querySelectorAll('option'))
      expect(options.map((option) => option.textContent)).toEqual([OTHER_TEXT, SPRITE_TEXT])
      expect(select()?.selectedOptions[0]?.disabled).toBe(false)
      expect(select()?.getAttribute('aria-invalid')).toBeNull()
      expect(select()?.getAttribute('aria-describedby')).toBeNull()
      expect(container.textContent).not.toContain(REASON)
    })

    it('shows the stored value and its error state after a rejected repair', async () => {
      draw({
        field: component,
        value: OTHER,
        groups,
        reference: { text: OTHER_TEXT, problem: REASON },
        onChange: () => Promise.resolve(rejected('The workbench does not run.')),
      })
      choose(SPRITE)
      await flush()
      expect(alert()?.textContent).toBe('The value is not saved. The workbench does not run.')
      expect(select()?.value).toBe(OTHER)
      expect(select()?.getAttribute('aria-invalid')).toBe('true')
      expect(container.textContent).toContain(REASON)
    })

    it('shows the stored value after a rejected change of a valid value', async () => {
      draw({
        field: component,
        value: SPRITE,
        groups,
        reference: { text: SPRITE_TEXT },
        onChange: () => Promise.resolve(rejected('The workbench does not run.')),
      })
      choose(OTHER)
      await flush()
      expect(alert()?.textContent).toBe('The value is not saved. The workbench does not run.')
      expect(selectedText()).toBe(SPRITE_TEXT)
    })

    it('shows a disabled option for a selection that waits, whose component is then removed', () => {
      const props = {
        field: component,
        value: OTHER,
        reference: { text: OTHER_TEXT },
        onChange: () => defer().promise,
      }
      draw({ ...props, groups })
      choose(SPRITE)
      draw({ ...props, groups: [groups[0]] })
      expect(selectedText()).not.toBe(OTHER_TEXT)
      expect(selectedText()).toBe('c_9d8c7b6a')
      expect(select()?.selectedOptions[0]?.disabled).toBe(true)
      expect(select()?.value).toBe(SPRITE)
    })

    it('commits one value for a selection, also from the error state', async () => {
      const onChange = vi.fn(accept)
      draw({ field: component, value: OTHER, groups, reference: { text: OTHER_TEXT, problem: REASON }, onChange })
      choose(SPRITE)
      await flush()
      expect(onChange).toHaveBeenCalledExactlyOnceWith(SPRITE)
    })

    it('disables the select and sets aria-busy while a change waits', () => {
      const pending = defer()
      draw({ field: component, value: OTHER, groups, reference: { text: OTHER_TEXT }, onChange: () => pending.promise })
      choose(SPRITE)
      expect(select()?.disabled).toBe(true)
      expect(select()?.getAttribute('aria-busy')).toBe('true')
      expect(container.textContent).toContain('Saving')
    })

    it('disables the select for a row with no input port', () => {
      draw({ field: component, value: SPRITE, groups, reference: { text: SPRITE_TEXT } })
      expect(select()?.disabled).toBe(true)
    })
  })

  describe('the list control of an image-list field', () => {
    const images: FieldDefinition = { id: 'f_images', label: 'images', type: 'image-list' }
    const H1 = `sha256-${'1'.repeat(64)}`
    const H2 = `sha256-${'2'.repeat(64)}`
    const assets = [{ id: 'a_first', text: 'Image, Generation · a_5f0e1d2c', hash: H1 }]
    const bytesUrl = (hash: string) => `/bytes/${hash}`
    const two: ImageItem[] = [
      { image: H1, candidate: 'a_first', notes: {} },
      { image: H2, notes: { dropped: 'fills 40 %', changed: 12 } },
    ]
    const props = (value: FieldRowProps['value'], more: Partial<FieldRowProps> = {}): FieldRowProps => ({
      field: images,
      value,
      assets,
      bytesUrl,
      onClear: accept,
      ...more,
    })
    const list = () => container.querySelector('ol')
    const items = () => Array.from(container.querySelectorAll('[data-item]'))
    const clearButton = () => container.querySelector<HTMLButtonElement>('button')
    /**
     * The element of the item with this own text.
     */
    const textOf = (item: Element | undefined, text: string) =>
      Array.from(item?.querySelectorAll('span, dt, dd') ?? []).find(
        (element) => element.children.length === 0 && element.textContent === text,
      )
    const tokens = (element: Element | undefined) => Array.from(element?.classList ?? [])
    const MONO = ['font-mono', 'text-label', 'font-medium', 'uppercase']
    const COLOUR_UTILITY =
      /(?:^|:)!?(?:text|bg|border(?:-[trblxyse])?|ring(?:-offset)?|outline|fill|stroke|decoration|shadow|accent|caret|divide|placeholder|from|via|to)-(.+)$/
    const COLOUR_PROPERTY = /(?:^|:)!?\[(?:color|background(?:-color)?|border(?:-[a-z]+)?-color|fill|stroke):(?!var\()/
    const PALETTE =
      /^(?:(?:white|black)(?:$|\/)|(?:slate|gray|zinc|neutral|stone|red|orange|amber|yellow|lime|green|emerald|teal|cyan|sky|blue|indigo|violet|purple|fuchsia|pink|rose)-\d)/
    /**
     * The parts of an arbitrary value that are not a colour literal: variables, mixes, lengths, and separators.
     */
    const NOT_A_COLOUR =
      /^(?:length|color):|var\(--[\w-]+\)|color-mix\(in_[a-z]+|calc\(|transparent|inset|(?<![#a-z\d])-?\d*\.?\d+(?:px|rem|em|%)?|[(),_+*/-]/g
    /**
     * True for a class with a colour of the default palette or with a colour literal in an arbitrary value.
     */
    const isRawColour = (name: string) => {
      const value = COLOUR_UTILITY.exec(name)?.[1]
      if (value?.startsWith('[')) {
        return value.slice(1, value.lastIndexOf(']')).replace(NOT_A_COLOUR, '') !== ''
      }
      return COLOUR_PROPERTY.test(name) || (value !== undefined && PALETTE.test(value))
    }
    const expectNoRawColour = () => {
      const classes = Array.from(container.querySelectorAll('*')).flatMap((element) => tokens(element))
      expect(classes.filter(isRawColour)).toEqual([])
      expect(container.querySelector('[style*="color"], [style*="background"]')).toBeNull()
    }

    it('shows the type label and an item with a thumbnail for each image', () => {
      draw(props(two))
      expect(container.querySelector('.font-mono')?.textContent).toBe('image-list')
      expect(items()).toHaveLength(2)
      expect(items().map((item) => item.querySelector('img')?.getAttribute('src'))).toEqual([
        `/bytes/${H1}`,
        `/bytes/${H2}`,
      ])
    })

    it('shows the labels and the short ID of the candidate, or no candidate in fg-muted', () => {
      draw(props(two))
      const [first, second] = items()
      expect(first.textContent).toContain('Image, Generation')
      expect(first.textContent).toContain('a_5f0e1d2c')
      expect(first.textContent).not.toContain('no candidate')
      const none = textOf(second, 'no candidate')
      expect(tokens(none)).toContain('text-fg-muted')
      expect(tokens(none)).not.toContain('text-fg')
    })

    it('shows the candidate name in fg and the short ID in the mono label style', () => {
      draw(props(two))
      const name = textOf(items()[0], 'Image, Generation')
      expect(tokens(name)).toContain('text-fg')
      expect(tokens(name)).not.toContain('text-fg-muted')
      expect(tokens(name)).not.toContain('font-mono')
      const short = textOf(items()[0], 'a_5f0e1d2c')
      MONO.forEach((token) => {
        expect(tokens(short)).toContain(token)
      })
    })

    it('shows the short ID of a candidate that the assets do not hold', () => {
      draw(props([{ image: H1, candidate: 'a_5f0e1d2c-9999', notes: {} }], { assets: [] }))
      expect(items()[0]?.textContent).toContain('a_5f0e1d2c')
    })

    it('shows the notes sorted by name, with the value as text', () => {
      draw(props([{ image: H1, notes: { zeta: true, beta: 'fills 40 %', alpha: 12, gamma: false } }]))
      const item = items()[0]
      const names = Array.from(item.querySelectorAll('dt')).map((term) => term.textContent)
      const values = Array.from(item.querySelectorAll('dd')).map((value) => value.textContent)
      expect(names).toEqual(['alpha', 'beta', 'gamma', 'zeta'])
      expect(values).toEqual(['12', 'fills 40 %', 'false', 'true'])
      item.querySelectorAll('dt').forEach((term) => {
        MONO.forEach((token) => {
          expect(tokens(term)).toContain(token)
        })
      })
      item.querySelectorAll('dd').forEach((value) => {
        expect(tokens(value)).toContain('text-fg')
        expect(tokens(value)).not.toContain('text-fg-muted')
      })
      expect(item.textContent).not.toContain('no notes')
    })

    it('shows the note value as plain text', () => {
      const markup = '<img src=x onerror=alert(1)>'
      draw(props([{ image: H1, notes: { name: markup } }]))
      expect(items()[0]?.querySelector('dd')?.textContent).toBe(markup)
      expect(items()[0]?.querySelectorAll('img')).toHaveLength(1)
    })

    it('shows no notes for an item with no note', () => {
      draw(props(two))
      expect(items()[0]?.textContent).toContain('no notes')
      const none = textOf(items()[0], 'no notes')
      expect(tokens(none)).toContain('text-fg-muted')
      expect(tokens(none)).not.toContain('text-fg')
      expect(items()[0]?.querySelector('dl')).toBeNull()
      expect(items()[1]?.textContent).not.toContain('no notes')
    })

    it('shows empty list for an empty list', () => {
      draw(props([]))
      expect(container.textContent).toContain('empty list')
      expect(container.textContent).not.toContain('no value')
      expect(list()).toBeNull()
    })

    it('shows no value for no value', () => {
      draw(props(undefined))
      expect(container.textContent).toContain('no value')
      expect(container.textContent).not.toContain('empty list')
      expect(list()).toBeNull()
    })

    it('names the list by the label of the field', () => {
      draw(props(two))
      const label = container.querySelector('label')
      expect(list()?.getAttribute('aria-labelledby')).toBe(label?.id)
      expect(label?.textContent).toBe('images')
      expect(clearButton()?.getAttribute('aria-label')).toBe('Clear images')
    })

    it.each([
      ['items', props(two)],
      ['an empty list', props([])],
      ['no value', props(undefined)],
      ['a clear that is not saved', props(two, { initial: { state: 'not-cleared', reason: 'No.' } })],
      ['images that are not shown', props(two, { bytesUrl: undefined })],
    ])('has no raw colour with %s', (_name, drawn) => {
      draw(drawn)
      expectNoRawColour()
    })

    it('has no raw colour with a long list', () => {
      draw(props(Array.from({ length: 20 }, () => ({ image: H1, notes: {} }))))
      expect(clearButton()?.textContent).toBe('Show all 20')
      expectNoRawColour()
    })

    it.each([
      'text-[red]',
      'text-[#000]',
      'bg-[color-mix(in_srgb,red_8%,var(--surface))]',
      'bg-[rebeccapurple]',
      'border-t-[#fff]',
      'hover:text-[rgb(0_0_0)]',
      'shadow-[0_0_1px_red]',
      '[color:red]',
      'bg-red-500',
      'text-white/50',
    ])('reads %s as a raw colour', (name) => {
      expect(isRawColour(name)).toBe(true)
    })

    it.each([
      'text-fg',
      'text-ui',
      'border-control-border',
      'text-[0.8rem]',
      'bg-[var(--color-surface)]',
      'bg-[color-mix(in_srgb,var(--fg)_8%,var(--surface))]',
    ])('does not read %s as a raw colour', (name) => {
      expect(isRawColour(name)).toBe(false)
    })

    it('lets a long note value wrap beside the thumbnail in a narrow column', () => {
      draw(props(two))
      const item = items()[1]
      const beside = item.querySelector('img')?.closest('.flex.items-start') ?? undefined
      expect(beside).toBeDefined()
      expect(tokens(beside)).not.toContain('flex-wrap')
      expect(tokens(item)).toContain('min-w-0')
      expect(tokens(beside)).toContain('min-w-0')
      expect(tokens(beside?.lastElementChild ?? undefined)).toContain('min-w-0')
      expect(tokens(list()?.parentElement ?? undefined)).toContain('min-w-0')
      const columns = tokens(item.querySelector('dl') ?? undefined).filter((token) => token.includes('grid-cols'))
      expect(columns).toEqual(['@lg:grid-cols-[auto_minmax(0,1fr)]'])
      item.querySelectorAll('dd').forEach((value) => {
        expect(tokens(value)).toEqual(expect.arrayContaining(['min-w-0', 'break-words']))
      })
      const control = list()?.parentElement?.parentElement ?? undefined
      expect(tokens(control)).toEqual(expect.arrayContaining(['col-span-2', '@lg:col-span-1', 'min-w-0']))
    })

    it('has the marker classes of an ordered list', () => {
      draw(props(two))
      expect(list()?.tagName).toBe('OL')
      expect(list()?.classList.contains('list-decimal')).toBe(true)
      expect(list()?.classList.contains('pl-6')).toBe(true)
      expect(list()?.classList.contains('grid')).toBe(true)
    })

    it('has no control in an item, and Clear as the only button', () => {
      draw(props(two))
      expect(container.querySelectorAll('[data-item] button, [data-item] select, [data-item] input')).toHaveLength(0)
      expect(container.querySelectorAll('button')).toHaveLength(1)
      expect(container.querySelector('select, input')).toBeNull()
      expect(container.querySelector('[data-item][tabindex], [data-item] [tabindex]')).toBeNull()
    })

    it('sends one clear', async () => {
      const onClear = vi.fn(accept)
      draw(props(two, { onClear }))
      act(() => {
        clearButton()?.click()
      })
      await flush()
      expect(onClear).toHaveBeenCalledTimes(1)
    })

    it('disables Clear and shows Saving and aria-busy while it clears', () => {
      draw(props(two, { initial: { state: 'saving' } }))
      expect(clearButton()?.getAttribute('aria-disabled')).toBe('true')
      expect(list()?.getAttribute('aria-busy')).toBe('true')
      expect(container.textContent).toContain('Saving')
    })

    it('shows the reason of a clear that is not saved', () => {
      draw(props(two, { initial: { state: 'not-cleared', reason: 'The workbench does not run.' } }))
      expect(alert()?.textContent).toBe('The value is not cleared. The workbench does not run.')
      expect(clearButton()?.getAttribute('aria-disabled')).toBeNull()
    })

    it('disables Clear with no clear function', () => {
      draw(props(two, { onClear: undefined }))
      expect(clearButton()?.getAttribute('aria-disabled')).toBe('true')
    })

    it('disables Clear with no value', () => {
      draw(props(undefined))
      expect(clearButton()?.getAttribute('aria-disabled')).toBe('true')
    })

    it('shows not shown for a row with no address', () => {
      draw(props(two, { bytesUrl: undefined }))
      expect(items().map((item) => item.querySelector('img'))).toEqual([null, null])
      expect(items()[0]?.textContent).toContain('not shown')
    })

    it('shows not shown for an image that holds that state', () => {
      draw(props(two, { imageStates: { [H1]: 'not-shown' } }))
      expect(items()[0]?.textContent).toContain('not shown')
      expect(items()[1]?.querySelector('img')).not.toBeNull()
    })

    it('shows a loading image for a held image', () => {
      draw(props(two, { imageStates: { [H2]: 'held' } }))
      expect(items()[1]?.querySelector('img')?.className).toContain('invisible')
      expect(items()[0]?.textContent).not.toContain('not shown')
    })
  })

  describe('a list of components', () => {
    const stages: FieldDefinition = { id: 'f_stages', label: 'stages', type: 'component-list' }
    const two = (value: number) => String(value).padStart(2, '0')
    const stageItems = (count: number) =>
      Array.from({ length: count }, (_, index) => ({ id: `c_${two(index + 1)}`, text: `Stage ${two(index + 1)}` }))
    const stageProps = (count: number, more: Partial<FieldRowProps> = {}): FieldRowProps => ({
      field: stages,
      value: stageItems(count).map((item) => item.id),
      items: stageItems(count),
      ...more,
    })
    const lines = () => Array.from(container.querySelectorAll('ol li'))
    const lineTexts = () => lines().map((line) => line.textContent)
    const toggle = () => container.querySelector<HTMLButtonElement>('button[aria-expanded]')
    const buttons = () => Array.from(container.querySelectorAll('button'))
    const stops = () =>
      Array.from(
        container.querySelectorAll<HTMLElement>('button, input, select, textarea, a[href], [tabindex]'),
      ).filter((element) => element.tabIndex >= 0)
    const click = (button: HTMLElement | null | undefined) => {
      act(() => {
        button?.click()
      })
    }
    const referred = (element: Element | null, attribute: string) =>
      (element?.getAttribute(attribute) ?? '')
        .split(' ')
        .filter((part) => part !== '')
        .map((part) => document.getElementById(part)?.textContent ?? '')

    it('shows one line for each of three items, in order, and `Not found` in `fg-muted` for an item with no text', () => {
      draw({
        field: stages,
        value: ['c_a', 'c_b', 'c_c'],
        items: [{ id: 'c_a', text: 'ship · File' }, { id: 'c_b', text: 'ship · Flip' }, { id: 'c_c' }],
      })
      expect(lineTexts()).toEqual(['ship · File', 'ship · Flip', 'Not found'])
      expect(lines()[2]?.querySelector('.text-fg-muted')?.textContent).toBe('Not found')
      expect(lines()[0]?.querySelector('.text-fg-muted')).toBeNull()
    })

    it('shows the label, the type, and a list that the label names', () => {
      draw(stageProps(3))
      expect(container.querySelector('.font-mono')?.textContent).toBe('component-list')
      expect(referred(container.querySelector('ol'), 'aria-labelledby')).toEqual(['stages'])
      expect(container.querySelector('label')?.htmlFor).toBe('')
    })

    it.each([
      ['an empty list', [] as string[]],
      ['no value', undefined],
    ])('shows `No components.` for %s', (_, value) => {
      draw({ field: stages, value, items: [], onClear: accept })
      expect(container.textContent).toContain('No components.')
      expect(container.textContent).not.toContain('no value')
      expect(container.querySelector('ol')).toBeNull()
      expect(buttons()).toEqual([])
    })

    it('has no control and no focus stop, also with functions that change a value', () => {
      draw(stageProps(8, { onChange: accept, onListChange: accept, onClear: accept }))
      expect(lines()).toHaveLength(8)
      expect(buttons()).toEqual([])
      expect(stops()).toEqual([])
      expect(container.textContent).not.toContain('No components.')
    })

    it('shows the first 8 of twelve items and the button `Show all 12`, which is the only focus stop', () => {
      draw(stageProps(12, { onClear: accept }))
      expect(lineTexts()).toEqual(stageItems(8).map((item) => item.text))
      expect(container.textContent).toContain('8 of 12 shown')
      expect(toggle()?.textContent).toBe('Show all 12')
      expect(toggle()?.ariaLabel).toBe('Show all 12 stages')
      expect(toggle()?.getAttribute('aria-expanded')).toBe('false')
      expect(toggle()?.getAttribute('aria-controls')).toBe(container.querySelector('ol')?.id)
      expect(referred(container.querySelector('ol'), 'aria-describedby')).toEqual(['8 of 12 shown'])
      expect(stops()).toEqual([toggle()])
    })

    it('shows each item and `Show the first 8` after a press, keeps the focus, and goes back', () => {
      draw(stageProps(12))
      const button = toggle()
      act(() => {
        button?.focus()
      })
      click(button)
      expect(lineTexts()).toEqual(stageItems(12).map((item) => item.text))
      expect(container.textContent).toContain('12 of 12 shown')
      expect(toggle()?.textContent).toBe('Show the first 8')
      expect(toggle()?.ariaLabel).toBe('Show the first 8 stages')
      expect(toggle()?.getAttribute('aria-expanded')).toBe('true')
      expect(document.activeElement).toBe(button)
      expect(stops()).toEqual([button])
      click(button)
      expect(lineTexts()).toEqual(stageItems(8).map((item) => item.text))
      expect(toggle()?.textContent).toBe('Show all 12')
      expect(document.activeElement).toBe(button)
    })

    it('returns to the first 8 items when the list grows again after it fell to 8 items', () => {
      draw(stageProps(12, { initialShowAll: true }))
      expect(lines()).toHaveLength(12)
      draw(stageProps(8))
      draw(stageProps(12))
      expect(lines()).toHaveLength(8)
    })

    it('shows `Saved value: <n> items` and no button `Keep live value` for a different live value', () => {
      draw(stageProps(3, { saved: { value: ['c_01', 'c_02'] }, onKeepLive: accept }))
      expect(container.textContent).toContain('Saved value: 2 items')
      expect(buttons()).toEqual([])
      expect(referred(container.querySelector('ol'), 'aria-describedby')).toEqual([
        'Live value',
        'Saved value: 2 items',
      ])
    })
  })

  describe('a long list', () => {
    const images: FieldDefinition = { id: 'f_images', label: 'images', type: 'image-list' }
    const outputs: FieldDefinition = { id: 'f_outputs', label: 'outputs', type: 'asset-list' }
    const refs: FieldDefinition = { id: 'f_refs', label: 'refs', type: 'reference-list' }
    const H1 = `sha256-${'1'.repeat(64)}`
    const bytesUrl = (hash: string) => `/bytes/${hash}`
    const two = (value: number) => String(value).padStart(2, '0')
    const assetId = (value: number) => `a_${two(value)}`
    const assets = Array.from({ length: 30 }, (_, index) => ({
      id: assetId(index + 1),
      text: `Image ${two(index + 1)} · a_00${two(index + 1)}`,
      hash: H1,
    }))
    const pictures = (count: number): ImageItem[] =>
      Array.from({ length: count }, (_, index) => ({ image: H1, notes: { n: index + 1 } }))
    const ids = (from: number, to: number) => Array.from({ length: to - from + 1 }, (_, index) => assetId(from + index))
    const imageProps = (count: number, more: Partial<FieldRowProps> = {}): FieldRowProps => ({
      field: images,
      value: pictures(count),
      assets,
      bytesUrl,
      onClear: accept,
      ...more,
    })
    const assetProps = (value: readonly string[], more: Partial<FieldRowProps> = {}): FieldRowProps => ({
      field: outputs,
      value: [...value],
      assets,
      bytesUrl,
      onClear: accept,
      onListChange: accept,
      ...more,
    })
    const toggle = () => container.querySelector<HTMLButtonElement>('button[aria-expanded]')
    const list = () => container.querySelector('ol, ul')
    const items = () => Array.from(container.querySelectorAll('[data-item]'))
    const noteNumbers = () => items().map((item) => item.querySelector('dd')?.textContent)
    const removes = () =>
      Array.from(container.querySelectorAll<HTMLButtonElement>('button')).filter((button) =>
        button.getAttribute('aria-label')?.startsWith('Remove '),
      )
    const shownText = () => {
      const describedby = list()?.getAttribute('aria-describedby')
      return describedby ? (container.querySelector(`[id="${describedby}"]`)?.textContent ?? null) : null
    }
    const click = (button: HTMLElement | null | undefined) => {
      act(() => {
        button?.click()
      })
    }
    const numbers = (from: number, to: number) =>
      Array.from({ length: to - from + 1 }, (_, index) => String(from + index))

    describe('of images', () => {
      it('keeps the element of a kept item when the window moves', () => {
        draw(imageProps(20))
        const before = items()
        draw(imageProps(21))
        const after = items()
        expect(noteNumbers()).toEqual(numbers(14, 21))
        before.slice(1).forEach((element, position) => {
          expect(after[position]).toBe(element)
        })
      })

      it('shows the items 13 to 20, their numbers, the count text, and the button of 20 items', () => {
        draw(imageProps(20))
        expect(noteNumbers()).toEqual(numbers(13, 20))
        expect(list()?.tagName).toBe('OL')
        expect(list()?.getAttribute('start')).toBe('13')
        expect(shownText()).toBe('8 of 20 shown')
        expect(toggle()?.textContent).toBe('Show all 20')
        expect(toggle()?.getAttribute('aria-label')).toBe('Show all 20 images')
      })

      it('shows 8 items with no line and no button', () => {
        draw(imageProps(8))
        expect(items()).toHaveLength(8)
        expect(toggle()).toBeNull()
        expect(container.textContent).not.toContain('shown')
        expect(list()?.getAttribute('aria-describedby')).toBeNull()
        expect(list()?.getAttribute('start')).toBe('1')
      })

      it('shows the items 2 to 9 of 9 items', () => {
        draw(imageProps(9))
        expect(noteNumbers()).toEqual(numbers(2, 9))
        expect(list()?.getAttribute('start')).toBe('2')
        expect(shownText()).toBe('8 of 9 shown')
        expect(toggle()?.textContent).toBe('Show all 9')
      })

      it('shows no line for an empty list and no value', () => {
        draw(imageProps(0))
        expect(toggle()).toBeNull()
        draw({ ...imageProps(0), value: undefined })
        expect(toggle()).toBeNull()
      })

      it('has aria-expanded, aria-controls, and the count text as the description of the list', () => {
        draw(imageProps(20))
        expect(toggle()?.getAttribute('aria-expanded')).toBe('false')
        expect(list()?.id).not.toBe('')
        expect(toggle()?.getAttribute('aria-controls')).toBe(list()?.id)
        expect(list()?.getAttribute('aria-describedby')).not.toBeNull()
      })

      it('shows all items and goes back, and sends no input', () => {
        const onClear = vi.fn(accept)
        const onChange = vi.fn(accept)
        draw(imageProps(20, { onClear, onChange }))
        click(toggle())
        expect(noteNumbers()).toEqual(numbers(1, 20))
        expect(list()?.getAttribute('start')).toBe('1')
        expect(shownText()).toBe('20 of 20 shown')
        expect(toggle()?.textContent).toBe('Show the last 8')
        expect(toggle()?.getAttribute('aria-label')).toBe('Show the last 8 images')
        expect(toggle()?.getAttribute('aria-expanded')).toBe('true')
        click(toggle())
        expect(noteNumbers()).toEqual(numbers(13, 20))
        expect(shownText()).toBe('8 of 20 shown')
        expect(onClear).not.toHaveBeenCalled()
        expect(onChange).not.toHaveBeenCalled()
      })

      it('keeps the focus on the button after an activation', () => {
        draw(imageProps(20))
        const button = toggle()
        act(() => {
          button?.focus()
        })
        click(button)
        expect(toggle()).toBe(button)
        expect(document.activeElement).toBe(button)
        expect(button?.getAttribute('aria-label')).toBe('Show the last 8 images')
      })

      it('has the tab order of the button of the long list, then Clear, and no item', () => {
        draw(imageProps(20))
        const order = Array.from(container.querySelectorAll('button, a, input, select, [tabindex]')).map(
          (element) => element.getAttribute('aria-label') ?? element.textContent,
        )
        expect(order).toEqual(['Show all 20 images', 'Clear images'])
      })

      it('works with no change function and with no clear function', () => {
        draw({ ...imageProps(20), onClear: undefined })
        click(toggle())
        expect(items()).toHaveLength(20)
      })

      it('works while a change saves', () => {
        draw(imageProps(20, { initial: { state: 'saving' } }))
        expect(container.textContent).toContain('Saving')
        expect(toggle()?.getAttribute('aria-disabled')).toBeNull()
        expect(toggle()?.disabled).toBe(false)
        click(toggle())
        expect(items()).toHaveLength(20)
      })

      it('shows all items with initialShowAll', () => {
        draw(imageProps(20, { initialShowAll: true }))
        expect(items()).toHaveLength(20)
        expect(shownText()).toBe('20 of 20 shown')
        expect(toggle()?.textContent).toBe('Show the last 8')
      })

      it('keeps all items while the value grows from 20 to 21 items', () => {
        draw(imageProps(20))
        click(toggle())
        draw(imageProps(21))
        expect(items()).toHaveLength(21)
        expect(shownText()).toBe('21 of 21 shown')
        expect(toggle()?.textContent).toBe('Show the last 8')
      })

      it('keeps the last 8 items while the value grows from 20 to 21 items', () => {
        draw(imageProps(20))
        draw(imageProps(21))
        expect(noteNumbers()).toEqual(numbers(14, 21))
        expect(shownText()).toBe('8 of 21 shown')
        expect(toggle()?.textContent).toBe('Show all 21')
      })

      it('returns to the last 8 items when the value falls to 8 items or fewer', () => {
        draw(imageProps(20))
        click(toggle())
        draw(imageProps(8))
        expect(toggle()).toBeNull()
        draw(imageProps(20))
        expect(items()).toHaveLength(8)
        expect(shownText()).toBe('8 of 20 shown')
      })

      it('returns to the last 8 items when the value falls to 2 items and grows again', () => {
        draw(imageProps(20))
        click(toggle())
        draw(imageProps(2))
        expect(items()).toHaveLength(2)
        expect(container.textContent).not.toContain('shown')
        draw(imageProps(20))
        expect(items()).toHaveLength(8)
      })

      it('moves the focus to Clear when the button goes away while it has the focus', () => {
        draw(imageProps(20))
        click(toggle())
        act(() => {
          toggle()?.focus()
        })
        draw(imageProps(3))
        expect(toggle()).toBeNull()
        expect(items()).toHaveLength(3)
        expect(document.activeElement?.getAttribute('aria-label')).toBe('Clear images')
      })

      it('does not move the focus when the button goes away without the focus', () => {
        draw(imageProps(20))
        const outside = document.createElement('button')
        document.body.append(outside)
        outside.focus()
        draw(imageProps(3))
        expect(document.activeElement).toBe(outside)
        outside.remove()
      })
    })

    describe('of assets', () => {
      it('keeps the element of a kept item when the window moves', () => {
        draw(assetProps(ids(1, 20)))
        const before = items()
        draw(assetProps(ids(1, 21)))
        const after = items()
        expect(after).toHaveLength(8)
        before.slice(1).forEach((element, position) => {
          expect(after[position]).toBe(element)
        })
      })

      it('keeps the element of a kept item when an earlier item is removed', () => {
        draw(assetProps(ids(1, 20)))
        const before = items()
        draw(assetProps(ids(1, 20).filter((_, index) => index !== 12)))
        const after = items()
        expect(after).toHaveLength(8)
        before.slice(1).forEach((element, position) => {
          expect(after[position + 1]).toBe(element)
        })
      })

      it('shows the items 13 to 20 of 20 items, the count text, and the button', () => {
        draw(assetProps(ids(1, 20)))
        expect(items().map((item) => item.textContent)).toEqual(
          Array.from({ length: 8 }, (_, index) => `Image ${two(13 + index)}a_00${two(13 + index)}Remove`),
        )
        expect(list()?.tagName).toBe('UL')
        expect(shownText()).toBe('8 of 20 shown')
        expect(toggle()?.textContent).toBe('Show all 20')
        expect(toggle()?.getAttribute('aria-label')).toBe('Show all 20 outputs')
        expect(toggle()?.getAttribute('aria-expanded')).toBe('false')
        expect(toggle()?.getAttribute('aria-controls')).toBe(list()?.id)
      })

      it('shows 8 items with no line and no button', () => {
        draw(assetProps(ids(1, 8)))
        expect(items()).toHaveLength(8)
        expect(toggle()).toBeNull()
        expect(container.textContent).not.toContain('shown')
      })

      it('shows the items 2 to 9 of 9 items', () => {
        draw(assetProps(ids(1, 9)))
        expect(items()[0]?.textContent).toContain('Image 02')
        expect(items().at(-1)?.textContent).toContain('Image 09')
        expect(shownText()).toBe('8 of 9 shown')
        expect(toggle()?.textContent).toBe('Show all 9')
      })

      it('shows all items and goes back, and sends no input', () => {
        const onListChange = vi.fn(accept)
        draw(assetProps(ids(1, 20), { onListChange }))
        click(toggle())
        expect(items()).toHaveLength(20)
        expect(shownText()).toBe('20 of 20 shown')
        expect(toggle()?.getAttribute('aria-label')).toBe('Show the last 8 outputs')
        expect(toggle()?.getAttribute('aria-expanded')).toBe('true')
        click(toggle())
        expect(items()).toHaveLength(8)
        expect(onListChange).not.toHaveBeenCalled()
      })

      it('has the tab order of the button, each shown Remove, the select, and Add', () => {
        draw(assetProps(ids(1, 20)))
        const order = Array.from(
          container.querySelector('[role="group"]')?.querySelectorAll('button, select') ?? [],
        ).map((element) => element.getAttribute('aria-label') ?? element.textContent)
        expect(order).toEqual([
          'Show all 20 outputs',
          ...Array.from({ length: 8 }, (_, index) => `Remove Image ${two(13 + index)} · a_00${two(13 + index)}`),
          'Add to outputs',
          'Add',
        ])
      })

      it('works with no change function and while a change saves', async () => {
        draw(assetProps(ids(1, 20), { onListChange: undefined }))
        click(toggle())
        expect(items()).toHaveLength(20)
        const pending = defer()
        draw(assetProps(ids(1, 20), { onListChange: () => pending.promise }))
        click(toggle())
        click(removes()[0])
        expect(container.textContent).toContain('Saving')
        click(toggle())
        expect(items()).toHaveLength(20)
        await act(async () => {
          pending.resolve(saved)
          await Promise.resolve()
        })
      })

      it('shows all items with initialShowAll', () => {
        draw(assetProps(ids(1, 20), { initialShowAll: true }))
        expect(items()).toHaveLength(20)
        expect(toggle()?.textContent).toBe('Show the last 8')
      })

      it('keeps the state while the value changes above 8 items, and resets it at 8 or fewer', () => {
        draw(assetProps(ids(1, 20)))
        click(toggle())
        draw(assetProps(ids(1, 21)))
        expect(items()).toHaveLength(21)
        expect(shownText()).toBe('21 of 21 shown')
        draw(assetProps(ids(1, 3)))
        expect(toggle()).toBeNull()
        draw(assetProps(ids(1, 20)))
        expect(items()).toHaveLength(8)
      })

      it('moves the focus to Clear when the button goes away while it has the focus', () => {
        draw(assetProps(ids(1, 20)))
        act(() => {
          toggle()?.focus()
        })
        draw(assetProps(ids(1, 3)))
        expect(toggle()).toBeNull()
        expect(document.activeElement?.getAttribute('aria-label')).toBe('Clear outputs')
      })

      it('moves the focus to the second Remove after a remove of the first shown item of 20', async () => {
        draw(assetProps(ids(1, 20)))
        act(() => {
          removes()[0]?.focus()
        })
        click(removes()[0])
        await flush()
        draw(assetProps(ids(1, 12).concat(ids(14, 20))))
        expect(shownText()).toBe('8 of 19 shown')
        expect(document.activeElement).toBe(removes()[1])
        expect(document.activeElement?.getAttribute('aria-label')).toBe('Remove Image 14 · a_0014')
      })

      it('moves the focus to the last Remove after a remove of the last item of 20', async () => {
        draw(assetProps(ids(1, 20)))
        act(() => {
          removes()[7]?.focus()
        })
        click(removes()[7])
        await flush()
        draw(assetProps(ids(1, 19)))
        expect(shownText()).toBe('8 of 19 shown')
        expect(document.activeElement).toBe(removes()[7])
        expect(document.activeElement?.getAttribute('aria-label')).toBe('Remove Image 19 · a_0019')
      })

      it('moves the focus by the whole index after a remove in an open list', async () => {
        draw(assetProps(ids(1, 20), { initialShowAll: true }))
        act(() => {
          removes()[2]?.focus()
        })
        click(removes()[2])
        await flush()
        draw(assetProps(ids(1, 2).concat(ids(4, 20)), { initialShowAll: true }))
        expect(document.activeElement?.getAttribute('aria-label')).toBe('Remove Image 04 · a_0004')
      })

      it('shows a new item as the last one after an add, and drops the first shown item', () => {
        draw(assetProps(ids(1, 20)))
        draw(assetProps(ids(1, 21)))
        expect(items()[0]?.textContent).toContain('Image 14')
        expect(items().at(-1)?.textContent).toContain('Image 21')
      })

      it('keeps the element of a repeated ID when an earlier equal item leaves the window', () => {
        const value = ids(1, 20)
        value[12] = 'a_05'
        value[13] = 'a_05'
        draw(assetProps(value))
        const before = items()
        draw(assetProps([...value, assetId(21)]))
        const after = items()
        expect(after).toHaveLength(8)
        before.slice(1).forEach((element, position) => {
          expect(after[position]).toBe(element)
        })
      })
    })

    describe('of references', () => {
      it('shows each item of 20 items and no line', () => {
        draw({
          field: refs,
          value: Array.from({ length: 20 }, (_, index) => `e_${two(index + 1)}`),
          options: [],
          onListChange: accept,
        })
        expect(items()).toHaveLength(20)
        expect(toggle()).toBeNull()
        expect(container.textContent).not.toContain('shown')
      })
    })
  })

  describe('a live value', () => {
    const keepButton = () =>
      Array.from(container.querySelectorAll('button')).find((button) =>
        (button.ariaLabel ?? '').startsWith('Keep live value'),
      )
    const click = (element: Element | null | undefined) => {
      act(() => {
        element?.dispatchEvent(new MouseEvent('click', { bubbles: true }))
      })
    }
    const description = (element: Element | null) =>
      (element?.getAttribute('aria-describedby') ?? '')
        .split(' ')
        .filter((part) => part !== '')
        .map((part) => document.getElementById(part)?.textContent ?? '')
        .join(' ')

    it('shows the saved value, the live description, and the button of a row with a different live value', () => {
      draw({ field: count, value: 7, saved: { value: 0 }, onChange: accept, onKeepLive: accept })
      expect(text()?.value).toBe('7')
      expect(container.textContent).toContain('Saved value: 0')
      expect(description(text())).toContain('Live value')
      expect(description(text())).toContain('Saved value: 0')
      expect(keepButton()?.ariaLabel).toBe('Keep live value of count')
      expect(keepButton()?.textContent).toBe('Keep live value')
    })

    it('gives the description `Live value` to a row with an equal live value, with no saved line', () => {
      draw({ field: count, value: 7, live: true, onChange: accept })
      expect(description(text())).toBe('Live value')
      expect(container.textContent).not.toContain('Saved value')
      expect(keepButton()).toBeUndefined()
    })

    it('shows the saved text `no value` and the text of an option', () => {
      draw({ field: target, value: 'e_b', saved: { value: undefined }, options, onKeepLive: accept })
      expect(container.textContent).toContain('Saved value: no value')
      draw({ field: target, value: 'e_b', saved: { value: 'e_a' }, options, onKeepLive: accept })
      expect(container.textContent).toContain('Saved value: Color, Counter · e_a')
      draw({ field: on, value: true, saved: { value: false }, onKeepLive: accept })
      expect(container.textContent).toContain('Saved value: off')
    })

    it('shows no saved text and no keep button for a row with no `saved`', () => {
      draw({ field: count, value: 7, onChange: accept })
      expect(container.textContent).not.toContain('Saved value')
      expect(keepButton()).toBeUndefined()
      expect(text()?.hasAttribute('aria-describedby')).toBe(false)
    })

    it('calls onKeepLive once on a press, shows Saving, and goes back to idle after an accepted keep', async () => {
      const wait = defer()
      const onKeepLive = vi.fn(() => wait.promise)
      draw({ field: count, value: 7, saved: { value: 0 }, onChange: accept, onKeepLive })
      click(keepButton())
      expect(onKeepLive).toHaveBeenCalledTimes(1)
      expect(container.textContent).toContain('Saving')
      expect(keepButton()?.getAttribute('aria-busy')).toBe('true')
      expect(keepButton()?.getAttribute('aria-disabled')).toBe('true')
      click(keepButton())
      expect(onKeepLive).toHaveBeenCalledTimes(1)
      wait.resolve(saved)
      await flush()
      expect(container.textContent).not.toContain('Saving')
      expect(alert()).toBeNull()
    })

    it('shows the alert and keeps the focus on the button after a refused keep', async () => {
      draw({
        field: count,
        value: 7,
        saved: { value: 0 },
        onChange: accept,
        onKeepLive: () => Promise.resolve(rejected('The workbench does not run. Start it, and try again.')),
      })
      act(() => {
        keepButton()?.focus()
      })
      click(keepButton())
      await flush()
      expect(alert()?.textContent).toBe('The value is not saved. The workbench does not run. Start it, and try again.')
      expect(document.activeElement).toBe(keepButton())
      expect(text()?.value).toBe('7')
    })

    it('moves the focus to the control after an accepted keep', async () => {
      const wait = defer()
      draw({ field: count, value: 7, saved: { value: 0 }, onChange: accept, onKeepLive: () => wait.promise })
      act(() => {
        keepButton()?.focus()
      })
      click(keepButton())
      wait.resolve(saved)
      await flush()
      draw({ field: count, value: 7, onChange: accept })
      expect(keepButton()).toBeUndefined()
      expect(document.activeElement).toBe(text())
    })

    it('moves the focus into the row after an accepted keep of a reference list', async () => {
      const refList: FieldDefinition = { id: 'f_cards', label: 'Cards', type: 'reference-list' }
      const deck = [
        { id: 'e_a', text: 'Card · e_a' },
        { id: 'e_b', text: 'Card · e_b' },
      ]
      const wait = defer()
      draw({
        field: refList,
        value: ['e_a', 'e_b'],
        saved: { value: ['e_a'] },
        options: deck,
        onListChange: accept,
        onKeepLive: () => wait.promise,
      })
      act(() => {
        keepButton()?.focus()
      })
      click(keepButton())
      wait.resolve(saved)
      await flush()
      draw({ field: refList, value: ['e_a', 'e_b'], options: deck, onListChange: accept })
      expect(keepButton()).toBeUndefined()
      const row = container.querySelector('[role="group"]')
      expect(document.activeElement).not.toBe(document.body)
      expect(row?.contains(document.activeElement)).toBe(true)
    })

    it('keeps the focus on the button after a keep that rejects', async () => {
      draw({
        field: count,
        value: 7,
        saved: { value: 0 },
        onChange: accept,
        onKeepLive: () => Promise.reject(new Error('down')),
      })
      act(() => {
        keepButton()?.focus()
      })
      click(keepButton())
      await flush()
      draw({ field: count, value: 7, saved: { value: 0 }, onChange: accept, onKeepLive: accept })
      expect(document.activeElement).toBe(keepButton())
      expect(errors).toHaveBeenCalledTimes(1)
      errors.mockClear()
    })

    it('does not replace a draft with a new live value', () => {
      draw({ field: count, value: 7, saved: { value: 0 }, onChange: accept, onKeepLive: accept })
      type('12')
      draw({ field: count, value: 8, saved: { value: 0 }, onChange: accept, onKeepLive: accept })
      expect(text()?.value).toBe('12')
      press('Escape')
      expect(text()?.value).toBe('8')
    })

    it('shows the live value after Escape and sends no input', () => {
      const onChange = vi.fn(accept)
      draw({ field: count, value: 7, saved: { value: 0 }, onChange, onKeepLive: accept })
      type('99')
      press('Escape')
      expect(text()?.value).toBe('7')
      expect(container.textContent).toContain('Saved value: 0')
      expect(onChange).not.toHaveBeenCalled()
    })

    it('ignores Escape while a keep waits and shows the reason after a refusal', async () => {
      const wait = defer()
      draw({ field: count, value: 7, saved: { value: 0 }, onChange: accept, onKeepLive: () => wait.promise })
      click(keepButton())
      press('Escape')
      expect(container.textContent).toContain('Saving')
      wait.resolve(rejected('No.'))
      await flush()
      expect(alert()?.textContent).toBe('The value is not saved. No.')
    })

    it('keeps the live value in a refused check box during a keep', async () => {
      draw({
        field: on,
        value: false,
        saved: { value: true },
        onChange: () => Promise.resolve(rejected('No.')),
        onKeepLive: accept,
      })
      act(() => {
        box()?.click()
      })
      await flush()
      expect(box()?.checked).toBe(false)
      expect(alert()?.textContent).toBe('The value is not saved. No.')
    })
  })
})
