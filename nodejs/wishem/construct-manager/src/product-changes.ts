import { isEqual, storeInputs } from '@thrashplay/wishem-core'
import type { Component, ComponentOwner, FieldDefinition, Model } from '@thrashplay/wishem-core'
import type { Input } from '@thrashplay/wishem-hub'

/**
 * The owners of `list` that `other` also holds, as pairs of the owner in `other` and the owner in `list`.
 */
const keptPairs = (
  other: readonly ComponentOwner[],
  list: readonly ComponentOwner[],
): [ComponentOwner, ComponentOwner][] =>
  list.flatMap((owner) => {
    const old = other.find((candidate) => candidate.id === owner.id)
    return old === undefined ? [] : [[old, owner]]
  })

/**
 * True when the owners that both lists hold are not in the same order.
 */
const ownersReordered = (before: readonly ComponentOwner[], after: readonly ComponentOwner[]): boolean => {
  const kept = keptPairs(before, after).map(([, owner]) => owner.id)
  const afterIds = new Set(after.map((owner) => owner.id))
  const earlier = before.filter((owner) => afterIds.has(owner.id)).map((owner) => owner.id)
  return kept.some((id, index) => id !== earlier[index])
}

/**
 * True when the components that a kept owner keeps change their order or their type.
 */
const componentsReordered = (old: ComponentOwner, next: ComponentOwner): boolean => {
  const types = new Map(old.components.map((component) => [component.id, component.type]))
  const kept = next.components.filter((component) => types.has(component.id))
  if (kept.some((component) => types.get(component.id) !== component.type)) {
    return true
  }
  const nextIds = new Set(next.components.map((component) => component.id))
  return old.components
    .filter((component) => nextIds.has(component.id))
    .some((component, i) => component.id !== kept[i].id)
}

/**
 * The components of the owners of `next` that the owner of `old` does not hold.
 */
const addedComponents = (old: ComponentOwner | undefined, next: ComponentOwner): Component[] => {
  const known = new Set(old?.components.map((component) => component.id))
  return next.components.filter((component) => !known.has(component.id))
}

/**
 * True when an added component has an ID that `before` holds in any owner.
 */
const reusesComponentId = (before: Model, after: Model): boolean => {
  const taken = new Set([...before.entities, ...before.assets].flatMap((owner) => owner.components.map((c) => c.id)))
  return [
    [before.entities, after.entities],
    [before.assets, after.assets],
  ].some(([old, next]) =>
    next.some((owner) =>
      addedComponents(
        old.find((candidate) => candidate.id === owner.id),
        owner,
      ).some((component) => taken.has(component.id)),
    ),
  )
}

/**
 * True when the part inputs cannot keep the live values of the change.
 */
const needsReplace = (before: Model, after: Model): boolean =>
  ownersReordered(before.entities, after.entities) ||
  ownersReordered(before.assets, after.assets) ||
  [...keptPairs(before.entities, after.entities), ...keptPairs(before.assets, after.assets)].some(([old, next]) =>
    componentsReordered(old, next),
  ) ||
  reusesComponentId(before, after)

/**
 * The owners of the list that the other list does not hold.
 */
const ownersNotIn = (list: readonly ComponentOwner[], other: readonly ComponentOwner[]): ComponentOwner[] => {
  const ids = new Set(other.map((owner) => owner.id))
  return list.filter((owner) => !ids.has(owner.id))
}

type Kind = 'entity' | 'asset'

interface Named {
  kind: Kind
  id: string
  /**
   * The component type that an `asset` field requires.
   */
  requires?: string
}

type FieldMap = Map<string, Map<string, FieldDefinition>>

/**
 * The field definitions of each type of the list, by type ID and field ID.
 */
const fieldMapOf = (definitions: Model['definitions']): FieldMap =>
  new Map(definitions.map((type) => [type.id, new Map(type.fields.map((field) => [field.id, field]))]))

/**
 * The entities and assets that a value names, by the type of its field.
 */
