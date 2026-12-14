// The waits: none.
import { describe, expect, it, vi } from 'vitest'
import { useRender } from '../test/render.js'
import { pressAndSettle } from '../test/drive.js'
import { stage, stateOf, viewOfState } from '../test/pipeline.js'
import { badgeOf, countText, StageRow, StageRowControls, type StageRowControlsProps } from './StageRow.js'

const [view] = viewOfState(stateOf({ stages: [stage('c_a', 'Flip')] })).stages

describe('the badge and the count of a row', () => {
  it.each([
    [{ status: 'working', outOfDate: true, enabled: false }, 'Working'],
    [{ status: 'failed', outOfDate: true, enabled: false }, 'Failed'],
    [{ status: 'idle', outOfDate: true, enabled: false }, 'Out of date'],
    [{ status: 'interrupted', outOfDate: true, enabled: true }, 'Out of date'],
    [{ status: 'idle', outOfDate: false, enabled: false }, 'Off'],
    [{ status: 'idle', outOfDate: false, enabled: true }, undefined],
  ] as const)('%o gives %s', (row, badge) => {
    expect(badgeOf(row)).toBe(badge)
  })

  it.each([
    [0, 'No picture'],
    [1, '1 picture'],
    [3, '3 pictures'],
  ])('%i pictures give %s', (count, text) => {
    expect(countText(count)).toBe(text)
  })
})

describe('StageRow', () => {
  const screen = useRender()
  const option = () => screen.container.querySelector('[role="option"]') as HTMLElement

  const draw = (props: Partial<Parameters<typeof StageRow>[0]> = {}) => {
    screen.draw(
      <StageRow
        name='Flip'
        typeLabel='Flip'
        count={3}
        badge='Out of date'
        selected={false}
        index={0}
        onSelect={() => undefined}
        onKeyDown={() => undefined}
        {...props}
      />,
    )
  }

  it('shows the name, the label of the type, the count, and the badge', () => {
    draw({ name: 'Flip 2' })
    expect(option().textContent).toBe('Flip 2FlipOut of date3 pictures')
  })

  it('is selected and in the tab order only when selected', () => {
    draw()
    expect([option().getAttribute('aria-selected'), option().tabIndex]).toEqual(['false', -1])
    draw({ selected: true })
    expect([option().getAttribute('aria-selected'), option().tabIndex]).toEqual(['true', 0])
  })

  it('takes three grid lines: the name, the count, and the line of an alert', () => {
    draw({ index: 1 })
    expect(option().style.gridRow).toBe('4 / span 3')
    expect(option().classList).toContain('grid-rows-subgrid')
  })

  it('tells a click', async () => {
    const onSelect = vi.fn()
    draw({ onSelect })
    await pressAndSettle(option())
    expect(onSelect).toHaveBeenCalledOnce()
  })

  it('shows no type label and no badge with none', () => {
    draw({ name: 'Result', typeLabel: undefined, badge: undefined, count: 1 })
    expect(option().textContent).toBe('Result1 picture')
  })
})

describe('StageRowControls', () => {
  const screen = useRender()
  const button = (name: string) =>
    screen.container.querySelector<HTMLButtonElement>(`button[aria-label="${name}"]`) as HTMLButtonElement
  const box = () => screen.container.querySelector('input[type="checkbox"]') as HTMLInputElement
  const done = () => Promise.resolve(undefined)

  const draw = (props: Partial<StageRowControlsProps> = {}) => {
    screen.draw(
      <StageRowControls
        stage={view.component}
        name='Flip'
        enabled
        first={false}
        last={false}
        index={1}
        disabled={false}
        onEnabled={done}
        onMove={done}
        onRemove={done}
        {...props}
      />,
    )
  }

  it('has the check box and the three buttons with the name of the stage', () => {
    draw()
    expect(box().labels?.[0]?.textContent).toBe('Flip on')
    expect(box().checked).toBe(true)
    for (const name of ['Move Flip up', 'Move Flip down', 'Remove Flip']) {
      expect(button(name).disabled).toBe(false)
    }
  })

  it('disables Move up of the first row and Move down of the last row', () => {
    draw({ first: true })
    expect([button('Move Flip up').disabled, button('Move Flip down').disabled]).toEqual([true, false])
    draw({ last: true })
    expect([button('Move Flip up').disabled, button('Move Flip down').disabled]).toEqual([false, true])
  })

  it('disables each control with no input port', () => {
    draw({ disabled: true })
    expect(box().disabled).toBe(true)
    for (const name of ['Move Flip up', 'Move Flip down', 'Remove Flip']) {
      expect(button(name).disabled).toBe(true)
    }
  })

  it('shows the problem of a refusal in a grid line below the line of the count and the buttons', async () => {
    draw({ onRemove: () => Promise.resolve('No.') })
    await pressAndSettle(button('Remove Flip'))
    const controls = screen.container.querySelector('[data-stage-controls]') as HTMLElement
    const [buttons, problem] = Array.from(controls.children)
    expect(controls.style.gridRow).toBe('5 / span 2')
    expect(controls.classList).toContain('grid-rows-subgrid')
    expect(buttons.contains(button('Remove Flip'))).toBe(true)
    expect(buttons.querySelector('[role="alert"]')).toBeNull()
    expect(problem.textContent).toBe('Not saved. No.')
  })

  it('tells each change', async () => {
    const calls: unknown[] = []
    const record = (value: unknown) => {
      calls.push(value)
      return done()
    }
    draw({ onEnabled: record, onMove: record, onRemove: () => record('remove') })
    await pressAndSettle(box())
    await pressAndSettle(button('Move Flip up'))
    await pressAndSettle(button('Move Flip down'))
    await pressAndSettle(button('Remove Flip'))
    expect(calls).toEqual([false, 'up', 'down', 'remove'])
  })
})
