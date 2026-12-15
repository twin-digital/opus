import { actions, type PipelineState, type PipelineView, type Plan } from '@thrashplay/wishem-image-pipeline'
import { Button, Field, TextInput, Thumbnail } from '@thrashplay/wishem-ui'
import { useEffect, useRef, useState } from 'react'
import { newId } from '../tools/new-id.js'
import { AssetSize } from './AssetSize.js'
import { RunLine } from './RunLine.js'
import { StagePictures } from './StagePictures.js'
import { PlanProblem, usePlanAction } from './use-plan-action.js'

export interface ResultPanelProps {
  pipeline: PipelineView
  state: PipelineState
  /**
   * Runs the plan and gives the problem of a refusal.
   */
  run: (plan: Plan) => Promise<string | undefined>
  disabled: boolean
  bytesUrl: (hash: string) => string
  /**
   * The first text of `Blank color`, for the style guide.
   */
  initialBlank?: string
}

const sectionLabel = 'font-mono text-label font-medium text-fg-muted uppercase'
const isColor = (text: string) => /^#[0-9a-f]{6}$/i.test(text)

const BlankColor = ({
  color,
  disabled,
  onCommit,
  initial,
}: {
  color: string
  disabled: boolean
  onCommit: (color: string) => Promise<string | undefined>
  initial?: string
}) => {
  const [draft, setDraft] = useState(initial)
  const [invalid, setInvalid] = useState(initial !== undefined && !isColor(initial))
  const action = usePlanAction(async () => {
    const problem = await onCommit(draft ?? color)
    if (problem === undefined) {
      setDraft(undefined)
    }
    return problem
  })
  const input = useRef<HTMLDivElement>(null)
  const refocus = useRef(false)

  // A disabled field loses the focus. The focus returns when the plan ends.
  useEffect(() => {
    if (!action.pending && refocus.current) {
      refocus.current = false
      input.current?.querySelector('input')?.focus()
    }
  }, [action.pending])

  const commit = () => {
    if (action.pending || draft === undefined) {
      return
    }
    if (draft === color) {
      setDraft(undefined)
      setInvalid(false)
      return
    }
    setInvalid(!isColor(draft))
    if (isColor(draft)) {
      refocus.current = input.current?.contains(document.activeElement) === true
      action.run()
    }
  }

  return (
    <div ref={input} className='grid w-40 gap-1'>
      <Field label='Blank color' error={invalid ? 'Use the form #rrggbb' : undefined}>
        <TextInput
          value={draft ?? color}
          disabled={disabled || action.pending}
          onChange={(event) => {
            setDraft(event.currentTarget.value)
          }}
          onKeyDown={(event) => {
            if (event.key === 'Enter') {
              commit()
            }
          }}
          onBlur={commit}
        />
      </Field>
      <PlanProblem text={action.error} />
    </div>
  )
}

const InputRow = ({
  hash,
  label,
  picked,
  disabled,
  bytesUrl,
  onUse,
}: {
  hash: string
  label: string
  picked: boolean
  disabled: boolean
  bytesUrl: (hash: string) => string
  onUse: () => Promise<string | undefined>
}) => {
  const use = usePlanAction(onUse)
  return (
    <li data-result-input className='flex min-w-0 flex-wrap items-center gap-2'>
      <Thumbnail hash={hash} bytesUrl={bytesUrl} />
      <span className='min-w-0 text-ui break-words'>{label}</span>
      {picked ?
        <span className='text-ui text-accent-text'>Result</span>
      : <Button
          accessibleName={`Use ${label}`}
          disabled={disabled || use.pending}
          focusableWhenDisabled={use.pending}
          onClick={use.run}
        >
          Use
        </Button>
      }
      <PlanProblem text={use.error} />
    </li>
  )
}

/**
 * The panel of the row Result: the run of the pipeline component, its size and blank color, its inputs with the pick,
 * and its pictures.
 */
export const ResultPanel = ({ pipeline, state, run, disabled, bytesUrl, initialBlank }: ResultPanelProps) => {
  const { asset, size, blank, pick, result } = pipeline
  // The picture that the pipeline component takes.
  const chosen = Math.max(
    0,
    result.input.findIndex(({ image }) => image === pick),
  )
  const setResult = (values: Omit<Parameters<typeof actions.setResult>[1], 'asset'>) =>
    run(actions.setResult(state, { asset, ...values }))

  return (
    <div role='group' aria-label='Result' className='grid min-w-0 content-start justify-items-start gap-3 p-3'>
      <p className='text-control font-bold'>Result</p>
      <RunLine
        key={`run-${result.component}`}
        run={result}
        disabled={disabled}
        onStop={() => run(actions.stopStage(state, { asset }))}
        onRunAgain={() => run(actions.runStage(state, { asset }, () => newId('c')))}
      />
      <AssetSize
        key={`size-${result.component}`}
        {...size}
        disabled={disabled}
        onCommit={(values) => setResult(values)}
      />
      <BlankColor
        key={`blank-${result.component}`}
        color={blank}
        disabled={disabled}
        initial={initialBlank}
        onCommit={(color) => setResult({ blank: color })}
      />
      <span className={sectionLabel}>Input</span>
      {result.input.length === 0 ?
        <p className='text-small text-fg-muted'>No input. The result is a blank picture.</p>
      : <ul className='grid gap-2'>
          {result.input.map(({ image, label }, index) => (
            <InputRow
              key={`${index}-${image}`}
              hash={image}
              label={label ?? `Picture ${index + 1}`}
              picked={index === chosen}
              disabled={disabled}
              bytesUrl={bytesUrl}
              onUse={() => setResult({ pick: image })}
            />
          ))}
        </ul>
      }
      <span className={sectionLabel}>Pictures</span>
      <StagePictures key={`pictures-${result.component}`} runs={result.runs} bytesUrl={bytesUrl} />
    </div>
  )
}
