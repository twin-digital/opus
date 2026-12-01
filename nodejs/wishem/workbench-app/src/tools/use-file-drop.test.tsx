// The waits: none. Each test dispatches events of its own and ends in less than 50 ms.
import { act } from 'react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { useRender } from '../test/render.js'
import { useFileDrop } from './use-file-drop.js'

interface Transfer {
  types: string[]
  files: File[]
  dropEffect: string
}

const file = (name: string) => new File(['x'], name, { type: 'image/png' })

/**
 * A drag event of the test: a plain event with a `dataTransfer` and a `relatedTarget`.
 */
const dragEvent = (
  type: string,
  options: { files?: File[]; types?: string[]; relatedTarget?: EventTarget | null } = {},
) => {
  const event = new Event(type, { bubbles: true, cancelable: true })
  const transfer: Transfer = {
    types: options.types ?? (options.files ? ['Files'] : ['text/plain']),
    files: options.files ?? [],
    dropEffect: 'none',
  }
  Object.defineProperty(event, 'dataTransfer', { value: transfer })
  Object.defineProperty(event, 'relatedTarget', { value: options.relatedTarget ?? null })
  return { event, transfer }
}

const Harness = ({ onFiles, enabled = true }: { onFiles?: (files: File[]) => void; enabled?: boolean }) => {
  const dragging = useFileDrop(onFiles, enabled)
  return (
    <div>
      <span data-testid='state'>{dragging ? 'over' : 'idle'}</span>
      <span data-testid='child'>child</span>
    </div>
  )
}