const namedBy = (fields: FieldMap, componentType: string, field: string, value: unknown): Named[] => {
  const definition = fields.get(componentType)?.get(field)
  if (definition?.type === 'reference' && typeof value === 'string') {
    return [{ kind: 'entity', id: value }]
  }
  if (definition?.type === 'asset' && typeof value === 'string') {
    const { requires } = definition
    return [{ kind: 'asset', id: value, ...(typeof requires === 'string' ? { requires } : {}) }]
  }
  if (definition?.type === 'asset-list' && Array.isArray(value)) {
    const { requires } = definition
    return value
      .filter((item): item is string => typeof item === 'string')
      .map((id) => ({ kind: 'asset', id, ...(typeof requires === 'string' ? { requires } : {}) }))
  }
  if (definition?.type === 'image-list' && Array.isArray(value)) {
    return value.flatMap((item: unknown) => {
      const { candidate } = (typeof item === 'object' && item !== null ? item : {}) as { candidate?: unknown }
      return typeof candidate === 'string' ? [{ kind: 'asset' as const, id: candidate }] : []
    })
  }
  if (definition?.type === 'reference-list' && Array.isArray(value)) {
    return value.filter((item): item is string => typeof item === 'string').map((id) => ({ kind: 'entity', id }))
  }
  return []
}

/**
 * The component types of each owner of the list, by owner ID.
 */
const typesOf = (list: readonly ComponentOwner[]): Map<string, Set<string>> =>
  new Map(list.map((owner) => [owner.id, new Set(owner.components.map((component) => component.type))]))

type Pair = [ComponentOwner, ComponentOwner]

/**
 * The inputs that change a product construct from the model `before` to the model `after`.
 * Each input keeps the live values of the fields that stay. An empty list when the models are equal. Default `storeId`:
 * `store`.
 *
 * The result is one `<storeId>/replace-model` when the entities or the assets that both models hold change their
 * order, a kept owner changes the order or the type of the components that it keeps, or an added component has an ID
 * that `before` holds. Else the inputs are in this order:
 *
 * 1. `<storeId>/replace-definitions` with the definitions of `after`, and each type that only `before` holds when a
 *    component of `before` has such a type. It removes the values of the fields that the list drops or changes in
 *    `type`, `accept`, or `requires`.
 * 2. `<storeId>/add-asset` for each added asset, then `<storeId>/add-entity` for each added entity (each with an
 *    `index` unless it goes last)
 * 3. `<storeId>/add-component` for each component that a kept entity or asset gets (with an `index` unless it goes
 *    last)
 * 4. `<storeId>/set-field` and `<storeId>/clear-field` for the changed values of the kept components, matched by
 *    component ID, and `<storeId>/set-field` for the authored value of each changed field
 * 5. `<storeId>/set-field` for the values that waited in steps 2 and 3
 * 6. `<storeId>/set-entity-enabled`, `<storeId>/set-asset-enabled`, and `<storeId>/set-component-enabled` for the
 *    changed flags
 * 7. `<storeId>/clear-field` for each value that blocks a removal: a value of a removed owner or of a removed
 *    component that names a different removed owner, or a kept asset that loses a component that the field requires
 * 8. `<storeId>/remove-component` for each component that a kept owner loses, then `<storeId>/remove-entity` for
 *    each removed entity, then `<storeId>/remove-asset` for each removed asset
 * 9. `<storeId>/replace-definitions` with the definitions of `after`, when step 1 kept a type that `after` drops
 *
 * A value waits for a `set-field` when it names an entity or an asset that a later input adds, or a kept asset that
 * does not yet hold the component that the field requires.
 */
