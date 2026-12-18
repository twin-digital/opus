import type { Reveal } from '../components/reveal.js'
import { scrollToMark } from '../components/reveal-mark.js'
import type { ConstructList } from '@thrashplay/wishem-construct-manager'
import {
  ASSET_FILES_ID,
  PRODUCT_ASSET_FILES_ID,
  readAssetFilesPart,
  storeInputs,
  type CodePart,
  type Id,
  type Model,
  type ProductProblem,
} from '@thrashplay/wishem-core'
import {
  actions,
  fileStageOf,
  garbagePlan,
  GENERATE_TYPE,
  projectCost,
  readPipelines,
  type NewId,
  type Plan,
} from '@thrashplay/wishem-image-pipeline'
import { sendInput, type InputPort } from '@thrashplay/wishem-renderer-react'
import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type FocusEvent,
  type ReactNode,
} from 'react'
import type { ChangeOutcome } from '../components/FieldRow.js'
import { ConfirmDialog } from '../components/ConfirmDialog.js'
import { DropOverlay } from '../components/DropOverlay.js'
import { replaceImage } from './replace-image.js'
import { NewImageDialog } from '../components/NewImageDialog.js'
import { assetImageField, assetImageHash, runOnlyItems } from '../components/assets.js'
import { typeLabelError } from '../components/type-edit.js'
import { ProductPanel, type PanelModel } from '../components/ProductPanel.js'
import { newId } from './new-id.js'
import { outcomeText } from '../outcome-text.js'
import type { IdPrefix } from './new-id.js'
import { problemMarks } from '../components/problem-place.js'
import { PagePartsContext } from './page-parts.js'
import type { PagePort } from './page-port.js'
import { runGroupedPlan } from './pipeline-host.js'
import { runState } from './run-state.js'
import { faultText, NO_PORT, stagePortOf, useScriptFault, useWaiting, waitText } from './script-fault.js'
import { useFileDrop } from './use-file-drop.js'
import { useImport } from './use-import.js'
import { useByteEntry } from './use-byte-entry.js'
import { useProductLoaded } from './product-load.js'
import { usePart } from './use-part.js'
import { usePipelineState } from './use-pipeline.js'
import { keptHashes, readStates, type ListedState } from './use-pipeline-states.js'
import type { StageState } from './use-stage-link.js'

/**
 * The input types of the store `product`.
 */
export const PRODUCT_SET_FIELD = 'product/set-field'
export const PRODUCT_CLEAR_FIELD = 'product/clear-field'
export const PRODUCT_ADD_REFERENCE = 'product/add-reference'
export const PRODUCT_REMOVE_REFERENCE = 'product/remove-reference'
export const PRODUCT_SET_ENTITY_ENABLED = 'product/set-entity-enabled'
export const PRODUCT_SET_COMPONENT_ENABLED = 'product/set-component-enabled'
export const PRODUCT_ADD_ENTITY = 'product/add-entity'
export const PRODUCT_ADD_COMPONENT = 'product/add-component'

/**
 * The selection of the panel: one entity or one asset.
 */
export interface PanelSelection {
  kind: 'entity' | 'asset'
  id: Id
}

const EMPTY_MODEL: Model = { assets: [], definitions: [], entities: [] }

const PREFIXES = { asset: 'a', entity: 'e', component: 'c', componentType: 'ct', field: 'fld' } as const
const newPlanId: NewId = (kind) => newId(PREFIXES[kind])

