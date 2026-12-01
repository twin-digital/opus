// The waits: none.
import { describe, expect, it } from 'vitest'
import { useRender } from '../test/render.js'
import { DropOverlay } from './DropOverlay.js'

describe('DropOverlay', () => {
  const view = useRender()

  it('names the action, hides itself from a screen reader, and takes no pointer events', () => {
    view.draw(<DropOverlay />)
    const overlay = document.body.querySelector('[data-drop-overlay]') as HTMLElement
    expect(overlay.textContent).toBe('Drop PNG files to add assets to the product')
    expect(overlay.getAttribute('aria-hidden')).toBe('true')
    expect(overlay.className).toContain('pointer-events-none')
    expect(overlay.className).toContain('fixed')
  })

  it('draws in a portal of the page', () => {
    view.draw(<DropOverlay />)
    expect(view.container.querySelector('[data-drop-overlay]')).toBeNull()
    expect(document.body.querySelector('[data-drop-overlay]')).not.toBeNull()
  })

  it('draws inside its frame when it is contained', () => {
    view.draw(<DropOverlay contained />)
    const overlay = view.container.querySelector('[data-drop-overlay]') as HTMLElement
    expect(overlay.className).toContain('absolute')
    expect(overlay.className).not.toContain('fixed')
  })

  it('leaves nothing in the page after the unmount', () => {
    view.draw(<DropOverlay />)
    view.draw(null)
    expect(document.body.querySelector('[data-drop-overlay]')).toBeNull()
  })
})
