import {
  entityNames,
  ASSET_FILES_ID,
  PRODUCT_ASSET_FILES_ID,
  readAssetFilesPart,
  type Id,
  type Model,
} from '@thrashplay/wishem-core'
import {
  actions,
  garbagePlan,
  readPipeline,
  recordable,
  snapshotOf,
  type PipelineState,
  type Plan,
} from '@thrashplay/wishem-image-pipeline'
import { Renderer, sendInput, type InputPort, type PortReader, type ViewTable } from '@thrashplay/wishem-renderer-react'
import { useCallback, useMemo, useState } from 'react'
import { assetImageHash, assetLabel, assetUses, pathsOf, type AssetFilesByStore } from '../components/assets.js'
import { ConfirmDialog } from '../components/ConfirmDialog.js'
import { shortId } from '../components/entity-name.js'
import { FieldRow, type ChangeOutcome } from '../components/FieldRow.js'
import { ImageTabHead } from '../components/ImageTabHead.js'
import { ImageTabPanel } from '../components/ImageTabPanel.js'
import { targetFieldOf } from '../components/ProductPanel.js'
import { outcomeText } from '../outcome-text.js'
import { guardViews } from '../view-guard.js'
import { PagePartsContext } from './page-parts.js'
import type { PagePort } from './page-port.js'
import { runGroupedPlan } from './pipeline-host.js'
import { useByteEntry } from './use-byte-entry.js'
import { usePart } from './use-part.js'
import { usePipelineState } from './use-pipeline.js'
import { keptHashes, usePipelineStates, type ListedState } from './use-pipeline-states.js'

export interface ImageTabToolProps {
  port: PagePort
  /**
   * With no value, each control is disabled.
   */
  input: InputPort | undefined
  /**
   * The views of the page.
   */
  views: ViewTable
  /**
   * The ID of the asset of the tab.
   */
  asset: Id
  /**
   * The component ID of the selected stage.
   */
  stage: Id | undefined
  onStage: (stage: Id) => void
  /**
   * The tab has the height of its column. Else it has a height of its own.
   */
  fill: boolean
}

/**
 * The port with a `store` that has only one component of one entity, enabled, so that the renderer draws that view alone.
 */
const onlyComponent = (port: PortReader, entity: Id, component: Id): PortReader => {
  let source: Model | undefined
  let shown: Model | undefined
  return {
    read: () => {
      const state = port.read()
      const store = state.store as Model | undefined
      if (store !== source) {
        source = store
        shown = store && {
          ...store,
          entities: store.entities.map((candidate) =>
            candidate.id === entity ?
              {
                ...candidate,
                enabled: true,
                components: candidate.components
                  .filter(({ id }) => id === component)
                  .map((found) => ({ ...found, enabled: true })),
              }
            : candidate,
          ),
        }
      }
      return { ...state, store: shown }
    },
    subscribe: (listener) => port.subscribe(listener),
    ...(port.bytesUrl && { bytesUrl: (hash: string) => port.bytesUrl?.(hash) ?? '' }),
  }
}

const StageView = ({
  port,
  input,
  views,
  entity,
  component,
}: Pick<ImageTabToolProps, 'port' | 'input' | 'views'> & { entity: Id; component: Id }) => {
  const narrowed = useMemo(() => onlyComponent(port, entity, component), [port, entity, component])
  return <Renderer port={narrowed} input={input} views={views} entities={[entity]} />
}

const toChange = async (sent: ReturnType<typeof sendInput>): Promise<ChangeOutcome> => {
  const outcome = await sent
  return outcome.ok ? { saved: true } : { saved: false, reason: outcomeText(outcome) }
}

/**
 * The question before the garbage collect of one asset: the count of the plan, or `Nothing to remove.`.
 */
const CollectDialog = ({
  state,
  asset,
  kept,
  run,
  onClose,
}: {
  state: PipelineState
  asset: Id
  kept: ReadonlySet<string>
  run: (plan: Plan, label?: string) => Promise<string | undefined>
  onClose: () => void
}) => {
  // The plan follows the current state, so a picture that a run adds while the dialog is open stays.
  const plan = useMemo(() => garbagePlan(state, () => kept, asset), [state, kept, asset])
  const count = plan.pictures.length
  return (
    <ConfirmDialog
      title='Collect garbage'
      message={
        count === 0 ? 'Nothing to remove.' : (
          `Remove ${String(count)} ${count === 1 ? 'picture' : 'pictures'} that nothing uses?`
        )
      }
      confirm={
        count === 0 ? undefined : (
          { label: 'Remove', run: () => run(actions.collectGarbage(state, plan), 'collect garbage') }
        )
      }
      onClose={onClose}
    />
  )
}

