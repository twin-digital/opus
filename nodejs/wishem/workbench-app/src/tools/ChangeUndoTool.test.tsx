import type { ChangesPart } from '@thrashplay/wishem-agent/changes/change-list'
import type { InputPort } from '@thrashplay/wishem-renderer-react'
import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { fakeStagePort, type FakeStage } from '../test/stage.js'
import { ChangeUndoTool } from './ChangeUndoTool.js'

const step = { seq: 9, first: 7, source: 'page-0123456789abcdef-input', items: ['the model of the product'] }
const NEXT = { seq: 5, first: 4, source: 'page-0123456789abcdef-input', items: ['a picture'] }
const OWN = 12

const wish = (status: string) => ({ wishes: [{ wish: 'wish-1', status }], used: [] })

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
  const button = () => container.querySelector('button') as HTMLButtonElement
  const text = () => container.querySelector('section')?.textContent ?? ''
  const press = async () => {
    await act(async () => {
      button().click()
      await Promise.resolve()
    })
  }
  const changes = (part: ChangesPart) => ({ changes: part })

  it('shows no section with no part changes', () => {
    draw({})
    expect(container.querySelector('section')).toBeNull()
  })

  it('names the items of the step and enables the button', () => {
    draw(changes({ last: step }))
    expect(text()).toContain('Last change: the model of the product.')
    expect(button().disabled).toBe(false)
  })

  it('shows No change to undo. with no step', () => {
    draw(changes({}))
    expect(text()).toContain('No change to undo.')
    expect(button().disabled).toBe(true)
  })

  it.each(['running', 'stopping'])('is disabled with A wish runs. for an entry %s', (status) => {
    draw({ ...changes({ last: step }), agent: wish(status) })
    expect(button().disabled).toBe(true)
    expect(text()).toContain('A wish runs.')
  })

  it('is enabled when the wishes are done', () => {
    draw({ ...changes({ last: step }), agent: wish('done') })
    expect(button().disabled).toBe(false)
  })

  it('is disabled with Not connected. with no input', () => {
    draw(changes({ last: step }), false)
    expect(button().disabled).toBe(true)
    expect(text()).toContain('Not connected.')
  })

  it('sends changes/undo with the seq of the step', async () => {
    draw(changes({ last: step }))
    await press()
    expect(submit).toHaveBeenCalledWith({ type: 'changes/undo', payload: { seq: 9 } })
  })

  it('sends one input for two presses and is busy until the part shows the result', async () => {
    draw(changes({ last: step }))
    await press()
    await press()
    expect(submit).toHaveBeenCalledTimes(1)
    expect(button().getAttribute('aria-busy')).toBe('true')
    update(changes({ last: step, undo: { seq: OWN, step: 9, status: 'pending' } }))
    expect(button().getAttribute('aria-busy')).toBe('true')
    update(changes({ last: NEXT, undo: { seq: OWN, step: 9, status: 'done', rewind: 6 } }))
    expect(button().getAttribute('aria-busy')).toBeNull()
    expect(text()).toContain('Last change: a picture.')
    expect(text()).not.toContain('Not undone.')
  })

  it('shows the refusal of the input', async () => {
    submit.mockResolvedValueOnce({
      ok: false,
      reason: 'invalid',
      problems: [{ message: 'An undo is pending.' }],
    })
    draw(changes({ last: step }))
    await press()
    expect(text()).toContain('Not undone. An undo is pending.')
    expect(button().getAttribute('aria-busy')).toBeNull()
  })

  it('shows the refusal of the runner for the own input', async () => {
    draw(changes({ last: step }))
    await press()
    update(
      changes({
        last: step,
        undo: { seq: OWN, step: 9, status: 'refused', problem: 'The last change is not the same now.' },
      }),
    )
    expect(text()).toContain('Not undone. The last change is not the same now.')
    expect(button().getAttribute('aria-busy')).toBeNull()
    expect(button().disabled).toBe(false)
  })

  it('shows nothing for a refusal of another page', async () => {
    draw(changes({ last: step }))
    update(changes({ last: step, undo: { seq: 99, step: 9, status: 'refused', problem: 'Other page.' } }))
    expect(text()).not.toContain('Not undone.')
    await press()
    expect(submit).toHaveBeenCalledTimes(1)
  })

  it('keeps the focus on the button after a done undo when it is enabled', async () => {
    draw(changes({ last: step }))
    await press()
    update(changes({ last: NEXT, undo: { seq: OWN, step: 9, status: 'done', rewind: 6 } }))
    expect(document.activeElement).toBe(button())
  })

  it('moves the focus to the section after a done undo when the button is disabled', async () => {
    draw(changes({ last: step }))
    await press()
    update(changes({ undo: { seq: OWN, step: 9, status: 'done', rewind: 6 } }))
    expect(button().disabled).toBe(true)
    expect(document.activeElement).toBe(container.querySelector('section'))
  })
})
