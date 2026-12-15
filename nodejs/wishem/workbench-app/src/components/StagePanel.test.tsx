// The waits: none.
import { actions, componentMark, type PipelineState, type Plan } from '@thrashplay/wishem-image-pipeline'
import { collectViews, stubViewTools, type ViewProps } from '@thrashplay/wishem-renderer-react'
import { act, createElement, type ReactNode } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { stubShowModal } from '../test/dialog.js'
import { useRender } from '../test/render.js'
import { heldRun, keyDown, loseFocus, pressAndSettle, typeInto } from '../test/drive.js'
import { ASSET, FLIP_TYPE, pictures, stage, stageTypes, stateOf, viewOfState } from '../test/pipeline.js'
import { guardViews } from '../view-guard.js'
import { StagePanel, type StagePanelProps } from './StagePanel.js'
import { stubSecrets } from '../test/fake-secrets.js'
import {
  fixed,
  follows,
  generateStage,
  referenceState,
  shipPipeline,
  type ReferenceStateOptions,
} from '../test/references.js'

const STAGE = 'c_a'

type Values = Parameters<typeof stage>[2]

interface Options {
  values?: Values
  task?: Record<string, unknown>
  /**
   * The stage type of `Flip` has a secret.
   */
  cost?: boolean
  price?: number
  action?: string
  /**
   * The mark `made`: of the stage now, of an older code of its type, or none.
   */
  made?: 'current' | 'old-code' | 'none'
}

const stateFor = ({ values = {}, task, cost = false, price, action, made = 'current' }: Options = {}) => {
  const types = stageTypes.map((type) =>
    type.componentType === FLIP_TYPE ?
      {
        ...type,
        cost,
        stage: {
          ...(price === undefined ? {} : { cost: price }),
          ...(action === undefined ? {} : { action }),
        },
      }
    : type,
  )
  const flip = types.find((type) => type.componentType === FLIP_TYPE) as (typeof types)[number]
  const first = stage(STAGE, 'Flip', values)
  const mark =
    made === 'none' ? undefined : componentMark(first, made === 'current' ? flip : { ...flip, code: 'fnv1a64-old' })
  const state = stateOf({
    stages: [stage(STAGE, 'Flip', { ...values, ...(mark === undefined ? {} : { made: mark }) })],
    tasks: task === undefined ? {} : { [STAGE]: { digest: 'd1', ...task } },
  })
  return { ...state, stageTypes: types }
}

const paid = (options: Options = {}) => stateFor({ cost: true, price: 0.02, action: 'Generate', ...options })
const two = { output: pictures(1, 2), runs: pictures(1, 2) }
const failed = (error: string) => ({ status: 'failed', error })
const noId = () => 'c_new'

