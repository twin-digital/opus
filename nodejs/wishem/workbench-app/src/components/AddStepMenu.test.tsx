// The waits: the menu opens or closes, each at most 2000 ms in a test of 5000 ms (expected under 100 ms).
import type { Id } from '@thrashplay/wishem-core'
import {
  actions,
  ASSET_TYPE,
  FILE_TYPE,
  GENERATE_TYPE,
  type Plan,
  type StageType,
} from '@thrashplay/wishem-image-pipeline'
import { act } from 'react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { useRender } from '../test/render.js'
import { pressAndSettle } from '../test/drive.js'
import { ASSET, FLIP_TYPE, stateOf, viewOfState } from '../test/pipeline.js'
import { AddStepMenu, type AddStepMenuProps } from './AddStepMenu.js'

const state = stateOf()
const WAIT = { timeout: 2000 }

describe('AddStepMenu', () => {
  const screen = useRender()
  const run = vi.fn((_plan: Plan): Promise<string | undefined> => Promise.resolve(undefined))
  const onSelect = vi.fn()

  beforeEach(() => {
    run.mockReset()
    onSelect.mockReset()
  })

  const draw = (props: Partial<AddStepMenuProps> = {}) => {
    screen.draw(
      <AddStepMenu
        pipeline={viewOfState(state)}
        state={state}
        onSelect={onSelect}
        run={run}
        disabled={false}
        {...props}
      />,
    )
  }
  const trigger = () => screen.container.querySelector('button') as HTMLButtonElement
  const items = () => Array.from(document.querySelectorAll<HTMLElement>('[role="menuitem"]'))
  const open = async () => {
    await pressAndSettle(trigger())
    await vi.waitFor(() => {
      expect(items().length).toBeGreaterThan(0)
    }, WAIT)
  }
  const choose = async (label: string) => {
    await open()
    await pressAndSettle(items().find((item) => item.textContent === label) as HTMLElement)
  }

  it('lists the types of Wishem, then those of the project in the order of the definitions, and not Pipeline', async () => {
    draw()
    expect(trigger().textContent).toBe('Add step▾')
    await open()
    expect(items().map((item) => item.textContent)).toEqual(['File', 'Flip', 'Blur'])
    act(() => {
      items()[0].dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }))
    })
  })

  it('lists File, Asset, and Generate first, in this order', async () => {
    const offered = (componentType: Id, label: string): StageType => ({
      ...(state.stageTypes.find((type) => type.label === 'File') as StageType),
      componentType,
      label,
    })
    // The order of the loaded files.
    const stageTypes = [
      offered(ASSET_TYPE, 'Asset'),
      offered(FILE_TYPE, 'File'),
      offered(GENERATE_TYPE, 'Generate'),
      ...state.stageTypes.filter((type) => !type.builtIn),
    ]
    draw({ state: { ...state, stageTypes } })

    await open()

    expect(items().map((item) => item.textContent)).toEqual(['File', 'Asset', 'Generate', 'Flip', 'Blur'])
    act(() => {
      items()[0].dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }))
    })
  })

  it('runs the plan of addStage and selects the new stage', async () => {
    draw()
    await choose('Flip')
    const plan = run.mock.calls[0][0] as Extract<Plan, { ok: true }>
    expect(plan.made.component).toMatch(/^c_[0-9a-f-]{36}$/)
    expect(plan).toEqual(actions.addStage(state, { asset: ASSET, type: FLIP_TYPE }, () => plan.made.component))
    expect(onSelect).toHaveBeenCalledExactlyOnceWith(plan.made.component)
  })

  it('selects nothing and shows the problem of a refusal', async () => {
    run.mockResolvedValueOnce('The entity is gone.')
    draw()
    await choose('File')
    expect((run.mock.calls[0][0] as Extract<Plan, { ok: true }>).inputs).toHaveLength(2)
    expect(onSelect).not.toHaveBeenCalled()
    expect(screen.container.querySelector('[role="alert"]')?.textContent).toBe('Not saved. The entity is gone.')
  })

  it('is disabled with no input port', () => {
    draw({ disabled: true })
    expect(trigger().disabled).toBe(true)
  })
})