export const productChanges = (before: Model, after: Model, storeId = 'store'): Input[] => {
  if (isEqual(before, after)) {
    return []
  }
  const inputs = storeInputs(storeId)
  if (needsReplace(before, after)) {
    return [inputs.replaceModel(after)]
  }

  const afterTypeIds = new Set(after.definitions.map((definition) => definition.id))
  const droppedTypes = before.definitions.filter((definition) => !afterTypeIds.has(definition.id))
  const usedTypes = new Set([...before.entities, ...before.assets].flatMap((o) => o.components.map((c) => c.type)))
  const keepsDropped = droppedTypes.some((definition) => usedTypes.has(definition.id))
  const first = keepsDropped ? [...after.definitions, ...droppedTypes] : after.definitions
  const definitionsChanged = !isEqual(before.definitions, after.definitions)

  /**
   * True when step 1 keeps the value of the field of a component of the type.
   */
  const beforeFields = fieldMapOf(before.definitions)
  const afterFields = fieldMapOf(after.definitions)
  const firstFields = keepsDropped ? fieldMapOf(first) : afterFields
  const fieldKept = (type: string, field: string): boolean => {
    const old = beforeFields.get(type)?.get(field)
    const next = firstFields.get(type)?.get(field)
    return (
      old !== undefined &&
      old.type === next?.type &&
      isEqual(old.accept, next.accept) &&
      isEqual(old.requires, next.requires)
    )
  }

  const stored: Record<Kind, string[]> = {
    entity: before.entities.map((entity) => entity.id),
    asset: before.assets.map((asset) => asset.id),
  }
  const beforeAssetTypes = typesOf(before.assets)
  const afterAssetTypes = typesOf(after.assets)
  const later: Input[] = []

  /**
   * True when the value cannot go into an add input: its target is not in the store, or lacks a required component.
   */
  const waits = (named: Named): boolean =>
    !stored[named.kind].includes(named.id) ||
    (named.requires !== undefined && beforeAssetTypes.get(named.id)?.has(named.requires) === false)

  /**
   * The component with the values that can go into an add input. The other values go to `later`.
   */
  const withReadyValues = (component: Component): Component => {
    const ready: Component['fields'] = {}
    for (const [field, value] of Object.entries(component.fields)) {
      if (namedBy(afterFields, component.type, field, value).some(waits)) {
        later.push(inputs.setField({ component: component.id, field, value }))
      } else {
        ready[field] = value
      }
    }
    return { ...component, fields: ready }
  }

  /**
   * One add input for each added owner of the list, in the order of `after`.
   */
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
      const components = owner.components.map(withReadyValues)
      return [add({ id: owner.id, enabled: owner.enabled, components }, end ? undefined : position)]
    })
  }

  const assetAdditions = additions('asset', before.assets, after.assets, (asset, index) =>
    inputs.addAsset(asset, index),
  )
  const entityAdditions = additions('entity', before.entities, after.entities, (entity, index) =>
    inputs.addEntity(entity, index),
  )

  const keptEntities = keptPairs(before.entities, after.entities)
  const keptAssets = keptPairs(before.assets, after.assets)

  /**
   * One add input for each component that a kept owner gets, with the position after the previous component.
   */
  const componentAdditions = (kind: Kind, pairs: Pair[]): Input[] =>
    pairs.flatMap(([old, next]) => {
      const current = old.components.map((component) => component.id)
      const known = new Set(current)
      return next.components.flatMap((added, at) => {
        if (known.has(added.id)) {
          return []
        }
        const prior = next.components[at - 1] as Component | undefined
        const position = prior ? current.indexOf(prior.id) + 1 : 0
        const end = position === current.length
        current.splice(position, 0, added.id)
        const owner = kind === 'entity' ? { entity: next.id } : { asset: next.id }
        const payload = { ...owner, component: withReadyValues(added), ...(end ? {} : { index: position }) }
        return [inputs.addComponent(payload)]
      })
    })

  /**
   * The inputs of the changed values of the components that a kept owner keeps, matched by component ID.
   */
  const valuesOf = (pairs: Pair[]): Input[] =>
    pairs.flatMap(([old, next]) =>
      next.components.flatMap((component) => {
        const oldFields = old.components.find((candidate) => candidate.id === component.id)?.fields
        if (oldFields === undefined) {
          return []
        }
        return [
          ...Object.entries(component.fields).flatMap(([field, value]) =>
            fieldKept(component.type, field) && Object.hasOwn(oldFields, field) && isEqual(oldFields[field], value) ?
              []
            : [inputs.setField({ component: component.id, field, value })],
          ),
          ...Object.keys(oldFields)
            .filter((field) => !Object.hasOwn(component.fields, field) && fieldKept(component.type, field))
            .map((field) => inputs.clearField({ component: component.id, field })),
        ]
      }),
    )

  /**
   * The inputs of the changed flags of the owners and of the components that both lists hold.
   */
  const flagsOf = (pairs: Pair[], setEnabled: (id: string, enabled: boolean) => Input): Input[] =>
    pairs.flatMap(([old, owner]) => [
      ...(owner.enabled === old.enabled ? [] : [setEnabled(owner.id, owner.enabled)]),
      ...owner.components.flatMap((component) => {
        const oldComponent = old.components.find((candidate) => candidate.id === component.id)
        return oldComponent === undefined || component.enabled === oldComponent.enabled ?
            []
          : [inputs.setComponentEnabled({ component: component.id, enabled: component.enabled })]
      }),
    ])

  const removedEntities = ownersNotIn(before.entities, after.entities)
  const removedAssets = ownersNotIn(before.assets, after.assets)
  const removedIds: Record<Kind, Set<string>> = {
    entity: new Set(removedEntities.map((entity) => entity.id)),
    asset: new Set(removedAssets.map((asset) => asset.id)),
  }

  /**
   * True when a kept asset loses each component of the type.
   */
  const losesType = (id: string, type: string): boolean =>
    beforeAssetTypes.get(id)?.has(type) === true && afterAssetTypes.get(id)?.has(type) === false

  /**
   * The clears of the values of the components that block a removal. `names` are the kinds of removed owners.
   */
  const clearsOf = (
    components: readonly Component[],
    self: { kind: Kind; id: string } | undefined,
    names: readonly Kind[],
  ): Input[] =>
    components.flatMap((component) =>
      Object.entries(component.fields)
        .filter(
          ([field, value]) =>
            fieldKept(component.type, field) &&
            namedBy(beforeFields, component.type, field, value).some(
              (named) =>
                (names.includes(named.kind) &&
                  removedIds[named.kind].has(named.id) &&
                  !(named.kind === self?.kind && named.id === self.id)) ||
                (named.requires !== undefined && losesType(named.id, named.requires)),
            ),
        )
        .map(([field]) => inputs.clearField({ component: component.id, field })),
    )

  /**
   * The components that a kept owner loses.
   */
  const lostComponents = (pairs: Pair[]): Component[] =>
    pairs.flatMap(([old, next]) => {
      const ids = new Set(next.components.map((component) => component.id))
      return old.components.filter((component) => !ids.has(component.id))
    })

  const removals = (pairs: Pair[]): Input[] =>
    lostComponents(pairs).map((component) => inputs.removeComponent({ component: component.id }))

  return [
    ...(definitionsChanged ? [inputs.replaceDefinitions({ definitions: first })] : []),
    ...assetAdditions,
    ...entityAdditions,
    ...componentAdditions('entity', keptEntities),
    ...componentAdditions('asset', keptAssets),
    ...valuesOf(keptEntities),
    ...valuesOf(keptAssets),
    ...later,
    ...flagsOf(keptEntities, (entity, enabled) => inputs.setEntityEnabled({ entity, enabled })),
    ...flagsOf(keptAssets, (asset, enabled) => inputs.setAssetEnabled({ asset, enabled })),
    ...removedEntities.flatMap((entity) => clearsOf(entity.components, { kind: 'entity', id: entity.id }, ['entity'])),
    ...removedAssets.flatMap((asset) =>
      clearsOf(asset.components, { kind: 'asset', id: asset.id }, ['entity', 'asset']),
    ),
    ...clearsOf([...lostComponents(keptEntities), ...lostComponents(keptAssets)], undefined, []),
    ...removals(keptEntities),
    ...removals(keptAssets),
    ...removedEntities.map((entity) => inputs.removeEntity(entity.id)),
    ...removedAssets.map((asset) => inputs.removeAsset(asset.id)),
    ...(keepsDropped ? [inputs.replaceDefinitions({ definitions: after.definitions })] : []),
  ]
}
