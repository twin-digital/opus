// The waits: none.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { useRender } from '../../../test/render.js'
import { ImageTabSpecimens } from './ImageTabSpecimens.js'

describe('ImageTabSpecimens', () => {
  const view = useRender()

  // Each tab is 100 pixels wide, the button `More` 50, and every other box 420.
  beforeEach(() => {
    vi.spyOn(Element.prototype, 'getBoundingClientRect').mockImplementation(function (this: Element) {
      const narrow = this.closest('.w-\\[320px\\]') !== null
      const width =
        this.tagName !== 'BUTTON' ?
          narrow ? 320
          : 760
        : this.textContent === 'More' ? 50
        : 100
      return DOMRect.fromRect({ width, height: 20 })
    })
  })

  afterEach(() => {
    vi.restoreAllMocks()
  })

  const specimen = (name: string) => {
    const all = Array.from(view.container.querySelectorAll<HTMLElement>('section[aria-label]'))
    const found = all.find((section) => section.getAttribute('aria-label') === name)
    expect(found, name).toBeDefined()
    return found as HTMLElement
  }
  const text = (name: string) => specimen(name).textContent
  const all = (name: string, selector: string) => Array.from(specimen(name).querySelectorAll<HTMLElement>(selector))
  const layout = (name: string) => specimen(name).querySelector<HTMLElement>('[data-layout]')?.dataset.layout
  const tabs = (name: string) => all(name, '[role="tab"]').map((tab) => tab.textContent)

  it('shows each state of the panel', () => {
    view.draw(<ImageTabSpecimens />)
    expect(text('Image tab panel, reading')).toContain('Reading the image')
    expect(all('Image tab panel, two stages', '[role="option"]')).toHaveLength(3)
    expect(all('Image tab panel, three stages', '[role="option"]')).toHaveLength(4)
    expect(text('Image tab panel, problem of the pipeline')).toContain('has no field "spent"')
    expect(all('Image tab panel, disabled', 'input:not(:disabled)')).toEqual([])
    expect(all('Image tab panel, disabled', 'input').length).toBeGreaterThan(0)
  })

  it('shows one panel at 320 pixels with the list above the panel', () => {
    view.draw(<ImageTabSpecimens />)
    expect(layout('Image tab panel, narrow (320 px)')).toBe('stacked')
    expect(specimen('Image tab panel, narrow (320 px)').querySelector('.w-\\[320px\\]')).not.toBeNull()
    expect(layout('Image tab panel, two stages')).toBe('columns')
  })

  it('shows each state of the head', () => {
    view.draw(<ImageTabSpecimens />)
    expect(text('Image tab head')).toContain('image/png · 32 × 32 px · 2 uses')
    expect(text('Image tab head, no picture')).toContain('no image')
    expect(all('Image tab head, enlarged view', '[data-enlarged]')).toHaveLength(1)
  })

  it('shows each state of the image tab', () => {
    view.draw(<ImageTabSpecimens />)
    expect(
      all('Image tab, not selected', '[role="tab"][aria-selected="false"]').map((tab) => tab.textContent),
    ).toContain('hero')
    expect(all('Image tab, selected', '[role="tab"][aria-selected="true"]')[0]?.textContent).toBe('hero')
    expect(all('Image tab, focus on Close', '[aria-label="Close hero"]')[0]?.dataset.force).toBe('focus')
    expect(tabs('Image tab, in the menu More')).not.toContain('ship')
    expect(all('Image tab, in the menu More', '[aria-haspopup="menu"]')).toHaveLength(1)
  })
})
