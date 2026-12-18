import type { TimePart } from '@thrashplay/wishem-clock'
import { constructInputs, type ConstructList } from '@thrashplay/wishem-construct-manager'
import type { CodePart, Id, Model } from '@thrashplay/wishem-core'
import type { Input } from '@thrashplay/wishem-hub'
import {
  collectInputMaps,
  Renderer,
  sendInput,
  usePlayerInput,
  type InputPort,
  type PortReader,
} from '@thrashplay/wishem-renderer-react'
import { useCallback, useMemo, useState, type ReactNode } from 'react'
import { Button } from '@thrashplay/wishem-ui'
import { RunBar } from '../components/RunBar.js'
import type { RunControl } from '../components/run-bar-types.js'
import {
  GO_TO_NEW_TYPE,
  goToViewName,
  NO_TYPE_MESSAGE,
  NO_VIEWS_MESSAGE,
  StageFrame,
} from '../components/StageFrame.js'
import { StageRefusal } from '../components/StageRefusal.js'
import { outcomeText } from '../outcome-text.js'
import type { ProductViews } from './product-views.js'
import { viewTypeOf } from './stage-next-step.js'
import { runState } from './run-state.js'
import { faultLine, NO_PORT, reloadErrorLine, stagePortOf, useUpdatePart } from './script-fault.js'
import type { StageState } from './use-stage-link.js'
import { createStageInput, reasonOf, waitForSend } from './stage-input.js'
import { useProductLoaded } from './product-load.js'
import { usePart } from './use-part.js'
import { useRunKeys } from './run-keys.js'

export interface RunToolProps {
  port: PortReader
  /**
   * With no value, each control is disabled.
   */
  input: InputPort | undefined
  /**
   * With no value, the views are not loaded yet.
   */
  productViews: ProductViews | undefined
  /**
   * The stage link of `play`, which the page opens.
   */
  stage: StageState
  /**
   * The entity ID that the stage outlines. No value: no outline.
   */
  outline?: Id
  /**
   * Gets the entity ID of each Alt+click on a view of the stage.
   */
  onPick?: (entity: Id) => void
  /**
   * The product entity ID of the first item of the selection. It picks the type of `Go to New view of <type>`.
   */
  selected?: Id
  /**
   * Gets the type ID of a press of `Go to New view of <type>`. With no value, the stage has no such button.
   */
  onGoToView?: (type: Id) => void
  /**
   * Called by a press of `Go to New component type`. With no value, the stage has no such button.
   */
  onGoToNewType?: () => void
}

const CONSTRUCT = 'play'
const DEFAULT_STEP_MS = 50

const LABELS: Record<RunControl, string> = {
  run: 'Run',
  stop: 'Stop',
  pause: 'Pause',
  resume: 'Resume',
  step: 'Step',
  back: 'Step back',
}

/**
 * The input maps of the files `views/<Name>.input.json` of the code of the product.
 */
const useInputMaps = (code: CodePart | undefined) =>
  useMemo(() => {
    const views = Object.entries(code ?? {}).filter(([path]) => path.startsWith('views/'))
    const { maps, problems } = collectInputMaps(Object.fromEntries(views))
    // The problems of one map are adjacent, so the first one of each name counts.
    const first = problems.filter(({ name }, index) => problems[index - 1]?.name !== name)
    return {
      maps: maps.map(({ map }) => map),
      notes: first.map(({ name, problem }) => `The input map ${name} is not correct: ${problem.message}`),
    }
  }, [code])

/**
 * The run controls and the stage of the product construct `play`. The stage takes the keys of the input maps.
 */
