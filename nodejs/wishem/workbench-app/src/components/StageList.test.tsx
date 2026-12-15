// The waits: none.
import { actions, type PipelineState, type Plan } from '@thrashplay/wishem-image-pipeline'
import { act } from 'react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { useRender } from '../test/render.js'
import { heldRun, keyDown, loseFocus, pressAndSettle } from '../test/drive.js'
import { ASSET, pictures, RESULT, stage, stateOf, viewOfState } from '../test/pipeline.js'
import { StageList, type StageListProps } from './StageList.js'

const file = stage('c_a', 'File', { output: pictures(1) })
const flip = stage('c_b', 'Flip', { output: pictures(1, 2, 3) })
const blur = stage('c_c', 'Blur', {}, false)
const two = stateOf({ stages: [file, flip] })
const three = stateOf({ stages: [file, flip, blur] })
const noId = () => 'c_new'
const working = { status: 'working', digest: 'd1' }

describe('StageList', () => {
  const screen = useRender()
  const run = vi.fn((_plan: Plan): Promise<string | undefined> => Promise.resolve(undefined))
  const onSelect = vi.fn()

  beforeEach(() => {
    run.mockReset()
    onSelect.mockReset()
  })

  const draw = (state: PipelineState, props: Partial<StageListProps> = {}) => {
    screen.draw(
      <StageList
        pipeline={viewOfState(state)}
        state={state}
        selected={undefined}
        onSelect={onSelect}
        run={run}
        disabled={false}
        {...props}
      />,
    )
  }

  const list = () => screen.container.querySelector('[role="listbox"]') as HTMLElement
  const options = () => Array.from(list().querySelectorAll<HTMLElement>('[role="option"]'))
  const names = () => options().map((option) => option.querySelector('[data-row-name]')?.textContent)
  const badges = () => options().map((option) => option.querySelector('[data-row-badge]')?.textContent)
  const selected = () => options().map((option) => option.getAttribute('aria-selected') === 'true')
  const button = (name: string) =>
    screen.container.querySelector<HTMLButtonElement>(`button[aria-label="${name}"]`) as HTMLButtonElement
  const box = (name: string) =>
    Array.from(screen.container.querySelectorAll<HTMLInputElement>('input[type="checkbox"]')).find(
      (input) => input.labels?.[0]?.textContent === `${name} on`,
    ) as HTMLInputElement
  const alerts = () => Array.from(screen.container.querySelectorAll('[role="alert"]')).map((a) => a.textContent)
  const said = () => screen.container.querySelector('[data-stage-news]')?.textContent

  it('lists the stages in their order and then the row Result, in the list Stages', () => {
    draw(two)
    expect(list().getAttribute('aria-label')).toBe('Stages')
    expect(names()).toEqual(['File', 'Flip', 'Result'])
    expect(options().map((option) => option.textContent)).toEqual([
      'FileFlipOut of date1 picture',
      'FlipFlipOut of date3 pictures',
      'ResultOut of dateNo picture',
    ])
  })

  it('shows the one row Result for a pipeline with no stage', () => {
    draw(stateOf())
    expect(names()).toEqual(['Result'])
    expect(screen.container.querySelectorAll('input, button[aria-label]')).toHaveLength(0)
  })

  it('shows only the badge Working for a stage that works and is out of date', () => {
    draw(stateOf({ stages: [flip], tasks: { c_b: working, [RESULT]: working } }))
    expect(badges()).toEqual(['Working', 'Working'])
  })

  it('shows Off for a stage that is turned off and current', () => {
    const state = stateOf({ stages: [blur] })
    const pipeline = viewOfState(state)
    draw(state, { pipeline: { ...pipeline, stages: [{ ...pipeline.stages[0], outOfDate: false }] } })
    expect(badges()[0]).toBe('Off')
  })

  it('selects Result at first, and the row of the given stage', () => {
    draw(two)
    expect(selected()).toEqual([false, false, true])
    draw(two, { selected: 'c_b' })
    expect(selected()).toEqual([false, true, false])
    draw(two, { selected: 'c_gone' })
    expect(selected()).toEqual([false, false, true])
  })

  it('selects a row with a click', async () => {
    draw(two)
    await pressAndSettle(options()[1])
    expect(onSelect).toHaveBeenLastCalledWith('c_b')
    await pressAndSettle(options()[2])
    expect(onSelect).toHaveBeenLastCalledWith(RESULT)
  })

  it('moves the selection and the focus with the arrows, and stops at each end', () => {
    draw(two, { selected: 'c_b' })
    act(() => {
      options()[1].focus()
    })
    keyDown(options()[1], 'ArrowDown')
    expect(onSelect).toHaveBeenLastCalledWith(RESULT)
    expect(document.activeElement).toBe(options()[2])
    keyDown(options()[1], 'ArrowUp')
    expect(onSelect).toHaveBeenLastCalledWith('c_a')
    expect(document.activeElement).toBe(options()[0])
    onSelect.mockClear()
    keyDown(options()[0], 'ArrowUp')
    keyDown(options()[2], 'ArrowDown')
    expect(onSelect).not.toHaveBeenCalled()
  })

  it('holds no control in the list, and each control of each stage outside it', () => {
    draw(two)
    expect(list().querySelectorAll('input, button')).toHaveLength(0)
    for (const name of ['File', 'Flip']) {
      expect(box(name)).toBeDefined()
      for (const label of [`Move ${name} up`, `Move ${name} down`, `Remove ${name}`]) {
        expect(button(label)).not.toBeNull()
      }
    }
    expect(box('Result')).toBeUndefined()
    expect(button('Remove Result')).toBeNull()
    expect(button('Move File up').disabled).toBe(true)
    expect(button('Move Flip down').disabled).toBe(true)
  })

  it('runs the plan of removeStage', async () => {
    draw(two)
    await pressAndSettle(button('Remove Flip'))
    expect(run).toHaveBeenCalledExactlyOnceWith(actions.removeStage(two, { asset: ASSET, stage: 'c_b' }, noId))
  })

  it('runs the plan of setStage', async () => {
    draw(two)
    await pressAndSettle(box('Flip'))
    expect(run).toHaveBeenCalledExactlyOnceWith(
      actions.setStage(two, { asset: ASSET, stage: 'c_b', enabled: false }, noId),
    )
  })

  it.each([
    ['Move Flip up', 0],
    ['Move Flip down', 2],
  ])('%s runs the plan of moveStage to the position %i', async (name, position) => {
    draw(three)
    await pressAndSettle(button(name))
    expect(run).toHaveBeenCalledExactlyOnceWith(
      actions.moveStage(three, { asset: ASSET, stage: 'c_b', position }, noId),
    )
  })

  it('disables a control while its plan runs, and shows the problem of a refusal at it', async () => {
    const held = heldRun()
    draw(two, { run: held.run })
    await pressAndSettle(button('Remove Flip'))
    expect(button('Remove Flip').getAttribute('aria-disabled')).toBe('true')
    await pressAndSettle(button('Remove Flip'))
    expect(held.run).toHaveBeenCalledOnce()
    await held.end('The entity is gone.')
    expect(button('Remove Flip').getAttribute('aria-disabled')).toBeNull()
    expect(alerts()).toEqual(['Not saved. The entity is gone.'])
  })

  it('disables the check box while its plan runs, and gives it the focus again', async () => {
    const held = heldRun()
    draw(two, { run: held.run })
    act(() => {
      box('Flip').focus()
    })
    await pressAndSettle(box('Flip'))
    expect(box('Flip').disabled).toBe(true)
    loseFocus()
    expect(document.activeElement).toBe(document.body)
    await held.end()
    expect(box('Flip').disabled).toBe(false)
    expect(document.activeElement).toBe(box('Flip'))
  })

  it('disables each control with no input port', () => {
    draw(two, { disabled: true })
    const controls = Array.from(screen.container.querySelectorAll<HTMLInputElement>('input, button'))
    expect(controls).toHaveLength(9)
    expect(controls.filter((control) => !control.disabled)).toEqual([])
  })

  const pressRemove = async (name: string) => {
    act(() => {
      button(`Remove ${name}`).focus()
    })
    await pressAndSettle(button(`Remove ${name}`))
  }

  it('gives the focus to the row that takes the place of a removed stage', async () => {
    draw(three, { selected: 'c_b' })
    await pressRemove('Flip')
    draw(stateOf({ stages: [file, blur] }), { selected: 'c_b' })
    expect(document.activeElement).toBe(options()[1])
    expect(onSelect).toHaveBeenLastCalledWith('c_c')
  })

  it('gives the focus to the row Result after a removal of the last stage, and keeps a different selection', async () => {
    draw(stateOf({ stages: [file] }), { selected: RESULT })
    await pressRemove('File')
    draw(stateOf(), { selected: RESULT })
    expect(names()).toEqual(['Result'])
    expect(document.activeElement).toBe(options()[0])
    expect(onSelect).not.toHaveBeenCalled()
  })

  it('moves no focus for a removal that is refused', async () => {
    run.mockResolvedValueOnce('No.')
    draw(two)
    await pressRemove('Flip')
    draw(stateOf({ stages: [file] }))
    expect(document.activeElement).toBe(document.body)
  })

  const pressMove = async (name: string) => {
    act(() => {
      button(name).focus()
    })
    await pressAndSettle(button(name))
  }

  it('keeps the focus on the same button of the moved row', async () => {
    draw(three)
    await pressMove('Move Blur up')
    loseFocus()
    draw(stateOf({ stages: [file, blur, flip] }))
    expect(names()).toEqual(['File', 'Blur', 'Flip', 'Result'])
    expect(document.activeElement).toBe(button('Move Blur up'))
  })

  it.each([
    ['Move Flip up', [flip, file], 'Move Flip down'],
    ['Move File down', [flip, file], 'Move File up'],
  ])('%s gives the focus to the other button when it is disabled', async (name, stages, other) => {
    draw(two)
    await pressMove(name)
    draw(stateOf({ stages }))
    expect(document.activeElement).toBe(button(other))
  })

  it('says a new state of a row one time', () => {
    draw(two, { pipeline: currentOf(two) })
    expect(said()).toBe('')
    const busy = stateOf({ stages: [file, flip], tasks: { c_b: working } })
    draw(busy, { pipeline: currentOf(busy) })
    expect(said()).toBe('Flip: Working')
    draw(busy, { pipeline: currentOf(busy) })
    expect(said()).toBe('Flip: Working')
    draw(two, { pipeline: currentOf(two) })
    expect(said()).toBe('')
    draw(two)
    expect(said()).toBe('File: Out of date. Flip: Out of date. Result: Out of date')
    expect(screen.container.querySelector('[data-stage-news]')?.getAttribute('role')).toBe('status')
  })

  it('has the button Add step', () => {
    draw(two)
    expect(screen.container.textContent).toContain('Add step')
  })

  describe('the item Earlier states', () => {
    const onEarlier = vi.fn()

    beforeEach(() => {
      onEarlier.mockReset()
    })

    const withEarlier = (count: number | undefined, selected = false, extra: Partial<StageListProps> = {}) => {
      draw(two, { earlier: { count, selected, onSelect: onEarlier }, ...extra })
    }
    const item = () => list().querySelector<HTMLElement>('[data-earlier-item]') as HTMLElement

    it('has no item with no earlier prop', () => {
      draw(two)
      expect(list().querySelector('[data-earlier-item]')).toBeNull()
    })

    it('is the last option of the list Stages, below Result, with the number of the earlier states', () => {
      withEarlier(2)
      expect(options()).toHaveLength(4)
      expect(options().at(-1)).toBe(item())
      expect(item().textContent).toBe('Earlier states(2)')
    })

    it('shows no number while the states are not read', () => {
      withEarlier(undefined)
      expect(item().textContent).toBe('Earlier states')
    })

    it('is selected alone when it is the selection', () => {
      withEarlier(1, true)
      expect(selected()).toEqual([false, false, false, true])
      expect(item().tabIndex).toBe(0)
      expect(options()[2]?.tabIndex).toBe(-1)
    })

    it('is not selected with a stage selected', () => {
      withEarlier(1)
      expect(selected()).toEqual([false, false, true, false])
      expect(item().tabIndex).toBe(-1)
    })

    it('selects with a click', async () => {
      withEarlier(1)
      await pressAndSettle(item())
      expect(onEarlier).toHaveBeenCalledOnce()
    })

    it('moves to it with arrow down from Result, and back with arrow up', () => {
      withEarlier(1)
      keyDown(options()[2], 'ArrowDown')
      expect(onEarlier).toHaveBeenCalledOnce()
      onSelect.mockReset()
      withEarlier(1, true)
      keyDown(item(), 'ArrowUp')
      expect(onSelect).toHaveBeenCalledExactlyOnceWith(RESULT)
      expect(document.activeElement).toBe(options()[2])
    })

    it('has no row below it for arrow down', () => {
      withEarlier(1, true)
      keyDown(item(), 'ArrowDown')
      expect(onEarlier).not.toHaveBeenCalled()
      expect(onSelect).not.toHaveBeenCalled()
    })
  })
})

/**
 * The pipeline of a state with no out-of-date row.
 */
function currentOf(state: PipelineState) {
  const view = viewOfState(state)
  return {
    ...view,
    stages: view.stages.map((each) => ({ ...each, outOfDate: false })),
    result: { ...view.result, outOfDate: false },
  }
}
