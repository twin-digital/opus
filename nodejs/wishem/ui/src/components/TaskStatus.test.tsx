import { IDLE_TASK, type TaskView } from '@thrashplay/wishem-core'
import { act } from 'react'
import { describe, expect, it, vi } from 'vitest'
import { useRender } from '../test/render.js'
import { TaskStatus, type TaskStatusProps } from './TaskStatus.js'

type OnStop = NonNullable<TaskStatusProps['onStop']>
type Outcome = Awaited<ReturnType<OnStop>>

const task = (view: Partial<TaskView> = {}): TaskView => ({ ...IDLE_TASK, event: 'generate', ...view })

const working = task({ status: 'working', progress: 'Asking the service' })
const stopped = task({ status: 'failed', error: 'The task was stopped.' })

const accept: OnStop = () => Promise.resolve({ ok: true })

describe('TaskStatus', () => {
  const view = useRender()
  const root = () => view.container.firstElementChild as HTMLElement
  const live = () => view.container.querySelector('[role="status"]')
  const button = () => view.container.querySelector('button')
  const badge = (name: string) =>
    [...view.container.querySelectorAll('span')].findLast((span) => span.textContent === name)
  const press = async () => {
    await act(async () => {
      button()?.click()
      await Promise.resolve()
    })
  }
  const held = () => {
    let settle: (outcome: Outcome) => void = () => undefined
    const onStop = vi.fn<OnStop>(
      () =>
        new Promise<Outcome>((resolve) => {
          settle = resolve
        }),
    )
    const answer = async (outcome: Outcome) => {
      await act(async () => {
        settle(outcome)
        await Promise.resolve()
      })
    }
    return { onStop, answer }
  }

  it('marks only the failed state as a shown error', () => {
    const states = ['idle', 'working', 'failed', 'interrupted'] as const
    const marked = states.filter((status) => {
      view.draw(<TaskStatus task={task({ status })} />)
      return view.container.querySelector('[data-shown-error]') !== null
    })
    expect(marked).toEqual(['failed'])
  })

  it('marks only the working state with the attribute that wishem-driver reads', () => {
    const states = ['idle', 'working', 'failed', 'interrupted'] as const
    const marked = states.filter((status) => {
      view.draw(<TaskStatus task={task({ status })} />)
      return view.container.querySelector('[data-task-working]') !== null
    })
    expect(marked).toEqual(['working'])
  })

  it('shows an idle task with a neutral badge, no event, and no Stop', () => {
    view.draw(<TaskStatus task={task()} onStop={accept} />)
    expect(badge('Idle')?.classList.contains('text-fg-muted')).toBe(true)
    expect(root().textContent).toBe('Idle')
    expect(button()).toBeNull()
  })

  it('shows a working task with the spinner, the event, the progress, and Stop', () => {
    view.draw(<TaskStatus task={working} onStop={accept} />)
    expect(badge('Working')?.classList.contains('text-info-text')).toBe(true)
    expect(badge('Working')?.querySelector('[data-spinner]')?.getAttribute('aria-hidden')).toBe('true')
    expect(root().textContent).toContain('generate · Asking the service')
    expect(button()?.textContent).toBe('Stop')
    expect(button()?.getAttribute('aria-label')).toBe('Stop the task generate')
    expect(button()?.classList.contains('bg-surface')).toBe(true)
  })

  it('names Stop with no event', () => {
    view.draw(<TaskStatus task={task({ status: 'working', event: null })} onStop={accept} />)
    expect(button()?.getAttribute('aria-label')).toBe('Stop the task')
    expect(root().textContent).toBe('WorkingStop')
  })

  it.each([
    ['failed', 'Failed', 'text-danger-text', 'The service answered 500.'],
    ['failed', 'Failed', 'text-danger-text', 'The task was stopped.'],
    ['interrupted', 'Interrupted', 'text-warning-text', 'The task was interrupted.'],
  ] as const)('shows a %s task with its badge and %s: %s %s', (status, name, color, error) => {
    view.draw(<TaskStatus task={task({ status, error })} onStop={accept} />)
    expect(badge(name)?.classList.contains(color)).toBe(true)
    expect(root().textContent).toContain('generate')
    expect(live()?.textContent).toBe(`${name}${error}`)
    expect(button()).toBeNull()
  })

  it.each([
    ['idle', 'Idle', null],
    ['failed', 'Failed', 'The service answered 404.'],
  ] as const)('shows Out of date beside a %s task', (status, name, error) => {
    view.draw(<TaskStatus task={task({ status, error, outOfDate: true })} />)
    expect(badge('Out of date')?.classList.contains('text-warning-text')).toBe(true)
    expect(live()?.textContent).toBe(`${name}Out of date${error ?? ''}`)
  })

  const cycle = ['c_a1', 'c_b2', 'c_a1']
  const cycleLine = 'A chain of tasks makes a cycle: c_a1 -> c_b2 -> c_a1'

  it('shows the Cycle badge and the cycle line in the live region for an idle target', () => {
    view.draw(<TaskStatus task={task({ cycle })} />)
    expect(badge('Cycle')?.classList.contains('text-warning-text')).toBe(true)
    expect(live()?.textContent).toBe(`IdleCycle${cycleLine}`)
    expect(root().textContent).toBe(`IdleCycle${cycleLine}`)
    expect(live()?.querySelector('p')?.classList.contains('text-fg')).toBe(true)
  })

  it('shows the Cycle badge and the error one time, with no cycle line, for a failed task', () => {
    const error = 'The write through the reference "next" enters a cycle: c_a1 -> c_b2 -> c_a1.'
    view.draw(<TaskStatus task={task({ status: 'failed', event: 'changed', error, cycle })} />)
    expect(live()?.textContent).toBe(`FailedCycle${error}`)
    expect(root().textContent).not.toContain('A chain of tasks makes a cycle')
  })

  it.each([
    ['null', null],
    ['empty', []],
  ] as const)('shows no Cycle badge and no cycle line when the cycle is %s', (_name, ids) => {
    view.draw(<TaskStatus task={task({ cycle: ids })} />)
    expect(root().textContent).toBe('Idle')
  })

  it('puts the Cycle badge after Out of date', () => {
    view.draw(<TaskStatus task={task({ outOfDate: true, cycle })} />)
    expect(live()?.textContent).toBe(`IdleOut of dateCycle${cycleLine}`)
  })

  it('has no Stop with no onStop', () => {
    view.draw(<TaskStatus task={working} />)
    expect(button()).toBeNull()
  })

  it('keeps the progress and Stop outside the live region', () => {
    view.draw(<TaskStatus task={working} onStop={accept} />)
    expect(view.container.querySelectorAll('[role="status"]')).toHaveLength(1)
    expect(live()?.textContent).toBe('Working')
    expect(live()?.contains(button())).toBe(false)
    expect(live()?.querySelector('[data-spinner]')).not.toBeNull()
  })

  it('shows no progress when the task does not work', () => {
    view.draw(<TaskStatus task={task({ status: 'failed', progress: 'Asking the service' })} />)
    expect(root().textContent).not.toContain('Asking the service')
  })

  it('shows the loading state of Stop until the outcome, and ignores a second press', async () => {
    const { onStop, answer } = held()
    view.draw(<TaskStatus task={working} onStop={onStop} />)
    await press()
    expect(button()?.getAttribute('aria-busy')).toBe('true')
    await press()
    expect(onStop).toHaveBeenCalledOnce()
    await answer({ ok: true })
    expect(button()?.hasAttribute('aria-busy')).toBe(false)
    expect(live()?.textContent).toBe('Working')
  })

  it.each([
    [
      'invalid',
      [{ message: 'The task of this component does not work.' }],
      'The task of this component does not work.',
    ],
    ['invalid', [], 'The workbench refused the change.'],
    ['unknown-type', [], 'The workbench refused the change.'],
    ['not-running', [], 'The workbench does not run. Start it, and try again.'],
    ['not-permitted', [], 'This page cannot send changes.'],
    ['failed', [], 'The workbench failed to apply the change.'],
    ['unknown', [], 'The connection ended before an answer. Look at the task after it connects.'],
  ] as const)('says why a stop is refused (%s) in the live region', async (reason, problems, text) => {
    view.draw(<TaskStatus task={working} onStop={() => Promise.resolve({ ok: false, reason, problems })} />)
    await press()
    expect(live()?.textContent).toBe(`WorkingThe task is not stopped. ${text}`)
    expect(button()?.hasAttribute('aria-busy')).toBe(false)
  })

  it('removes the refusal at a new status and at a new press', async () => {
    const { onStop, answer } = held()
    const refusal: Outcome = { ok: false, reason: 'failed', problems: [] }
    view.draw(<TaskStatus task={working} onStop={onStop} />)
    await press()
    await answer(refusal)
    await press()
    expect(live()?.textContent).toBe('Working')
    await answer(refusal)
    view.draw(<TaskStatus task={stopped} onStop={onStop} />)
    expect(live()?.textContent).toBe('FailedThe task was stopped.')
    view.draw(<TaskStatus task={working} onStop={onStop} />)
    expect(live()?.textContent).toBe('Working')
  })

  it('moves the focus to its root when the task stops working while Stop has the focus', () => {
    view.draw(<TaskStatus task={working} onStop={accept} />)
    expect(root().getAttribute('tabindex')).toBe('-1')
    button()?.focus()
    view.draw(<TaskStatus task={stopped} onStop={accept} />)
    expect(document.activeElement).toBe(root())
    expect(live()?.textContent).toBe('FailedThe task was stopped.')
  })

  it('keeps the focus elsewhere when Stop does not have it', () => {
    view.draw(<TaskStatus task={working} onStop={accept} />)
    view.draw(<TaskStatus task={stopped} onStop={accept} />)
    expect(document.activeElement).toBe(document.body)
  })
})