export const RunTool = ({
  port,
  input,
  productViews,
  stage,
  outline,
  onPick,
  selected,
  onGoToView,
  onGoToNewType,
}: RunToolProps): ReactNode => {
  const constructs = usePart(port, 'constructs') as ConstructList | undefined
  const product = usePart(port, 'product') as Model | undefined
  const entry = constructs?.constructs[CONSTRUCT]
  const stagePort = stagePortOf(stage)
  const update = useUpdatePart(stage)
  const fault = update?.fault ?? undefined
  const time = usePart(stagePort ?? NO_PORT, 'time') as TimePart | undefined
  const [refusedRun, setRefusedRun] = useState<number>()
  const startSeq = entry?.startSeq
  const onRefused = useCallback(() => {
    setRefusedRun(startSeq)
  }, [startSeq])
  const stageInput = useMemo(() => createStageInput({ input, port, onRefused }), [input, port, onRefused])
  const [busy, setBusy] = useState<RunControl>()
  const [line, setLine] = useState<string>()

  const inputMaps = useInputMaps(usePart(port, 'product-code') as CodePart | undefined)
  const [frameElement, setFrameElement] = useState<HTMLElement | null>(null)
  usePlayerInput(frameElement, inputMaps.maps, stagePort, stageInput)

  const held = !useProductLoaded(port)
  const state = runState({ entry, time, canSend: input !== undefined, fault: fault !== undefined, held })
  const shown = busy === undefined ? state : { ...state, enabled: new Set<RunControl>() }

  const send = async (control: RunControl, message: Input): Promise<boolean> => {
    const outcome = await sendInput(input, message)
    if (!outcome.ok) {
      setLine(`Not done. ${outcomeText(outcome, 'the product')}`)
      return false
    }
    setLine(undefined)
    if (control === 'run' || control === 'stop') {
      return true
    }
    const last = await waitForSend(port, outcome.seq)
    if (last?.seq === outcome.seq && !last.result.ok) {
      setLine(`${LABELS[control]} was not done. ${reasonOf(last.result)}`)
    }
    return true
  }

  const onControl = (control: RunControl) => {
    if (busy !== undefined || !state.enabled.has(control)) {
      return
    }
    setBusy(control)
    const act = async () => {
      switch (control) {
        case 'run':
          if (entry?.status === 'failed' && !(await send('stop', constructInputs.stop(CONSTRUCT)))) {
            return
          }
          await send('run', constructInputs.start(CONSTRUCT))
          return
        case 'stop':
          await send(control, constructInputs.stop(CONSTRUCT))
          return
        case 'pause':
        case 'resume':
          await send(
            control,
            constructInputs.send(CONSTRUCT, { type: 'time/set-running', payload: { running: control === 'resume' } }),
          )
          return
        case 'step':
          await send(
            control,
            constructInputs.send(CONSTRUCT, {
              type: 'time/advance',
              payload: { ms: time?.stepMs ?? DEFAULT_STEP_MS },
            }),
          )
          return
        case 'back':
          await send(control, constructInputs.rewind({ construct: CONSTRUCT, ticks: 1 }))
      }
    }
    void act().finally(() => {
      setBusy(undefined)
    })
  }

  useRunKeys(state.status, onControl)

  const frame = ((): ReactNode => {
    if (stage.state === 'off') {
      return entry?.status === 'pending' || entry?.status === 'running' ?
          <StageFrame message='Connecting to the product.' />
        : <StageFrame message='Stopped. Press Run to start the product.' />
    }
    if (stage.state === 'connecting') {
      return <StageFrame message='Connecting to the product.' />
    }
    if (productViews === undefined) {
      return <StageFrame message='Connecting to the product.' />
    }
    if (productViews.error !== undefined) {
      return <StageFrame message={productViews.error} />
    }
    if (productViews.views.size === 0) {
      if (product?.definitions.length === 0) {
        return (
          <StageFrame
            message={NO_TYPE_MESSAGE}
            action={
              onGoToNewType ?
                <Button variant='maker' data-stage-next='' disabled={input === undefined} onClick={onGoToNewType}>
                  {GO_TO_NEW_TYPE}
                </Button>
              : undefined
            }
          />
        )
      }
      const type = product && onGoToView ? viewTypeOf(product, selected) : undefined
      return (
        <StageFrame
          message={NO_VIEWS_MESSAGE}
          action={
            type && onGoToView ?
              <Button
                variant='maker'
                data-stage-next=''
                onClick={() => {
                  onGoToView(type.id)
                }}
              >
                {goToViewName(type.label)}
              </Button>
            : undefined
          }
        />
      )
    }
    if (!stagePort) {
      return <StageFrame message='The product is not reachable. The page tries again.' />
    }
    const down = stage.state === 'down' ? ['The product is not reachable. The page tries again.'] : []
    return (
      <StageFrame
        notes={[...down, ...inputMaps.notes]}
        takesKeys={inputMaps.maps.length > 0}
        frameRef={setFrameElement}
        outline={outline}
        onPick={onPick}
      >
        <Renderer port={stagePort} input={stageInput} views={productViews.views} />
      </StageFrame>
    )
  })()

  const reloadLine = reloadErrorLine(update)
  const alert = ((): string[] => {
    if (fault && update) {
      return [faultLine(fault, update), ...(reloadLine ? [reloadLine] : [])]
    }
    const other = line ?? (state.status === 'Failed' ? state.message : undefined)
    return [reloadLine, other].filter((text): text is string => text !== undefined)
  })()

  const refusalShown = entry?.status === 'running' && startSeq !== undefined && refusedRun === startSeq

  return (
    <div className='flex min-h-0 flex-1 flex-col gap-4'>
      <RunBar state={shown} busy={busy} alert={alert} scriptsVersion={update?.version} onControl={onControl} />
      <div className='flex min-h-0 flex-1 flex-col'>
        {frame}
        <StageRefusal shown={refusalShown} />
      </div>
    </div>
  )
}