export interface ProductToolProps {
  port: PagePort
  /**
   * With no value, each control is disabled.
   */
  input: InputPort | undefined
  /**
   * The stage link of `play`, which the page opens.
   */
  stage: StageState
  /**
   * Gets `[]` or `["<source>:<id>"]` on each change of the selected entity (`[]` for an asset), and `[]` when the tool unmounts.
   */
  onSelection?: (selection: readonly string[]) => void
  /**
   * Gets the model, the component type, and the origin. The origin `component` has the component: the designer
   * pressed the label of a type. The origin `new` has none: the designer made the type with `New component type`.
   * The origin `list` has none: the designer pressed a row of the list of the component types.
   */
  onOpenType?: (open: { target: PanelModel; type: Id; component?: Id; origin: 'component' | 'new' | 'list' }) => void
  /**
   * Opens the image tab of an asset of the product. With no value, the panel offers no image tab.
   */
  onEditImage?: (asset: Id, stage?: Id) => void
  /**
   * Makes the ID of a new entity or component, for the tests and the style guide. Default: `newId`.
   */
  makeId?: (prefix: IdPrefix) => string
  /**
   * The joined list of the problems of the page.
   */
  problems?: readonly ProductProblem[]
  /**
   * The last go-to of the page from a row of the Problems panel.
   */
  reveal?: Reveal
  /**
   * The last pick of the stage. A new `n` selects `entity` of the product.
   */
  pick?: { n: number; entity: Id }
  /**
   * Called by the button `Show problems` of the message of a product model that is not correct.
   */
  onShowProblems?: () => void
  /**
   * A new `n` sets the select Model to `Game` and opens the form of `New component type`.
   */
  newTypeRequest?: { n: number }
}

const STRUCTURE = new Set(['add-entity', 'add-component', 'remove-entity', 'remove-component', 'remove-asset'])

const subjectOf = (operation: string): string =>
  STRUCTURE.has(operation) ? 'the panel'
  : operation.endsWith('-enabled') ? 'the flag'
  : operation === 'set-asset-name' || operation === 'set-entity-name' ? 'the name'
  : 'the value'

const toChange = (outcome: Awaited<ReturnType<typeof sendInput>>, subject = 'the value'): ChangeOutcome =>
  outcome.ok ? { saved: true } : { saved: false, reason: outcomeText(outcome, subject) }

const NewImage = ({
  input,
  onCreated,
  onClose,
}: {
  input: InputPort | undefined
  onCreated: (asset: Id) => void
  onClose: () => void
}) => {
  const state = usePipelineState()
  const run = async (plan: Plan) => {
    const outcome = await runGroupedPlan(plan, input, 'add a picture')
    return outcome.ok ? undefined : outcome.problem
  }
  return state ? <NewImageDialog state={state} run={run} onCreated={onCreated} onClose={onClose} /> : null
}

const NOT_SETTLED = 'A stage works. Try again after the run.'
const NOT_READ = 'The earlier states could not be read.'

type Collect =
  | { phase: 'reading' }
  | { phase: 'stopped'; text: string }
  | { phase: 'ready'; kept: ReadonlyMap<Id, ReadonlySet<string>> }

/**
 * The dialog of `Collect garbage of all images...`. It reads the earlier states of each image asset, and then asks.
 */
const CollectAll = ({ input, onClose }: { input: InputPort | undefined; onClose: () => void }) => {
  const state = usePipelineState()
  const [collect, setCollect] = useState<Collect>({ phase: 'reading' })
  const started = useRef(false)

  useEffect(() => {
    if (state === undefined || started.current) {
      return
    }
    started.current = true
    const views = readPipelines(state)
    if (views.some(({ settled }) => !settled)) {
      setCollect({ phase: 'stopped', text: NOT_SETTLED })
      return
    }
    void Promise.all(views.map(async ({ asset }) => [asset, await readStates(asset)] as const)).then(
      (read) => {
        const kept = new Map<Id, ReadonlySet<string>>(
          read.map(([asset, states]: readonly [Id, readonly ListedState[]]) => [asset, keptHashes(states)] as const),
        )
        setCollect({ phase: 'ready', kept })
      },
      () => {
        setCollect({ phase: 'stopped', text: NOT_READ })
      },
    )
  }, [state])

  const run = async (plan: Plan) => {
    const outcome = await runGroupedPlan(plan, input, 'collect garbage')
    return outcome.ok ? undefined : outcome.problem
  }

  const ready = collect.phase === 'ready' ? collect.kept : undefined
  // The plan follows the current state, so a picture that a run adds while the dialog is open stays.
  const plan = useMemo(
    () => (state && ready ? garbagePlan(state, (asset) => ready.get(asset) ?? new Set()) : undefined),
    [state, ready],
  )
  if (collect.phase !== 'ready' || !state || !plan) {
    return (
      <ConfirmDialog
        title='Collect garbage of all images'
        message={collect.phase === 'stopped' ? collect.text : 'Reading states'}
        onClose={onClose}
      />
    )
  }
  const count = plan.pictures.length
  const empty = count === 0 && plan.entities.length === 0
  return (
    <ConfirmDialog
      title='Collect garbage of all images'
      message={
        empty ? 'Nothing to remove.'
        : count === 0 ?
          'Remove the pipelines of the images that are gone?'
        : `Remove ${String(count)} ${count === 1 ? 'picture' : 'pictures'} that nothing uses?`
      }
      confirm={
        empty ? undefined : (
          {
            label: 'Remove',
            run: () =>
              readPipelines(state).some(({ settled }) => !settled) ?
                Promise.resolve(NOT_SETTLED)
              : run(actions.collectGarbage(state, plan)),
          }
        )
      }
      onClose={onClose}
    />
  )
}

