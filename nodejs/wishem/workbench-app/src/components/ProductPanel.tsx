import { useLayoutEffect, useRef, useState, type ReactNode } from 'react'
import { IMAGE_REQUIRES } from '@thrashplay/wishem-image-pipeline/definitions'
import { meetsRequirement, type ReferenceScope as Scope } from '@thrashplay/wishem-core'
import type {
  Asset,
  AssetFilesPart,
  FieldDefinition,
  AddComponentPayload,
  AddEntityPayload,
  ByteEntry,
  ClearFieldPayload,
  Component,
  Entity,
  FieldValue,
  Id,
  Model,
  ReferencePayload,
  ReferenceScope,
  RemoveComponentPayload,
  RemoveEntityPayload,
  SetAssetEnabledPayload,
  SetComponentEnabledPayload,
  SetEntityEnabledPayload,
  SetFieldPayload,
} from '@thrashplay/wishem-core'
import { duplicateEntity } from '@thrashplay/wishem-core'
import { newId, type IdPrefix } from '../tools/new-id.js'
import { assetFieldView } from './asset-field.js'
import { assetListView } from './asset-list-field.js'
import { assetImageHash, assetItems, assetLabel, assetUses, pathsOf, type AssetFilesByStore } from './assets.js'
import { AssetList } from './AssetList.js'
import { componentFieldView, componentListView } from './component-field.js'
import { entityTerms } from './list-filter.js'
import { entityName, shortId } from './entity-name.js'
import { EntityInspector, type InspectedComponent } from './EntityInspector.js'
import { EntityList } from './EntityList.js'
import { liveRow } from './live-values.js'
import type { ChangeOutcome, ReferenceOption } from './FieldRow.js'
import { Callout, Field, Select, type SelectOption } from '@thrashplay/wishem-ui'
import { NewTypeForm, type NewType } from './NewTypeForm.js'
import { ImportControls, type ImportControlsProps } from './ImportControls.js'
import type { MarkSeverity } from './problem-place.js'
import type { Reveal } from './reveal.js'
import { RemoveCheck } from './RemoveCheck.js'
import { componentRemoval, entityRemoval, hasImpact, type RemovalHolder } from './removal.js'
import { FAILED } from './use-structure-action.js'
import { WorkbenchModelCallout } from './WorkbenchModelCallout.js'

/**
 * A change that the panel sends: the operation of the store input and its payload.
 */
export type ProductChange =
  | { operation: 'set-field'; payload: SetFieldPayload }
  | { operation: 'add-reference' | 'remove-reference'; payload: ReferencePayload }
  | { operation: 'set-entity-enabled'; payload: SetEntityEnabledPayload }
  | { operation: 'set-component-enabled'; payload: SetComponentEnabledPayload }
  | { operation: 'add-entity'; payload: AddEntityPayload }
  | { operation: 'add-component'; payload: AddComponentPayload }
  | { operation: 'remove-entity'; payload: RemoveEntityPayload }
  | { operation: 'remove-component'; payload: RemoveComponentPayload }
  | { operation: 'set-asset-enabled'; payload: SetAssetEnabledPayload }

type TargetField = NonNullable<InspectedComponent['targetFields']>[Id]

/**
 * The options and the state of a field of a component, for a field that has them. `shown` is the value that the row of a
 * `component-list` field shows.
 */
export const targetFieldOf = (
  { model, scope, files }: { model: Model; scope: Scope; files?: AssetFilesByStore },
  field: FieldDefinition,
  value: FieldValue | undefined,
  shown: FieldValue | undefined = value,
): TargetField | undefined => {
  const modelFiles: AssetFilesPart | undefined = files?.[scope[0]?.store ?? '']
  return (
    field.type === 'component' ? componentFieldView(scope, field, value, files)
    : field.type === 'component-list' ? { items: componentListView(scope, field, shown, files) }
    : field.type === 'asset' ? assetFieldView(model, field, value, modelFiles)
    : field.type === 'asset-list' || field.type === 'image-list' ? assetListView(model, field, modelFiles)
    : undefined
  )
}

/**
 * True for an asset with a component that holds a picture, as the pipeline of an image takes it.
 */
