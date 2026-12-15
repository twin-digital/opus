// The waits: none.
import { act } from 'react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { stubShowModal } from '../test/dialog.js'
import { heldRun, pressAndSettle } from '../test/drive.js'
import { useRender } from '../test/render.js'
import { ConfirmDialog, type ConfirmDialogProps } from './ConfirmDialog.js'

describe('ConfirmDialog', () => {
  const screen = useRender()
  const onClose = vi.fn()
  const run = vi.fn((): Promise<string | undefined> => Promise.resolve(undefined))

  beforeEach(() => {
    stubShowModal()
    onClose.mockReset()
    run.mockReset()
    run.mockResolvedValue(undefined)
  })

  const draw = (props: Partial<ConfirmDialogProps> = {}) => {
    screen.draw(
      <ConfirmDialog
        title='Remove a picture'
        message='Remove Generate 1.2? A restore of an earlier state can need it.'
        confirm={{ label: 'Remove', run }}
        onClose={onClose}
        {...props}
      />,
    )
  }
  const dialog = () => screen.container.querySelector('dialog') as HTMLDialogElement
  const button = (name: string) =>
    Array.from(dialog().querySelectorAll('button')).find(
      (candidate) => candidate.textContent === name,
    ) as HTMLButtonElement
  const cancel = () => {
    const event = new Event('cancel', { bubbles: false, cancelable: true })
    act(() => {
      dialog().dispatchEvent(event)
    })
    return event
  }

  it('is a modal dialog with the title as its name, the message, Cancel, and the confirm button', () => {
    draw()
    expect(dialog().open).toBe(true)
    expect(dialog().getAttribute('aria-label')).toBe('Remove a picture')
    expect(dialog().textContent).toContain('Remove Generate 1.2? A restore of an earlier state can need it.')
    expect(button('Cancel')).toBeDefined()
    expect(button('Remove')).toBeDefined()
  })

  it('runs the confirm and closes after a run with no problem', async () => {
    draw()
    await pressAndSettle(button('Remove'))
    expect(run).toHaveBeenCalledOnce()
    expect(onClose).toHaveBeenCalledOnce()
  })

  it('shows the problem of a failed confirm, and stays open', async () => {
    run.mockResolvedValue('The picture is in the output.')
    draw()
    await pressAndSettle(button('Remove'))
    expect(dialog().querySelector('[role="alert"]')?.textContent).toBe('Not saved. The picture is in the output.')
    expect(onClose).not.toHaveBeenCalled()
  })

  it('shows the loading state while it works, and disables Cancel', async () => {
    const held = heldRun()
    draw({ confirm: { label: 'Remove', run: held.run } })
    await pressAndSettle(button('Remove'))
    expect(button('Remove').getAttribute('aria-busy')).toBe('true')
    expect(button('Cancel').disabled).toBe(true)
    expect(cancel().defaultPrevented).toBe(true)
    expect(onClose).not.toHaveBeenCalled()
    await held.end()
    expect(onClose).toHaveBeenCalledOnce()
  })

  it('cancels with Cancel and with Escape, and runs nothing', async () => {
    draw()
    await pressAndSettle(button('Cancel'))
    expect(onClose).toHaveBeenCalledOnce()
    expect(cancel().defaultPrevented).toBe(true)
    expect(onClose).toHaveBeenCalledTimes(2)
    expect(run).not.toHaveBeenCalled()
  })

  it('with no confirm shows the message and the button Close only', async () => {
    draw({ message: 'Nothing to remove.', confirm: undefined })
    expect(dialog().textContent).toContain('Nothing to remove.')
    expect(button('Cancel')).toBeUndefined()
    await pressAndSettle(button('Close'))
    expect(onClose).toHaveBeenCalledOnce()
  })

  it('starts in the state working for the style guide, inline and not modal', () => {
    const showModal = stubShowModal()
    draw({ inline: true, initial: { state: 'working' } })
    expect(showModal).not.toHaveBeenCalled()
    expect(button('Remove').getAttribute('aria-busy')).toBe('true')
  })

  it('starts in the state failed for the style guide', () => {
    draw({ inline: true, initial: { state: 'failed', reason: 'No.' } })
    expect(dialog().querySelector('[role="alert"]')?.textContent).toBe('Not saved. No.')
  })
})
