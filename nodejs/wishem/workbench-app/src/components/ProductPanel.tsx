import type {
  ClearFieldPayload,
  Id,
  Model,
  ReferencePayload,
  SetComponentEnabledPayload,
  SetEntityEnabledPayload,
  SetFieldPayload,
} from '@thrashplay/wishem-core'
import { entityName, shortId } from './entity-name.js'
import { EntityInspector, type InspectedComponent } from './EntityInspector.js'
import { EntityList } from './EntityList.js'
import type { ChangeOutcome, ReferenceOption } from './FieldRow.js'

/** A change that the panel sends: the operation of the store input and its payload. */
export type ProductChange =
  | { operation: 'set-field'; payload: SetFieldPayload }
  | { operation: 'add-reference' | 'remove-reference'; payload: ReferencePayload }
  | { operation: 'set-entity-enabled'; payload: SetEntityEnabledPayload }
  | { operation: 'set-component-enabled'; payload: SetComponentEnabledPayload }

export interface ProductPanelProps {
  model: Model
  selected?: Id
  onSelect: (id: Id) => void
  onChange?: (change: ProductChange) => Promise<ChangeOutcome>
  onClear?: (change: ClearFieldPayload) => Promise<ChangeOutcome>
  /** The fault of a script: its entity and component, and the text for the callout. */
  fault?: { entity: Id; component: Id; text: string }
}

/** The entity list and the inspector of a model: two columns from 768 pixels, one column below. */
export const ProductPanel = ({ model, selected, onSelect, onChange, onClear, fault }: ProductPanelProps) => {
  const items = model.entities.map((entity) => ({
    id: entity.id,
    name: entityName(entity, model.definitions),
    shortId: shortId(entity.id),
    enabled: entity.enabled,
    scriptError: fault?.entity === entity.id,
  }))
  const options: ReferenceOption[] = items.map((item) => ({ id: item.id, text: `${item.name} · ${item.shortId}` }))

  const entity = model.entities.find((candidate) => candidate.id === selected)
  const inspected =
    entity &&
    ({
      id: entity.id,
      name: entityName(entity, model.definitions),
      enabled: entity.enabled,
      components: entity.components.flatMap((component): InspectedComponent[] => {
        const definition = model.definitions.find((candidate) => candidate.id === component.type)
        return definition ?
            [{ id: component.id, definition, enabled: component.enabled, values: component.fields }]
          : []
      }),
    } satisfies NonNullable<Parameters<typeof EntityInspector>[0]['entity']>)

  return (
    <div className='grid min-h-0 grid-cols-1 bg-surface md:grid-cols-[18rem_minmax(0,1fr)]'>
      <div className='min-w-0 border-b border-line md:border-e md:border-b-0'>
        <EntityList items={items} selected={entity?.id} onSelect={onSelect} />
      </div>
      <EntityInspector
        key={entity?.id}
        entity={inspected}
        fault={fault && { component: fault.component, text: fault.text }}
        options={options}
        onChange={
          onChange &&
          entity &&
          ((component, field, change) =>
            onChange(
              change.operation === 'set-field' ?
                { operation: 'set-field', payload: { component, field, value: change.value } }
              : { operation: change.operation, payload: { component, field, reference: change.reference } },
            ))
        }
        onSetEntityEnabled={
          onChange &&
          entity &&
          ((enabled) => onChange({ operation: 'set-entity-enabled', payload: { entity: entity.id, enabled } }))
        }
        onSetComponentEnabled={
          onChange &&
          entity &&
          ((component, enabled) => onChange({ operation: 'set-component-enabled', payload: { component, enabled } }))
        }
        onClear={onClear && entity && ((component, field) => onClear({ component, field }))}
      />
    </div>
  )
}