/**
 * Draws nothing when the port reads no part `product`.
 */
export const ProductTool = ({
  port,
  input,
  stage,
  onSelection,
  onOpenType,
  onEditImage,
  makeId,
  problems,
  reveal,
  pick,
  onShowProblems,
  newTypeRequest,
}: ProductToolProps): ReactNode => {
  const product = usePart(port, 'product') as Model | undefined
  const workbench = usePart(port, 'store') as Model | undefined
  const productCode = usePart(port, 'product-code') as CodePart | undefined
  const workbenchCode = usePart(port, 'code') as CodePart | undefined
  const workbenchPaths = usePart(port, ASSET_FILES_ID)
  const productPaths = usePart(port, PRODUCT_ASSET_FILES_ID)
  const files = useMemo(
    () => ({ store: readAssetFilesPart(workbenchPaths), product: readAssetFilesPart(productPaths) }),
    [workbenchPaths, productPaths],
  )
  const rawFault = useScriptFault(stage)
  const rawWaiting = useWaiting(stage)
  const [selected, setSelected] = useState<PanelSelection>()
  const lastKind = useRef<PanelSelection['kind']>('entity')
  const [source, setSource] = useState<PanelModel>('product')
  const [created, setCreated] = useState<{ id: Id; focus: 'type' | 'row' }>()
  // The mark of the last go-to to an entity or an asset, and the last `n` that the tool read.
  const [mark, setMark] = useState<Reveal>()
  const [seen, setSeen] = useState<number>()
  // The last `n` of `pick` that the tool read.
  const [seenPick, setSeenPick] = useState<number>()
  // The last `n` of `newTypeRequest` that the tool read, and the count that opens the form.
  const [seenNewType, setSeenNewType] = useState<number>()
  const [openNewType, setOpenNewType] = useState<number>()
  const picked = useRef<Id>(undefined)
  const store = source === 'product' ? 'product' : 'store'
  const model = source === 'product' ? product : (workbench ?? EMPTY_MODEL)
  const fault = source === 'product' ? rawFault : undefined
  const waiting =
    source === 'product' ?
      rawWaiting.map((item) => ({
        componentType: item.componentType,
        text: waitText(
          item,
          product?.definitions.find((definition) => definition.id === item.componentType)?.label ?? item.componentType,
        ),
      }))
    : undefined
  const wrapper = useRef<HTMLDivElement>(null)
  const focusInInspector = useRef(false)
  const focusNew = useRef<{ id: Id; focus: 'type' | 'row' } | undefined>(undefined)
  const bytesUrl = useCallback((hash: string) => port.bytesUrl(hash), [port])
  const imported = useImport(
    input,
    product?.definitions ?? [],
    source === 'workbench' ? 'An import adds an asset to the product.' : undefined,
  )
  const dragging = useFileDrop(imported.onFiles, product !== undefined)
  const [newAsset, setNewAsset] = useState<Id>()
  // The asset and the entity of the last `Generate image...`.
  const [generated, setGenerated] = useState<Readonly<Record<string, Id>>>()
  const [generateProblem, setGenerateProblem] = useState<string>()
  const [collecting, setCollecting] = useState(false)
  const total = useMemo(() => workbench && projectCost({ workbench }), [workbench])

  const generateImage = async () => {
    if (product === undefined) {
      return
    }
    setGenerateProblem(undefined)
    // The action reads the product model only.
    const state = {
      product,
      workbench: workbench ?? EMPTY_MODEL,
      tasks: {},
      digest: '',
      files: {},
      stageTypes: [],
    }
    const plan = actions.newImageAsset(state, { source: 'generate' }, newPlanId)
    const outcome = await runGroupedPlan(plan, input, 'generate a picture')
    if (!outcome.ok) {
      setGenerateProblem(outcome.problem)
    } else if (plan.ok) {
      setGenerated(plan.made)
    }
  }

  // The new asset is selected, and its image opens, when the two models hold it.
  useEffect(() => {
    if (generated === undefined || !product?.assets.some(({ id }) => id === generated.asset)) {
      return
    }
    const stage = workbench?.entities
      .find(({ id }) => id === generated.entity)
      ?.components.find(({ type }) => type === GENERATE_TYPE)
    if (stage === undefined) {
      return
    }
    setGenerated(undefined)
    setSource('product')
    setSelected({ kind: 'asset', id: generated.asset })
    onEditImage?.(generated.asset, stage.id)
  }, [generated, product, workbench, onEditImage])

  // The page closes the tab of an asset that the model does not hold: the tab opens when the model holds the asset.
  useEffect(() => {
    if (newAsset !== undefined && product?.assets.some(({ id }) => id === newAsset)) {
      setNewAsset(undefined)
      onEditImage?.(newAsset)
    }
  }, [newAsset, product, onEditImage])

  const exists =
    selected !== undefined &&
    (model?.[selected.kind === 'entity' ? 'entities' : 'assets'].some((candidate) => candidate.id === selected.id) ??
      false)
  if (selected !== undefined && !exists) {
    lastKind.current = selected.kind
    setSelected(undefined)
    setMark(undefined)
  }
  const entityId = exists && selected.kind === 'entity' ? selected.id : undefined
  const constructs = usePart(port, 'constructs') as ConstructList | undefined
  const status = runState({ entry: constructs?.constructs.play, canSend: false }).status
  const stagePort = stagePortOf(stage)
  const run =
    source === 'product' && stagePort !== undefined && (status === 'Running' || status === 'Paused') ?
      status === 'Running' ?
        'running'
      : 'paused'
    : undefined
  const liveModel = usePart(run === undefined ? NO_PORT : (stagePort ?? NO_PORT), 'store') as Model | undefined
  const live = useMemo(() => {
    const entity = liveModel?.entities.find(({ id }) => id === entityId)
    return run && entity ?
        Object.fromEntries(entity.components.map(({ id, fields }) => [id, fields] as const))
      : undefined
  }, [run, liveModel, entityId])
  const liveAssets = useMemo(
    () => (run && liveModel && product ? runOnlyItems(product, liveModel, files.product) : undefined),
    [run, liveModel, product, files.product],
  )
  const asset = exists && selected.kind === 'asset' ? model?.assets.find(({ id }) => id === selected.id) : undefined
  const hash = asset && model && assetImageHash(asset, model.definitions)
  const assetEntry = useByteEntry(port, source === 'product' ? 'product-bytes' : 'bytes', hash)

  // A new go-to to an entity or an asset sets the select Model to `Product` and selects its target.
  if (reveal === undefined) {
    if (mark !== undefined) {
      setMark(undefined)
    }
    if (seen !== undefined) {
      setSeen(undefined)
    }
  } else if (reveal.n !== seen) {
    setSeen(reveal.n)
    const { place } = reveal
    if (place.kind === 'entity' || place.kind === 'asset') {
      setSource('product')
      setCreated(undefined)
      setSelected(place.kind === 'entity' ? { kind: 'entity', id: place.entity } : { kind: 'asset', id: place.asset })
      setMark(reveal)
    } else {
      setMark(undefined)
    }
  }

  // A new pick of the stage sets the select Model to `Product` and selects its entity.
  if (pick === undefined) {
    if (seenPick !== undefined) {
      setSeenPick(undefined)
    }
  } else if (pick.n !== seenPick) {
    setSeenPick(pick.n)
    setSource('product')
    setCreated(undefined)
    setMark(undefined)
    setSelected({ kind: 'entity', id: pick.entity })
    picked.current = pick.entity
  }

  // A new request of the stage sets the select Model to `Game` and opens the form of `New component type`.
  if (newTypeRequest === undefined) {
    if (seenNewType !== undefined) {
      setSeenNewType(undefined)
    }
  } else if (newTypeRequest.n !== seenNewType) {
    setSeenNewType(newTypeRequest.n)
    setSource('product')
    setCreated(undefined)
    setMark(undefined)
    setSelected(undefined)
    setOpenNewType(newTypeRequest.n)
  }

  // The new entity or the copy is selected when the model holds it, whether the outcome or the part arrives first.
  if (created !== undefined && model?.entities.some((entity) => entity.id === created.id)) {
    setSelected({ kind: 'entity', id: created.id })
    setCreated(undefined)
    focusNew.current = created
  }

  const selectionKey = entityId === undefined ? '' : `${source}:${entityId}`
  const report = useRef(onSelection)
  report.current = onSelection

  useEffect(() => {
    report.current?.(selectionKey === '' ? [] : [selectionKey])
  }, [selectionKey])

  useEffect(
    () => () => {
      report.current?.([])
    },
    [],
  )

  // After the removal of the selected entity or asset, the focus goes to its list.
  useLayoutEffect(() => {
    if (selected === undefined && focusInInspector.current) {
      focusInInspector.current = false
      const target =
        lastKind.current === 'entity' ?
          wrapper.current?.querySelector('nav')
        : (wrapper.current?.querySelector<HTMLElement>('[data-assets] [role="listbox"] [tabindex="0"]') ??
          wrapper.current?.querySelector<HTMLElement>('[data-assets] > div'))
      target?.focus()
    }
  }, [selected])

  // After a creation, the focus goes to the select `Component type` of the new entity. After a copy, it goes to the row of the copy.
  useLayoutEffect(() => {
    const target = focusNew.current
    if (target && selected !== undefined) {
      focusNew.current = undefined
      wrapper.current
        ?.querySelector<HTMLElement>(
          target.focus === 'type' ? '[data-add-component] [role="combobox"]' : `[data-entity-row="${target.id}"]`,
        )
        ?.focus()
    }
  }, [selected])

  // After a pick of the stage, the row of the entity scrolls into view. The focus stays.
  useLayoutEffect(() => {
    const id = picked.current
    if (id !== undefined && selected?.kind === 'entity' && selected.id === id) {
      picked.current = undefined
      scrollToMark(wrapper.current?.querySelector(`[data-entity-row="${id}"]`))
    }
  }, [selected])
  const loaded = useProductLoaded(port)
  const onMessageButton = useRef(false)
  // The focus on `Show problems` goes to the entity list when the model loads.
  useLayoutEffect(() => {
    if (loaded && onMessageButton.current) {
      onMessageButton.current = false
      wrapper.current?.querySelector<HTMLElement>('nav')?.focus()
    }
  }, [loaded])

  const marks = useMemo(
    () =>
      source === 'product' && problems ? problemMarks(problems, { product, code: productCode }).entities : undefined,
    [source, problems, product, productCode],
  )

  if (!product || !model) {
    return null
  }

  const track = (event: FocusEvent<HTMLDivElement>, entering: boolean) => {
    const target = event.target as HTMLElement
    if (entering) {
      onMessageButton.current = target.closest('section[aria-label="Product model"]') !== null
    } else if (target.isConnected) {
      onMessageButton.current = false
    }
    if (entering) {
      focusInInspector.current = !target.closest('nav, [data-assets]')
    } else if (target.isConnected && !event.relatedTarget) {
      focusInInspector.current = false
    }
  }

  return (
    <div
      ref={wrapper}
      onFocus={(event) => {
        track(event, true)
      }}
      onBlur={(event) => {
        track(event, false)
      }}
    >
      <ProductPanel
        model={model}
        cost={total}
        files={files}
        bytesUrl={bytesUrl}
        imports={{
          ...imported.controls,
          onGenerate: () => void generateImage(),
          onCollect:
            input === undefined ? undefined : (
              () => {
                setCollecting(true)
              }
            ),
          problem: generateProblem,
          renderNewImage: (close) => (
            <PagePartsContext value={port}>
              <NewImage input={input} onCreated={setNewAsset} onClose={close} />
            </PagePartsContext>
          ),
        }}
        scope={
          source === 'product' ?
            [{ store: 'product', model: product }]
          : [
              { store: 'store', model },
              { store: 'product', model: product },
            ]
        }
        holders={
          source === 'product' ?
            [{ store: 'product', model: product }, ...(workbench ? [{ store: 'store', model: workbench }] : [])]
          : [...(workbench ? [{ store: 'store', model: workbench }] : []), { store: 'product', model: product }]
        }
        source={source}
        notCorrect={!loaded}
        onShowProblems={onShowProblems}
        reveal={mark}
        marks={marks}
        onSource={(next) => {
          setMark(undefined)
          setOpenNewType(undefined)
          setSource(next)
          setSelected(undefined)
          setCreated(undefined)
        }}
        selected={entityId}
        selectedAsset={exists && selected.kind === 'asset' ? selected.id : undefined}
        assetEntry={assetEntry}
        fault={fault && { entity: fault.entity, component: fault.component, text: faultText(fault) }}
        waiting={waiting}
        live={live}
        run={run}
        liveAssets={liveAssets}
        onKeepLive={
          input &&
          (async ({ component, field, value }) => {
            const outcome = await sendInput(
              input,
              value === undefined ?
                { type: PRODUCT_CLEAR_FIELD, payload: { component, field } }
              : { type: PRODUCT_SET_FIELD, payload: { component, field, value } },
            )
            return toChange(outcome)
          })
        }
        onSelect={(id) => {
          if (selected?.kind !== 'entity' || selected.id !== id) {
            setMark(undefined)
          }
          setSelected({ kind: 'entity', id })
        }}
        onSelectAsset={(id) => {
          if (selected?.kind !== 'asset' || selected.id !== id) {
            setMark(undefined)
          }
          setSelected({ kind: 'asset', id })
        }}
        onEditImage={onEditImage}
        makeId={makeId}
        onCreated={(id) => {
          setCreated({ id, focus: 'type' })
        }}
        onDuplicated={(id) => {
          setCreated({ id, focus: 'row' })
        }}
        onOpenType={
          onOpenType &&
          ((component, type) => {
            onOpenType({ target: source, type, component, origin: 'component' })
          })
        }
        code={source === 'product' ? productCode : workbenchCode}
        onOpenListType={
          onOpenType &&
          ((type) => {
            onOpenType({ target: source, type, origin: 'list' })
          })
        }
        {...(openNewType !== undefined && { openNewType })}
        newType={
          input && {
            create: async (label) => {
              const type = newId('ct')
              const outcome = await sendInput(
                input,
                storeInputs(store).addComponentType({ componentType: { id: type, label, fields: [] } }),
              )
              if (!outcome.ok) {
                return { ok: false, reason: outcomeText(outcome, 'the component types') }
              }
              onOpenType?.({ target: source, type, origin: 'new' })
              return { ok: true }
            },
            labelError: (label) => typeLabelError(label, model),
          }
        }
        onChange={
          input &&
          (async (change) => {
            const outcome = await sendInput(input, { type: `${store}/${change.operation}`, payload: change.payload })
            return toChange(outcome, subjectOf(change.operation))
          })
        }
        onReplaceImage={
          input && source === 'product' ?
            async (id, file) => {
              const target = product.assets.find((candidate) => candidate.id === id)
              const stage = workbench && fileStageOf(product, workbench, id)
              const stageField =
                stage &&
                workbench.definitions
                  .flatMap((definition) => definition.fields)
                  .find((candidate) => candidate.id === stage.field)
              if (stage && stageField?.type !== 'bytes') {
                return { saved: false, reason: 'The File stage has no file field.' }
              }
              const field =
                stage ?
                  { component: stage.component, field: stage.field, accept: stageField?.accept ?? [] }
                : target && assetImageField(target, product.definitions)
              if (!field) {
                return { saved: false, reason: 'The asset has no image field.' }
              }
              const type = stage ? 'store' : 'product'
              return replaceImage(file, field, async (change) =>
                toChange(
                  await sendInput(input, { type: `${type}/${change.operation}`, payload: change.payload }),
                  'the image',
                ),
              )
            }
          : undefined
        }
        onClear={
          input &&
          (async (change) => {
            const outcome = await sendInput(input, { type: `${store}/clear-field`, payload: change })
            return toChange(outcome)
          })
        }
      />
      {collecting && (
        <PagePartsContext value={port}>
          <CollectAll
            input={input}
            onClose={() => {
              setCollecting(false)
            }}
          />
        </PagePartsContext>
      )}
      {dragging && <DropOverlay />}
    </div>
  )
}
