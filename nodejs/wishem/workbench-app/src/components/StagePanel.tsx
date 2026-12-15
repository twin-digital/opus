import type { Id } from '@thrashplay/wishem-core'
import {
  actions,
  readPipelines,
  type NewId,
  type PipelineState,
  type PipelineView,
  type Plan,
  type StageView,
} from '@thrashplay/wishem-image-pipeline'
import { Button, Callout, Field, TextInput, ZeroState } from '@thrashplay/wishem-ui'
import { Fragment, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { newId } from '../tools/new-id.js'
import { useSecrets } from '../tools/use-secrets.js'
import { ReferenceList } from './ReferenceList.js'
import { RunLine } from './RunLine.js'
import { StagePictures, type PictureActions } from './StagePictures.js'
import { badgeOf, StateBadge } from './StageRow.js'
import { PlanProblem, usePlanAction } from './use-plan-action.js'

export interface StagePanelProps {
  pipeline: PipelineView
  stage: StageView
  state: PipelineState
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
  /**
   * The fields that the sidecar of the view of a stage component maps in `props`.
   */
  viewFields: (component: Id) => readonly Id[]
  /**
   * The names of the stored secrets, for the style guide and the tests. With no value, the panel reads the secret store.
   */
  secretNames?: readonly string[]
  /**
   * With a value, each picture has a menu. `kept` has the hashes of the earlier states of the asset, or no value while
   * they are not read. `waiting` is the reason that `Remove` waits for them.
   */
  pictures?: { kept: ReadonlySet<string> | undefined; waiting?: string }
}

const PREFIXES = { asset: 'a', entity: 'e', component: 'c', componentType: 'ct', field: 'fld' } as const
const newPlanId: NewId = (kind) => newId(PREFIXES[kind])

const sectionLabel = 'font-mono text-label font-medium text-fg-muted uppercase'
const newComponentId = () => newId('c')

const StageName = ({
  name,
  disabled,
  onCommit,
}: {
  name: string
  disabled: boolean
  onCommit: (name: string) => Promise<string | undefined>
}) => {
  const [draft, setDraft] = useState<string>()
  const action = usePlanAction(async () => {
    const problem = await onCommit(draft ?? name)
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
    if (draft === name) {
      setDraft(undefined)
      return
    }
    refocus.current = input.current?.contains(document.activeElement) === true
    action.run()
  }

  return (
    <div ref={input} className='grid w-60 max-w-full gap-1'>
      <Field label='Name'>
        <TextInput
          value={draft ?? name}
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

const KeepOutput = ({ disabled, onKeep }: { disabled: boolean; onKeep: () => Promise<string | undefined> }) => {
  const keep = usePlanAction(onKeep)
  return (
    <>
      <Button disabled={disabled || keep.pending} focusableWhenDisabled={keep.pending} onClick={keep.run}>
        Keep the output
      </Button>
      <PlanProblem text={keep.error} />
    </>
  )
}

const Panel = ({
  pipeline,
  stage,
  state,
  run,
  disabled,
  bytesUrl,
  renderView,
  renderSetting,
  viewFields,
  missingKeys,
  pictures,
}: Omit<StagePanelProps, 'secretNames'> & { missingKeys: readonly string[] }) => {
  const { asset } = pipeline
  const { component, name, cost, price, status, outOfDate, settings } = stage
  const at = { asset, stage: component }
  const badge = badgeOf(stage)
  const action = state.stageTypes.find(({ componentType }) => componentType === stage.type)?.stage.action
  const label = (cost ? action : undefined) ?? 'Run again'
  const view = renderView(component)
  const inView = view === undefined ? [] : viewFields(component)
  // The control `References` edits a reference setting.
  const rows = settings.filter(
    (row) => !inView.includes(row.field) && !stage.references.some(({ setting }) => setting === row.name),
  )
  const referenced = useMemo(
    () =>
      new Set(
        readPipelines(state).flatMap((view) =>
          view.stages.flatMap(({ references }) => references.flatMap(({ items }) => items.map(({ image }) => image))),
        ),
      ),
    [state],
  )
  const menu: PictureActions | undefined = pictures && {
    disabled,
    waiting: pictures.waiting,
    referenced: (image) => referenced.has(image),
    kept: (image) => pictures.kept?.has(image) === true,
    onPromote: (picture) => run(actions.promotePicture(state, { ...at, picture }, newPlanId)),
    onRemove: (picture, force) =>
      run(actions.removePictures(state, { ...at, pictures: [picture], force }, pictures.kept ?? new Set())),
  }
  const kept = cost && outOfDate && stage.output.length > 0 && status !== 'working'

  return (
    <div role='group' aria-label={name} className='grid min-w-0 content-start justify-items-start gap-3 p-3'>
      <p className='text-control font-bold break-words'>{name}</p>
      <div className='flex min-w-0 flex-wrap items-end gap-2'>
        <StageName
          name={name}
          disabled={disabled}
          onCommit={(next) => run(actions.setStage(state, { ...at, name: next }, newComponentId))}
        />
        <span data-stage-type className='pb-1.5 text-ui break-words text-fg-muted'>
          {stage.typeLabel}
        </span>
        {cost && <span className='pb-1.5 text-ui text-fg-muted'>costs money</span>}
        {badge !== undefined && (
          <span data-stage-badge className='pb-1.5'>
            <StateBadge badge={badge} />
          </span>
        )}
      </div>
      {missingKeys.map((key) => (
        <div key={key} className='justify-self-stretch'>
          <Callout variant='warning'>
            {stage.typeLabel} needs the key {key}. Add it in Settings.
          </Callout>
        </div>
      ))}
      <RunLine
        run={stage}
        disabled={disabled}
        runDisabled={missingKeys.length > 0}
        label={price === undefined ? label : `${label} · about $${String(price)}`}
        always={cost}
        onStop={() => run(actions.stopStage(state, at))}
        onRunAgain={() => run(actions.runStage(state, at, newComponentId))}
        after={kept && <KeepOutput disabled={disabled} onKeep={() => run(actions.keepOutput(state, at))} />}
        note={stage.codeChanged ? 'The stage type changed after the last run.' : undefined}
      />
      {stage.references.map(({ setting }) => (
        <div key={setting} className='min-w-0 justify-self-stretch'>
          <ReferenceList
            state={state}
            pipeline={pipeline}
            stage={stage}
            setting={setting}
            run={run}
            disabled={disabled}
            bytesUrl={bytesUrl}
          />
        </div>
      ))}
      <div className='min-w-0 justify-self-stretch'>
        {view}
        {rows.map(({ field }) => (
          <Fragment key={field}>{renderSetting(component, field)}</Fragment>
        ))}
        {view === undefined && rows.length === 0 && (
          <ZeroState label='Settings' message='This stage has no settings.' />
        )}
      </div>
      <span className={sectionLabel}>Pictures</span>
      <StagePictures
        runs={stage.runs}
        bytesUrl={bytesUrl}
        menu={menu}
        selection={{
          output: stage.output,
          disabled,
          onSelect: (pictures) => run(actions.selectOutput(state, { ...at, pictures }, newComponentId)),
        }}
      />
    </div>
  )
}

type KeyedProps = Omit<StagePanelProps, 'secretNames'> & { secrets: readonly string[] }

/**
 * Reads the secret store. A key is missing only when the store was read.
 */
const StoredKeys = ({ secrets, ...props }: KeyedProps) => {
  const { status, names } = useSecrets()
  return <Panel {...props} missingKeys={status === 'ready' ? secrets.filter((key) => !names.includes(key)) : []} />
}

/**
 * The panel of a stage: its name, the missing keys of its type, the run of the stage, its references, the view of its
 * type, the rows of the settings that the view does not map, and its pictures.
 */
export const StagePanel = ({ secretNames, ...props }: StagePanelProps) => {
  const { component, type } = props.stage
  const secrets = props.state.stageTypes.find(({ componentType }) => componentType === type)?.secrets ?? []
  return secretNames === undefined && secrets.length > 0 ?
      <StoredKeys key={component} {...props} secrets={secrets} />
    : <Panel key={component} {...props} missingKeys={secrets.filter((key) => !secretNames?.includes(key))} />
}
