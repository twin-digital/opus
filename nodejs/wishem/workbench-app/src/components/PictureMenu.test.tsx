// The waits: the menu opens, at most 2000 ms in a test of 5000 ms (expected under 100 ms).
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { heldRun, pressAndSettle } from '../test/drive.js'
import { useRender } from '../test/render.js'
import { PictureMenu, type PictureMenuProps } from './PictureMenu.js'

const WAIT = { timeout: 2000 }

describe('PictureMenu', () => {
  const screen = useRender()
  const onPromote = vi.fn((): Promise<string | undefined> => Promise.resolve(undefined))
  const onRemove = vi.fn()

  beforeEach(() => {
    onPromote.mockReset()
    onPromote.mockResolvedValue(undefined)
    onRemove.mockReset()
  })

  const draw = (props: Partial<PictureMenuProps> = {}) => {
    screen.draw(
      <PictureMenu name='Generate 1.2' disabled={false} onPromote={onPromote} onRemove={onRemove} {...props} />,
    )
  }
  const trigger = () => screen.container.querySelector('button') as HTMLButtonElement
  const open = async () => {
    await pressAndSettle(trigger())
    await vi.waitFor(() => {
      expect(document.querySelectorAll('[role="menuitem"]').length).toBeGreaterThan(0)
    }, WAIT)
  }
  const item = (text: string) =>
    Array.from(document.querySelectorAll<HTMLElement>('[role="menuitem"]')).find((found) =>
      found.textContent.startsWith(text),
    )

  it('is a menu button with the name of the picture, closed at first', () => {
    draw()
    expect(trigger().textContent).toContain('Menu of Generate 1.2')
    expect(document.querySelector('[role="menu"]')).toBeNull()
  })

  it('has the items Make its own asset and Remove when open', async () => {
    draw()
    await open()
    expect(Array.from(document.querySelectorAll('[role="menuitem"]')).map((found) => found.textContent)).toEqual([
      'Make its own asset',
      'Remove',
    ])
  })

  it('shows a held menu for the style guide', () => {
    draw({ open: true })
    expect(item('Remove')).toBeDefined()
  })

  it('disables Remove and gives the reason', async () => {
    draw({ removeReason: 'In the output' })
    await open()
    const remove = item('Remove')
    expect(remove?.textContent).toBe('Remove · In the output')
    expect(remove?.hasAttribute('data-disabled')).toBe(true)
  })

  it('calls onRemove for Remove', async () => {
    draw()
    await open()
    await pressAndSettle(item('Remove') as HTMLElement)
    await vi.waitFor(() => {
      expect(onRemove).toHaveBeenCalledOnce()
    }, WAIT)
  })

  it('runs onPromote for Make its own asset, shows Making an asset, and disables the button while it works', async () => {
    const held = heldRun()
    draw({ onPromote: held.run })
    await open()
    await pressAndSettle(item('Make its own asset') as HTMLElement)
    await vi.waitFor(() => {
      expect(held.run).toHaveBeenCalledOnce()
    }, WAIT)
    expect(screen.container.textContent).toContain('Making an asset')
    expect(trigger().disabled).toBe(true)
    await held.end()
    expect(screen.container.textContent).not.toContain('Making an asset')
    expect(trigger().disabled).toBe(false)
  })

  it('shows Not saved with the problem of a refused promote', async () => {
    onPromote.mockResolvedValue('The stage has no picture.')
    draw()
    await open()
    await pressAndSettle(item('Make its own asset') as HTMLElement)
    await vi.waitFor(() => {
      expect(screen.container.querySelector('[role="alert"]')?.textContent).toBe('Not saved. The stage has no picture.')
    }, WAIT)
  })

  it('disables the button with no input port', () => {
    draw({ disabled: true })
    expect(trigger().disabled).toBe(true)
  })

  it('starts in the state promoting for the style guide', () => {
    draw({ initial: { state: 'promoting' } })
    expect(screen.container.textContent).toContain('Making an asset')
  })

  it('starts in the state not saved for the style guide', () => {
    draw({ initial: { state: 'not-saved', reason: 'No.' } })
    expect(screen.container.querySelector('[role="alert"]')?.textContent).toBe('Not saved. No.')
  })
})
