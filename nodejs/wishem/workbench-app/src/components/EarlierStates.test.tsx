// The waits: none.
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { heldRun, pressAndSettle } from '../test/drive.js'
import { hashOf } from '../test/pipeline.js'
import { useRender } from '../test/render.js'
import type { ListedState, StatesRead } from '../tools/use-pipeline-states.js'
import { EarlierStates, timeOf, type EarlierStatesProps } from './EarlierStates.js'

const at = (day: number, hour: number, minute: number) => new Date(2026, 11, day, hour, minute).toISOString()

const state = (key: string, digit: number, extra: Partial<ListedState> = {}): ListedState => ({
  key,
  at: at(13, 13, 47),
  active: hashOf(digit),
  size: {},
  entity: 'e_hero',
  pipeline: { component: 'c_result', fields: {} },
  stages: [],
  current: false,
  changes: [],
  ...extra,
})

const NOW = state('now', 1, { current: true, at: at(14, 9, 5) })
const FLIP = state('flip', 2, { changes: ['Flip added'] })
const OLD = state('old', 3, { at: at(12, 18, 20) })

describe('timeOf', () => {
  it('formats the local time as D MMM, HH:mm', () => {
    expect(timeOf(at(13, 13, 47))).toBe('13 Dec, 13:47')
    expect(timeOf(at(2, 4, 5))).toBe('2 Dec, 04:05')
  })
})

