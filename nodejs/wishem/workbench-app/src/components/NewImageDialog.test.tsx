// The waits: none. `heldRun` gives the outcome of a plan.
import { actions, type Plan } from '@thrashplay/wishem-image-pipeline'
import { act } from 'react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { stubShowModal } from '../test/dialog.js'
import { heldRun, pressAndSettle, typeInto } from '../test/drive.js'
import { stateOf } from '../test/pipeline.js'
import { useRender } from '../test/render.js'
import { NewImageDialog, type NewImageDialogProps } from './NewImageDialog.js'

const ids = vi.hoisted(() => ({ next: 0 }))

vi.mock('../tools/new-id.js', () => ({ newId: (prefix: string) => `${prefix}_${String((ids.next += 1))}` }))

const state = stateOf()

const counter = () => {
  let number = 0
  const prefixes = { asset: 'a', entity: 'e', component: 'c', componentType: 'ct', field: 'fld' }
  return (kind: keyof typeof prefixes) => `${prefixes[kind]}_${String((number += 1))}`
}

describe('NewImageDialog', () => {
  const screen = useRender()
  const run = vi.fn((_plan: Plan): Promise<string | undefined> => Promise.resolve(undefined))
  const onCreated = vi.fn()
  const onClose = vi.fn()
  let showModal: ReturnType<typeof stubShowModal>

  beforeEach(() => {
    ids.next = 0
    showModal = stubShowModal()
    run.mockReset()
    run.mockResolvedValue(undefined)
    onCreated.mockReset()
    onClose.mockReset()
  })

  const draw = (props: Partial<NewImageDialogProps> = {}) => {
    screen.draw(<NewImageDialog state={state} run={run} onCreated={onCreated} onClose={onClose} {...props} />)
  }
  const dialog = () => screen.container.querySelector('dialog') as HTMLDialogElement
  const input = (label: string) =>
    Array.from(dialog().querySelectorAll('label')).find((candidate) => candidate.textContent === label)
      ?.control as HTMLInputElement
  const button = (name: string) =>
    Array.from(dialog().querySelectorAll('button')).find(
      (candidate) => candidate.textContent === name,
    ) as HTMLButtonElement
  const create = () => pressAndSettle(button('Create'))
  const planFor = (args: { name?: string; width?: number; height?: number }) =>
    actions.newImageAsset(state, { source: 'empty', ...args }, counter())
  const cancel = () => {
    const event = new Event('cancel', { bubbles: false, cancelable: true })
    act(() => {
      dialog().dispatchEvent(event)
    })
    return event
  }
  // A close request that the browser does not let the page cancel.
  const forcedClose = () => {
    act(() => {
      dialog().dispatchEvent(new Event('cancel', { bubbles: false, cancelable: false }))
      dialog().open = false
      dialog().dispatchEvent(new Event('close'))
    })
  }
  const invalidText = () => dialog().textContent.includes('From 1 to 1024')

  it('is a modal dialog with the three fields and the two buttons', () => {
    draw()
    expect(showModal).toHaveBeenCalledTimes(1)
    expect(dialog().open).toBe(true)
    expect(dialog().getAttribute('aria-label')).toBe('New image asset')
    expect(['Name', 'Width', 'Height'].map((label) => input(label).value)).toEqual(['', '', ''])
    expect(Array.from(dialog().querySelectorAll('button')).map((item) => item.textContent)).toEqual([
      'Cancel',
      'Create',
    ])
  })

  it('draws an inline dialog with no modal', () => {
    draw({ inline: true })
    expect(showModal).not.toHaveBeenCalled()
    expect(dialog().open).toBe(true)
  })

  it('runs the plan of newImageAsset with the source empty, gives the asset, and closes', async () => {
    draw()
    typeInto(input('Name'), 'block')
    await create()
    const expected = planFor({ name: 'block' }) as Extract<Plan, { ok: true }>
    expect(run).toHaveBeenCalledExactlyOnceWith(expected)
    expect(onCreated).toHaveBeenCalledExactlyOnceWith(expected.made.asset)
    expect(onClose).toHaveBeenCalledTimes(1)
  })

  it('gives the size of the two size fields', async () => {
    draw()
    typeInto(input('Width'), ' 16 ')
    typeInto(input('Height'), '1024')
    await create()
    expect(run).toHaveBeenCalledExactlyOnceWith(planFor({ name: '', width: 16, height: 1024 }))
  })

  it.each([
    ['0', '16'],
    ['16', '1025'],
    ['16', ''],
    ['', '16'],
    ['1.5', '16'],
    ['abc', 'def'],
  ])('keeps the dialog open for the size %s by %s, and runs no plan', async (width, height) => {
    draw()
    typeInto(input('Width'), width)
    typeInto(input('Height'), height)
    await create()
    expect(invalidText()).toBe(true)
    expect(run).not.toHaveBeenCalled()
    expect(onClose).not.toHaveBeenCalled()
  })

  it('removes the size problem for a valid size', async () => {
    draw()
    typeInto(input('Width'), '0')
    await create()
    typeInto(input('Width'), '8')
    typeInto(input('Height'), '8')
    await create()
    expect(invalidText()).toBe(false)
    expect(run).toHaveBeenCalledTimes(1)
  })

  it('shows the problem of a refused plan and stays open', async () => {
    run.mockResolvedValueOnce('The entity is gone.')
    draw()
    await create()
    expect(dialog().querySelector('[role="alert"]')?.textContent).toBe('Not saved. The entity is gone.')
    expect(onCreated).not.toHaveBeenCalled()
    expect(onClose).not.toHaveBeenCalled()
    expect(button('Create').disabled).toBe(false)
  })

  it.each(['Cancel', 'Escape', 'close'])('closes with %s and runs no plan', async (way) => {
    draw()
    if (way === 'Cancel') {
      await pressAndSettle(button('Cancel'))
    } else if (way === 'Escape') {
      expect(cancel().defaultPrevented).toBe(true)
    } else {
      act(() => {
        dialog().dispatchEvent(new Event('close'))
      })
    }
    expect(onClose).toHaveBeenCalledTimes(1)
    expect(run).not.toHaveBeenCalled()
  })

  it('is disabled while the plan runs, and sends it one time', async () => {
    const held = heldRun()
    draw({ run: held.run })
    await create()
    expect(['Name', 'Width', 'Height'].map((label) => input(label).disabled)).toEqual([true, true, true])
    expect([button('Cancel').disabled, button('Create').disabled]).toEqual([true, true])
    cancel()
    act(() => {
      dialog().querySelector('form')?.requestSubmit()
    })
    expect(held.run).toHaveBeenCalledTimes(1)
    expect(onClose).not.toHaveBeenCalled()
    await held.end()
    expect(onClose).toHaveBeenCalledTimes(1)
  })

  it('opens again when the browser closes it while the plan runs, and keeps the refusal', async () => {
    const held = heldRun()
    draw({ run: held.run })
    await create()
    forcedClose()
    forcedClose()
    expect(dialog().open).toBe(true)
    expect(showModal).toHaveBeenCalledTimes(3)
    expect(onClose).not.toHaveBeenCalled()
    await held.end('The entity is gone.')
    expect(dialog().querySelector('[role="alert"]')?.textContent).toBe('Not saved. The entity is gone.')
    expect(onClose).not.toHaveBeenCalled()
    forcedClose()
    expect(dialog().open).toBe(false)
    expect(onClose).toHaveBeenCalled()
  })

  it.each<[NonNullable<NewImageDialogProps['initial']>, boolean, boolean, string | undefined]>([
    [{ name: 'block', width: '8', height: '8' }, false, false, undefined],
    [{ width: '0', height: '8', state: 'invalid' }, true, false, undefined],
    [{ state: 'creating' }, false, true, undefined],
    [{ state: 'failed', reason: 'The entity is gone.' }, false, false, 'Not saved. The entity is gone.'],
  ])('shows the first state %o', (initial, invalid, disabled, alert) => {
    draw({ initial, inline: true })
    expect(input('Width').value).toBe(initial.width ?? '')
    expect(invalidText()).toBe(invalid)
    expect(button('Create').disabled).toBe(disabled)
    expect(dialog().querySelector('[role="alert"]')?.textContent).toBe(alert)
  })
})
