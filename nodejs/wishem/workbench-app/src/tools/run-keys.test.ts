import { act, createElement } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { RunControl, RunState } from '../components/run-bar-types.js'
import { runKeyOf, useRunKeys, type RunKeyEvent } from './run-keys.js'

const key = (init: Partial<RunKeyEvent> & Pick<RunKeyEvent, 'key'>): RunKeyEvent => ({
  ctrlKey: false,
  shiftKey: false,
  altKey: false,
  metaKey: false,
  isComposing: false,
  ...init,
})

const STATUSES: RunState['status'][] = ['Starting', 'Running', 'Paused', 'Stopped', 'Failed']
const SECOND: Record<RunState['status'], RunControl> = {
  Starting: 'pause',
  Running: 'pause',
  Paused: 'resume',
  Stopped: 'run',
  Failed: 'run',
}

describe('runKeyOf', () => {
  it.each(STATUSES)('gives the control of Ctrl+P in the status %s', (status) => {
    expect(runKeyOf(key({ key: 'p', ctrlKey: true }), status)).toBe(SECOND[status])
    expect(runKeyOf(key({ key: 'P', ctrlKey: true }), status)).toBe(SECOND[status])
  })

  it.each(STATUSES)('gives stop for Ctrl+Shift+P, step for F10, and back for Ctrl+F10 in the status %s', (status) => {
    expect(runKeyOf(key({ key: 'P', ctrlKey: true, shiftKey: true }), status)).toBe('stop')
    expect(runKeyOf(key({ key: 'p', ctrlKey: true, shiftKey: true }), status)).toBe('stop')
    expect(runKeyOf(key({ key: 'F10' }), status)).toBe('step')
    expect(runKeyOf(key({ key: 'F10', ctrlKey: true }), status)).toBe('back')
  })

  it.each([
    ['P with no Ctrl', key({ key: 'p' })],
    ['Shift+P with no Ctrl', key({ key: 'P', shiftKey: true })],
    ['Ctrl+O', key({ key: 'o', ctrlKey: true })],
    ['Ctrl+F9', key({ key: 'F9', ctrlKey: true })],
    ['Shift+F10', key({ key: 'F10', shiftKey: true })],
    ['Ctrl+Shift+F10', key({ key: 'F10', ctrlKey: true, shiftKey: true })],
    ['Ctrl+Alt+P', key({ key: 'p', ctrlKey: true, altKey: true })],
    ['Ctrl+Meta+P', key({ key: 'p', ctrlKey: true, metaKey: true })],
    ['Alt+F10', key({ key: 'F10', altKey: true })],
    ['Meta+F10', key({ key: 'F10', metaKey: true })],
    ['Ctrl+P in a composition', key({ key: 'p', ctrlKey: true, isComposing: true })],
    ['F10 in a composition', key({ key: 'F10', isComposing: true })],
    ['Control', key({ key: 'Control', ctrlKey: true })],
  ])('gives undefined for %s', (_name, event) => {
    for (const status of STATUSES) {
      expect(runKeyOf(event, status)).toBeUndefined()
    }
  })
})

