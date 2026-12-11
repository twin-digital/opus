import { act } from 'react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { useRender } from '../test/render.js'
import { Splitter, type SplitterProps } from './Splitter.js'

describe('Splitter', () => {
  const view = useRender()
  const capture = { set: vi.fn(), release: vi.fn() }
  beforeEach(() => {
    Object.assign(HTMLElement.prototype, {
      setPointerCapture: capture.set,
      hasPointerCapture: () => true,
      releasePointerCapture: capture.release,
    })
  })

  const props = (over: Partial<SplitterProps> = {}): SplitterProps => ({
    label: 'Panel width',
    orientation: 'vertical',
    value: 400,
    min: 320,
    max: 900,
    onChange: vi.fn(),
    onReset: vi.fn(),
    ...over,
  })
  const handle = () => view.container.querySelector<HTMLElement>('[role="separator"]')!
  const press = (key: string, shiftKey = false) => {
    act(() => {
      handle().dispatchEvent(new KeyboardEvent('keydown', { key, shiftKey, bubbles: true, cancelable: true }))
    })
  }
  const pointer = (type: string, x: number, y: number) => {
    act(() => {
      const event = new MouseEvent(type, { clientX: x, clientY: y, bubbles: true, cancelable: true })
      Object.assign(event, { pointerId: 1 })
      handle().dispatchEvent(event)
    })
  }

  it('draws a focusable separator with the ARIA values', () => {
    view.draw(<Splitter {...props()} />)
    const el = handle()
    expect(el.getAttribute('aria-label')).toBe('Panel width')
    expect(el.getAttribute('aria-orientation')).toBe('vertical')
    expect(el.getAttribute('aria-valuenow')).toBe('400')
    expect(el.getAttribute('aria-valuemin')).toBe('320')
    expect(el.getAttribute('aria-valuemax')).toBe('900')
    expect(el.getAttribute('aria-valuetext')).toBe('400 pixels')
    expect(el.tabIndex).toBe(0)
  })

  it('reports the orientation of a horizontal splitter', () => {
    view.draw(<Splitter {...props({ orientation: 'horizontal' })} />)
    expect(handle().getAttribute('aria-orientation')).toBe('horizontal')
  })

  it('draws the classes of each orientation', () => {
    view.draw(<Splitter {...props()} />)
    expect(handle().className).toContain('cursor-col-resize')
    expect(handle().className).toContain('w-2')
    view.draw(<Splitter {...props({ orientation: 'horizontal' })} />)
    expect(handle().className).toContain('cursor-row-resize')
    expect(handle().className).toContain('h-2')
  })

  it('moves a vertical splitter with ArrowRight, Shift+ArrowLeft, and End', () => {
    const onChange = vi.fn()
    view.draw(<Splitter {...props({ onChange })} />)
    press('ArrowRight')
    press('ArrowLeft', true)
    press('End')
    press('Home')
    expect(onChange.mock.calls).toEqual([[416], [336], [900], [320]])
  })

  it('moves a horizontal splitter with ArrowDown and ArrowUp', () => {
    const onChange = vi.fn()
    view.draw(<Splitter {...props({ orientation: 'horizontal', onChange })} />)
    press('ArrowDown')
    press('ArrowUp', true)
    expect(onChange.mock.calls).toEqual([[416], [336]])
  })

  it('does nothing for the arrows of the other axis', () => {
    const onChange = vi.fn()
    view.draw(<Splitter {...props({ onChange })} />)
    press('ArrowUp')
    press('ArrowDown')
    view.draw(<Splitter {...props({ orientation: 'horizontal', onChange })} />)
    press('ArrowLeft')
    press('ArrowRight')
    expect(onChange).not.toHaveBeenCalled()
  })

  it('reverses the keys with direction -1', () => {
    const onChange = vi.fn()
    view.draw(<Splitter {...props({ direction: -1, onChange })} />)
    press('ArrowLeft')
    press('ArrowRight', true)
    expect(onChange.mock.calls).toEqual([[416], [336]])
    view.draw(<Splitter {...props({ direction: -1, orientation: 'horizontal', onChange })} />)
    press('ArrowUp')
    press('ArrowDown')
    expect(onChange.mock.calls.slice(2)).toEqual([[416], [384]])
  })

  it('keeps each value in the range', () => {
    const onChange = vi.fn()
    view.draw(<Splitter {...props({ value: 890, onChange })} />)
    press('ArrowRight', true)
    view.draw(<Splitter {...props({ value: 330, onChange })} />)
    press('ArrowLeft', true)
    expect(onChange.mock.calls).toEqual([[900], [320]])
  })

  it('calls onReset for Enter and a double click', () => {
    const onReset = vi.fn()
    const onChange = vi.fn()
    view.draw(<Splitter {...props({ onReset, onChange })} />)
    press('Enter')
    act(() => {
      handle().dispatchEvent(new MouseEvent('dblclick', { bubbles: true }))
    })
    expect(onReset).toHaveBeenCalledTimes(2)
    expect(onChange).not.toHaveBeenCalled()
  })

  it('drags by the distance from the start value, and stops after the pointer is up', () => {
    const onChange = vi.fn()
    view.draw(<Splitter {...props({ onChange })} />)
    pointer('pointerdown', 500, 10)
    pointer('pointermove', 530, 10)
    pointer('pointermove', 480, 99)
    pointer('pointerup', 480, 99)
    pointer('pointermove', 700, 10)
    expect(onChange.mock.calls).toEqual([[430], [380]])
    expect(capture.set).toHaveBeenCalledWith(1)
    expect(capture.release).toHaveBeenCalledWith(1)
  })

  it('drags a horizontal splitter along y, and reverses it with direction -1', () => {
    const onChange = vi.fn()
    view.draw(<Splitter {...props({ orientation: 'horizontal', direction: -1, onChange })} />)
    pointer('pointerdown', 10, 500)
    pointer('pointermove', 99, 470)
    expect(onChange.mock.calls).toEqual([[430]])
  })

  it('gives values in the range for a drag past the range', () => {
    const onChange = vi.fn()
    view.draw(<Splitter {...props({ onChange })} />)
    pointer('pointerdown', 500, 0)
    pointer('pointermove', 300, 0)
    pointer('pointermove', 5000, 0)
    expect(onChange.mock.calls).toEqual([[320], [900]])
  })
})