describe('StagePanel', () => {
  const screen = useRender()
  const run = vi.fn((_plan: Plan): Promise<string | undefined> => Promise.resolve(undefined))
  const renderView = vi.fn((_component: string): ReactNode | undefined => undefined)
  const renderSetting = vi.fn((component: string, field: string): ReactNode => (
    <p data-setting=''>{`${component} ${field}`}</p>
  ))

  const viewFields = vi.fn((_component: string): readonly string[] => [])

  beforeEach(() => {
    viewFields.mockReset().mockReturnValue([])
    run.mockReset()
    renderView.mockReset()
    renderSetting.mockClear()
  })

  const draw = (state: PipelineState, props: Partial<StagePanelProps> = {}) => {
    const pipeline = viewOfState(state)
    screen.draw(
      <StagePanel
        pipeline={pipeline}
        stage={pipeline.stages[0]}
        state={state}
        run={run}
        disabled={false}
        bytesUrl={(hash) => `bytes/${hash}`}
        renderView={renderView}
        renderSetting={renderSetting}
        viewFields={viewFields}
        {...props}
      />,
    )
  }
  const text = () => screen.container.textContent
  const buttons = () => Array.from(screen.container.querySelectorAll<HTMLButtonElement>('button'))
  const names = () => buttons().map((each) => each.getAttribute('aria-label') ?? each.textContent)
  const button = (name: string) =>
    buttons().find((each) => (each.getAttribute('aria-label') ?? each.textContent) === name) as HTMLButtonElement
  const nameField = () =>
    Array.from(screen.container.querySelectorAll('input')).find(
      (input) => input.labels?.[0]?.textContent === 'Name',
    ) as HTMLInputElement
  const runNames = () => names().filter((name) => name.startsWith('Generate') || name.startsWith('Run again'))
  const alert = () => screen.container.querySelector('[role="alert"]')?.textContent
  const CHANGED = 'The stage type changed after the last run.'

  describe('the head', () => {
    it('shows the name, the label of the type, and the badge of the state', () => {
      draw(stateFor({ values: { name: 'Mirror' }, made: 'none' }))
      expect(nameField().value).toBe('Mirror')
      expect(screen.container.querySelector('[data-stage-type]')?.textContent).toBe('Flip')
      expect(screen.container.querySelector('[data-stage-badge]')?.textContent).toBe('Out of date')
      expect(screen.container.querySelector('[role="group"]')?.getAttribute('aria-label')).toBe('Mirror')
    })

    it('shows costs money for a stage that costs money only', () => {
      draw(paid())
      expect(text()).toContain('costs money')
      draw(stateFor())
      expect(text()).not.toContain('costs money')
    })

    it('runs the plan of a rename at Enter', async () => {
      const state = stateFor()
      draw(state)
      typeInto(nameField(), 'Mirror')
      await act(async () => {
        keyDown(nameField(), 'Enter')
        await Promise.resolve()
      })
      expect(run).toHaveBeenCalledExactlyOnceWith(
        actions.setStage(state, { asset: ASSET, stage: STAGE, name: 'Mirror' }, noId),
      )
    })

    it('runs the plan of a rename at blur, and no plan with no change', async () => {
      draw(stateFor())
      await act(async () => {
        nameField().focus()
        nameField().blur()
        await Promise.resolve()
      })
      expect(run).not.toHaveBeenCalled()
      typeInto(nameField(), 'Mirror')
      await act(async () => {
        nameField().focus()
        nameField().blur()
        await Promise.resolve()
      })
      expect(run).toHaveBeenCalledOnce()
    })

    it('disables the name while its plan runs, shows the refusal, and gives it the focus again', async () => {
      const held = heldRun()
      draw(stateFor(), { run: held.run })
      act(() => {
        nameField().focus()
      })
      typeInto(nameField(), 'Mirror')
      await act(async () => {
        keyDown(nameField(), 'Enter')
        await Promise.resolve()
      })
      expect(nameField().disabled).toBe(true)
      loseFocus()
      expect(document.activeElement).toBe(document.body)
      await held.end('The name is refused.')
      expect(nameField().disabled).toBe(false)
      expect(document.activeElement).toBe(nameField())
      expect(alert()).toBe('Not saved. The name is refused.')
      expect(nameField().value).toBe('Mirror')
    })

    it('shows the problem of the action for an empty name', async () => {
      run.mockImplementation((plan) => Promise.resolve(plan.ok ? undefined : plan.problem))
      draw(stateFor())
      typeInto(nameField(), '')
      await act(async () => {
        keyDown(nameField(), 'Enter')
        await Promise.resolve()
      })
      expect(alert()).toBe('Not saved. The name of a stage is empty.')
    })

    it('shows the stored name of a different stage, and not the first text of the field', () => {
      draw(stateFor())
      typeInto(nameField(), 'Mirror')
      const other = stateOf({ stages: [stage('c_b', 'Blur')] })
      draw(other)
      expect(nameField().value).toBe('Blur')
    })
  })

  describe('the run', () => {
    it('shows the status with the progress and Stop while the task works, and no run button', async () => {
      const state = paid({ task: { status: 'working', progress: '1 of 1' } })
      draw(state)
      expect(text()).toContain('Working')
      expect(text()).toContain('1 of 1')
      expect(runNames()).toEqual([])
      await pressAndSettle(button('Stop'))
      expect(run).toHaveBeenCalledExactlyOnceWith(actions.stopStage(state, { asset: ASSET, stage: STAGE }))
      const plan = run.mock.calls[0][0]
      expect(plan.ok && plan.inputs).toEqual([{ type: 'tasks/stop', payload: { component: STAGE } }])
    })

    it('shows the run button with action and price for a stage that costs money and is out of date', async () => {
      const state = paid({ made: 'none' })
      draw(state)
      expect(runNames()).toEqual(['Generate · about $0.02'])
      await pressAndSettle(button('Generate · about $0.02'))
      expect(run).toHaveBeenCalledExactlyOnceWith(actions.runStage(state, { asset: ASSET, stage: STAGE }, noId))
      const plan = run.mock.calls[0][0]
      expect(plan.ok && plan.inputs).toEqual([{ type: 'update/send', payload: { component: STAGE, name: 'run' } }])
    })

    it('shows the run button of a current stage that costs money, with no price for a type with no cost', () => {
      draw(stateFor({ cost: true, action: 'Generate' }))
      expect(runNames()).toEqual(['Generate'])
    })

    it('shows Run again for a stage that costs money with no action', () => {
      draw(stateFor({ cost: true }))
      expect(runNames()).toEqual(['Run again'])
    })

    it('ends the label Run again of a stage that does not cost money with the price of its type', () => {
      draw(stateFor({ price: 0.02, action: 'Generate', task: failed('No.') }))
      expect(runNames()).toEqual(['Run again · about $0.02'])
    })

    it('shows the error and Run again after a failed run', async () => {
      const state = stateFor({ task: failed('The picture is not a PNG file.') })
      draw(state)
      expect(text()).toContain('The picture is not a PNG file.')
      await pressAndSettle(button('Run again'))
      expect(run).toHaveBeenCalledExactlyOnceWith(actions.runStage(state, { asset: ASSET, stage: STAGE }, noId))
    })

    it('shows Run again after a stopped run', () => {
      draw(stateFor({ task: { status: 'interrupted' } }))
      expect(runNames()).toEqual(['Run again'])
    })

    it('shows the problem of the stage, and Run again', () => {
      draw(stateFor({ values: { problem: 'One picture failed.' } }))
      expect(text()).toContain('One picture failed.')
      expect(runNames()).toEqual(['Run again'])
    })

    it('shows no run button for a current stage that does not cost money', () => {
      draw(stateFor())
      expect(runNames()).toEqual([])
    })

    it('shows the text of a changed stage type, with the run button and Keep the output', () => {
      draw(paid({ made: 'old-code', values: two }))
      expect(text()).toContain(CHANGED)
      expect(names()).toContain('Keep the output')
      expect(runNames()).toEqual(['Generate · about $0.02'])
    })

    it('shows no text of a changed stage type for a current stage and for a new stage', () => {
      draw(paid())
      expect(text()).not.toContain(CHANGED)
      draw(paid({ made: 'none' }))
      expect(text()).not.toContain(CHANGED)
    })

    it('puts Keep the output after the run button, and the problem and the change after both', () => {
      draw(paid({ made: 'old-code', values: { ...two, problem: 'One picture failed.' } }))
      const body = text()
      const places = ['Generate · about $0.02', 'Keep the output', 'One picture failed.', CHANGED].map((part) =>
        body.indexOf(part),
      )
      expect(places).toEqual([...places].sort((a, b) => a - b))
      expect(places[0]).toBeGreaterThan(-1)
    })
  })

  describe('a button of the run while its plan runs', () => {
    it.each<[string, Options]>([
      ['Generate · about $0.02', {}],
      ['Stop', { task: { status: 'working' } }],
    ])('%s is disabled and keeps its place, and shows the problem of a refusal', async (name, options) => {
      const held = heldRun()
      draw(paid(options), { run: held.run })
      const pressed = button(name)
      await pressAndSettle(pressed)
      expect([pressed.disabled, pressed.getAttribute('aria-disabled')]).toEqual([false, 'true'])
      await held.end('The workbench refused.')
      expect(pressed.getAttribute('aria-disabled')).toBeNull()
      expect(alert()).toBe('Not saved. The workbench refused.')
    })
  })

  describe('Keep the output', () => {
    it('runs the plan of keepOutput, which writes made and sends no update/send', async () => {
      const state = paid({ made: 'old-code', values: two })
      draw(state)
      await pressAndSettle(button('Keep the output'))
      expect(run).toHaveBeenCalledExactlyOnceWith(actions.keepOutput(state, { asset: ASSET, stage: STAGE }))
      const plan = run.mock.calls[0][0]
      expect(plan.ok && plan.inputs.map((input) => input.type)).toEqual(['store/write-fields'])
    })

    it('goes away with the badge after the plan, and keeps the two pictures in the output', async () => {
      draw(paid({ made: 'old-code', values: two }))
      await pressAndSettle(button('Keep the output'))
      draw(paid({ made: 'current', values: two }))
      expect(names()).not.toContain('Keep the output')
      expect(screen.container.querySelector('[data-stage-badge]')).toBeNull()
      const boxes = Array.from(screen.container.querySelectorAll<HTMLInputElement>('input[type="checkbox"]'))
      expect(boxes.map((box) => box.checked)).toEqual([true, true])
    })

    it.each<[string, Options]>([
      ['a new stage', { made: 'none' }],
      ['a current stage', { made: 'current', values: two }],
      ['a working stage', { made: 'old-code', values: two, task: { status: 'working' } }],
    ])('is not there for %s that costs money', (_name, options) => {
      draw(paid(options))
      expect(names()).not.toContain('Keep the output')
    })

    it('is not there for a stage that does not cost money', () => {
      draw(stateFor({ made: 'old-code', values: two, task: failed('No.') }))
      expect(names()).toContain('Run again')
      expect(names()).not.toContain('Keep the output')
    })

    it('is disabled while its plan runs, and shows the problem of a refusal', async () => {
      const held = heldRun()
      draw(paid({ made: 'old-code', values: two }), { run: held.run })
      const keep = button('Keep the output')
      await pressAndSettle(keep)
      expect([keep.disabled, keep.getAttribute('aria-disabled')]).toEqual([false, 'true'])
      await held.end('The stage works.')
      expect(keep.getAttribute('aria-disabled')).toBeNull()
      expect(alert()).toBe('Not saved. The stage works.')
    })
  })

  describe('the body', () => {
    it('shows the view of the stage type, and no setting row', () => {
      renderView.mockReturnValue(<p data-view=''>The view of Flip</p>)
      draw(stateFor())
      expect(renderView).toHaveBeenCalledWith(STAGE)
      expect(screen.container.querySelector('[data-view]')?.textContent).toBe('The view of Flip')
      expect(renderSetting).not.toHaveBeenCalled()
      expect(text()).not.toContain('This stage has no settings.')
    })

    it('shows one row for each setting of a stage type with no view', () => {
      const pipeline = viewOfState(stateFor())
      const settings = [
        { field: 'fld_factor', name: 'factor', type: 'number' as const, value: 2 },
        { field: 'fld_axis', name: 'axis', type: 'string' as const, value: 'x' },
      ]
      draw(stateFor(), { stage: { ...pipeline.stages[0], settings } })
      expect(Array.from(screen.container.querySelectorAll('[data-setting]'), (row) => row.textContent)).toEqual([
        'c_a fld_factor',
        'c_a fld_axis',
      ])
    })

    it('shows below the view one row for each setting that the view does not map', () => {
      renderView.mockReturnValue(<p data-view=''>The view of Flip</p>)
      viewFields.mockReturnValue(['fld_axis'])
      const pipeline = viewOfState(stateFor())
      const settings = [
        { field: 'fld_factor', name: 'factor', type: 'number' as const, value: 2 },
        { field: 'fld_axis', name: 'axis', type: 'string' as const, value: 'x' },
      ]
      draw(stateFor(), { stage: { ...pipeline.stages[0], settings } })
      expect(viewFields).toHaveBeenCalledWith(STAGE)
      const rows = Array.from(screen.container.querySelectorAll('[data-setting]'))
      expect(rows.map((row) => row.textContent)).toEqual(['c_a fld_factor'])
      const view = screen.container.querySelector('[data-view]') as Node
      expect(view.compareDocumentPosition(rows[0])).toBe(Node.DOCUMENT_POSITION_FOLLOWING)
    })

    it.each([
      ['no view', undefined],
      ['a view that does not map it', <p data-view=''>The view of Overlay</p>],
    ])('shows no row for a reference setting with %s, and the control References', (_, view) => {
      const state = referenceState()
      const pipeline = shipPipeline(state)
      const overlay = {
        ...generateStage(state),
        references: [{ setting: 'overlay', items: [] }],
        settings: [{ field: 'fld_overlay', name: 'overlay', type: 'image-list' as const, value: [] }],
      }
      renderView.mockReturnValue(view)
      draw(state, { pipeline, stage: overlay, secretNames: ['pixellab'] })
      expect(screen.container.querySelector('[data-setting]')).toBeNull()
      expect(screen.container.querySelector('[role="group"][aria-label^="References"]')).not.toBeNull()
      expect(text().includes('This stage has no settings.')).toBe(view === undefined)
    })

    it('shows the zero state with no view and no setting', () => {
      draw(stateFor())
      expect(text()).toContain('This stage has no settings.')
    })

    it('keeps the head, the run button, and the pictures when the view throws', async () => {
      const error = vi.spyOn(console, 'error').mockImplementation(() => undefined)
      const broken = (): never => {
        throw new Error('The view is broken.')
      }
      const table = guardViews(
        collectViews(
          { './Broken.view.json': { default: { kind: 'react', componentType: FLIP_TYPE, props: {} } } },
          { './Broken.tsx': { default: broken } },
        ),
      )
      const entry = table.get(FLIP_TYPE) as NonNullable<ReturnType<typeof table.get>>
      renderView.mockImplementation(() =>
        createElement(entry.view, { wishem: stubViewTools().tools } as unknown as ViewProps),
      )
      const state = stateFor({ values: two, task: failed('No.') })
      draw(state)
      expect(text()).toContain('The view Broken.tsx cannot be drawn.')
      expect(nameField().value).toBe('Flip')
      expect(screen.container.querySelectorAll('[data-picture]')).toHaveLength(2)
      await pressAndSettle(button('Run again'))
      expect(run).toHaveBeenCalledExactlyOnceWith(actions.runStage(state, { asset: ASSET, stage: STAGE }, noId))
      error.mockRestore()
    })
  })

  describe('the pictures', () => {
    const boxes = () => Array.from(screen.container.querySelectorAll<HTMLInputElement>('input[type="checkbox"]'))

    it('runs the plan of selectOutput with the new set', async () => {
      const state = stateFor({ values: two })
      draw(state)
      expect(boxes().map((box) => box.getAttribute('aria-label'))).toEqual([
        'Flip 1.2 in the output',
        'Flip 1.1 in the output',
      ])
      await pressAndSettle(boxes()[0])
      expect(run).toHaveBeenCalledExactlyOnceWith(
        actions.selectOutput(state, { asset: ASSET, stage: STAGE, pictures: ['Flip 1.1'] }, noId),
      )
    })
  })

  it('disables each control with no input port', () => {
    draw(paid({ made: 'old-code', values: two }), { disabled: true })
    expect(nameField().disabled).toBe(true)
    expect(button('Generate · about $0.02').disabled).toBe(true)
    expect(button('Keep the output').disabled).toBe(true)
    expect(
      Array.from(screen.container.querySelectorAll<HTMLInputElement>('input[type="checkbox"]'), (box) => box.disabled),
    ).toEqual([true, true])
    draw(stateFor({ task: { status: 'working' } }), { disabled: true })
    expect(button('Stop').disabled).toBe(true)
  })

  describe('the menu of a picture', () => {
    const WAIT = { timeout: 2000 }

    beforeEach(() => {
      stubShowModal()
    })

    const runs = pictures(1, 2, 3).map((picture, index) => ({ ...picture, label: `Flip 1.${index + 1}` }))
    const withRuns = (output = [runs[0]]) => stateFor({ values: { runs, output } })
    const trigger = (label: string) =>
      Array.from(screen.container.querySelectorAll('button')).find((candidate) =>
        candidate.textContent.startsWith(`Menu of ${label}`),
      ) as HTMLButtonElement
    const choose = async (label: string, item: string) => {
      await pressAndSettle(trigger(label))
      await vi.waitFor(() => {
        expect(document.querySelectorAll('[role="menuitem"]').length).toBeGreaterThan(0)
      }, WAIT)
      await pressAndSettle(
        Array.from(document.querySelectorAll<HTMLElement>('[role="menuitem"]')).find((found) =>
          found.textContent.startsWith(item),
        ) as HTMLElement,
      )
    }

    it('has no menu with no pictures prop', () => {
      draw(withRuns())
      expect(screen.container.querySelector('[data-picture-menu]')).toBeNull()
    })

    it('runs the plan of removePictures with the kept hashes', async () => {
      const state = withRuns()
      const kept = new Set<string>()
      draw(state, { pictures: { kept } })
      await choose('Flip 1.2', 'Remove')
      await vi.waitFor(() => {
        expect(run).toHaveBeenCalledOnce()
      }, WAIT)
      const pipeline = viewOfState(state)
      expect(run).toHaveBeenCalledWith(
        actions.removePictures(
          state,
          { asset: ASSET, stage: pipeline.stages[0].component, pictures: ['Flip 1.2'] },
          kept,
        ),
      )
    })

    it('asks first for a picture that a state names, and then gives force', async () => {
      const state = withRuns()
      const kept = new Set<string>([runs[2].image])
      draw(state, { pictures: { kept } })
      await choose('Flip 1.3', 'Remove')
      await vi.waitFor(() => {
        expect(screen.container.querySelector('dialog')).not.toBeNull()
      }, WAIT)
      expect(run).not.toHaveBeenCalled()
      const confirm = Array.from(screen.container.querySelectorAll('dialog button')).find(
        (found) => found.textContent === 'Remove',
      )
      await pressAndSettle(confirm as HTMLElement)
      const pipeline = viewOfState(state)
      expect(run).toHaveBeenCalledExactlyOnceWith(
        actions.removePictures(
          state,
          { asset: ASSET, stage: pipeline.stages[0].component, pictures: ['Flip 1.3'], force: true },
          kept,
        ),
      )
    })

    it('runs the plan of promotePicture', async () => {
      const state = withRuns()
      draw(state, { pictures: { kept: new Set() } })
      await choose('Flip 1.3', 'Make its own asset')
      await vi.waitFor(() => {
        expect(run).toHaveBeenCalledOnce()
      }, WAIT)
      const [plan] = run.mock.calls[0] as [Extract<Plan, { ok: true }>]
      expect(plan.ok).toBe(true)
      expect(plan.copyToProduct).toEqual([runs[2].image])
      expect(plan.inputs.map(({ type }) => type)).toContain('product/add-asset')
    })

    it('disables Remove with the reason while the states are not read', async () => {
      draw(withRuns(), { pictures: { kept: undefined, waiting: 'Earlier states not read' } })
      await pressAndSettle(trigger('Flip 1.2'))
      await vi.waitFor(() => {
        expect(Array.from(document.querySelectorAll('[role="menuitem"]')).map((found) => found.textContent)).toEqual([
          'Make its own asset',
          'Remove · Earlier states not read',
        ])
      }, WAIT)
    })

    it('disables Remove for a picture that a reference of the project holds', async () => {
      const state = referenceState({ items: [fixed('ref', 'Generate 1.2', `sha256-${'5'.repeat(64)}`)] })
      const stage = generateStage(state)
      screen.draw(
        <StagePanel
          pipeline={shipPipeline(state)}
          stage={stage}
          state={state}
          run={run}
          disabled={false}
          bytesUrl={(hash) => `bytes/${hash}`}
          renderView={renderView}
          renderSetting={renderSetting}
          viewFields={viewFields}
          secretNames={['pixellab']}
          pictures={{ kept: new Set() }}
        />,
      )
      await pressAndSettle(trigger('Generate 1.2'))
      await vi.waitFor(() => {
        expect(document.querySelectorAll('[role="menuitem"]').length).toBeGreaterThan(0)
      }, WAIT)
      expect(Array.from(document.querySelectorAll('[role="menuitem"]'))[1]?.textContent).toBe(
        'Remove · A reference uses it',
      )
    })
  })
})

