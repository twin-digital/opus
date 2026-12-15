import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, it, vi, type MockInstance } from 'vitest'
import { AssetNameForm, type AssetNameFormProps } from './AssetNameForm.js'
import type { ChangeOutcome } from './FieldRow.js'

const saved: ChangeOutcome = { saved: true }
const refused = (reason: string): ChangeOutcome => ({ saved: false, reason })

describe('AssetNameForm', () => {
  let container: HTMLDivElement
  let root: Root
  let errors: MockInstance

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
    errors.mockRestore()
  })

  const draw = (props: Partial<AssetNameFormProps> = {}) => {
    const onSave = vi.fn<AssetNameFormProps['onSave']>(() => Promise.resolve(saved))
    const onClose = vi.fn()
    act(() => {
      root.render(<AssetNameForm text='hero' onSave={onSave} onClose={onClose} {...props} />)
    })
    return { onSave, onClose }
  }
  const field = () => container.querySelector<HTMLInputElement>('input')
  const alert = () => container.querySelector('[role="alert"]')
  const type = (text: string) => {
    act(() => {
      const input = field()
      if (input) {
        Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')?.set?.call(input, text)
        input.dispatchEvent(new Event('input', { bubbles: true }))
      }
    })
  }
  const press = (key: string) => {
    act(() => {
      field()?.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true }))
    })
  }
  const flush = async () => {
    await act(async () => {
      await Promise.resolve()
    })
  }

  it('has one text input with the label Asset name, the first text selected, and the focus', () => {
    draw({ text: 'hero' })
    expect(container.querySelectorAll('input')).toHaveLength(1)
    const input = field()
    expect(container.querySelector('label')?.textContent).toBe('Asset name')
    expect(input?.labels?.[0]?.textContent).toBe('Asset name')
    expect(input?.value).toBe('hero')
    expect(document.activeElement).toBe(input)
    expect([input?.selectionStart, input?.selectionEnd]).toEqual([0, 4])
  })

  it('saves the trimmed text on Enter, and closes after the save', async () => {
    const { onSave, onClose } = draw()
    type('  Hero  ')
    press('Enter')
    expect(onSave).toHaveBeenCalledExactlyOnceWith('Hero')
    expect(onClose).not.toHaveBeenCalled()
    await flush()
    expect(onClose).toHaveBeenCalledOnce()
  })

  it('saves the trimmed text on a blur', async () => {
    const { onSave, onClose } = draw()
    type(' Hero ')
    act(() => {
      field()?.blur()
    })
    expect(onSave).toHaveBeenCalledExactlyOnceWith('Hero')
    await flush()
    expect(onClose).toHaveBeenCalledOnce()
  })

  it('closes with no save for an unchanged text, also with spaces at the ends', () => {
    const { onSave, onClose } = draw({ text: 'hero' })
    type(' hero ')
    press('Enter')
    expect(onSave).not.toHaveBeenCalled()
    expect(onClose).toHaveBeenCalledOnce()
  })

  it('saves an empty text as the empty name', async () => {
    const { onSave, onClose } = draw()
    type('   ')
    press('Enter')
    expect(onSave).toHaveBeenCalledExactlyOnceWith('')
    await flush()
    expect(onClose).toHaveBeenCalledOnce()
  })

  it('closes on Escape with no save, also after a blur that follows', () => {
    const { onSave, onClose } = draw()
    type('Hero')
    press('Escape')
    act(() => {
      field()?.blur()
    })
    expect(onSave).not.toHaveBeenCalled()
    expect(onClose).toHaveBeenCalledOnce()
  })

  it('sends one input for Enter followed by a blur', () => {
    const { onSave } = draw()
    type('Hero')
    press('Enter')
    act(() => {
      field()?.blur()
    })
    expect(onSave).toHaveBeenCalledOnce()
  })

  it('shows a spinner and a read-only input while the save waits', async () => {
    let finish: (outcome: ChangeOutcome) => void = () => undefined
    const { onClose } = draw({
      onSave: () =>
        new Promise<ChangeOutcome>((resolve) => {
          finish = resolve
        }),
    })
    expect(container.querySelector('[data-spinner]')).toBeNull()
    type('Hero')
    press('Enter')
    expect(container.querySelector('[data-spinner]')).not.toBeNull()
    expect(field()?.readOnly).toBe(true)
    press('Escape')
    expect(onClose).not.toHaveBeenCalled()
    finish(saved)
    await flush()
    expect(onClose).toHaveBeenCalledOnce()
  })

  it('stays open after a refusal with the typed text, the alert, and the reason', async () => {
    const { onClose } = draw({ onSave: () => Promise.resolve(refused('The name is too long.')) })
    type('Hero')
    press('Enter')
    await flush()
    expect(onClose).not.toHaveBeenCalled()
    expect(field()?.value).toBe('Hero')
    expect(field()?.readOnly).toBe(false)
    expect(container.querySelector('[data-spinner]')).toBeNull()
    expect(alert()?.textContent).toBe('The name is not saved. The name is too long.')
  })

  it('clears the alert with the next edit', async () => {
    draw({ onSave: () => Promise.resolve(refused('No.')) })
    type('Hero')
    press('Enter')
    await flush()
    expect(alert()).not.toBeNull()
    type('Heroe')
    expect(alert()).toBeNull()
  })

  it('shows a refusal when the save throws', async () => {
    const { onClose } = draw({ onSave: () => Promise.reject(new Error('boom')) })
    type('Hero')
    press('Enter')
    await flush()
    expect(onClose).not.toHaveBeenCalled()
    expect(alert()?.textContent).toContain('The name is not saved.')
  })

  it('shows the first states of the style guide', () => {
    draw({ initial: { text: 'Hero', phase: 'sending' } })
    expect(field()?.value).toBe('Hero')
    expect(field()?.readOnly).toBe(true)
    expect(container.querySelector('[data-spinner]')).not.toBeNull()
    act(() => {
      root.render(
        <AssetNameForm
          key='refused'
          text='hero'
          onSave={() => Promise.resolve(saved)}
          onClose={() => undefined}
          initial={{ text: 'Hero', phase: 'refused', reason: 'No.' }}
        />,
      )
    })
    expect(alert()?.textContent).toBe('The name is not saved. No.')
  })
})
