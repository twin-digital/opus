import type {
  ByteEntry,
  ClearFieldPayload,
  Entity,
  FieldValue,
  Id,
  Model,
  ReferencePayload,
  ReferenceScope,
  SetAssetEnabledPayload,
  SetComponentEnabledPayload,
  SetEntityEnabledPayload,
  SetFieldPayload,
} from '@thrashplay/wishem-core'
import { assetFieldView } from './asset-field.js'
import { assetListView } from './asset-list-field.js'
import { assetImageHash, assetItems, assetLabel, assetUses, pathsOf, type AssetFilesByStore } from './assets.js'
import { AssetList } from './AssetList.js'
import { componentFieldView } from './component-field.js'
import { entityName, shortId } from './entity-name.js'
import { EntityInspector, type InspectedComponent } from './EntityInspector.js'
import { EntityList } from './EntityList.js'
import type { ChangeOutcome, ReferenceOption } from './FieldRow.js'
import { Callout, Field, Select, type SelectOption } from '@thrashplay/wishem-ui'
import { ImportControls, type ImportControlsProps } from './ImportControls.js'
import { WorkbenchModelCallout } from './WorkbenchModelCallout.js'

/**
 * A change that the panel sends: the operation of the store input and its payload.
 */
export type ProductChange =
  | { operation: 'set-field'; payload: SetFieldPayload }
  | { operation: 'add-reference' | 'remove-reference'; payload: ReferencePayload }
  | { operation: 'set-entity-enabled'; payload: SetEntityEnabledPayload }
  | { operation: 'set-component-enabled'; payload: SetComponentEnabledPayload }
  | { operation: 'set-asset-enabled'; payload: SetAssetEnabledPayload }

type TargetField = NonNullable<InspectedComponent['targetFields']>[Id]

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
   * The live values of the components of the selected entity, by component ID.
   */
  live?: Readonly<Record<Id, Readonly<Record<Id, FieldValue>>>>
  /**
   * The run mode. With a value and the source `product`, the panel shows the run mark and the live values.
   */
  run?: 'running' | 'paused'
  onKeepLive?: (change: { component: Id; field: Id; value: FieldValue | undefined }) => Promise<ChangeOutcome>
}

/**
 * The entity list, the assets section, and the inspector of a model: two columns from 768 pixels, one column below.
 */
export const ProductPanel = ({
  model,
  scope,
  files,
  bytesUrl,
  imports,
  source,
  onSource,
  selected,
  onSelect,
  selectedAsset,
  onSelectAsset,
  assetEntry,
  onChange,
  onClear,
  fault,
  waiting = [],
  onOpenType,
  live,
  run,
  onKeepLive,
}: ProductPanelProps) => {
  const runMode = source === 'product' ? run : undefined
  const modelFiles = files?.[scope[0]?.store ?? '']
  const waitTexts = new Map(waiting.map((wait) => [wait.componentType, wait.text]))
  const items = model.entities.map((entity) => ({
    id: entity.id,
    name: entityName(entity, model.definitions),
    shortId: shortId(entity.id),
    enabled: entity.enabled,
    scriptError: fault?.entity === entity.id,
    scriptWaits: entity.components.some((component) => waitTexts.has(component.type)),
  }))
  const options: ReferenceOption[] = items.map((item) => ({ id: item.id, text: `${item.name} · ${item.shortId}` }))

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
                definition.fields.flatMap((field): [Id, TargetField][] =>
                  field.type === 'component' ?
                    [[field.id, componentFieldView(scope, field, component.fields[field.id], files)]]
                  : field.type === 'asset' ?
                    [[field.id, assetFieldView(model, field, component.fields[field.id], modelFiles)]]
                  : field.type === 'asset-list' || field.type === 'image-list' ?
                    [[field.id, assetListView(model, field, modelFiles)]]
                  : [],
                ),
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
  return (
    <div className='grid min-h-0 grid-cols-1 bg-surface md:grid-cols-[18rem_minmax(0,1fr)]'>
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
        <EntityList items={items} selected={entity?.id} onSelect={onSelect} />
        <section aria-label='Assets' data-assets className='border-t border-line'>
          <AssetList
            key={source}
            items={assetItems(model, modelFiles)}
            bytesUrl={bytesUrl}
            controls={<ImportControls {...imports} />}
            selected={asset?.id}
            onSelect={onSelectAsset}
          />
        </section>
      </div>
      <EntityInspector
        key={owner && `${entity ? 'entity' : 'asset'}:${owner.id}`}
        entity={inspected}
        asset={
          asset && {
            hash,
            bytesUrl,
            entry: assetEntry,
            uses: assetUses(model).get(asset.id) ?? 0,
          }
        }
        fault={fault && { component: fault.component, text: fault.text }}
        waits={Object.fromEntries(
          (entity?.components ?? []).flatMap((component): [Id, string][] => {
            const text = waitTexts.get(component.type)
            return text === undefined ? [] : [[component.id, text]]
          }),
        )}
        options={options}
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
