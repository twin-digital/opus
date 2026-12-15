// The waits: none.
import { act } from 'react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { stubShowModal } from '../test/dialog.js'
import { keyDown, pressAndSettle } from '../test/drive.js'
import { hashOf } from '../test/pipeline.js'
import { useRender } from '../test/render.js'
import { ReferencePicker, type ReferencePickerProps } from './ReferencePicker.js'

describe('ReferencePicker', () => {
  const screen = useRender()
  const onPick = vi.fn((_id: string) => undefined)
  const onClose = vi.fn()
  let showModal: ReturnType<typeof stubShowModal>

  beforeEach(() => {
    showModal = stubShowModal()
    onPick.mockClear()
    onClose.mockClear()
  })

  const draw = (props: Partial<ReferencePickerProps> = {}) => {
    screen.draw(
      <ReferencePicker
        title='Add an image asset'
        options={[{ id: 'a_hero', name: 'hero', hash: hashOf(1) }]}
        empty='No other image asset.'
        bytesUrl={(hash) => `/bytes/${hash}`}
        onPick={onPick}
        onClose={onClose}
        {...props}
      />,
    )
  }
  const dialog = () => screen.container.querySelector('dialog') as HTMLDialogElement
  const button = (name: string) =>
    Array.from(screen.container.querySelectorAll('button')).find(
      (each) => each.textContent === name,
    ) as HTMLButtonElement

  it('is a modal dialog with each option and its picture', () => {
    draw()
    expect(showModal).toHaveBeenCalledOnce()
    expect(dialog().getAttribute('aria-label')).toBe('Add an image asset')
    expect(button('hero').querySelector('img')?.getAttribute('src')).toBe(`/bytes/${hashOf(1)}`)
  })

  it('gives the option of a press, and closes', async () => {
    draw()
    await pressAndSettle(button('hero'))
    expect(onPick).toHaveBeenCalledExactlyOnceWith('a_hero')
    expect(onClose).toHaveBeenCalledOnce()
  })

  it('shows the pictures by their stage', () => {
    draw({
      options: [
        { id: 'Generate 1.1', name: 'Generate 1.1', group: 'Generate', hash: hashOf(1) },
        { id: 'Flip 1.1', name: 'Flip 1.1', group: 'Flip', hash: hashOf(2) },
      ],
    })
    const groups = Array.from(screen.container.querySelectorAll('[role="group"]'))
    expect(groups.map((group) => group.getAttribute('aria-label'))).toEqual(['Generate', 'Flip'])
    expect(groups[1].textContent).toContain('Flip 1.1')
  })

  it('shows the text of no option', () => {
    draw({ options: [] })
    expect(screen.container.textContent).toContain('No other image asset.')
  })

  it('disables an option with a reason, keeps it in the Tab order, and shows the reason', async () => {
    draw({ options: [{ id: 'a_hero', name: 'hero', reason: 'The reference makes a loop.' }] })
    const option = button('no imagehero')
    expect(option.getAttribute('aria-disabled')).toBe('true')
    expect(option.disabled).toBe(false)
    expect(document.getElementById(option.getAttribute('aria-describedby') as string)?.textContent).toBe(
      'The reference makes a loop.',
    )
    await pressAndSettle(option)
    expect(onPick).not.toHaveBeenCalled()
  })

  it.each([
    [
      'Cancel',
      async () => {
        await pressAndSettle(button('Cancel'))
      },
    ],
    [
      'Escape',
      () => {
        keyDown(dialog(), 'Escape')
      },
    ],
    [
      'the close of the browser',
      () => {
        act(() => {
          dialog().dispatchEvent(new Event('cancel', { cancelable: true }))
        })
      },
    ],
  ])('closes with %s and picks nothing', async (_, close: () => unknown) => {
    draw()
    await close()
    expect(onClose).toHaveBeenCalledOnce()
    expect(onPick).not.toHaveBeenCalled()
  })

  it('is in the flow of the page with inline', () => {
    draw({ inline: true })
    expect(showModal).not.toHaveBeenCalled()
    expect(dialog().open).toBe(true)
  })
})