describe('useFileDrop', () => {
  const view = useRender()
  const state = () => view.container.querySelector('[data-testid="state"]')?.textContent
  const child = () => view.container.querySelector('[data-testid="child"]') as Element
  const fire = (target: EventTarget, event: Event) => {
    act(() => {
      target.dispatchEvent(event)
    })
    return event
  }

  afterEach(() => {
    view.draw(null)
  })

  it('shows the overlay and prevents the default for a drag with files', () => {
    view.draw(<Harness onFiles={() => undefined} />)
    for (const type of ['dragenter', 'dragover']) {
      const { event, transfer } = dragEvent(type, { files: [file('a.png')] })
      fire(child(), event)
      expect(event.defaultPrevented).toBe(true)
      if (type === 'dragover') {
        expect(transfer.dropEffect).toBe('copy')
      }
    }
    expect(state()).toBe('over')
  })

  it('does not act on a drag with no files', () => {
    view.draw(<Harness onFiles={() => undefined} />)
    for (const type of ['dragenter', 'dragover', 'drop']) {
      const { event } = dragEvent(type, { types: ['text/plain', 'text/uri-list'] })
      fire(child(), event)
      expect(event.defaultPrevented).toBe(false)
    }
    expect(state()).toBe('idle')
  })

  it('does not act on an event that another listener already prevented', () => {
    const onFiles = vi.fn()
    view.draw(<Harness onFiles={onFiles} />)
    const stop = (event: Event) => {
      event.preventDefault()
    }
    child().addEventListener('dragenter', stop)
    child().addEventListener('dragover', stop)
    child().addEventListener('drop', stop)
    for (const type of ['dragenter', 'dragover', 'drop']) {
      const { event, transfer } = dragEvent(type, { files: [file('a.png')] })
      fire(child(), event)
      expect(transfer.dropEffect).toBe('none')
    }
    expect(state()).toBe('idle')
    expect(onFiles).not.toHaveBeenCalled()
  })

  it.each([
    [
      'preventDefault',
      (event: Event) => {
        event.preventDefault()
      },
    ],
    [
      'stopPropagation',
      (event: Event) => {
        event.stopPropagation()
      },
    ],
  ])('hides the overlay at a drop that a view handles with %s, and gives no files', (_name, handle) => {
    const onFiles = vi.fn()
    view.draw(<Harness onFiles={onFiles} />)
    fire(child(), dragEvent('dragenter', { files: [file('a.png')] }).event)
    expect(state()).toBe('over')
    child().addEventListener('drop', handle)
    fire(child(), dragEvent('drop', { files: [file('a.png')] }).event)
    expect(state()).toBe('idle')
    expect(onFiles).not.toHaveBeenCalled()
  })

  it('prevents the default of each event with no input port, and shows the overlay', () => {
    view.draw(<Harness />)
    const events = ['dragenter', 'dragover', 'drop'].map((type) => {
      const { event } = dragEvent(type, { files: [file('a.png')] })
      fire(child(), event)
      return event.defaultPrevented
    })
    expect(events).toEqual([true, true, true])
  })

  it('gives a copy of the files at a drop, and hides the overlay', () => {
    const onFiles = vi.fn()
    view.draw(<Harness onFiles={onFiles} />)
    const files = [file('a.png'), file('b.png')]
    fire(child(), dragEvent('dragenter', { files }).event)
    expect(state()).toBe('over')
    const { event, transfer } = dragEvent('drop', { files })
    fire(child(), event)
    expect(state()).toBe('idle')
    expect(onFiles).toHaveBeenCalledTimes(1)
    const given = onFiles.mock.calls[0]?.[0] as File[]
    expect(given.map((f) => f.name)).toEqual(['a.png', 'b.png'])
    transfer.files.length = 0
    expect(given).toHaveLength(2)
  })

  it('keeps the overlay when the drag moves between child elements, and hides it at the leave of the window', () => {
    view.draw(<Harness onFiles={() => undefined} />)
    const files = [file('a.png')]
    fire(child(), dragEvent('dragenter', { files }).event)
    fire(child(), dragEvent('dragleave', { files, relatedTarget: document.body }).event)
    expect(state()).toBe('over')
    fire(child(), dragEvent('dragleave', { files, relatedTarget: null }).event)
    expect(state()).toBe('idle')
  })

  it('hides the overlay at dragend and at blur', () => {
    view.draw(<Harness onFiles={() => undefined} />)
    fire(child(), dragEvent('dragenter', { files: [file('a.png')] }).event)
    fire(window, new Event('dragend'))
    expect(state()).toBe('idle')
    fire(child(), dragEvent('dragenter', { files: [file('a.png')] }).event)
    fire(window, new Event('blur'))
    expect(state()).toBe('idle')
  })

  describe('a drag that a dragstart of the page began', () => {
    const begin = () => {
      view.draw(<Harness onFiles={onFiles} />)
      fire(child(), new Event('dragstart', { bubbles: true, cancelable: true }))
    }
    const onFiles = vi.fn()
    afterEach(() => {
      onFiles.mockClear()
    })

    it('has no overlay, no prevented event, and no call', () => {
      begin()
      for (const type of ['dragenter', 'dragover', 'drop']) {
        const { event } = dragEvent(type, { files: [file('a.png')] })
        fire(child(), event)
        expect(event.defaultPrevented).toBe(false)
      }
      expect(state()).toBe('idle')
      expect(onFiles).not.toHaveBeenCalled()
    })

    it.each([
      ['dragend', () => new Event('dragend', { bubbles: true })],
      ['drop', () => dragEvent('drop', { files: [file('a.png')] }).event],
      ['pointermove', () => new Event('pointermove', { bubbles: true })],
    ])('acts for a drag of files from outside after %s', (_name, end) => {
      begin()
      fire(child(), end())
      const { event } = dragEvent('dragenter', { files: [file('b.png')] })
      fire(child(), event)
      expect(event.defaultPrevented).toBe(true)
      expect(state()).toBe('over')
    })
  })

  it('does nothing while it is not enabled', () => {
    const onFiles = vi.fn()
    view.draw(<Harness onFiles={onFiles} enabled={false} />)
    const { event } = dragEvent('dragenter', { files: [file('a.png')] })
    fire(child(), event)
    expect(event.defaultPrevented).toBe(false)
    expect(state()).toBe('idle')
  })

  it('leaves no listener after the unmount', () => {
    const add = vi.spyOn(window, 'addEventListener')
    const remove = vi.spyOn(window, 'removeEventListener')
    view.draw(<Harness onFiles={() => undefined} />)
    const added = add.mock.calls.filter(([type]) => /^drag|^drop|^pointermove|^blur/.test(type))
    view.draw(null)
    const removed = remove.mock.calls.filter(([type]) => /^drag|^drop|^pointermove|^blur/.test(type))
    expect(added.length).toBeGreaterThanOrEqual(7)
    for (const [type, listener] of added) {
      expect(removed.some(([t, l]) => t === type && l === listener)).toBe(true)
    }
    const { event } = dragEvent('dragenter', { files: [file('a.png')] })
    window.dispatchEvent(event)
    expect(event.defaultPrevented).toBe(false)
    add.mockRestore()
    remove.mockRestore()
  })
})