describe('useRunKeys', () => {
  let container: HTMLDivElement
  let root: Root
  const onControl = vi.fn<(control: RunControl) => void>()

  const Probe = ({ status, act: handler }: { status: RunState['status']; act: (control: RunControl) => void }) => {
    useRunKeys(status, handler)
    return createElement(
      'div',
      null,
      createElement('input', { id: 'box' }),
      createElement('textarea', { id: 'area' }),
      createElement('select', { id: 'pick' }, createElement('option', null, 'a')),
      createElement('div', { id: 'edit', contentEditable: 'true' }),
      createElement('button', { id: 'plain', type: 'button' }, 'x'),
    )
  }
  const draw = (status: RunState['status'] = 'Running', handler = onControl) => {
    act(() => {
      root.render(createElement(Probe, { status, act: handler }))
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
    onControl.mockClear()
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

  it('presses the control of a key and prevents its default action', () => {
    draw('Paused')
    const event = press({ key: 'p', ctrlKey: true }, element('plain'))
    expect(event.defaultPrevented).toBe(true)
    expect(onControl).toHaveBeenCalledExactlyOnceWith('resume')
    press({ key: 'F10' })
    expect(onControl).toHaveBeenLastCalledWith('step')
  })

  it('reads the latest status and handler with no new listener', () => {
    const add = vi.spyOn(window, 'addEventListener')
    draw('Running')
    const later = vi.fn<(control: RunControl) => void>()
    draw('Paused', later)
    press({ key: 'p', ctrlKey: true })
    expect(onControl).not.toHaveBeenCalled()
    expect(later).toHaveBeenCalledExactlyOnceWith('resume')
    expect(add.mock.calls.filter(([type]) => type === 'keydown')).toHaveLength(1)
    add.mockRestore()
  })

  it('does nothing and does not prevent a key that is no run key', () => {
    draw()
    const event = press({ key: 'p' })
    expect(event.defaultPrevented).toBe(false)
    expect(press({ key: 'p', ctrlKey: true, altKey: true }).defaultPrevented).toBe(false)
    expect(onControl).not.toHaveBeenCalled()
  })

  it.each(['box', 'area', 'pick', 'edit'])('presses Ctrl+P in the text box %s', (id) => {
    draw('Running')
    editable()
    const event = press({ key: 'p', ctrlKey: true }, element(id))
    expect(event.defaultPrevented).toBe(true)
    expect(onControl).toHaveBeenCalledExactlyOnceWith('pause')
  })

  it.each(['box', 'area', 'pick', 'edit'])(
    'leaves F10 and Ctrl+F10 in the text box %s with the default action',
    (id) => {
      draw('Paused')
      editable()
      expect(press({ key: 'F10' }, element(id)).defaultPrevented).toBe(false)
      expect(press({ key: 'F10', ctrlKey: true }, element(id)).defaultPrevented).toBe(false)
      expect(onControl).not.toHaveBeenCalled()
    },
  )

  it.each(['box', 'area', 'pick', 'edit'])('prevents Ctrl+Shift+P in the text box %s and presses no control', (id) => {
    draw('Running')
    editable()
    const event = press({ key: 'P', ctrlKey: true, shiftKey: true }, element(id))
    expect(event.defaultPrevented).toBe(true)
    expect(onControl).not.toHaveBeenCalled()
  })

  it('presses Ctrl+Shift+P outside a text box', () => {
    draw('Running')
    expect(press({ key: 'P', ctrlKey: true, shiftKey: true }).defaultPrevented).toBe(true)
    expect(onControl).toHaveBeenCalledExactlyOnceWith('stop')
  })

  it('prevents a key and calls the handler also for a control that the handler refuses', () => {
    const refusing = vi.fn<(control: RunControl) => void>()
    draw('Running', refusing)
    expect(press({ key: 'F10' }).defaultPrevented).toBe(true)
    expect(refusing).toHaveBeenCalledExactlyOnceWith('step')
  })

  it('prevents a repeated key and presses no control', () => {
    draw('Running')
    expect(press({ key: 'p', ctrlKey: true, repeat: true }).defaultPrevented).toBe(true)
    expect(onControl).not.toHaveBeenCalled()
  })

  it('acts before a child that stops the event, and does not stop the event', () => {
    draw('Running')
    const stop = (event: Event) => {
      event.stopPropagation()
    }
    const bubble = vi.fn<(event: Event) => void>()
    const plain = element('plain')
    plain.addEventListener('keydown', stop)
    window.addEventListener('keydown', bubble)
    const event = press({ key: 'p', ctrlKey: true }, plain)
    window.removeEventListener('keydown', bubble)
    expect(onControl).toHaveBeenCalledExactlyOnceWith('pause')
    expect(event.defaultPrevented).toBe(true)
    const capture = vi.fn<(event: Event) => void>()
    plain.addEventListener('keydown', capture)
    press({ key: 'F10' }, plain)
    expect(capture).toHaveBeenCalledTimes(1)
    expect(capture.mock.calls[0]?.[0].defaultPrevented).toBe(true)
  })

  it('removes the listener at unmount', () => {
    draw('Running')
    act(() => {
      root.unmount()
    })
    root = createRoot(container)
    const event = press({ key: 'p', ctrlKey: true })
    expect(event.defaultPrevented).toBe(false)
    expect(onControl).not.toHaveBeenCalled()
  })
})
