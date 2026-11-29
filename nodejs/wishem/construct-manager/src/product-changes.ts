import { isEqual, storeInputs } from '@thrashplay/wishem-core'
import type { Component, ComponentOwner, Model } from '@thrashplay/wishem-core'
import type { Input } from '@thrashplay/wishem-hub'

/** True when the components have the same IDs and types, in the same order. */
const sameComponents = (a: ComponentOwner, b: ComponentOwner): boolean =>
  a.components.length === b.components.length &&
  a.components.every((component, index) => {
    const other = b.components[index]
    return component.id === other.id && component.type === other.type
  })

/** True when the owners that both lists hold are in the same order and have the same components. */
const commonOwnersMatch = (before: readonly ComponentOwner[], after: readonly ComponentOwner[]): boolean => {
  const beforeIds = new Set(before.map((owner) => owner.id))
  const afterIds = new Set(after.map((owner) => owner.id))
  const kept = before.filter((owner) => afterIds.has(owner.id))
  const next = after.filter((owner) => beforeIds.has(owner.id))
  return kept.every((owner, index) => {
    const other = next[index] as ComponentOwner | undefined
    return owner.id === other?.id && sameComponents(owner, other)
  })
}

/** The owners of the list that the other list does not hold. */
const ownersNotIn = (list: readonly ComponentOwner[], other: readonly ComponentOwner[]): ComponentOwner[] => {
  const ids = new Set(other.map((owner) => owner.id))
  return list.filter((owner) => !ids.has(owner.id))
}

/** True when an added entity or asset holds the ID of a component of a removed entity or asset. */
const reusesRemovedComponentId = (before: Model, after: Model): boolean => {
  const removed = new Set(
    [...ownersNotIn(before.entities, after.entities), ...ownersNotIn(before.assets, after.assets)].flatMap((owner) =>
      owner.components.map((c) => c.id),
    ),
  )
  return [...ownersNotIn(after.entities, before.entities), ...ownersNotIn(after.assets, before.assets)].some((owner) =>
    owner.components.some((component) => removed.has(component.id)),
  )
}

/** True when the part inputs cannot make the change. */
const needsReplace = (before: Model, after: Model): boolean =>
  !isEqual(
    { definitions: before.definitions, entities: [], assets: [] },
    { definitions: after.definitions, entities: [], assets: [] },
  ) ||
  !commonOwnersMatch(before.entities, after.entities) ||
  !commonOwnersMatch(before.assets, after.assets) ||
  reusesRemovedComponentId(before, after)

type Kind = 'entity' | 'asset'

interface Named {
  kind: Kind
  id: string
}

/** The entities and assets that a value names, by the type of its field. */
const namedBy = (model: Model, componentType: string, field: string, value: unknown): Named[] => {
  const type = model.definitions
    .find((definition) => definition.id === componentType)
    ?.fields.find((candidate) => candidate.id === field)?.type
  if (type === 'reference' && typeof value === 'string') {
    return [{ kind: 'entity', id: value }]
  }
  if (type === 'asset' && typeof value === 'string') {
    return [{ kind: 'asset', id: value }]
  }
  if (type === 'reference-list' && Array.isArray(value)) {
    return value.filter((item): item is string => typeof item === 'string').map((id) => ({ kind: 'entity', id }))
  }
  return []
}

/**
 * The inputs that change a product construct from the model `before` to the model `after`.
 * When the definitions are equal, the entities and the assets that both models hold are in the same order and have
 * the same component IDs and types in the same order, and no added entity or asset holds the component ID of a
 * removed one, the inputs are in this order:
 *
 * 1. `<storeId>/add-asset` for each added asset, then `<storeId>/add-entity` for each added entity (each with an
 *    `index` unless it goes last)
 * 2. `<storeId>/set-field` and `<storeId>/clear-field` for the changed values of the entities, then of the assets
 * 3. `<storeId>/set-field` for the values that waited in step 1
 * 4. `<storeId>/set-entity-enabled`, `<storeId>/set-asset-enabled`, and `<storeId>/set-component-enabled` for the
 *    changed flags
 * 5. `<storeId>/clear-field` for each value of a removed owner that names a different removed owner that goes later
 * 6. `<storeId>/remove-entity` for each removed entity, then `<storeId>/remove-asset` for each removed asset
 *
 * A value that names an entity or an asset that a later input adds waits for a `set-field`.
 * Else one `<storeId>/replace-model`. An empty list when the models are equal. Default `storeId`: `store`.
 */
