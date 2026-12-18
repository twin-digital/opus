import { agentInputs } from '@thrashplay/wishem-agent/wishes'
import type { ChangesPart } from '@thrashplay/wishem-agent/changes/change-list'
import type { InputPort } from '@thrashplay/wishem-renderer-react'
import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { fakeStagePort, type FakeStage } from '../test/stage.js'
import { ChangeUndoTool } from './ChangeUndoTool.js'

const LAST = { kind: 'change' as const, seq: 9, first: 7, source: 'page-0123456789abcdef-input', label: 'set x' }
const BEFORE = { kind: 'change' as const, seq: 5, first: 4, source: 'page-0123456789abcdef-input', label: 'set y' }
const NEXT = { seq: 11, target: 8, label: 'add Hero' }
const WISH = {
  kind: 'wish' as const,
  seq: 20,
  first: 14,
  source: 'wish-1',
  label: 'wish "make the hero jump"',
  wish: 'wish-1',
}
const OWN = 12

const wish = (status: string, undo?: object) => ({ wishes: [{ wish: 'wish-1', status }], used: [], ...undo })

describe('ChangeUndoTool', () => {
  let container: HTMLDivElement
  let root: Root
  let port: FakeStage & { bytesUrl: (hash: string) => string }
  let submit: ReturnType<typeof vi.fn<InputPort['submit']>>
  let input: InputPort | undefined

  beforeEach(() => {
    ;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true
    container = document.createElement('div')
    document.body.append(container)
    root = createRoot(container)
    submit = vi.fn<InputPort['submit']>(() => Promise.resolve({ ok: true, seq: OWN }))
    input = { submit }
  })

  afterEach(() => {
    act(() => {
      root.unmount()
    })
    container.remove()
  })

  const draw = (parts: Record<string, unknown>, connected = true) => {
    port = Object.assign(fakeStagePort(parts), { bytesUrl: (hash: string) => `/bytes/${hash}` })
    act(() => {
      root.render(<ChangeUndoTool port={port} input={connected ? input : undefined} />)
    })
  }
  const update = (parts: Record<string, unknown>) => {
    act(() => {
      port.set(parts)
    })
  }
  const buttons = () => [...container.querySelectorAll('button')]
  const undoButton = () => buttons()[0]
  const redoButton = () => buttons()[1]
  const text = () => container.querySelector('section')?.textContent ?? ''
  const click = async (target: HTMLButtonElement) => {
    await act(async () => {
      target.click()
      await Promise.resolve()
    })
  }
  const key = async (init: KeyboardEventInit, target: EventTarget = document.body) => {
    const event = new KeyboardEvent('keydown', { bubbles: true, cancelable: true, composed: true, ...init })
    await act(async () => {
      target.dispatchEvent(event)
      await Promise.resolve()
    })
    return event
  }
  const changes = (part: ChangesPart) => ({ changes: part })

  it('shows no section with no part changes', () => {
    draw({})
    expect(container.querySelector('section')).toBeNull()
  })

  it('names the steps on the buttons and enables them', () => {
    draw(changes({ last: LAST, next: NEXT }))
    expect(undoButton().textContent).toBe('Undo: set x')
    expect(redoButton().textContent).toBe('Redo: add Hero')
    expect(undoButton().disabled).toBe(false)
    expect(redoButton().disabled).toBe(false)
  })

  it('gives the seq of last to the bar as data-last-seq', () => {
    draw(changes({ last: LAST }))
    expect(container.querySelector('section')?.getAttribute('data-last-seq')).toBe(String(LAST.seq))
    update(changes({}))
    expect(container.querySelector('section')?.hasAttribute('data-last-seq')).toBe(false)
  })

  it('disables Redo with no next step', () => {
    draw(changes({ last: LAST }))
    expect(undoButton().disabled).toBe(false)
    expect(redoButton().disabled).toBe(true)
    expect(redoButton().textContent).toBe('Redo')
  })

  it('shows No change to undo. with no step and no limit', () => {
    draw(changes({}))
    expect(text()).toContain('No change to undo.')
    expect(undoButton().disabled).toBe(true)
  })

  it.each([
    ['start', 'Undo stops at the start of the run.'],
    ['packages', 'Undo stops at a change of the packages.'],
    ['result', 'Undo stops at the result of a script or a task.'],
    ['wish', 'Undo stops at a wish.'],
    ['record', 'The record no longer holds the change before.'],
    ['group', 'A change is in progress.'],
  ] as const)('shows the text of the limit %s', (limit, line) => {
    draw(changes({ limit }))
    expect(text()).toContain(line)
    expect(undoButton().disabled).toBe(true)
  })

  it.each(['running', 'stopping'])('is disabled with A wish runs. for an entry %s', (status) => {
    draw({ ...changes({ last: LAST, next: NEXT }), agent: wish(status) })
    expect(undoButton().disabled).toBe(true)
    expect(redoButton().disabled).toBe(true)
    expect(text()).toContain('A wish runs.')
  })

  it('is enabled when the wishes are done', () => {
    draw({ ...changes({ last: LAST }), agent: wish('done') })
    expect(undoButton().disabled).toBe(false)
  })

  it('is disabled with Not connected. with no input', () => {
    draw(changes({ last: LAST, next: NEXT }), false)
    expect(undoButton().disabled).toBe(true)
    expect(redoButton().disabled).toBe(true)
    expect(text()).toContain('Not connected.')
  })

  it('sends changes/undo with the seq of the step', async () => {
    draw(changes({ last: LAST }))
    await click(undoButton())
    expect(submit).toHaveBeenCalledExactlyOnceWith({ type: 'changes/undo', payload: { seq: 9 } })
  })

  it('sends changes/redo with the seq of the next step', async () => {
    draw(changes({ last: LAST, next: NEXT }))
    await click(redoButton())
    expect(submit).toHaveBeenCalledExactlyOnceWith({ type: 'changes/redo', payload: { seq: 11 } })
  })

  it('sends agent/undo with the wish for a wish step', async () => {
    draw(changes({ last: WISH }))
    await click(undoButton())
    expect(submit).toHaveBeenCalledExactlyOnceWith(agentInputs.undo({ wish: 'wish-1' }))
  })

  it('shows the done line of a wish undo from the part agent', async () => {
    draw(changes({ last: WISH }))
    await click(undoButton())
    update({
      ...changes({ last: BEFORE }),
      agent: wish('done', { undo: { seq: OWN, wish: 'wish-1', includeLater: [], status: 'pending' } }),
    })
    expect(undoButton().getAttribute('aria-busy')).toBe('true')
    update({
      ...changes({ last: BEFORE, next: { seq: 30, target: 21, label: WISH.label } }),
      agent: wish('done', { undo: { seq: OWN, wish: 'wish-1', includeLater: [], status: 'done' } }),
    })
    expect(undoButton().getAttribute('aria-busy')).toBeNull()
    expect(text()).toContain('Undone: wish "make the hero jump".')
  })

  it('shows the refusal of a wish undo from the part agent', async () => {
    draw(changes({ last: WISH }))
    await click(undoButton())
    update({
      ...changes({ last: WISH }),
      agent: wish('done', {
        undo: { seq: OWN, wish: 'wish-1', includeLater: [], status: 'refused', problem: 'Stop the wish.' },
      }),
    })
    expect(text()).toContain('Not undone. Stop the wish.')
  })

  it('sends one input for two presses and is busy until the part shows the result', async () => {
    draw(changes({ last: LAST }))
    await click(undoButton())
    await click(undoButton())
    expect(submit).toHaveBeenCalledTimes(1)
    expect(undoButton().getAttribute('aria-busy')).toBe('true')
    expect(redoButton().disabled).toBe(true)
    update(changes({ last: LAST, action: { kind: 'undo', seq: OWN, step: 9, status: 'pending' } }))
    expect(undoButton().getAttribute('aria-busy')).toBe('true')
    update(
      changes({
        last: BEFORE,
        next: NEXT,
        action: { kind: 'undo', seq: OWN, step: 9, status: 'done', rewind: 6 },
      }),
    )
    expect(undoButton().getAttribute('aria-busy')).toBeNull()
    expect(undoButton().textContent).toBe('Undo: set y')
    expect(text()).toContain('Undone: set x.')
    expect(text()).not.toContain('Not undone.')
  })

  it('shows Redone: with the label of the next step', async () => {
    draw(changes({ last: LAST, next: NEXT }))
    await click(redoButton())
    expect(redoButton().getAttribute('aria-busy')).toBe('true')
    expect(undoButton().disabled).toBe(true)
    update(changes({ last: LAST, action: { kind: 'redo', seq: OWN, step: 11, status: 'done' } }))
    expect(text()).toContain('Redone: add Hero.')
  })

  it('shows the refusal of the input', async () => {
    submit.mockResolvedValueOnce({
      ok: false,
      reason: 'invalid',
      problems: [{ message: 'An undo is pending.' }],
    })
    draw(changes({ last: LAST, next: NEXT }))
    await click(undoButton())
    expect(text()).toContain('Not undone. An undo is pending.')
    expect(undoButton().getAttribute('aria-busy')).toBeNull()
    submit.mockResolvedValueOnce({ ok: false, reason: 'invalid', problems: [{ message: 'No next step.' }] })
    await click(redoButton())
    expect(text()).toContain('Not redone. No next step.')
    expect(text()).not.toContain('Not undone.')
  })

  it.each([
    ['undo', 'Not undone. The last change is not the same now.'],
    ['redo', 'Not redone. The last change is not the same now.'],
  ] as const)('shows the refusal of the runner for the own %s', async (kind, line) => {
    draw(changes({ last: LAST, next: NEXT }))
    await click(kind === 'undo' ? undoButton() : redoButton())
    update(
      changes({
        last: LAST,
        next: NEXT,
        action: { kind, seq: OWN, step: 9, status: 'refused', problem: 'The last change is not the same now.' },
      }),
    )
    expect(text()).toContain(line)
    expect(undoButton().getAttribute('aria-busy')).toBeNull()
    expect(redoButton().getAttribute('aria-busy')).toBeNull()
    expect(undoButton().disabled).toBe(false)
  })

  it('shows nothing for an action of another page', async () => {
    draw(changes({ last: LAST }))
    update(
      changes({ last: LAST, action: { kind: 'undo', seq: 99, step: 9, status: 'refused', problem: 'Other page.' } }),
    )
    expect(text()).not.toContain('Not undone.')
    await click(undoButton())
    expect(submit).toHaveBeenCalledTimes(1)
  })

  it('clears the line at the next press', async () => {
    draw(changes({ last: LAST, next: NEXT }))
    await click(undoButton())
    update(changes({ last: BEFORE, next: NEXT, action: { kind: 'undo', seq: OWN, step: 9, status: 'done' } }))
    expect(text()).toContain('Undone: set x.')
    submit.mockResolvedValueOnce({ ok: true, seq: 13 })
    await click(redoButton())
    expect(text()).not.toContain('Undone:')
  })

  it('keeps the focus on the pressed button after a done press when it is enabled', async () => {
    draw(changes({ last: LAST, next: NEXT }))
    await click(redoButton())
    update(
      changes({
        last: LAST,
        next: { seq: 15, target: 10, label: 'more' },
        action: { kind: 'redo', seq: OWN, step: 11, status: 'done' },
      }),
    )
    expect(document.activeElement).toBe(redoButton())
  })

  it('moves the focus to the section after a done press when the button is disabled', async () => {
    draw(changes({ last: LAST }))
    await click(undoButton())
    update(changes({ action: { kind: 'undo', seq: OWN, step: 9, status: 'done', rewind: 6 } }))
    expect(undoButton().disabled).toBe(true)
    expect(document.activeElement).toBe(container.querySelector('section'))
  })

  it('does not move the focus for a key', async () => {
    draw(changes({ last: LAST }))
    const other = document.createElement('button')
    document.body.append(other)
    other.focus()
    await key({ key: 'z', ctrlKey: true })
    update(changes({ last: BEFORE, action: { kind: 'undo', seq: OWN, step: 9, status: 'done' } }))
    expect(document.activeElement).toBe(other)
    expect(text()).toContain('Undone: set x.')
    other.remove()
  })

  it('sends one input for Ctrl+Z, Ctrl+Shift+Z, and Ctrl+Y', async () => {
    draw(changes({ last: LAST, next: NEXT }))
    expect((await key({ key: 'z', ctrlKey: true })).defaultPrevented).toBe(true)
    expect(submit).toHaveBeenLastCalledWith({ type: 'changes/undo', payload: { seq: 9 } })
    update(changes({ last: LAST, next: NEXT, action: { kind: 'undo', seq: OWN, step: 9, status: 'done' } }))
    await key({ key: 'Z', ctrlKey: true, shiftKey: true })
    expect(submit).toHaveBeenLastCalledWith({ type: 'changes/redo', payload: { seq: 11 } })
    update(changes({ last: LAST, next: NEXT, action: { kind: 'redo', seq: OWN, step: 11, status: 'done' } }))
    await key({ key: 'y', ctrlKey: true })
    expect(submit).toHaveBeenCalledTimes(3)
    expect(submit).toHaveBeenLastCalledWith({ type: 'changes/redo', payload: { seq: 11 } })
  })

  it('sends one input for two keys while busy', async () => {
    draw(changes({ last: LAST, next: NEXT }))
    await key({ key: 'z', ctrlKey: true })
    await key({ key: 'z', ctrlKey: true })
    await key({ key: 'y', ctrlKey: true })
    expect(submit).toHaveBeenCalledTimes(1)
  })

  it('sends nothing for a repeated key', async () => {
    draw(changes({ last: LAST }))
    await key({ key: 'z', ctrlKey: true, repeat: true })
    expect(submit).not.toHaveBeenCalled()
  })

  it('sends nothing for a key with no step or while a wish runs or with no input', async () => {
    draw(changes({}))
    await key({ key: 'z', ctrlKey: true })
    await key({ key: 'y', ctrlKey: true })
    draw({ ...changes({ last: LAST, next: NEXT }), agent: wish('running') })
    await key({ key: 'z', ctrlKey: true })
    await key({ key: 'y', ctrlKey: true })
    draw(changes({ last: LAST, next: NEXT }), false)
    await key({ key: 'z', ctrlKey: true })
    expect(submit).not.toHaveBeenCalled()
  })

  it('sends nothing for a key in a text box', async () => {
    draw(changes({ last: LAST }))
    const box = document.createElement('input')
    document.body.append(box)
    expect((await key({ key: 'z', ctrlKey: true }, box)).defaultPrevented).toBe(false)
    box.remove()
    expect(submit).not.toHaveBeenCalled()
  })
})
