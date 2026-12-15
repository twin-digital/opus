// The waits: none.
import type { PipelineState, Plan } from '@thrashplay/wishem-image-pipeline'
import { act, type ReactNode } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { useRender } from '../test/render.js'
import { ASSET, pictures, stage, stageTypes, stateOf, viewOfState } from '../test/pipeline.js'
import { hashOf } from '../test/pipeline.js'
import type { ListedState, StatesRead } from '../tools/use-pipeline-states.js'
import { pressAndSettle } from '../test/drive.js'
import { ImageTabPanel, type ImageHistory, type ImageTabPanelProps } from './ImageTabPanel.js'

const two = () => stateOf({ stages: [stage('c_a', 'Flip')] })
const three = () => stateOf({ stages: [stage('c_a', 'Flip'), stage('c_b', 'Blur')] })

describe('ImageTabPanel', () => {
  const screen = useRender()
  const run = vi.fn((_plan: Plan): Promise<string | undefined> => Promise.resolve(undefined))
  const onSelect = vi.fn((_stage: string) => undefined)
  const renderView = vi.fn((_component: string): ReactNode | undefined => undefined)
  const renderSetting = vi.fn((_component: string, _field: string): ReactNode => null)
  let width: number

  beforeEach(() => {
    run.mockClear()
    onSelect.mockClear()
    renderView.mockReset()
    width = 900
    vi.spyOn(Element.prototype, 'getBoundingClientRect').mockImplementation(() => DOMRect.fromRect({ width }))
  })

  afterEach(() => {
    vi.restoreAllMocks()
  })

  const draw = (state: PipelineState | undefined, props: Partial<ImageTabPanelProps> = {}) => {
    screen.draw(
      <ImageTabPanel
        pipeline={state && viewOfState(state)}
        state={state}
        stageTypes={stageTypes}
        selected={undefined}
        onSelect={onSelect}
        run={run}
        disabled={false}
        bytesUrl={(hash) => `/bytes/${hash}`}
        renderView={renderView}
        renderSetting={renderSetting}
        viewFields={() => []}
        {...props}
      />,
    )
  }
  const options = () => Array.from(screen.container.querySelectorAll('[role="option"]'))
  const group = () => screen.container.querySelector('[role="group"]')
  const layout = () => screen.container.querySelector<HTMLElement>('[data-layout]')
  const list = () => screen.container.querySelector<HTMLElement>('[data-stage-column]')
  const body = () => screen.container.querySelector<HTMLElement>('[data-stage-body]')

  it('shows a spinner with Reading the image while the asset has no pipeline', () => {
    draw(undefined)
    const status = screen.container.querySelector('[role="status"]')
    expect(status?.textContent).toBe('Reading the image')
    expect(status?.querySelector('[data-spinner]')).not.toBeNull()
    expect(screen.container.querySelector('[role="listbox"]')).toBeNull()
  })

  it('shows the stages and then the row Result, with the panel of the result selected at first', () => {
    draw(two())
    expect(options().map((option) => option.getAttribute('aria-selected'))).toEqual(['false', 'true'])
    expect(options()[0].textContent).toContain('Flip')
    expect(options()[1].textContent).toContain('Result')
    expect(group()?.getAttribute('aria-label')).toBe('Result')
  })

  it('shows three rows for two stages', () => {
    draw(three())
    expect(options()).toHaveLength(3)
  })

  it('shows the panel of the selected stage', () => {
    draw(three(), { selected: 'c_b' })
    expect(group()?.getAttribute('aria-label')).toBe('Blur')
    expect(options()[1].getAttribute('aria-selected')).toBe('true')
    expect(renderView).toHaveBeenCalledWith('c_b')
  })

  it('shows the panel of the result for a selected stage that the pipeline does not have', () => {
    draw(two(), { selected: 'c_gone' })
    expect(group()?.getAttribute('aria-label')).toBe('Result')
  })

  it('selects the row of a click', () => {
    draw(two())
    act(() => {
      ;(options()[0] as HTMLElement).click()
    })
    expect(onSelect).toHaveBeenCalledWith('c_a')
  })

  it('shows the problem of the pipeline in an error callout', () => {
    const state = two()
    draw(state, {
      pipeline: { ...viewOfState(state), problems: ['The stage type Flip has no field "spent".', 'A second one.'] },
    })
    const callout = screen.container.querySelector('[data-shown-error]')
    expect(callout?.textContent).toContain('The stage type Flip has no field "spent".')
    expect(callout?.textContent).toContain('A second one.')
  })

  it('has no error callout with no problem', () => {
    draw(two())
    expect(screen.container.querySelector('[data-shown-error]')).toBeNull()
  })

  it('disables each control with no port', () => {
    draw(three(), { selected: 'c_a', disabled: true })
    const controls = Array.from(screen.container.querySelectorAll<HTMLInputElement>('input, button'))
    expect(controls.length).toBeGreaterThan(5)
    expect(controls.filter((control) => !control.disabled)).toEqual([])
  })

  it('disables the controls of the panel of the result with no port', () => {
    draw(two(), { disabled: true })
    const controls = Array.from(screen.container.querySelectorAll<HTMLInputElement>('input, button'))
    expect(controls.filter((control) => !control.disabled)).toEqual([])
  })

  it('puts the list at the left with a width of 240 pixels at 900 pixels, and each part scrolls by itself', () => {
    draw(two())
    expect(layout()?.dataset.layout).toBe('columns')
    expect(list()?.className).toContain('w-60')
    expect(list()?.className).toContain('overflow-y-auto')
    expect(body()?.className).toContain('overflow-y-auto')
    expect(list()?.compareDocumentPosition(body() as Node)).toBe(Node.DOCUMENT_POSITION_FOLLOWING)
  })

  it('puts the list above the panel at 520 pixels', () => {
    width = 520
    draw(two())
    expect(layout()?.dataset.layout).toBe('stacked')
    expect(list()?.className).not.toContain('w-60')
    expect(list()?.className).not.toContain('overflow-y-auto')
    expect(body()?.className).not.toContain('overflow-y-auto')
  })

  it.each([
    [720, 'columns'],
    [719, 'stacked'],
  ])('takes the layout at %d pixels as %s', (at, name) => {
    width = at
    draw(two())
    expect(layout()?.dataset.layout).toBe(name)
  })

  it('follows a change of the width', () => {
    draw(two())
    width = 520
    act(() => {
      window.dispatchEvent(new Event('resize'))
    })
    expect(layout()?.dataset.layout).toBe('stacked')
  })

  it('takes the two parts when the pipeline arrives after the spinner', () => {
    width = 520
    draw(undefined)
    draw(two())
    expect(layout()?.dataset.layout).toBe('stacked')
  })

  it('makes the panel of the stage the containing block of the fixed elements of a view', () => {
    renderView.mockReturnValue(<p data-view=''>view</p>)
    draw(two(), { selected: 'c_a' })
    const holder = screen.container.querySelector('[data-view]')?.closest('.\\[translate\\:0\\]')
    expect(holder?.classList.contains('relative')).toBe(true)
    expect(body()?.contains(holder ?? null)).toBe(true)
  })

  it('takes a new asset with a new list and a new result panel', () => {
    draw(two())
    const before = options()[0]
    draw(two(), { pipeline: { ...viewOfState(two()), asset: `${ASSET}_other` } })
    expect(options()[0]).not.toBe(before)
  })

  describe('the item Earlier states', () => {
    const NOW = {
      key: 'now',
      at: new Date(2026, 11, 14, 9, 5).toISOString(),
      active: hashOf(1),
      size: {},
      entity: 'e_hero',
      pipeline: { component: 'c_result', fields: {} },
      stages: [],
      current: true,
      changes: [],
    }
    const OLD = {
      ...NOW,
      key: 'old',
      at: new Date(2026, 11, 13, 13, 47).toISOString(),
      current: false,
      changes: ['Flip added'],
    }
    const onRestore = vi.fn((_state: ListedState): Promise<string | undefined> => Promise.resolve(undefined))
    const onRetry = vi.fn()
    const onCollect = vi.fn()

    beforeEach(() => {
      onRestore.mockReset()
      onRestore.mockResolvedValue(undefined)
      onRetry.mockReset()
      onCollect.mockReset()
    })

    const history = (read: StatesRead): ImageHistory => ({ read, onRestore, onRetry, onCollect })
    const item = () => screen.container.querySelector<HTMLElement>('[data-earlier-item]') as HTMLElement
    const earlierList = () => screen.container.querySelector('[role="list"][aria-label="Earlier states"]')

    it('has no item with no history', () => {
      draw(two())
      expect(item()).toBeNull()
    })

    it('shows the number of the earlier states, and the panel in the place of the panel of a stage', async () => {
      draw(two(), { history: history({ status: 'ready', states: [NOW, OLD] }) })
      expect(item().textContent).toBe('Earlier states(1)')
      expect(group()).not.toBeNull()
      await pressAndSettle(item())
      expect(item().getAttribute('aria-selected')).toBe('true')
      expect(group()).toBeNull()
      expect(earlierList()?.querySelectorAll('li')).toHaveLength(1)
      expect(options().filter((option) => option.getAttribute('aria-selected') === 'true')).toEqual([item()])
    })

    it('shows the empty text when the asset has only its current state', async () => {
      draw(two(), { history: history({ status: 'ready', states: [NOW] }) })
      await pressAndSettle(item())
      expect(screen.container.textContent).toContain('No earlier states. Each change of this image adds one.')
    })

    it('shows Reading states while the states are read, and no number', async () => {
      draw(two(), { history: history({ status: 'loading' }) })
      expect(item().textContent).toBe('Earlier states')
      await pressAndSettle(item())
      expect(
        Array.from(screen.container.querySelectorAll('[role="status"]')).map((found) => found.textContent),
      ).toContain('Reading states')
    })

    it('goes back to the panel of a stage with a click on a stage row', async () => {
      draw(two(), { history: history({ status: 'ready', states: [NOW, OLD] }) })
      await pressAndSettle(item())
      await pressAndSettle(options()[0])
      expect(onSelect).toHaveBeenCalledExactlyOnceWith('c_a')
      expect(earlierList()).toBeNull()
      expect(item().getAttribute('aria-selected')).toBe('false')
    })

    it('restores a state with the state of the row', async () => {
      draw(two(), { history: history({ status: 'ready', states: [NOW, OLD] }) })
      await pressAndSettle(item())
      await pressAndSettle(
        screen.container.querySelector('button[aria-label="Restore the state of 13 Dec, 13:47"]') as HTMLElement,
      )
      expect(onRestore).toHaveBeenCalledExactlyOnceWith(OLD)
    })

    it('has Collect garbage... in the panel, and disables it while a stage works', async () => {
      const settled = stateOf()
      draw(settled, {
        pipeline: { ...viewOfState(settled), settled: true },
        history: history({ status: 'ready', states: [NOW] }),
      })
      await pressAndSettle(item())
      const collect = () =>
        Array.from(screen.container.querySelectorAll('button')).find(
          (found) => found.textContent === 'Collect garbage...',
        ) as HTMLButtonElement
      expect(collect().disabled).toBe(false)
      await pressAndSettle(collect())
      expect(onCollect).toHaveBeenCalledOnce()
      const busy = stateOf({ stages: [stage('c_a', 'Flip', {})], tasks: { c_a: { status: 'working', digest: 'd1' } } })
      draw(busy, {
        pipeline: { ...viewOfState(busy), settled: false },
        history: history({ status: 'ready', states: [NOW] }),
      })
      expect(collect().disabled).toBe(true)
    })

    it('gives each picture a menu with a history, and no menu without one', () => {
      const runs = pictures(1, 2).map((picture, index) => ({ ...picture, label: `Flip 1.${index + 1}` }))
      const state = stateOf({ stages: [stage('c_a', 'Flip', { runs, output: [runs[1]] })] })
      draw(state, { selected: 'c_a', history: history({ status: 'loading' }) })
      expect(screen.container.querySelectorAll('[data-picture-menu]')).toHaveLength(2)
      draw(state, { selected: 'c_a' })
      expect(screen.container.querySelector('[data-picture-menu]')).toBeNull()
    })
  })
})
