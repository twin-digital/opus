import { entityNames } from '@thrashplay/wishem-core'
import type {
  Component,
  ComponentOwner,
  ComponentTypeDefinition,
  Id,
  Model,
  ReferenceScope,
} from '@thrashplay/wishem-core'
import { assetText } from './assets.js'
import { shortId } from './entity-name.js'

export interface RemovalHolder {
  store: string
  ownerKind: 'entity' | 'asset'
  owner: Id
  /**
   * The entity: `<name> · <short ID>`. The asset: `assetText` of `assets.ts`.
   */
  ownerText: string
  component: Id
  field: Id
  fieldLabel: string
}

export interface RemovalImpact {
  /**
   * The number of field values that the removal drops.
   */
  values: number
  /**
   * The `reference` values and `reference-list` items of a different owner that name the entity.
   */
  blocking: readonly RemovalHolder[]
  /**
   * The `component` values that name a removed component, in a component that the removal keeps.
   */
  broken: readonly RemovalHolder[]
}

const ownerText = (
  kind: 'entity' | 'asset',
  owner: ComponentOwner,
  definitions: readonly ComponentTypeDefinition[],
  names: ReadonlyMap<Id, string>,
) =>
  kind === 'asset' ? assetText(owner, definitions) : `${names.get(owner.id) ?? 'No components'} · ${shortId(owner.id)}`

const ownersOf = (model: Model) => [['entity', model.entities] as const, ['asset', model.assets] as const]

const valuesOf = (components: readonly Component[]): number =>
  components.reduce((sum, { fields }) => sum + Object.keys(fields).length, 0)

const holdersOf = (
  scope: ReferenceScope,
  match: (type: string, value: unknown, owner: ComponentOwner, store: string) => number,
  keep: (component: Component) => boolean,
): RemovalHolder[] => {
  const holders: RemovalHolder[] = []
  for (const { store, model } of scope) {
    const names = entityNames(model)
    for (const [ownerKind, owners] of ownersOf(model)) {
      for (const owner of owners) {
        for (const component of owner.components) {
          const definition = model.definitions.find(({ id }) => id === component.type)
          if (!keep(component)) {
            continue
          }
          for (const field of definition?.fields ?? []) {
            if (!Object.hasOwn(component.fields, field.id)) {
              continue
            }
            const count = match(field.type, component.fields[field.id], owner, store)
            for (let index = 0; index < count; index += 1) {
              holders.push({
                store,
                ownerKind,
                owner: owner.id,
                ownerText: ownerText(ownerKind, owner, model.definitions, names),
                component: component.id,
                field: field.id,
                fieldLabel: field.label,
              })
            }
          }
        }
      }
    }
  }
  return holders
}

const brokenBy = (scope: ReferenceScope, removed: ReadonlySet<Id>): RemovalHolder[] =>
  holdersOf(
    scope,
    (type, value) => (type === 'component' && typeof value === 'string' && removed.has(value) ? 1 : 0),
    ({ id }) => !removed.has(id),
  )

const modelOf = (scope: ReferenceScope, store: string): Model | undefined =>
  scope.find((entry) => entry.store === store)?.model

/**
 * The impact of the removal of an entity of the model of `store`: its values, the fields that block it, and the
 * `component` values that it breaks.
 */
export const entityRemoval = (holders: ReferenceScope, store: string, entity: Id): RemovalImpact => {
  const found = modelOf(holders, store)?.entities.find(({ id }) => id === entity)
  if (found === undefined) {
    return { values: 0, blocking: [], broken: [] }
  }
  const blocking = holdersOf(
    holders.filter((entry) => entry.store === store),
    (type, value, owner) => {
      if (owner.id === entity) {
        return 0
      }
      if (type === 'reference') {
        return value === entity ? 1 : 0
      }
      return type === 'reference-list' && Array.isArray(value) && (value as readonly Id[]).includes(entity) ? 1 : 0
    },
    () => true,
  )
  return {
    values: valuesOf(found.components),
    blocking,
    broken: brokenBy(holders, new Set(found.components.map(({ id }) => id))),
  }
}

/**
 * The impact of the removal of a component of the model of `store`: its values and the `component` values that it
 * breaks. A component removal has no blocking field.
 */
export const componentRemoval = (holders: ReferenceScope, store: string, component: Id): RemovalImpact => {
  const model = modelOf(holders, store)
  const found = [...(model?.entities ?? []), ...(model?.assets ?? [])]
    .flatMap((owner) => owner.components)
    .find(({ id }) => id === component)
  if (found === undefined) {
    return { values: 0, blocking: [], broken: [] }
  }
  return { values: valuesOf([found]), blocking: [], broken: brokenBy(holders, new Set([component])) }
}

/**
 * True when the removal drops a value, breaks a field, or has a blocking field.
 */
export const hasImpact = (impact: RemovalImpact): boolean =>
  impact.values > 0 || impact.blocking.length > 0 || impact.broken.length > 0
