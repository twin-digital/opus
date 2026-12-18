import { act, createElement } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { RunKeyEvent } from './run-keys.js'
import { takesText, undoKeyOf, useUndoKeys, type UndoKey } from './undo-keys.js'

const key = (init: Partial<RunKeyEvent> & Pick<RunKeyEvent, 'key'>): RunKeyEvent => ({
  ctrlKey: false,
  shiftKey: false,
  altKey: false,
  metaKey: false,
  isComposing: false,
  ...init,
})

describe('undoKeyOf', () => {
  it.each([
    ['Ctrl+Z', key({ key: 'z', ctrlKey: true }), 'undo'],
    ['Ctrl+Shift+Z', key({ key: 'Z', ctrlKey: true, shiftKey: true }), 'redo'],
    ['Ctrl+Shift+z', key({ key: 'z', ctrlKey: true, shiftKey: true }), 'redo'],
    ['Ctrl+Y', key({ key: 'y', ctrlKey: true }), 'redo'],
    ['Ctrl+Y in capitals', key({ key: 'Y', ctrlKey: true }), 'redo'],
  ] as const)('gives the key of %s', (_name, event, expected) => {
    expect(undoKeyOf(event)).toBe(expected)
  })

  it.each([
    ['Z with no Ctrl', key({ key: 'z' })],
    ['Shift+Z with no Ctrl', key({ key: 'Z', shiftKey: true })],
    ['Y with no Ctrl', key({ key: 'y' })],
    ['Ctrl+Shift+Y', key({ key: 'Y', ctrlKey: true, shiftKey: true })],
    ['Ctrl+X', key({ key: 'x', ctrlKey: true })],
    ['Ctrl+Alt+Z', key({ key: 'z', ctrlKey: true, altKey: true })],
    ['Ctrl+Alt+Shift+Z', key({ key: 'Z', ctrlKey: true, altKey: true, shiftKey: true })],
    ['Ctrl+Meta+Z', key({ key: 'z', ctrlKey: true, metaKey: true })],
    ['Meta+Z', key({ key: 'z', metaKey: true })],
    ['Ctrl+Alt+Y', key({ key: 'y', ctrlKey: true, altKey: true })],
    ['Ctrl+Meta+Y', key({ key: 'y', ctrlKey: true, metaKey: true })],
    ['Ctrl+Z in a composition', key({ key: 'z', ctrlKey: true, isComposing: true })],
    ['Ctrl+Y in a composition', key({ key: 'y', ctrlKey: true, isComposing: true })],
    ['Control', key({ key: 'Control', ctrlKey: true })],
  ])('gives undefined for %s', (_name, event) => {
    expect(undoKeyOf(event)).toBeUndefined()
  })
})

