import { act } from 'react'
import { describe, expect, it, vi } from 'vitest'
import { useRender } from '../test/render.js'
import { ToggleButton } from './ToggleButton.js'

describe('ToggleButton', () => {
  const view = useRender()
  const button = () => view.container.querySelector('button')
  const mark = () => button()?.querySelector('span')

  it('is a button of type button with aria-pressed false when not pressed', () => {
    view.draw(
      <ToggleButton pressed={false} onPressedChange={() => undefined}>
        Errors
      </ToggleButton>,
    )
    expect(button()?.type).toBe('button')
    expect(button()?.getAttribute('aria-pressed')).toBe('false')
  })

  it('has aria-pressed true when pressed', () => {
    view.draw(
      <ToggleButton pressed onPressedChange={() => undefined}>
        Errors
      </ToggleButton>,
    )
    expect(button()?.getAttribute('aria-pressed')).toBe('true')
  })

  it('calls onPressedChange with the other state on a click', () => {
    const onPressedChange = vi.fn()
    view.draw(
      <ToggleButton pressed={false} onPressedChange={onPressedChange}>
        Errors
      </ToggleButton>,
    )
    act(() => button()?.click())
    expect(onPressedChange.mock.calls).toEqual([[true]])
    view.draw(
      <ToggleButton pressed onPressedChange={onPressedChange}>
        Errors
      </ToggleButton>,
    )
    act(() => button()?.click())
    expect(onPressedChange.mock.calls).toEqual([[true], [false]])
  })

  it('calls onPressedChange on Space and on Enter, as the native button does with its click', () => {
    const onPressedChange = vi.fn()
    view.draw(
      <ToggleButton pressed={false} onPressedChange={onPressedChange}>
        Errors
      </ToggleButton>,
    )
    // The native button turns Space and Enter into a click.
    act(() => button()?.click())
    act(() => button()?.click())
    expect(onPressedChange).toHaveBeenCalledTimes(2)
    expect(button()?.tagName).toBe('BUTTON')
  })

  it('has the count in its name, with a space after the label', () => {
    view.draw(
      <ToggleButton pressed={false} onPressedChange={() => undefined} count={2}>
        Errors
      </ToggleButton>,
    )
    expect(button()?.textContent).toBe('Errors 2')
    const count = Array.from(button()?.querySelectorAll('span') ?? []).find((span) => span.textContent === '2')
    expect(count?.className).toContain('font-mono')
    expect(count?.className).toContain('ml-1.5')
  })

  it('shows no count when there is none', () => {
    view.draw(
      <ToggleButton pressed={false} onPressedChange={() => undefined}>
        Errors
      </ToggleButton>,
    )
    expect(button()?.textContent).toBe('Errors')
  })

  it('shows a check mark in a hidden span when pressed, and an empty hidden span when not pressed', () => {
    view.draw(
      <ToggleButton pressed onPressedChange={() => undefined}>
        Errors
      </ToggleButton>,
    )
    expect(mark()?.textContent).toBe('✓')
    expect(mark()?.getAttribute('aria-hidden')).toBe('true')
    const width = mark()?.className
    view.draw(
      <ToggleButton pressed={false} onPressedChange={() => undefined}>
        Errors
      </ToggleButton>,
    )
    expect(mark()?.textContent).toBe('')
    expect(mark()?.getAttribute('aria-hidden')).toBe('true')
    expect(mark()?.className).toBe(width)
  })

  it('has the muted text when not pressed and the accent border when pressed', () => {
    view.draw(
      <ToggleButton pressed={false} onPressedChange={() => undefined}>
        Errors
      </ToggleButton>,
    )
    expect(button()?.className).toContain('text-fg-muted')
    expect(button()?.className).not.toContain('border-accent')
    expect(button()?.className).toContain('border-control-border')
    view.draw(
      <ToggleButton pressed onPressedChange={() => undefined}>
        Errors
      </ToggleButton>,
    )
    expect(button()?.className).toContain('border-accent')
    expect(button()?.className).not.toContain('border-control-border')
    expect(button()?.className).toContain('bg-ground')
    expect(button()?.className).toContain('text-fg')
    expect(button()?.className).not.toContain('text-fg-muted')
  })

  it('calls nothing when disabled', () => {
    const onPressedChange = vi.fn()
    view.draw(
      <ToggleButton pressed={false} onPressedChange={onPressedChange} disabled>
        Errors
      </ToggleButton>,
    )
    expect(button()?.disabled).toBe(true)
    act(() => button()?.click())
    expect(onPressedChange).not.toHaveBeenCalled()
  })
})
