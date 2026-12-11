import { act, type ComponentProps } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { ListFilter } from './ListFilter.js'

type Props = ComponentProps<typeof ListFilter>

describe('ListFilter', () => {
  let container: HTMLDivElement
  let root: Root

  beforeEach(() => {
    ;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true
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

  const draw = (props: Partial<Props> = {}) => {
    const onChange = vi.fn<(value: string) => void>()
    act(() => {
      root.render(<ListFilter label='Filter entities' value='' onChange={onChange} status='' {...props} />)
    })
    return onChange
  }
  const input = () => container.querySelector('input') as HTMLInputElement
  const clear = () => Array.from(container.querySelectorAll('button')).find((b) => b.textContent === 'Clear filter')
  const press = (key: string) => {
    const event = new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true })
    const stop = vi.spyOn(event, 'stopPropagation')
    act(() => {
      input().dispatchEvent(event)
    })
    return { event, stop }
  }

  it('has a search box with the label as its name and its placeholder', () => {
    draw()
    expect(input().type).toBe('search')
    expect(input().getAttribute('aria-label')).toBe('Filter entities')
    expect(input().placeholder).toBe('Filter entities')
  })

  it('shows the value and calls onChange with the new text', () => {
    const onChange = draw({ value: 'co' })
    expect(input().value).toBe('co')
    const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')?.set
    act(() => {
      setter?.call(input(), 'coin')
      input().dispatchEvent(new Event('input', { bubbles: true }))
    })
    expect(onChange).toHaveBeenCalledWith('coin')
  })

  it('shows Clear filter only while the value is not empty', () => {
    draw()
    expect(clear()).toBeUndefined()
    draw({ value: 'coin' })
    expect(clear()).toBeDefined()
  })

  it('clears with the button and moves the focus to the input', () => {
    const onChange = draw({ value: 'coin' })
    expect(document.activeElement).not.toBe(input())
    act(() => {
      clear()?.click()
    })
    expect(onChange).toHaveBeenCalledWith('')
    expect(document.activeElement).toBe(input())
  })

  it('clears on Escape with text, and stops the event', () => {
    const onChange = draw({ value: 'coin' })
    const { event, stop } = press('Escape')
    expect(onChange).toHaveBeenCalledWith('')
    expect(event.defaultPrevented).toBe(true)
    expect(stop).toHaveBeenCalled()
  })

  it('does nothing on Escape with no text, and the event goes on', () => {
    const onChange = draw()
    const { event, stop } = press('Escape')
    expect(onChange).not.toHaveBeenCalled()
    expect(event.defaultPrevented).toBe(false)
    expect(stop).not.toHaveBeenCalled()
  })

  it('has one status region that is always in the DOM and only a screen reader reads', () => {
    draw()
    const empty = container.querySelectorAll('[role="status"]')
    expect(empty).toHaveLength(1)
    expect(empty[0].textContent).toBe('')
    expect(empty[0].classList.contains('sr-only')).toBe(true)
    draw({ value: 'coin', status: '3 of 30 entities shown' })
    expect(container.querySelector('[role="status"]')?.textContent).toBe('3 of 30 entities shown')
  })

  it('gives the input to the object ref and to the function ref', () => {
    const object: { current: HTMLInputElement | null } = { current: null }
    draw({ inputRef: object })
    expect(object.current).toBe(input())
    const fn = vi.fn()
    draw({ inputRef: fn })
    expect(fn).toHaveBeenCalledWith(input())
  })
})