describe('useUndoKeys', () => {
  let container: HTMLDivElement
  let root: Root
  const onKey = vi.fn<(key: UndoKey) => void>()

  const Probe = ({ act: handler }: { act: (key: UndoKey) => void }) => {
    useUndoKeys(handler)
    return createElement(
      'div',
      null,
      createElement('input', { id: 'box' }),
      createElement('textarea', { id: 'area' }),
      createElement('select', { id: 'pick' }, createElement('option', null, 'a')),
      createElement('div', { id: 'edit', contentEditable: 'true' }),
      createElement('button', { id: 'plain', type: 'button' }, 'x'),
      createElement('div', { role: 'dialog' }, createElement('button', { id: 'in-dialog', type: 'button' }, 'y')),
    )
  }
  const draw = (handler = onKey) => {
    act(() => {
      root.render(createElement(Probe, { act: handler }))
    })
  }
  const press = (init: KeyboardEventInit, target: EventTarget = document.body) => {
    const event = new KeyboardEvent('keydown', { bubbles: true, cancelable: true, composed: true, ...init })
    act(() => {
      target.dispatchEvent(event)
    })
    return event
  }
  const element = (id: string) => container.querySelector(`#${id}`) as HTMLElement
  // jsdom has no `isContentEditable`.
  const editable = () => {
    Object.defineProperty(element('edit'), 'isContentEditable', { value: true })
  }

  beforeEach(() => {
    ;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true
    onKey.mockClear()
    container = document.createElement('div')
    document.body.append(container)
    root = createRoot(container)
  })

  afterEach(() => {
    act(() => {
      root.unmount()
    })
    container.remove()
  })

  it.each([
    ['Ctrl+Z', { key: 'z', ctrlKey: true }, 'undo'],
    ['Ctrl+Shift+Z', { key: 'Z', ctrlKey: true, shiftKey: true }, 'redo'],
    ['Ctrl+Y', { key: 'y', ctrlKey: true }, 'redo'],
  ] as const)('calls the handler once for %s on the body and prevents the default action', (_name, init, expected) => {
    draw()
    const event = press(init)
    expect(event.defaultPrevented).toBe(true)
    expect(onKey).toHaveBeenCalledExactlyOnceWith(expected)
  })

  it('calls the handler for a key on a button', () => {
    draw()
    expect(press({ key: 'z', ctrlKey: true }, element('plain')).defaultPrevented).toBe(true)
    expect(onKey).toHaveBeenCalledExactlyOnceWith('undo')
  })

  it('does nothing and does not prevent a key that is no undo key or has a modifier', () => {
    draw()
    expect(press({ key: 'z' }).defaultPrevented).toBe(false)
    expect(press({ key: 'z', ctrlKey: true, altKey: true }).defaultPrevented).toBe(false)
    expect(press({ key: 'z', ctrlKey: true, metaKey: true }).defaultPrevented).toBe(false)
    expect(press({ key: 'z', ctrlKey: true, isComposing: true }).defaultPrevented).toBe(false)
    expect(onKey).not.toHaveBeenCalled()
  })

  it.each(['box', 'area', 'pick', 'edit', 'in-dialog'])('leaves a key in %s with its default action', (id) => {
    draw()
    editable()
    for (const init of [
      { key: 'z', ctrlKey: true },
      { key: 'Z', ctrlKey: true, shiftKey: true },
      { key: 'y', ctrlKey: true },
    ]) {
      expect(press(init, element(id)).defaultPrevented).toBe(false)
    }
    expect(onKey).not.toHaveBeenCalled()
  })

  it('prevents a repeated key and calls no handler', () => {
    draw()
    expect(press({ key: 'z', ctrlKey: true, repeat: true }).defaultPrevented).toBe(true)
    expect(onKey).not.toHaveBeenCalled()
  })

  it('reads the latest handler with no new listener', () => {
    const add = vi.spyOn(window, 'addEventListener')
    draw()
    const later = vi.fn<(key: UndoKey) => void>()
    draw(later)
    press({ key: 'z', ctrlKey: true })
    expect(onKey).not.toHaveBeenCalled()
    expect(later).toHaveBeenCalledExactlyOnceWith('undo')
    expect(add.mock.calls.filter(([type]) => type === 'keydown')).toHaveLength(1)
    add.mockRestore()
  })

  it('acts before a child that stops the event', () => {
    draw()
    const plain = element('plain')
    plain.addEventListener('keydown', (event) => {
      event.stopPropagation()
    })
    press({ key: 'z', ctrlKey: true }, plain)
    expect(onKey).toHaveBeenCalledExactlyOnceWith('undo')
  })

  it('removes the listener at unmount', () => {
    draw()
    act(() => {
      root.unmount()
    })
    root = createRoot(container)
    expect(press({ key: 'z', ctrlKey: true }).defaultPrevented).toBe(false)
    expect(onKey).not.toHaveBeenCalled()
  })
})

describe('takesText', () => {
  it('is false for no target and for a plain element', () => {
    expect(takesText(null)).toBe(false)
    const button = document.createElement('button')
    Object.defineProperty(button, 'isContentEditable', { value: false })
    expect(takesText(button)).toBe(false)
  })

  it.each(['input', 'textarea', 'select'])('is true for %s', (tag) => {
    expect(takesText(document.createElement(tag))).toBe(true)
  })
})
