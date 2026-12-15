import type { Id } from '@thrashplay/wishem-core'
import type { PipelineState, PipelineView, Plan, StageType } from '@thrashplay/wishem-image-pipeline'
import { Callout, Spinner } from '@thrashplay/wishem-ui'
import { useLayoutEffect, useState, type ReactNode } from 'react'
import { keptHashes, type ListedState, type StatesRead } from '../tools/use-pipeline-states.js'
import { EarlierStates } from './EarlierStates.js'
import { ResultPanel } from './ResultPanel.js'
import { StageList } from './StageList.js'
import { StagePanel } from './StagePanel.js'

/**
 * The earlier states of the asset of the tab.
 */
export interface ImageHistory {
  read: StatesRead
  /**
   * Restores the state. Gives the problem of a refusal.
   */
  onRestore: (state: ListedState) => Promise<string | undefined>
  onRetry: () => void
  /**
   * Opens the dialog of the garbage collect of the asset.
   */
  onCollect: () => void
}

export interface ImageTabPanelProps {
  /**
   * With no value, the asset has no pipeline yet.
   */
  pipeline: PipelineView | undefined
  state: PipelineState | undefined
  stageTypes: readonly StageType[]
  /**
   * The component ID of the selected stage. With no value, the row Result.
   */
  selected: Id | undefined
  onSelect: (stage: Id) => void
  /**
   * Runs the plan and gives the problem of a refusal.
   */
  run: (plan: Plan) => Promise<string | undefined>
  disabled: boolean
  bytesUrl: (hash: string) => string
  /**
   * Draws the view of a stage component, or gives no value when the type has no view.
   */
  renderView: (component: Id) => ReactNode | undefined
  renderSetting: (component: Id, field: Id) => ReactNode
  viewFields: (component: Id) => readonly Id[]
  /**
   * With no value, the list has no item `Earlier states` and a picture has no menu.
   */
  history?: ImageHistory
}

/**
 * The width from which the list of the stages is at the left of the panel.
 */
const COLUMNS_WIDTH = 720

/**
 * True while the element has a width below `COLUMNS_WIDTH`. A hidden element has no width and counts as wide.
 */
const useNarrow = (element: HTMLElement | null): boolean => {
  const [narrow, setNarrow] = useState(false)
  useLayoutEffect(() => {
    if (!element) {
      return
    }
    const update = () => {
      const width = element.getBoundingClientRect().width
      setNarrow(width > 0 && width < COLUMNS_WIDTH)
    }
    update()
    window.addEventListener('resize', update)
    const observer = typeof ResizeObserver === 'function' ? new ResizeObserver(update) : undefined
    observer?.observe(element)
    return () => {
      window.removeEventListener('resize', update)
      observer?.disconnect()
    }
  }, [element])
  return narrow
}

/**
 * The list of the stages of an image asset, and the panel of the selected row. With `history`, the list has the item
 * `Earlier states`, and its panel shows in the place of the panel of a stage. Below 720 pixels of width, the list is
 * above the panel. From that width, each of the two scrolls by itself.
 */
export const ImageTabPanel = ({
  pipeline,
  state,
  stageTypes,
  selected,
  onSelect,
  run,
  disabled,
  bytesUrl,
  renderView,
  renderSetting,
  viewFields,
  history,
}: ImageTabPanelProps) => {
  const [root, setRoot] = useState<HTMLDivElement | null>(null)
  const narrow = useNarrow(root)
  const [earlier, setEarlier] = useState(false)

  if (pipeline === undefined || state === undefined) {
    return (
      <p role='status' className='flex items-center p-3 text-ui text-fg-muted'>
        <Spinner />
        Reading the image
      </p>
    )
  }

  const typed = { ...state, stageTypes }
  const stage = pipeline.stages.find(({ component }) => component === selected)
  const props = { pipeline, state: typed, run, disabled, bytesUrl }
  const showEarlier = history !== undefined && earlier
  const count =
    history?.read.status === 'ready' ? history.read.states.filter(({ current }) => !current).length : undefined
  const waiting =
    history === undefined ? undefined
    : history.read.status === 'ready' ? undefined
    : history.read.status === 'error' ? 'Earlier states not read'
    : 'Reading states'
  const pictures =
    history === undefined ? undefined : (
      { kept: history.read.status === 'ready' ? keptHashes(history.read.states) : undefined, waiting }
    )

  return (
    <div ref={setRoot} data-layout={narrow ? 'stacked' : 'columns'} className='flex min-h-0 min-w-0 flex-1 flex-col'>
      {pipeline.problems.length > 0 && (
        <div className='px-3 py-2'>
          <Callout variant='danger'>
            {pipeline.problems.map((problem) => (
              <p key={problem}>{problem}</p>
            ))}
          </Callout>
        </div>
      )}
      <div className={narrow ? 'grid min-w-0' : 'flex min-h-0 min-w-0 flex-1'}>
        <div
          data-stage-column=''
          className={narrow ? 'min-w-0 border-b border-line' : 'w-60 shrink-0 overflow-y-auto border-e border-line'}
        >
          <StageList
            key={pipeline.asset}
            {...props}
            selected={selected}
            onSelect={(next) => {
              setEarlier(false)
              onSelect(next)
            }}
            earlier={
              history && {
                count,
                selected: showEarlier,
                onSelect: () => {
                  setEarlier(true)
                },
              }
            }
          />
        </div>
        <div data-stage-body='' className={narrow ? 'min-w-0' : 'min-w-0 flex-1 overflow-y-auto'}>
          {/* `translate` makes the box the containing block of `fixed` and `absolute` elements of a view. */}
          <div className='relative min-h-full [translate:0]'>
            {showEarlier ?
              <EarlierStates
                read={history.read}
                bytesUrl={bytesUrl}
                disabled={disabled}
                collectDisabled={!pipeline.settled || history.read.status !== 'ready'}
                onRestore={history.onRestore}
                onRetry={history.onRetry}
                onCollect={history.onCollect}
              />
            : stage ?
              <StagePanel
                {...props}
                stage={stage}
                renderView={renderView}
                renderSetting={renderSetting}
                viewFields={viewFields}
                pictures={pictures}
              />
            : <ResultPanel key={pipeline.asset} {...props} />}
          </div>
        </div>
      </div>
    </div>
  )
}