describe('StagePanel of a stage Generate', () => {
  const screen = useRender()
  const NEEDS = 'Generate needs the key pixellab. Add it in Settings.'

  const draw = (options: ReferenceStateOptions = {}, props: Partial<StagePanelProps> = {}) => {
    const state = referenceState(options)
    screen.draw(
      <StagePanel
        pipeline={shipPipeline(state)}
        stage={generateStage(state)}
        state={state}
        run={() => Promise.resolve(undefined)}
        disabled={false}
        bytesUrl={(hash) => `bytes/${hash}`}
        renderView={() => <p data-view=''>view</p>}
        renderSetting={() => null}
        viewFields={() => []}
        {...props}
      />,
    )
  }
  const text = () => screen.container.textContent
  const button = (name: string) =>
    Array.from(screen.container.querySelectorAll('button')).find(
      (each) => each.textContent === name,
    ) as HTMLButtonElement
  const settle = () =>
    act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 0))
    })

  afterEach(() => {
    vi.unstubAllGlobals()
  })

  it('shows that the stage needs the key, and disables Generate', async () => {
    stubSecrets()
    draw()
    await settle()
    expect(text()).toContain(NEEDS)
    expect(button('Generate').disabled).toBe(true)
  })

  it('shows no callout with the key, and Generate is enabled', async () => {
    stubSecrets({ pixellab: 'test-value-1' })
    draw()
    await settle()
    expect(text()).not.toContain('needs the key')
    expect(button('Generate').disabled).toBe(false)
  })

  it('shows no callout while the store is read, or when it cannot be read', async () => {
    const fake = stubSecrets()
    fake.storeError = 'The store is broken.'
    draw()
    expect(text()).not.toContain('needs the key')
    await settle()
    expect(text()).not.toContain('needs the key')
    expect(button('Generate').disabled).toBe(false)
  })

  it('takes the names of a specimen, with no read of the store', async () => {
    const fake = stubSecrets()
    draw({}, { secretNames: [] })
    await settle()
    expect(text()).toContain(NEEDS)
    expect(fake.requests).toEqual([])
  })

  it('keeps Stop enabled while the task works with no key', () => {
    draw({ values: {} }, { secretNames: [] })
    const state = referenceState()
    const pipeline = shipPipeline(state)
    screen.draw(
      <StagePanel
        pipeline={pipeline}
        stage={{ ...pipeline.stages[0], status: 'working' }}
        state={state}
        run={() => Promise.resolve(undefined)}
        disabled={false}
        bytesUrl={(hash) => `bytes/${hash}`}
        renderView={() => undefined}
        renderSetting={() => null}
        viewFields={() => []}
        secretNames={[]}
      />,
    )
    expect(button('Stop').disabled).toBe(false)
  })

  it('shows the control of the reference setting above the view', () => {
    draw({ items: [follows('hero', 'c_hero_result')] }, { secretNames: ['pixellab'] })
    const control = screen.container.querySelector('[role="group"][aria-label="References"]') as HTMLElement
    expect(control.textContent).toContain('assets/hero.png')
    const view = screen.container.querySelector('[data-view]') as Node
    expect(control.compareDocumentPosition(view)).toBe(Node.DOCUMENT_POSITION_FOLLOWING)
  })

  it('shows what made each picture of the list', () => {
    const state = referenceState()
    const pipeline = shipPipeline(state)
    const [stage] = pipeline.stages
    screen.draw(
      <StagePanel
        pipeline={pipeline}
        stage={{ ...stage, runs: [{ ...stage.runs[0], notes: { prompt: 'a ship', price: 0.08 } }] }}
        state={state}
        run={() => Promise.resolve(undefined)}
        disabled={false}
        bytesUrl={(hash) => `bytes/${hash}`}
        renderView={() => undefined}
        renderSetting={() => null}
        viewFields={() => []}
        secretNames={['pixellab']}
      />,
    )
    expect(screen.container.querySelector('[data-picture]')?.textContent).toContain('"a ship" · $0.08')
  })
})