describe('EarlierStates', () => {
  const screen = useRender()
  const onRestore = vi.fn((_state: ListedState): Promise<string | undefined> => Promise.resolve(undefined))
  const onRetry = vi.fn()
  const onCollect = vi.fn()

  beforeEach(() => {
    onRestore.mockReset()
    onRestore.mockResolvedValue(undefined)
    onRetry.mockReset()
    onCollect.mockReset()
  })

  const ready = (...states: ListedState[]): StatesRead => ({ status: 'ready', states })
  const draw = (props: Partial<EarlierStatesProps> = {}) => {
    screen.draw(
      <EarlierStates
        read={ready(NOW, FLIP, OLD)}
        bytesUrl={(hash) => `bytes/${hash}`}
        disabled={false}
        onRestore={onRestore}
        onRetry={onRetry}
        {...props}
      />,
    )
  }
  const rows = () => Array.from(screen.container.querySelectorAll('[role="list"][aria-label="Earlier states"] > li'))
  const button = (name: string) =>
    Array.from(screen.container.querySelectorAll('button')).find(
      (candidate) => (candidate.getAttribute('aria-label') ?? candidate.textContent) === name,
    )

  it('shows a spinner with Reading states while it reads', () => {
    draw({ read: { status: 'loading' } })
    const status = screen.container.querySelector('[role="status"]')
    expect(status?.textContent).toBe('Reading states')
    expect(status?.querySelector('svg, [data-spinner]')).not.toBeNull()
    expect(rows()).toHaveLength(0)
  })

  it('shows the error callout with Try again for a failed read', async () => {
    draw({ read: { status: 'error' } })
    expect(screen.container.textContent).toContain('The earlier states could not be read.')
    await pressAndSettle(button('Try again') as HTMLElement)
    expect(onRetry).toHaveBeenCalledOnce()
  })

  it('shows the empty text when the asset has only its current state', () => {
    draw({ read: ready(NOW) })
    expect(screen.container.textContent).toContain('No earlier states. Each change of this image adds one.')
    expect(rows()).toHaveLength(0)
  })

  it('shows one row for each state but the current one, with the picture, the time, and the changes', () => {
    draw()
    expect(rows()).toHaveLength(2)
    expect(rows()[0]?.textContent).toContain('13 Dec, 13:47')
    expect(rows()[0]?.textContent).toContain('Flip added')
    expect(rows()[0]?.querySelector('img')?.getAttribute('src')).toBe(`bytes/${hashOf(2)}`)
    expect(rows()[1]?.textContent).toContain('12 Dec, 18:20')
  })

  it('gives each Restore the name Restore the state of <time>', () => {
    draw()
    expect(button('Restore the state of 13 Dec, 13:47')?.textContent).toBe('Restore')
    expect(button('Restore the state of 12 Dec, 18:20')).toBeDefined()
  })

  it('shows Bytes missing and a disabled Restore for a state with missing bytes', () => {
    draw({ read: ready(NOW, state('gone', 4, { missing: true })) })
    expect(rows()[0]?.textContent).toContain('Bytes missing')
    expect((button('Restore the state of 13 Dec, 13:47') as HTMLButtonElement).disabled).toBe(true)
  })

  it('disables each Restore with the prop disabled', () => {
    draw({ disabled: true })
    const buttons = rows().map((row) => row.querySelector('button') as HTMLButtonElement)
    expect(buttons.map((found) => found.disabled)).toEqual([true, true])
  })

  it('restores the state of the row, shows the loading state, and disables each other Restore', async () => {
    const held = heldRun()
    draw({ onRestore: held.run })
    await pressAndSettle(button('Restore the state of 13 Dec, 13:47') as HTMLElement)
    expect(held.run).toHaveBeenCalledExactlyOnceWith(FLIP)
    const first = button('Restore the state of 13 Dec, 13:47') as HTMLButtonElement
    const second = button('Restore the state of 12 Dec, 18:20') as HTMLButtonElement
    expect(first.getAttribute('aria-busy')).toBe('true')
    expect(second.disabled).toBe(true)
    await held.end()
    expect(first.getAttribute('aria-busy')).toBeNull()
    expect(second.disabled).toBe(false)
  })

  it('shows Not restored with the problem of a refused restore, in the row', async () => {
    onRestore.mockResolvedValue('A stage works. Try again after the run.')
    draw()
    await pressAndSettle(button('Restore the state of 12 Dec, 18:20') as HTMLElement)
    expect(rows()[1]?.querySelector('[role="alert"]')?.textContent).toBe(
      'Not restored. A stage works. Try again after the run.',
    )
    expect(rows()[0]?.querySelector('[role="alert"]')).toBeNull()
  })

  it('starts in the state restoring for the style guide', () => {
    draw({ initial: { state: 'restoring', row: 1 } })
    expect(button('Restore the state of 12 Dec, 18:20')?.getAttribute('aria-busy')).toBe('true')
  })

  it('starts in the state not restored for the style guide', () => {
    draw({ initial: { state: 'not-restored', row: 0, reason: 'No.' } })
    expect(screen.container.querySelector('[role="alert"]')?.textContent).toBe('Not restored. No.')
  })

  it('moves the focus to the first Restore of the new list after a restore', async () => {
    draw()
    const press = button('Restore the state of 13 Dec, 13:47') as HTMLButtonElement
    press.focus()
    await pressAndSettle(press)
    draw({ read: ready({ ...FLIP, current: true }, { ...NOW, current: false }, OLD) })
    expect(document.activeElement).toBe(button('Restore the state of 14 Dec, 09:05'))
  })

  it('moves the focus to the item Earlier states when the new list has no row', async () => {
    screen.draw(
      <div data-layout=''>
        <button data-earlier-item=''>Earlier states</button>
        <EarlierStates
          read={ready(NOW, FLIP)}
          bytesUrl={(hash) => `bytes/${hash}`}
          disabled={false}
          onRestore={onRestore}
          onRetry={onRetry}
        />
      </div>,
    )
    await pressAndSettle(button('Restore the state of 13 Dec, 13:47') as HTMLElement)
    screen.draw(
      <div data-layout=''>
        <button data-earlier-item=''>Earlier states</button>
        <EarlierStates
          read={ready({ ...FLIP, current: true })}
          bytesUrl={(hash) => `bytes/${hash}`}
          disabled={false}
          onRestore={onRestore}
          onRetry={onRetry}
        />
      </div>,
    )
    expect(document.activeElement?.getAttribute('data-earlier-item')).toBe('')
  })

  it('moves no focus after a refused restore', async () => {
    onRestore.mockResolvedValue('No.')
    draw()
    const press = button('Restore the state of 13 Dec, 13:47') as HTMLButtonElement
    press.focus()
    await pressAndSettle(press)
    draw({ read: ready(NOW, FLIP, OLD) })
    expect(document.activeElement).toBe(press)
  })

  it('has the button Collect garbage... only with onCollect', async () => {
    draw()
    expect(button('Collect garbage...')).toBeUndefined()
    draw({ onCollect })
    await pressAndSettle(button('Collect garbage...') as HTMLElement)
    expect(onCollect).toHaveBeenCalledOnce()
  })

  it('disables Collect garbage... with the prop disabled', () => {
    draw({ onCollect, disabled: true })
    expect((button('Collect garbage...') as HTMLButtonElement).disabled).toBe(true)
  })
})