const isImageAsset = (asset: Asset, definitions: Model['definitions']): boolean =>
  asset.components.some((component) => {
    const definition = definitions.find(({ id }) => id === component.type)
    return definition !== undefined && meetsRequirement(definition, IMAGE_REQUIRES).ok
  })

/**
 * The model that the panel shows: the product, or the workbench.
 */
export type PanelModel = 'product' | 'workbench'

const SOURCES: readonly SelectOption[] = [
  { value: 'product', label: 'Game' },
  { value: 'workbench', label: 'Workbench (tools)' },
]

export interface ProductPanelProps {
  /**
   * The model of the panel.
   */
  model: Model
  /**
   * The models that the `component` fields of `model` can name, `model` first.
   */
  scope: ReferenceScope
  /**
   * The parts of the asset files, for the labels of the assets.
   */
  files?: AssetFilesByStore
  /**
   * The address of the bytes of a hash, for the thumbnails.
   */
  bytesUrl: (hash: string) => string
  /**
   * The import controls of the assets section.
   */
  imports: ImportControlsProps
  /**
   * What all images of the project cost, in US dollars.
   */
  cost?: number
  /**
   * The value of the select Model.
   */
  source: PanelModel
  onSource: (source: PanelModel) => void
  /**
   * The selected entity.
   */
  selected?: Id
  onSelect: (id: Id) => void
  /**
   * The selected asset. It shows in the inspector and the assets section.
   */
  selectedAsset?: Id
  onSelectAsset?: (id: Id) => void
  /**
   * With a value and the source `product`, an image asset has the button `Edit image`, and a double click on it calls
   * this.
   */
  onEditImage?: (asset: Id) => void
  /**
   * The byte entry of the picture of the selected asset.
   */
  assetEntry?: ByteEntry
  onChange?: (change: ProductChange) => Promise<ChangeOutcome>
  onClear?: (change: ClearFieldPayload) => Promise<ChangeOutcome>
  /**
   * The fault of a script: its entity and component, and the text for the callout.
   */
  fault?: { entity: Id; component: Id; text: string }
  /**
   * The scripts that wait: the component type of each, and the text for the callout.
   */
  waiting?: readonly { componentType: Id; text: string }[]
  /**
   * With a value, the label of a component type in the inspector opens that type.
   */
  onOpenType?: (component: Id, type: Id) => void
  /**
   * The new component type of the section `Component types`. With no value, `New component type` is disabled.
   */
  newType?: NewType
  /**
   * The live values of the components of the selected entity, by component ID.
   */
  live?: Readonly<Record<Id, Readonly<Record<Id, FieldValue>>>>
  /**
   * The run mode. With a value and the source `product`, the panel shows the run mark and the live values.
   */
  run?: 'running' | 'paused'
  onKeepLive?: (change: { component: Id; field: Id; value: FieldValue | undefined }) => Promise<ChangeOutcome>
  /**
   * The models that a removal looks at for the fields that it breaks or that block it, each with its store.
   * Default: `scope`.
   */
  holders?: ReferenceScope
  /**
   * Makes the ID of a new entity or component. Default: `newId`.
   */
  makeId?: (prefix: IdPrefix) => string
  /**
   * Called after the outcome `saved` of `add-entity`, with the new ID.
   */
  onCreated?: (entity: Id) => void
  /**
   * The target of the last go-to. The inspector marks its component or field, and the asset list marks its asset.
   */
  reveal?: Reveal
  /**
   * The highest severity of the problems of each entity: the badge of its item.
   */
  marks?: ReadonlyMap<Id, MarkSeverity>
  /**
   * Called after the outcome `saved` of the `add-entity` input of Duplicate, with the ID of the copy.
   */
  onDuplicated?: (entity: Id) => void
}

type Origin = 'list' | 'inspector'

/**
 * The section `Component types`: its heading, the button `New component type`, and the form.
 */
export const ComponentTypesSection = ({ newType }: { newType?: NewType }) => (
  <section aria-label='Component types' data-component-types className='border-t border-line'>
    <div className='px-4 py-2'>
      <span className='font-mono text-label font-medium text-fg-muted uppercase'>Component types</span>
    </div>
    <NewTypeForm newType={newType} />
  </section>
)

/**
 * The entity list, the assets section, and the inspector of a model: two columns from 768 pixels, one column below.
 */
