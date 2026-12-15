// The waits: the open menu, at most 2000 ms in a test of 5000 ms (expected under 100 ms).
import { describe, expect, it, vi } from 'vitest'
import { stubShowModal } from '../../../test/dialog.js'
import { useRender } from '../../../test/render.js'
import { HistorySpecimens } from './HistorySpecimens.js'

describe('HistorySpecimens', () => {
  const view = useRender()
  const specimen = (name: string) => {
    const all = Array.from(view.container.querySelectorAll<HTMLElement>('section[aria-label]'))
    const found = all.find((section) => section.getAttribute('aria-label') === name)
    expect(found, name).toBeDefined()
    return found as HTMLElement
  }
  const text = (name: string) => specimen(name).textContent
  const all = (name: string, selector: string) => Array.from(specimen(name).querySelectorAll<HTMLElement>(selector))

  it('shows each state of the panel Earlier states', () => {
    view.draw(<HistorySpecimens />)
    expect(text('Earlier states, loading')).toContain('Reading states')
    expect(all('Earlier states, ready', 'li')).toHaveLength(2)
    expect(text('Earlier states, empty')).toContain('No earlier states. Each change of this image adds one.')
    expect(text('Earlier states, error')).toContain('The earlier states could not be read.')
    expect(text('Earlier states, bytes missing')).toContain('Bytes missing')
    expect(all('Earlier states, restoring', 'button[aria-busy="true"]')).toHaveLength(1)
    expect(all('Earlier states, not restored', '[role="alert"]')[0]?.textContent).toContain('Not restored.')
    expect(all('Earlier states, disabled', 'button').every((button) => (button as HTMLButtonElement).disabled)).toBe(
      true,
    )
    expect(all('Earlier states, narrow (320 px)', 'li')).toHaveLength(2)
    expect(specimen('Earlier states, narrow (320 px)').querySelector('.w-\\[320px\\]')).not.toBeNull()
  })

  it('shows the menu of a picture closed, open, with a reason, promoting, and not saved', async () => {
    stubShowModal()
    view.draw(<HistorySpecimens />)
    await vi.waitFor(
      () => {
        expect(document.querySelectorAll('[role="menuitem"]').length).toBeGreaterThanOrEqual(6)
      },
      { timeout: 2000 },
    )
    const items = Array.from(document.querySelectorAll('[role="menuitem"]')).map((item) => item.textContent)
    expect(items).toContain('Remove · In the output')
    expect(items).toContain('Remove · A reference uses it')
    expect(text('Picture menu, promoting')).toContain('Making an asset')
    expect(all('Picture menu, not saved', '[role="alert"]')[0]?.textContent).toContain('Not saved.')
  })

  it('shows each state of the confirm dialog, inline', () => {
    view.draw(<HistorySpecimens />)
    expect(view.container.querySelectorAll('dialog[open]')).toHaveLength(5)
    expect(text('Confirm dialog, garbage collect with a count')).toContain('Remove 23 pictures that nothing uses?')
    expect(text('Confirm dialog, nothing to remove')).toContain('Nothing to remove.')
    expect(all('Confirm dialog, working', 'button[aria-busy="true"]')).toHaveLength(1)
    expect(all('Confirm dialog, failed', '[role="alert"]')[0]?.textContent).toContain('Not saved.')
  })

  it('shows the badge Picked and a menu for each picture', () => {
    view.draw(<HistorySpecimens />)
    const name = 'Pictures with the badge Picked and a menu'
    expect(text(name)).toContain('Picked')
    expect(all(name, '[data-picture-menu]')).toHaveLength(3)
  })
})
