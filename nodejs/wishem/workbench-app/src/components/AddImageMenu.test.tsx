// The waits: the menu opens, at most 2000 ms in a test of 5000 ms (expected under 100 ms).
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { pressAndSettle } from '../test/drive.js'
import { useRender } from '../test/render.js'
import { AddImageMenu, type AddImageMenuProps } from './AddImageMenu.js'

const WAIT = { timeout: 2000 }

describe('AddImageMenu', () => {
  const screen = useRender()
  const onFile = vi.fn()
  const onNew = vi.fn()
  const onGenerate = vi.fn()

  beforeEach(() => {
    onGenerate.mockReset()
    onFile.mockReset()
    onNew.mockReset()
  })

  const draw = (props: Partial<AddImageMenuProps> = {}) => {
    screen.draw(<AddImageMenu onFile={onFile} onNew={onNew} onGenerate={onGenerate} disabled={false} {...props} />)
  }
  const trigger = () => screen.container.querySelector('button') as HTMLButtonElement
  const items = () => Array.from(document.querySelectorAll<HTMLElement>('[role="menuitem"]'))
  const choose = async (label: string) => {
    await pressAndSettle(trigger())
    await vi.waitFor(() => {
      expect(items().length).toBeGreaterThan(0)
    }, WAIT)
    await pressAndSettle(items().find((item) => item.textContent === label) as HTMLElement)
  }

  it('is the menu button Add image with its three items', async () => {
    draw()
    expect(trigger().textContent).toBe('Add image▾')
    await pressAndSettle(trigger())
    await vi.waitFor(() => {
      expect(items().map((item) => item.textContent)).toEqual([
        'Add image from file...',
        'Generate image...',
        'New image asset...',
      ])
    }, WAIT)
  })

  it.each([
    ['Add image from file...', 1, 0, 0],
    ['New image asset...', 0, 1, 0],
    ['Generate image...', 0, 0, 1],
  ])('calls the handler of %s', async (label, files, dialogs, generated) => {
    draw()
    await choose(label)
    expect(onFile).toHaveBeenCalledTimes(files)
    expect(onNew).toHaveBeenCalledTimes(dialogs)
    expect(onGenerate).toHaveBeenCalledTimes(generated)
  })

  it('is disabled', () => {
    draw({ disabled: true })
    expect(trigger().disabled).toBe(true)
  })

  it('holds the menu open', () => {
    draw({ open: true })
    expect(items()).toHaveLength(3)
  })

  it('has the item Collect garbage of all images... only with onCollect, and calls it', async () => {
    const onCollect = vi.fn()
    draw({ onCollect })
    await pressAndSettle(trigger())
    await vi.waitFor(() => {
      expect(items().map((item) => item.textContent)).toEqual([
        'Add image from file...',
        'Generate image...',
        'New image asset...',
        'Collect garbage of all images...',
      ])
    }, WAIT)
    await pressAndSettle(items()[3])
    await vi.waitFor(() => {
      expect(onCollect).toHaveBeenCalledOnce()
    }, WAIT)
    expect(onGenerate).not.toHaveBeenCalled()
  })
})
