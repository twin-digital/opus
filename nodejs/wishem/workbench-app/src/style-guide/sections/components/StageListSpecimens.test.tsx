// The waits: the two open menus, at most 2000 ms in a test of 5000 ms (expected under 100 ms).
import { describe, expect, it, vi } from 'vitest'
import { useRender } from '../../../test/render.js'
import { StageListSpecimens } from './StageListSpecimens.js'

describe('StageListSpecimens', () => {
  const view = useRender()
  const specimen = (name: string) => {
    const all = Array.from(view.container.querySelectorAll<HTMLElement>('section[aria-label]'))
    const found = all.find((section) => section.getAttribute('aria-label') === name)
    expect(found, name).toBeDefined()
    return found as HTMLElement
  }
  const all = (name: string, selector: string) => Array.from(specimen(name).querySelectorAll(selector))
  const texts = (name: string, selector: string) => all(name, selector).map((element) => element.textContent)
  const disabled = (name: string) => {
    const controls = all(name, 'input, button') as HTMLInputElement[]
    expect(controls.length).toBeGreaterThan(0)
    return controls.every((control) => control.disabled)
  }

  it('shows the rows of each state', () => {
    view.draw(<StageListSpecimens />)
    expect(texts('Stage row, states', '[data-row-badge]')).toEqual(['Working', 'Out of date', 'Failed', 'Off'])
    expect(all('Stage row, states', '[role="option"]')).toHaveLength(7)
    expect(all('Stage row, states', '[role="option"][aria-selected="true"]')).toHaveLength(1)
    expect(all('Stage row, states', '[data-stage-controls]')).toHaveLength(6)
    expect(all('Stage list, no stage', '[role="option"]')).toHaveLength(1)
    expect(all('Stage list, two stages', '[role="option"]')).toHaveLength(3)
    expect(disabled('Stage list, disabled')).toBe(true)
  })

  it('shows the menu Add step in each state', async () => {
    view.draw(<StageListSpecimens />)
    await vi.waitFor(
      () => {
        expect(document.querySelectorAll('[role="menu"]')).toHaveLength(2)
      },
      { timeout: 2000 },
    )
    const menus = Array.from(document.querySelectorAll('[role="menu"]')).map((menu) =>
      Array.from(menu.querySelectorAll('[role="menuitem"]')).map((item) => item.textContent),
    )
    expect(menus).toEqual([['File', 'Flip', 'Scale'], ['File']])
    expect(disabled('Add step menu')).toBe(false)
    expect(disabled('Add step menu, disabled')).toBe(true)
  })

  it('shows the panel of the result in each state', () => {
    view.draw(<StageListSpecimens />)
    const text = (name: string) => specimen(name).textContent
    expect(text('Result panel, no input')).toContain('No input. The result is a blank picture.')
    expect(all('Result panel, one input', '[data-result-input]')).toHaveLength(1)
    expect(all('Result panel, three inputs with a pick', '[data-result-input]')).toHaveLength(3)
    expect(texts('Result panel, three inputs with a pick', '[data-result-input]')[1]).toContain('Result')
    expect(texts('Result panel, working', 'button')).toContain('Stop')
    expect(texts('Result panel, failed', 'button')).toContain('Run again')
    expect(text('Result panel, color not valid')).toContain('Use the form #rrggbb')
    expect(disabled('Result panel, disabled')).toBe(true)
  })

  it('shows the size fields in each state', () => {
    view.draw(<StageListSpecimens />)
    const values = (name: string) => all(name, 'input').map((input) => (input as HTMLInputElement).value)
    expect(values('Asset size, empty')).toEqual(['', ''])
    expect(values('Asset size, a size')).toEqual(['32', '32'])
    expect(specimen('Asset size, not valid').textContent).toContain('From 1 to 1024')
    expect(specimen('Asset size, saving').textContent).toContain('Saving')
    expect(specimen('Asset size, not saved').textContent).toContain('Not saved.')
    expect(disabled('Asset size, disabled')).toBe(true)
  })
})