export const productChanges = (before: Model, after: Model, storeId = 'store'): Input[] => {
  if (isEqual(before, after)) {
    return []
  }
  const inputs = storeInputs(storeId)
  if (needsReplace(before, after)) {
    return [inputs.replaceModel(after)]
  }
  const stored: Record<Kind, string[]> = {
    entity: before.entities.map((entity) => entity.id),
    asset: before.assets.map((asset) => asset.id),
  }
  const later: Input[] = []

  /** One add input for each added owner of the list, in the order of `after`. */
  const additions = (
    kind: Kind,
    previous: readonly ComponentOwner[],
    list: readonly ComponentOwner[],
    add: (owner: ComponentOwner, index?: number) => Input,
  ): Input[] => {
    const known = new Set(previous.map((owner) => owner.id))
    return list.flatMap((owner, at) => {
      if (known.has(owner.id)) {
        return []
      }
      const prior = list[at - 1] as ComponentOwner | undefined
      const position = prior ? stored[kind].indexOf(prior.id) + 1 : 0
      const end = position === stored[kind].length
      stored[kind].splice(position, 0, owner.id)
      const components: ComponentOwner['components'] = owner.components.map((component) => {
        const kept: Component['fields'] = {}
        for (const [field, value] of Object.entries(component.fields)) {
          if (namedBy(after, component.type, field, value).every((named) => stored[named.kind].includes(named.id))) {
            kept[field] = value
          } else {
            later.push(inputs.setField({ component: component.id, field, value }))
          }
        }
        return { ...component, fields: kept }
      })
      return [add({ id: owner.id, enabled: owner.enabled, components }, end ? undefined : position)]
    })
  }

  const assetAdditions = additions('asset', before.assets, after.assets, (asset, index) =>
    inputs.addAsset(asset, index),
  )
  const entityAdditions = additions('entity', before.entities, after.entities, (entity, index) =>
    inputs.addEntity(entity, index),
  )

  /** The inputs of the changed values of the owners that both lists hold. */
  const valuesOf = (previous: readonly ComponentOwner[], list: readonly ComponentOwner[]): Input[] => {
    const byId = new Map(previous.map((owner) => [owner.id, owner]))
    return list.flatMap((owner) => {
      const old = byId.get(owner.id)
      if (!old) {
        return []
      }
      return owner.components.flatMap((component, index) => {
        const { fields } = component
        const oldFields = old.components[index].fields
        return [
          ...Object.entries(fields).flatMap(([field, value]) =>
            Object.hasOwn(oldFields, field) && isEqual(oldFields[field], value) ?
              []
            : [inputs.setField({ component: component.id, field, value })],
          ),
          ...Object.keys(oldFields)
            .filter((field) => !Object.hasOwn(fields, field))
            .map((field) => inputs.clearField({ component: component.id, field })),
        ]
      })
    })
  }

  /** The inputs of the changed flags of the owners that both lists hold. */
  const flagsOf = (
    previous: readonly ComponentOwner[],
    list: readonly ComponentOwner[],
    setEnabled: (id: string, enabled: boolean) => Input,
  ): Input[] => {
    const byId = new Map(previous.map((owner) => [owner.id, owner]))
    return list.flatMap((owner) => {
      const old = byId.get(owner.id)
      if (!old) {
        return []
      }
      return [
        ...(owner.enabled === old.enabled ? [] : [setEnabled(owner.id, owner.enabled)]),
        ...owner.components.flatMap((component, index) =>
          component.enabled === old.components[index].enabled ?
            []
          : [inputs.setComponentEnabled({ component: component.id, enabled: component.enabled })],
        ),
      ]
    })
  }

  const removedEntities = ownersNotIn(before.entities, after.entities)
  const removedAssets = ownersNotIn(before.assets, after.assets)
  const removedIds: Record<Kind, Set<string>> = {
    entity: new Set(removedEntities.map((entity) => entity.id)),
    asset: new Set(removedAssets.map((asset) => asset.id)),
  }

  /** The clears of the values of removed owners that name a different removed owner of one of the kinds `names`. */
  const clearsOf = (kind: Kind, removed: readonly ComponentOwner[], names: readonly Kind[]): Input[] =>
    removed.flatMap((owner) =>
      owner.components.flatMap((component) =>
        Object.entries(component.fields)
          .filter(([field, value]) =>
            namedBy(before, component.type, field, value).some(
              (named) =>
                names.includes(named.kind) &&
                removedIds[named.kind].has(named.id) &&
                !(named.kind === kind && named.id === owner.id),
            ),
          )
          .map(([field]) => inputs.clearField({ component: component.id, field })),
      ),
    )

  return [
    ...assetAdditions,
    ...entityAdditions,
    ...valuesOf(before.entities, after.entities),
    ...valuesOf(before.assets, after.assets),
    ...later,
    ...flagsOf(before.entities, after.entities, (entity, enabled) => inputs.setEntityEnabled({ entity, enabled })),
    ...flagsOf(before.assets, after.assets, (asset, enabled) => inputs.setAssetEnabled({ asset, enabled })),
    ...clearsOf('entity', removedEntities, ['entity']),
    ...clearsOf('asset', removedAssets, ['entity', 'asset']),
    ...removedEntities.map((entity) => inputs.removeEntity(entity.id)),
    ...removedAssets.map((asset) => inputs.removeAsset(asset.id)),
  ]
}