export const ProductPanel = ({
  model,
  scope,
  files,
  bytesUrl,
  imports,
  cost,
  source,
  onSource,
  selected,
  onSelect,
  selectedAsset,
  onSelectAsset,
  onEditImage,
  assetEntry,
  onChange,
  onClear,
  fault,
  waiting = [],
  onOpenType,
  newType,
  live,
  run,
  onKeepLive,
  holders = scope,
  makeId = newId,
  onCreated,
  reveal,
  marks,
  onDuplicated,
}: ProductPanelProps) => {
  const runMode = source === 'product' ? run : undefined
  const root = useRef<HTMLDivElement>(null)
  const filterRef = useRef<HTMLInputElement>(null)
  const mounted = useRef(true)
  const busy = useRef(false)
  const [check, setCheck] = useState<{ entity: Id; target: Id; origin: Origin }>()
  const [removing, setRemoving] = useState<{ entity: Id; target: Id }>()
  const [removeError, setRemoveError] = useState<{ entity: Id; target: Id; text: string }>()
  const [refocus, setRefocus] = useState<{ entity: Id; component: Id; index: number }>()
  const [duplicateError, setDuplicateError] = useState<string>()
  const [listFocus, setListFocus] = useState<{ removed: Id; next?: Id }>()
  const [addFocus, setAddFocus] = useState<Id>()

  const modelFiles = files?.[scope[0]?.store ?? '']
  const waitTexts = new Map(waiting.map((wait) => [wait.componentType, wait.text]))
  const items = model.entities.map((entity) => ({
    id: entity.id,
    name: entityName(entity, model.definitions),
    shortId: shortId(entity.id),
    terms: entityTerms(entity, model.definitions),
    enabled: entity.enabled,
    problem: marks?.get(entity.id),
    scriptError: fault?.entity === entity.id,
    scriptWaits: entity.components.some((component) => waitTexts.has(component.type)),
  }))
  const options: ReferenceOption[] = items.map((item) => ({ id: item.id, text: `${item.name} · ${item.shortId}` }))

  const liveValues = runMode ? live : undefined
  // The value that the row shows: the live value in the run mode.
  const shownValue = ({ id, fields }: Component, field: Id) => liveRow(fields, liveValues?.[id], field).value

  const inspectedComponents = (owner: Entity): InspectedComponent[] =>
    owner.components.flatMap((component): InspectedComponent[] => {
      const definition = model.definitions.find((candidate) => candidate.id === component.type)
      return definition ?
          [
            {
              id: component.id,
              definition,
              enabled: component.enabled,
              values: component.fields,
              targetFields: Object.fromEntries(
                definition.fields.flatMap((field): [Id, TargetField][] => {
                  const target = targetFieldOf(
                    { model, scope, files },
                    field,
                    component.fields[field.id],
                    shownValue(component, field.id),
                  )
                  return target ? [[field.id, target]] : []
                }),
              ),
            },
          ]
        : []
    })

  const entity = model.entities.find((candidate) => candidate.id === selected)
  const asset = entity ? undefined : model.assets.find((candidate) => candidate.id === selectedAsset)
  const owner = entity ?? asset
  const paths = asset && pathsOf(modelFiles, asset.id)
  const inspected =
    owner &&
    ({
      id: owner.id,
      name: entity ? entityName(entity, model.definitions) : assetLabel(owner, model.definitions, paths),
      enabled: owner.enabled,
      components: inspectedComponents(owner),
    } satisfies NonNullable<Parameters<typeof EntityInspector>[0]['entity']>)
  const hash = asset && assetImageHash(asset, model.definitions)
  const editImage =
    source === 'product' && onEditImage ?
      (id: Id) => {
        const found = model.assets.find((candidate) => candidate.id === id)
        if (found && isImageAsset(found, model.definitions)) {
          onEditImage(id)
        }
      }
    : undefined

  const store = scope[0]?.store ?? 'product'
  if (check && check.entity !== entity?.id) {
    setCheck(undefined)
  }
  if (removeError && removeError.entity !== entity?.id) {
    setRemoveError(undefined)
  }
  const open = check && check.entity === entity?.id ? check.target : undefined
  const failed = removeError && removeError.entity === entity?.id ? removeError : undefined
  const busyTarget = removing && removing.entity === entity?.id ? removing.target : undefined

  useLayoutEffect(() => {
    mounted.current = true
    return () => {
      mounted.current = false
    }
  }, [])

  // After a removal, the focus goes to the group at the same place, else the last group, else the select.
  useLayoutEffect(() => {
    if (!refocus) {
      return
    }
    if (refocus.entity !== entity?.id) {
      setRefocus(undefined)
      return
    }
    if (entity.components.some(({ id }) => id === refocus.component)) {
      return
    }
    setRefocus(undefined)
    const buttons = Array.from(root.current?.querySelectorAll<HTMLElement>('[data-remove-component]') ?? [])
    const target =
      buttons.at(refocus.index) ??
      buttons.at(-1) ??
      root.current?.querySelector<HTMLElement>('[data-add-component] [role="combobox"]')
    target?.focus()
  }, [refocus, model]) // eslint-disable-line react-hooks/exhaustive-deps

  // After a removal from the list, the focus goes to the row of the next entity, else to `Create entity`.
  useLayoutEffect(() => {
    if (!listFocus || model.entities.some(({ id }) => id === listFocus.removed)) {
      return
    }
    setListFocus(undefined)
    const row =
      listFocus.next === undefined ?
        undefined
      : root.current?.querySelector<HTMLElement>(`[data-entity-row="${listFocus.next}"]`)
    ;(row ?? root.current?.querySelector<HTMLElement>('[data-create-entity]'))?.focus()
  }, [listFocus, model])

  // `Add component` of a row: the focus goes to the select `Component type` of that entity.
  useLayoutEffect(() => {
    if (addFocus === undefined || addFocus !== entity?.id) {
      return
    }
    setAddFocus(undefined)
    root.current?.querySelector<HTMLElement>('[data-add-component] [role="combobox"]')?.focus()
  }, [addFocus, entity?.id])

  const buttonOf = (target: Id): HTMLElement | undefined =>
    target === 'entity' ?
      (root.current?.querySelector<HTMLElement>('[data-remove-entity]') ?? undefined)
    : Array.from(root.current?.querySelectorAll<HTMLElement>('[data-remove-component]') ?? []).find(
        (button) => button.getAttribute('data-remove-component') === target,
      )

  const remove = async (target: Id, owner: Id, origin: Origin) => {
    if (!onChange || busy.current) {
      return
    }
    busy.current = true
    const index = inspected?.components.findIndex(({ id }) => id === target) ?? -1
    const at = items.findIndex(({ id }) => id === owner)
    const next = (
      at + 1 < items.length ? items.at(at + 1)
      : at > 0 ? items.at(at - 1)
      : undefined)?.id
    setRemoveError(undefined)
    setRemoving({ entity: owner, target })
    let outcome: ChangeOutcome
    try {
      outcome = await onChange(
        target === 'entity' ?
          { operation: 'remove-entity', payload: { entity: owner } }
        : { operation: 'remove-component', payload: { component: target } },
      )
    } catch (thrown) {
      console.error(thrown)
      outcome = { saved: false, reason: FAILED }
    }
    busy.current = false
    if (!mounted.current) {
      return
    }
    setRemoving(undefined)
    if (outcome.saved) {
      setCheck(undefined)
      if (target !== 'entity') {
        setRefocus({ entity: owner, component: target, index })
      } else if (origin === 'list') {
        if (next !== undefined) {
          onSelect(next)
        }
        setListFocus({ removed: owner, next })
      }
    } else {
      const failure = target === 'entity' ? 'The entity is not removed.' : 'The component is not removed.'
      setRemoveError({ entity: owner, target, text: `${failure} ${outcome.reason}`.trim() })
    }
  }

  const press = (target: Id, origin: Origin = 'inspector', owner = entity?.id) => {
    if (!onChange || owner === undefined || busy.current) {
      return
    }
    setRemoveError(undefined)
    setDuplicateError(undefined)
    const impact = target === 'entity' ? entityRemoval(holders, store, owner) : componentRemoval(holders, store, target)
    if (hasImpact(impact)) {
      setCheck({ entity: owner, target, origin })
    } else {
      void remove(target, owner, origin)
    }
  }

  const close = (target: Id) => {
    const from = check?.origin
    setCheck(undefined)
    setRemoveError(undefined)
    if (target === 'entity' && from === 'list') {
      root.current?.querySelector<HTMLElement>(`[data-entity-row="${check?.entity}"]`)?.focus()
    } else {
      buttonOf(target)?.focus()
    }
  }

  const duplicate = async (id: Id) => {
    const index = model.entities.findIndex((candidate) => candidate.id === id)
    const original = index < 0 ? undefined : model.entities.at(index)
    if (!onChange || !original || busy.current) {
      return
    }
    busy.current = true
    setDuplicateError(undefined)
    const copy = duplicateEntity(original, model.definitions, makeId)
    let outcome: ChangeOutcome
    try {
      outcome = await onChange({ operation: 'add-entity', payload: { entity: copy, index: index + 1 } })
    } catch (thrown) {
      console.error(thrown)
      outcome = { saved: false, reason: FAILED }
    }
    busy.current = false
    if (!mounted.current) {
      return
    }
    if (outcome.saved) {
      onDuplicated?.(copy.id)
    } else {
      setDuplicateError(`The entity is not duplicated. ${outcome.reason}`.trim())
    }
  }

  const actions = onChange && {
    duplicate: (id: Id) => {
      void duplicate(id)
    },
    remove: (id: Id) => {
      if (id !== entity?.id) {
        onSelect(id)
      }
      press('entity', 'list', id)
    },
    addComponent: (id: Id) => {
      if (id !== entity?.id) {
        onSelect(id)
      }
      setAddFocus(id)
    },
  }

  const checkOf = (target: Id): ReactNode => {
    if (!entity || open !== target) {
      return undefined
    }
    const component = inspected?.components.find(({ id }) => id === target)
    if (target !== 'entity' && !component) {
      return undefined
    }
    return (
      <RemoveCheck
        kind={target === 'entity' ? 'entity' : 'component'}
        name={target === 'entity' ? (inspected?.name ?? '') : (component?.definition.label ?? '')}
        shortId={shortId(target === 'entity' ? entity.id : target)}
        impact={
          target === 'entity' ? entityRemoval(holders, store, entity.id) : componentRemoval(holders, store, target)
        }
        store={store}
        removing={busyTarget === target}
        error={failed?.target === target ? failed.text : undefined}
        onCancel={() => {
          close(target)
        }}
        onRemove={() => void remove(target, entity.id, check?.origin ?? 'inspector')}
        onSelectHolder={(holder: RemovalHolder) => {
          setCheck(undefined)
          onSelect(holder.owner)
        }}
      />
    )
  }
  const componentCheckTarget = open !== undefined && open !== 'entity' ? open : undefined
  const componentCheck = componentCheckTarget !== undefined ? checkOf(componentCheckTarget) : undefined

  return (
    <div
      ref={root}
      className='grid min-h-0 grid-cols-1 bg-surface md:grid-cols-[18rem_minmax(0,1fr)]'
      onKeyDown={(event) => {
        const input = filterRef.current
        if (
          event.key.toLowerCase() === 'f' &&
          (event.ctrlKey || event.metaKey) &&
          !event.altKey &&
          !event.shiftKey &&
          input
        ) {
          event.preventDefault()
          input.focus()
          input.select()
        }
      }}
    >
      {source === 'workbench' && (
        <div className='border-b border-line px-4 py-3 md:col-span-2'>
          <WorkbenchModelCallout />
        </div>
      )}
      {runMode && (
        <div className='border-b border-line px-4 py-3 md:col-span-2'>
          <Callout variant='info' title={runMode === 'running' ? 'Running' : 'Paused'}>
            <p>{runMode === 'running' ? 'Running' : 'Paused'}: the inspector shows live values.</p>
            <p>An edit changes the saved model and the running game.</p>
          </Callout>
        </div>
      )}
      <div className='min-w-0 border-b border-line md:border-e md:border-b-0'>
        <div className='border-b border-line px-4 py-3'>
          <Field label='Model'>
            <Select
              options={SOURCES}
              value={source}
              onChange={(next) => {
                onSource(next === 'workbench' ? 'workbench' : 'product')
              }}
            />
          </Field>
        </div>
        <EntityList
          key={source}
          filterRef={filterRef}
          items={items}
          selected={entity?.id}
          onSelect={onSelect}
          actions={actions}
          duplicateError={duplicateError}
          onCreate={
            onChange &&
            (async () => {
              setDuplicateError(undefined)
              const id = makeId('e')
              const outcome = await onChange({ operation: 'add-entity', payload: { entity: { id, components: [] } } })
              if (outcome.saved) {
                onCreated?.(id)
              }
              return outcome
            })
          }
        />
        <ComponentTypesSection newType={newType} />
        <section aria-label='Assets' data-assets className='border-t border-line'>
          <AssetList
            key={source}
            items={assetItems(model, modelFiles)}
            bytesUrl={bytesUrl}
            controls={<ImportControls {...imports} />}
            cost={cost}
            selected={asset?.id}
            revealed={
              reveal?.place.kind === 'asset' ?
                { asset: reveal.place.asset, n: reveal.n, severity: reveal.severity }
              : undefined
            }
            onSelect={onSelectAsset}
            onOpen={editImage}
          />
        </section>
      </div>
      <EntityInspector
        key={owner && `${entity ? 'entity' : 'asset'}:${owner.id}`}
        entity={inspected}
        mark={
          (
            reveal?.place.kind === 'entity' &&
            reveal.place.entity === entity?.id &&
            reveal.place.component !== undefined
          ) ?
            {
              component: reveal.place.component,
              ...(reveal.place.field !== undefined && { field: reveal.place.field }),
              severity: reveal.severity,
              n: reveal.n,
            }
          : undefined
        }
        asset={
          asset && {
            hash,
            bytesUrl,
            entry: assetEntry,
            uses: assetUses(model).get(asset.id) ?? 0,
          }
        }
        onEditImage={
          editImage && asset && isImageAsset(asset, model.definitions) ?
            () => {
              editImage(asset.id)
            }
          : undefined
        }
        fault={fault && { component: fault.component, text: fault.text }}
        waits={Object.fromEntries(
          (entity?.components ?? []).flatMap((component): [Id, string][] => {
            const text = waitTexts.get(component.type)
            return text === undefined ? [] : [[component.id, text]]
          }),
        )}
        options={options}
        types={model.definitions}
        onAddComponent={
          onChange &&
          entity &&
          ((type) =>
            onChange({
              operation: 'add-component',
              payload: { entity: entity.id, component: { id: makeId('c'), type, fields: {} } },
            }))
        }
        onRemoveEntity={
          onChange &&
          entity &&
          (() => {
            press('entity')
          })
        }
        onRemoveComponent={
          onChange &&
          entity &&
          ((component) => {
            press(component)
          })
        }
        removing={busyTarget !== undefined && busyTarget !== open ? busyTarget : undefined}
        removeError={failed && failed.target !== open ? { target: failed.target, text: failed.text } : undefined}
        entityCheck={checkOf('entity')}
        componentCheck={
          componentCheckTarget !== undefined && componentCheck !== undefined ?
            { component: componentCheckTarget, node: componentCheck }
          : undefined
        }
        onOpenType={onOpenType}
        live={runMode && entity ? (live ?? {}) : undefined}
        run={runMode}
        onKeepLive={onKeepLive && ((component, field, value) => onKeepLive({ component, field, value }))}
        bytesUrl={bytesUrl}
        onChange={
          onChange &&
          owner &&
          ((component, field, change) =>
            onChange(
              change.operation === 'set-field' ?
                { operation: 'set-field', payload: { component, field, value: change.value } }
              : { operation: change.operation, payload: { component, field, reference: change.reference } },
            ))
        }
        onSetEntityEnabled={
          onChange &&
          owner &&
          ((enabled) =>
            onChange(
              asset ?
                { operation: 'set-asset-enabled', payload: { asset: asset.id, enabled } }
              : { operation: 'set-entity-enabled', payload: { entity: owner.id, enabled } },
            ))
        }
        onSetComponentEnabled={
          onChange &&
          owner &&
          ((component, enabled) => onChange({ operation: 'set-component-enabled', payload: { component, enabled } }))
        }
        onClear={onClear && owner && ((component, field) => onClear({ component, field }))}
      />
    </div>
  )
}