const Tab = ({ port, input, views, asset, stage, onStage, fill }: ImageTabToolProps) => {
  const product = usePart(port, 'product') as Model | undefined
  const workbench = usePart(port, 'store') as Model | undefined
  const productPaths = usePart(port, PRODUCT_ASSET_FILES_ID)
  const workbenchPaths = usePart(port, ASSET_FILES_ID)
  const files: AssetFilesByStore = useMemo(
    () => ({ store: readAssetFilesPart(workbenchPaths), product: readAssetFilesPart(productPaths) }),
    [workbenchPaths, productPaths],
  )
  const state = usePipelineState()
  const pipeline = useMemo(() => state && readPipeline(state, asset), [state, asset])
  // The states are read again when the current state or its recordable flag changes.
  const stateKey = useMemo(
    () =>
      state === undefined || pipeline === undefined ?
        undefined
      : `${recordable(state, asset) ? 's' : 'u'}:${snapshotOf(state, asset)?.key ?? ''}`,
    [state, pipeline, asset],
  )
  const states = usePipelineStates(asset, stateKey)
  const [collecting, setCollecting] = useState<{ kept: ReadonlySet<string> }>()
  const guarded = useMemo(() => guardViews(views), [views])
  const bytesUrl = useCallback((hash: string) => port.bytesUrl(hash), [port])
  const owner = product?.assets.find(({ id }) => id === asset)
  const hash = owner && product && (pipeline?.active ?? assetImageHash(owner, product.definitions))
  const entry = useByteEntry(port, 'product-bytes', hash)

  if (!product || !owner) {
    return null
  }

  const components = workbench?.entities.flatMap((entity) => entity.components) ?? []

  const typeOf = (component: Id) => components.find(({ id }) => id === component)?.type

  const viewFields = (component: Id) => Object.values(guarded.get(typeOf(component) ?? '')?.props ?? {})

  const renderView = (component: Id) => {
    const type = typeOf(component)
    const known = type !== undefined && workbench?.definitions.some(({ id }) => id === type) === true
    return known && guarded.has(type) && pipeline ?
        <StageView
          key={component}
          port={port}
          input={input}
          views={guarded}
          entity={pipeline.entity}
          component={component}
        />
      : undefined
  }

  const renderSetting = (component: Id, fieldId: Id) => {
    const found = components.find(({ id }) => id === component)
    const field = workbench?.definitions.find(({ id }) => id === found?.type)?.fields.find(({ id }) => id === fieldId)
    if (!workbench || !found || !field) {
      return null
    }
    const value = found.fields[fieldId]
    const target = targetFieldOf(
      {
        model: workbench,
        scope: [
          { store: 'store', model: workbench },
          { store: 'product', model: product },
        ],
        files,
      },
      field,
      value,
    )
    const at = { component, field: fieldId }
    const names = entityNames(workbench)
    return (
      <FieldRow
        key={`${component} ${fieldId}`}
        field={field}
        value={value}
        options={workbench.entities.map((entity) => ({
          id: entity.id,
          text: `${names.get(entity.id) ?? 'No components'} · ${shortId(entity.id)}`,
        }))}
        {...target}
        bytesUrl={bytesUrl}
        onChange={
          input && ((next) => toChange(sendInput(input, { type: 'store/set-field', payload: { ...at, value: next } })))
        }
        onListChange={
          input &&
          ((change) =>
            toChange(
              sendInput(input, {
                type: `store/${change.operation}`,
                payload: { ...at, reference: change.reference },
              }),
            ))
        }
        onClear={input && (() => toChange(sendInput(input, { type: 'store/clear-field', payload: at })))}
      />
    )
  }

  const run = async (plan: Plan, label = 'change the picture') => {
    const outcome = await runGroupedPlan(plan, input, label)
    return outcome.ok ? undefined : outcome.problem
  }

  const history =
    state === undefined ? undefined : (
      {
        read: states.read,
        onRestore: (listed: ListedState) =>
          run(actions.restoreState(state, { asset, snapshot: listed }), 'restore a picture state'),
        onRetry: states.reload,
        onCollect: () => {
          if (states.read.status === 'ready') {
            setCollecting({ kept: keptHashes(states.read.states) })
          }
        },
      }
    )

  return (
    <div className={`@container min-w-0 ${fill ? 'h-full' : ''}`}>
      <div className={`flex min-w-0 flex-col ${fill ? '@min-[720px]:h-full' : '@min-[720px]:h-[85vh]'}`}>
        <ImageTabHead
          label={assetLabel(owner, product.definitions, pathsOf(files.product, asset))}
          id={asset}
          hash={hash}
          bytesUrl={bytesUrl}
          entry={entry}
          uses={assetUses(product).get(asset) ?? 0}
          cost={pipeline?.cost}
        />
        <ImageTabPanel
          pipeline={pipeline}
          state={state}
          stageTypes={state?.stageTypes ?? []}
          selected={stage}
          onSelect={onStage}
          run={run}
          disabled={input === undefined}
          bytesUrl={bytesUrl}
          renderView={renderView}
          renderSetting={renderSetting}
          viewFields={viewFields}
          history={history}
        />
      </div>
      {collecting && state && (
        <CollectDialog
          state={state}
          asset={asset}
          kept={collecting.kept}
          run={run}
          onClose={() => {
            setCollecting(undefined)
          }}
        />
      )}
    </div>
  )
}

/**
 * The panel of an image tab: the head of the asset, the list of its stages, and the panel of the selected row.
 */
export const ImageTabTool = (props: ImageTabToolProps) => (
  <PagePartsContext value={props.port}>
    <Tab {...props} />
  </PagePartsContext>
)
