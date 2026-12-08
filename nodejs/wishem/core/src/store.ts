import { InputRefusedError } from '@thrashplay/wishem-hub'
import type { ApplyContext, InputProblem, Input, ModelSubsystem, RecordedInput } from '@thrashplay/wishem-hub'
import { bytesProblems } from './byte-index.js'
import type { ByteIndexPart } from './byte-index.js'
import { ModelError } from './errors.js'
import { deepFreeze, isEqual } from './equality.js'
import type {
  Component,
  ComponentOwner,
  ComponentTypeDefinition,
  FieldDefinition,
  FieldValue,
  Id,
  Model,
  Problem,
} from './model.js'
import { validateModel } from './validate-model.js'

export interface StoreOptions {
  /**
   * Default `store`.
   */
  id?: string
  /**
   * The first model. Default: a model with no definitions and no entities.
   */
  model?: unknown
  /**
   * The ID of a byte index that is earlier in the hub. The store refuses a `bytes` value that the index does not accept.
   */
  byteIndex?: string
}

export interface ReplaceModelPayload {
  model: Model
}

/**
 * The form of a component in an input: `enabled` is optional, and the default is `true`.
 */
export type NewComponent = Omit<Component, 'enabled'> & { enabled?: boolean }

/**
 * The form of an entity or an asset in an input: `enabled` is optional, and the default is `true`.
 */
export interface NewComponentOwner {
  id: Id
  enabled?: boolean
  components: NewComponent[]
}

export type NewEntity = NewComponentOwner
export type NewAsset = NewComponentOwner

export interface AddEntityPayload {
  entity: NewEntity
  /**
   * The position of the entity, an integer from 0 to the number of entities. Default: the end.
   */
  index?: number
}

export interface AddAssetPayload {
  asset: NewAsset
  /**
   * The position of the asset, an integer from 0 to the number of assets. Default: the end.
   */
  index?: number
}

export interface RemoveAssetPayload {
  /**
   * The ID of the asset.
   */
  asset: Id
}

export interface SetAssetEnabledPayload {
  asset: Id
  enabled: boolean
}

export interface RemoveEntityPayload {
  /**
   * The ID of the entity.
   */
  entity: Id
}

export interface SetFieldPayload {
  /**
   * The ID of the component.
   */
  component: Id
  /**
   * The ID of the field.
   */
  field: Id
  value: FieldValue
}

export interface ClearFieldPayload {
  /**
   * The ID of the component.
   */
  component: Id
  /**
   * The ID of the field.
   */
  field: Id
}

export interface ReferencePayload {
  /**
   * The ID of the component that holds the list.
   */
  component: Id
  /**
   * The ID of a `reference-list` field or of an `asset-list` field.
   */
  field: Id
  /**
   * The ID of the entity, or of the asset for an `asset-list` field, to add or to remove.
   */
  reference: Id
}

export interface SetEntityEnabledPayload {
  entity: Id
  enabled: boolean
}

export interface SetComponentEnabledPayload {
  component: Id
  enabled: boolean
}

export interface AddComponentTypePayload {
  componentType: ComponentTypeDefinition
  /**
   * The position of the definition, an integer from 0 to the number of definitions. Default: the end.
   */
  index?: number
}

export interface RemoveComponentTypePayload {
  /**
   * The ID of the component type.
   */
  componentType: Id
}

export interface AddFieldPayload {
  /**
   * The ID of the component type.
   */
  componentType: Id
  field: FieldDefinition
  /**
   * The position of the field, an integer from 0 to the number of fields of the type. Default: the end.
   */
  index?: number
}

export interface RemoveFieldPayload {
  /**
   * The ID of the component type.
   */
  componentType: Id
  /**
   * The ID of the field.
   */
  field: Id
}

export type AddComponentPayload =
  | {
      /**
       * The ID of the entity.
       */
      entity: Id
      asset?: never
      component: NewComponent
      /**
       * The position of the component, an integer from 0 to the number of components of the owner. Default: the end.
       */
      index?: number
    }
  | {
      /**
       * The ID of the asset.
       */
      asset: Id
      entity?: never
      component: NewComponent
      /**
       * The position of the component, an integer from 0 to the number of components of the owner. Default: the end.
       */
      index?: number
    }

export interface RemoveComponentPayload {
  /**
   * The ID of a component of an entity or of an asset.
   */
  component: Id
}

export interface ReplaceDefinitionsPayload {
  definitions: ComponentTypeDefinition[]
}

export interface StoreInputs {
  replaceModel(model: Model): Input
  addEntity(entity: NewEntity, index?: number): Input
  removeEntity(entity: Id): Input
  setField(payload: SetFieldPayload): Input
  clearField(payload: ClearFieldPayload): Input
  addReference(payload: ReferencePayload): Input
  removeReference(payload: ReferencePayload): Input
  setEntityEnabled(payload: SetEntityEnabledPayload): Input
  setComponentEnabled(payload: SetComponentEnabledPayload): Input
  addAsset(asset: NewAsset, index?: number): Input
  removeAsset(asset: Id): Input
  setAssetEnabled(payload: SetAssetEnabledPayload): Input
  addComponentType(payload: AddComponentTypePayload): Input
  removeComponentType(payload: RemoveComponentTypePayload): Input
  addField(payload: AddFieldPayload): Input
  removeField(payload: RemoveFieldPayload): Input
  addComponent(payload: AddComponentPayload): Input
  removeComponent(payload: RemoveComponentPayload): Input
  replaceDefinitions(payload: ReplaceDefinitionsPayload): Input
}

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value)

const refuse = (message: string, path: (string | number)[]): never => {
  throw new InputRefusedError([{ message, path }])
}

const toInputProblems = (problems: Problem[]): InputProblem[] =>
  problems.filter((problem) => problem.severity === 'error').map(({ message, path }) => ({ message, path }))

const replaceModel = (part: Model, payload: unknown): Model => {
  if (!isRecord(payload)) {
    return refuse('The payload is not an object', ['payload'])
  }
  if (!('model' in payload)) {
    return refuse('The payload has no "model" key', ['payload', 'model'])
  }
  const result = validateModel(payload.model)
  if (!result.ok) {
    throw new InputRefusedError(toInputProblems(result.problems))
  }
  return isEqual(result.model, part) ? part : deepFreeze(result.model)
}

const requirePayload = (payload: unknown): Record<string, unknown> => {
  if (!isRecord(payload)) {
    return refuse('The payload is not an object', ['payload'])
  }
  return payload
}

const requireString = (payload: Record<string, unknown>, key: string): string => {
  const value = payload[key]
  if (typeof value !== 'string') {
    return refuse(`The payload has no string "${key}" key`, ['payload', key])
  }
  return value
}

/**
 * Returns the checked model, or throws the problems of `validateModel`.
 */
const check = (next: unknown): Model => {
  const result = validateModel(next)
  if (!result.ok) {
    throw new InputRefusedError(toInputProblems(result.problems))
  }
  return result.model
}

const isPosition = (value: unknown, count: number): value is number =>
  typeof value === 'number' && Number.isInteger(value) && value >= 0 && value <= count

const takenComponentIds = (part: Model): Set<Id> =>
  new Set([...part.entities, ...part.assets].flatMap((owner) => owner.components.map((component) => component.id)))

/**
 * The two lists that hold components, with the words of their problems.
 */
const OWNER_KINDS = {
  entity: { list: 'entities', article: 'An entity' },
  asset: { list: 'assets', article: 'An asset' },
} as const

const addOwner = (kind: keyof typeof OWNER_KINDS, part: Model, payload: unknown): Model => {
  const { list, article } = OWNER_KINDS[kind]
  const { [kind]: owner, index } = requirePayload(payload)
  if (!isRecord(owner)) {
    return refuse(`The payload has no "${kind}" object`, ['payload', kind])
  }
  const problems: InputProblem[] = []
  if (typeof owner.id !== 'string') {
    problems.push({ message: `The ${kind} has no string "id" key`, path: ['payload', kind, 'id'] })
  }
  if (!Array.isArray(owner.components)) {
    problems.push({ message: `The ${kind} has no "components" list`, path: ['payload', kind, 'components'] })
  }
  const owners: readonly ComponentOwner[] = part[list]
  const count = owners.length
  const requested = index === undefined ? count : index
  const at = isPosition(requested, count) ? requested : undefined
  if (at === undefined) {
    problems.push({ message: `The index is not an integer from 0 to ${count}`, path: ['payload', 'index'] })
  }
  if (at === undefined || problems.length > 0) {
    throw new InputRefusedError(problems)
  }
  if (owners.some((existing) => existing.id === owner.id)) {
    return refuse(`${article} has the ID "${String(owner.id)}"`, ['payload', kind, 'id'])
  }
  const taken = takenComponentIds(part)
  const newComponents = owner.components as unknown[]
  const clash = newComponents.findIndex((component) => isRecord(component) && taken.has(component.id as string))
  if (clash >= 0) {
    return refuse(`A component has the ID "${String((newComponents[clash] as { id: unknown }).id)}"`, [
      'payload',
      kind,
      'components',
      clash,
      'id',
    ])
  }
  const checked = check({
    definitions: part.definitions,
    entities: part.entities,
    assets: part.assets,
    [list]: [...owners.slice(0, at), owner, ...owners.slice(at)],
  })
  return deepFreeze({
    definitions: part.definitions,
    entities: part.entities,
    assets: part.assets,
    [list]: [...owners.slice(0, at), ...checked[list].slice(at, at + 1), ...owners.slice(at)],
  })
}

const addEntity = (part: Model, payload: unknown): Model => addOwner('entity', part, payload)

const addAsset = (part: Model, payload: unknown): Model => addOwner('asset', part, payload)

const removeEntity = (part: Model, payload: unknown): Model => {
  const id = requireString(requirePayload(payload), 'entity')
  if (!part.entities.some((entity) => entity.id === id)) {
    return refuse(`No entity has the ID "${id}"`, ['payload', 'entity'])
  }
  const next = {
    definitions: part.definitions,
    assets: part.assets,
    entities: part.entities.filter((entity) => entity.id !== id),
  }
  check(next)
  return deepFreeze(next)
}

const removeAsset = (part: Model, payload: unknown): Model => {
  const id = requireString(requirePayload(payload), 'asset')
  if (!part.assets.some((asset) => asset.id === id)) {
    return refuse(`No asset has the ID "${id}"`, ['payload', 'asset'])
  }
  const next = {
    definitions: part.definitions,
    entities: part.entities,
    assets: part.assets.filter((asset) => asset.id !== id),
  }
  check(next)
  return deepFreeze(next)
}

type OwnerList = 'entities' | 'assets'

interface Target {
  fields: Record<string, unknown>
  /**
   * The list that holds the owner of the component.
   */
  list: OwnerList
  /**
   * The index of the owner of the component in that list.
   */
  index: number
  owner: ComponentOwner
  component: Component
  field: string
}

/**
 * Finds a component by its ID in the entities, and then in the assets.
 */
const findComponent = (
  part: Model,
  id: unknown,
): { list: OwnerList; index: number; owner: ComponentOwner; component: Component } | undefined => {
  for (const list of ['entities', 'assets'] as const) {
    const index = part[list].findIndex((owner) => owner.components.some((component) => component.id === id))
    const owner = index < 0 ? undefined : part[list][index]
    const component = owner?.components.find((candidate) => candidate.id === id)
    if (owner !== undefined && component !== undefined) {
      return { list, index, owner, component }
    }
  }
  return undefined
}

/**
 * Checks the keys `component` and `field` of a payload, and that each names a thing of the part.
 */
const locate = (part: Model, payload: unknown, extraKeys: readonly string[]): Target => {
  const fields = requirePayload(payload)
  const problems: InputProblem[] = []
  for (const key of ['component', 'field'] as const) {
    if (typeof fields[key] !== 'string') {
      problems.push({ message: `The payload has no string "${key}" key`, path: ['payload', key] })
    }
  }
  for (const key of extraKeys) {
    if (!(key in fields)) {
      problems.push({ message: `The payload has no "${key}" key`, path: ['payload', key] })
    }
  }
  if (problems.length > 0) {
    throw new InputRefusedError(problems)
  }
  const { component: componentId, field } = fields

  const found = findComponent(part, componentId)
  if (found === undefined) {
    return refuse(`No component has the ID "${String(componentId)}"`, ['payload', 'component'])
  }
  const { component } = found
  const type = part.definitions.find((definition) => definition.id === component.type)
  if (typeof field !== 'string' || type?.fields.some((definition) => definition.id === field) !== true) {
    return refuse(`The component type "${type?.label ?? component.type}" has no field with the ID "${String(field)}"`, [
      'payload',
      'field',
    ])
  }
  return { ...found, fields, field }
}

/**
 * Gives the part with the owner at `index` of `list` replaced by `owner`.
 */
const withOwner = (part: Model, list: OwnerList, index: number, owner: ComponentOwner): Model => ({
  definitions: part.definitions,
  entities: list === 'entities' ? part.entities.map((existing, i) => (i === index ? owner : existing)) : part.entities,
  assets: list === 'assets' ? part.assets.map((existing, i) => (i === index ? owner : existing)) : part.assets,
})

/**
 * Gives the part with the component of the target replaced by a checked component that has `fields`.
 */
const withFields = (part: Model, { list, index, owner, component }: Target, fields: Record<Id, FieldValue>): Model => {
  const swap = (replacement: Component): Component[] =>
    owner.components.map((existing) => (existing.id === component.id ? replacement : existing))
  const checked = check(withOwner(part, list, index, { ...owner, components: swap({ ...component, fields }) }))
  const checkedComponent = checked[list][index].components.find((candidate) => candidate.id === component.id)
  return deepFreeze(withOwner(part, list, index, { ...owner, components: swap(checkedComponent ?? component) }))
}

const setField = (part: Model, payload: unknown): Model => {
  const target = locate(part, payload, ['value'])
  const { value } = target.fields
  const { component } = target
  if (Object.hasOwn(component.fields, target.field) && isEqual(component.fields[target.field], value)) {
    return part
  }
  return withFields(part, target, { ...component.fields, [target.field]: value as FieldValue })
}

const clearField = (part: Model, payload: unknown): Model => {
  const target = locate(part, payload, [])
  const { fields } = target.component
  if (!Object.hasOwn(fields, target.field)) {
    return part
  }
  const { [target.field]: _cleared, ...rest } = fields
  return withFields(part, target, rest)
}

const isIdList = (value: unknown): value is readonly Id[] =>
  Array.isArray(value) && value.every((item) => typeof item === 'string')

/**
 * The kind of the things that a list field names, for each list type.
 */
const LIST_KINDS = { 'reference-list': 'entity', 'asset-list': 'asset' } as const

/**
 * Locates the list of a `reference-list` or `asset-list` field, and gives its items, or `undefined` when it has no value.
 */
const locateList = (part: Model, payload: unknown) => {
  const target = locate(part, payload, [])
  const reference = requireString(target.fields, 'reference')
  const type = part.definitions
    .find((definition) => definition.id === target.component.type)
    ?.fields.find((definition) => definition.id === target.field)
  if (type?.type !== 'reference-list' && type?.type !== 'asset-list') {
    return refuse(
      `The field "${type?.label ?? target.field}" does not have the type "reference-list" or "asset-list"`,
      ['payload', 'field'],
    )
  }
  const { fields } = target.component
  const value = Object.hasOwn(fields, target.field) ? fields[target.field] : undefined
  return { target, reference, fields, kind: LIST_KINDS[type.type], items: isIdList(value) ? value : undefined }
}

const addReference = (part: Model, payload: unknown): Model => {
  const { target, reference, fields, kind, items } = locateList(part, payload)
  const owners = kind === 'entity' ? part.entities : part.assets
  if (!owners.some((owner) => owner.id === reference)) {
    return refuse(`No ${kind} has the ID "${reference}"`, ['payload', 'reference'])
  }
  if (items?.includes(reference) === true) {
    return part
  }
  return withFields(part, target, { ...fields, [target.field]: [...(items ?? []), reference] })
}

const removeReference = (part: Model, payload: unknown): Model => {
  const { target, reference, fields, items } = locateList(part, payload)
  if (items?.includes(reference) !== true) {
    return part
  }
  return withFields(part, target, { ...fields, [target.field]: items.filter((item) => item !== reference) })
}

const requireEnabled = (payload: Record<string, unknown>): boolean => {
  const { enabled } = payload
  if (typeof enabled !== 'boolean') {
    return refuse('The payload has no boolean "enabled" key', ['payload', 'enabled'])
  }
  return enabled
}

const setEntityEnabled = (part: Model, payload: unknown): Model => {
  const fields = requirePayload(payload)
  const id = requireString(fields, 'entity')
  const enabled = requireEnabled(fields)
  const index = part.entities.findIndex((entity) => entity.id === id)
  const entity = index < 0 ? undefined : part.entities[index]
  if (entity === undefined) {
    return refuse(`No entity has the ID "${id}"`, ['payload', 'entity'])
  }
  if (entity.enabled === enabled) {
    return part
  }
  return deepFreeze({
    definitions: part.definitions,
    assets: part.assets,
    entities: part.entities.map((existing, position) => (position === index ? { ...entity, enabled } : existing)),
  })
}

const setAssetEnabled = (part: Model, payload: unknown): Model => {
  const fields = requirePayload(payload)
  const id = requireString(fields, 'asset')
  const enabled = requireEnabled(fields)
  const index = part.assets.findIndex((asset) => asset.id === id)
  const asset = index < 0 ? undefined : part.assets[index]
  if (asset === undefined) {
    return refuse(`No asset has the ID "${id}"`, ['payload', 'asset'])
  }
  if (asset.enabled === enabled) {
    return part
  }
  return deepFreeze({
    definitions: part.definitions,
    entities: part.entities,
    assets: part.assets.map((existing, position) => (position === index ? { ...asset, enabled } : existing)),
  })
}

const setComponentEnabled = (part: Model, payload: unknown): Model => {
  const fields = requirePayload(payload)
  const id = requireString(fields, 'component')
  const enabled = requireEnabled(fields)
  const found = findComponent(part, id)
  if (found === undefined) {
    return refuse(`No component has the ID "${id}"`, ['payload', 'component'])
  }
  const { list, index, owner, component } = found
  if (component.enabled === enabled) {
    return part
  }
  const next: ComponentOwner = {
    ...owner,
    components: owner.components.map((existing) => (existing === component ? { ...component, enabled } : existing)),
  }
  return deepFreeze(withOwner(part, list, index, next))
}

/**
 * Gives the index of the component type with the ID in `key` of the payload, or refuses the input.
 */
const requireType = (part: Model, payload: Record<string, unknown>, key: string): number => {
  const id = requireString(payload, key)
  const index = part.definitions.findIndex((definition) => definition.id === id)
  if (index < 0) {
    return refuse(`No component type has the ID "${id}"`, ['payload', key])
  }
  return index
}

/**
 * Gives the position of the payload, or refuses the input when it is not an integer from 0 to `count`.
 */
const requirePosition = (payload: Record<string, unknown>, count: number): number => {
  const requested = payload.index === undefined ? count : payload.index
  if (!isPosition(requested, count)) {
    return refuse(`The index is not an integer from 0 to ${count}`, ['payload', 'index'])
  }
  return requested
}

const withDefinitions = (part: Model, definitions: unknown[]): Model =>
  check({ definitions, entities: part.entities, assets: part.assets })

const addComponentType = (part: Model, payload: unknown): Model => {
  const fields = requirePayload(payload)
  const { componentType } = fields
  if (!isRecord(componentType)) {
    return refuse('The payload has no "componentType" object', ['payload', 'componentType'])
  }
  const at = requirePosition(fields, part.definitions.length)
  const checked = withDefinitions(part, [
    ...part.definitions.slice(0, at),
    componentType,
    ...part.definitions.slice(at),
  ])
  return deepFreeze({
    definitions: [
      ...part.definitions.slice(0, at),
      ...checked.definitions.slice(at, at + 1),
      ...part.definitions.slice(at),
    ],
    entities: part.entities,
    assets: part.assets,
  })
}

const removeComponentType = (part: Model, payload: unknown): Model => {
  const fields = requirePayload(payload)
  const at = requireType(part, fields, 'componentType')
  const type = part.definitions[at]
  const problems = [...part.entities, ...part.assets].flatMap((owner) =>
    owner.components
      .filter((component) => component.type === type.id)
      .map((component) => ({
        message: `The component type "${type.label}" cannot be removed, because the component "${component.id}" has that type`,
        path: ['payload', 'componentType'],
      })),
  )
  if (problems.length > 0) {
    throw new InputRefusedError(problems)
  }
  const definitions = part.definitions.filter((_definition, index) => index !== at)
  withDefinitions(part, definitions)
  return deepFreeze({ definitions, entities: part.entities, assets: part.assets })
}

const addField = (part: Model, payload: unknown): Model => {
  const fields = requirePayload(payload)
  const typeIndex = requireType(part, fields, 'componentType')
  const type = part.definitions[typeIndex]
  const { field } = fields
  if (!isRecord(field)) {
    return refuse('The payload has no "field" object', ['payload', 'field'])
  }
  const at = requirePosition(fields, type.fields.length)
  const changed = (list: unknown[]) =>
    part.definitions.map((definition, index) => (index === typeIndex ? { ...definition, fields: list } : definition))
  const checked = withDefinitions(part, changed([...type.fields.slice(0, at), field, ...type.fields.slice(at)]))
  const checkedField = checked.definitions[typeIndex]?.fields[at]
  return deepFreeze({
    definitions: changed([...type.fields.slice(0, at), checkedField, ...type.fields.slice(at)]) as Model['definitions'],
    entities: part.entities,
    assets: part.assets,
  })
}

const removeField = (part: Model, payload: unknown): Model => {
  const fields = requirePayload(payload)
  const typeIndex = requireType(part, fields, 'componentType')
  const type = part.definitions[typeIndex]
  const id = requireString(fields, 'field')
  if (!type.fields.some((field) => field.id === id)) {
    return refuse(`The component type "${type.label}" has no field with the ID "${id}"`, ['payload', 'field'])
  }
  const definitions = part.definitions.map((definition, index) =>
    index === typeIndex ? { ...definition, fields: definition.fields.filter((field) => field.id !== id) } : definition,
  )
  const holdsValue = (component: Component) => component.type === type.id && Object.hasOwn(component.fields, id)
  const clean = (owners: ComponentOwner[]): ComponentOwner[] => {
    const cleaned = owners.map((owner) =>
      owner.components.some(holdsValue) ?
        {
          ...owner,
          components: owner.components.map((component) => {
            if (!holdsValue(component)) {
              return component
            }
            const { [id]: _removed, ...rest } = component.fields
            return { ...component, fields: rest }
          }),
        }
      : owner,
    )
    return cleaned.every((owner, index) => owner === owners[index]) ? owners : cleaned
  }
  const entities = clean(part.entities)
  const assets = clean(part.assets)
  check({ definitions, entities, assets })
  return deepFreeze({ definitions, entities, assets })
}

const addComponent = (part: Model, payload: unknown): Model => {
  const fields = requirePayload(payload)
  if ('entity' in fields && 'asset' in fields) {
    return refuse('The payload has the keys "entity" and "asset", and only one of them is allowed', ['payload'])
  }
  const key = 'asset' in fields ? 'asset' : 'entity'
  const list: OwnerList = key === 'asset' ? 'assets' : 'entities'
  const ownerId = requireString(fields, key)
  const ownerIndex = part[list].findIndex((candidate) => candidate.id === ownerId)
  const owner = part[list][ownerIndex]
  if (ownerIndex < 0) {
    return refuse(`No ${key} has the ID "${ownerId}"`, ['payload', key])
  }
  const { component } = fields
  if (!isRecord(component)) {
    return refuse('The payload has no "component" object', ['payload', 'component'])
  }
  const at = requirePosition(fields, owner.components.length)
  if (takenComponentIds(part).has(component.id as string)) {
    return refuse(`A component has the ID "${String(component.id)}"`, ['payload', 'component', 'id'])
  }
  const placed = (added: unknown): ComponentOwner =>
    ({
      ...owner,
      components: [...owner.components.slice(0, at), added, ...owner.components.slice(at)],
    }) as ComponentOwner
  const checked = check(withOwner(part, list, ownerIndex, placed(component)))
  const checkedComponent = checked[list][ownerIndex]?.components[at]
  return deepFreeze(withOwner(part, list, ownerIndex, placed(checkedComponent)))
}

const removeComponent = (part: Model, payload: unknown): Model => {
  const id = requireString(requirePayload(payload), 'component')
  const found = findComponent(part, id)
  if (found === undefined) {
    return refuse(`No component has the ID "${id}"`, ['payload', 'component'])
  }
  const { list, index, owner } = found
  const next = withOwner(part, list, index, {
    ...owner,
    components: owner.components.filter((component) => component.id !== id),
  })
  check(next)
  return deepFreeze(next)
}

/**
 * Replaces the definitions and removes each value whose field the new list drops or changes in `type`, `accept`, or `requires`.
 */
const replaceDefinitions = (part: Model, payload: unknown): Model => {
  const fields = requirePayload(payload)
  const { definitions } = fields
  if (!Array.isArray(definitions)) {
    return refuse('The payload has no "definitions" list', ['payload', 'definitions'])
  }
  const next = new Map<unknown, Map<unknown, unknown>>()
  for (const definition of definitions as unknown[]) {
    if (isRecord(definition) && Array.isArray(definition.fields)) {
      next.set(
        definition.id,
        new Map((definition.fields as unknown[]).filter(isRecord).map((field) => [field.id, field])),
      )
    }
  }
  const old = new Map(
    part.definitions.map((definition) => [definition.id, new Map(definition.fields.map((field) => [field.id, field]))]),
  )
  const kept = (type: Id, field: Id): boolean => {
    const before = old.get(type)?.get(field)
    const after = next.get(type)?.get(field)
    return (
      before !== undefined &&
      isRecord(after) &&
      before.type === after.type &&
      isEqual(before.accept, after.accept) &&
      isEqual(before.requires, after.requires)
    )
  }
  const clean = (owners: ComponentOwner[]): ComponentOwner[] => {
    const cleaned = owners.map((owner) => {
      const components = owner.components.map((component) => {
        const ids = Object.keys(component.fields)
        const stale = ids.filter((id) => !kept(component.type, id))
        if (stale.length === 0) {
          return component
        }
        return {
          ...component,
          fields: Object.fromEntries(Object.entries(component.fields).filter(([id]) => !stale.includes(id))),
        }
      })
      return components.every((component, index) => component === owner.components[index]) ? owner : (
          { ...owner, components }
        )
    })
    return cleaned.every((owner, index) => owner === owners[index]) ? owners : cleaned
  }
  const entities = clean(part.entities)
  const assets = clean(part.assets)
  const checked = check({ definitions, entities, assets })
  const result = { definitions: checked.definitions, entities, assets }
  return isEqual(result, part) ? part : deepFreeze(result)
}

const OPERATIONS = [
  'replace-model',
  'add-entity',
  'remove-entity',
  'set-field',
  'clear-field',
  'add-reference',
  'remove-reference',
  'set-entity-enabled',
  'set-component-enabled',
  'add-asset',
  'remove-asset',
  'set-asset-enabled',
  'add-component-type',
  'remove-component-type',
  'add-field',
  'remove-field',
  'add-component',
  'remove-component',
  'replace-definitions',
] as const

const handlers: Record<(typeof OPERATIONS)[number], (part: Model, payload: unknown) => Model> = {
  'replace-model': replaceModel,
  'add-entity': addEntity,
  'remove-entity': removeEntity,
  'set-field': setField,
  'clear-field': clearField,
  'add-reference': addReference,
  'remove-reference': removeReference,
  'set-entity-enabled': setEntityEnabled,
  'set-component-enabled': setComponentEnabled,
  'add-asset': addAsset,
  'remove-asset': removeAsset,
  'set-asset-enabled': setAssetEnabled,
  'add-component-type': addComponentType,
  'remove-component-type': removeComponentType,
  'add-field': addField,
  'remove-field': removeField,
  'add-component': addComponent,
  'remove-component': removeComponent,
  'replace-definitions': replaceDefinitions,
}

/**
 * Throws `InputRefusedError` when a `bytes` value or an item image has no entry in the byte index, or has a media type that its field does not accept.
 */
const checkBytes = (model: Model, context: ApplyContext, indexId: string, storeId: string, before: Model): void => {
  const joined = context.read()
  if (!Object.hasOwn(joined, indexId)) {
    return refuse(`The byte index "${indexId}" of the store "${storeId}" is not a part of the joined state`, [])
  }
  const problems = bytesProblems(model, joined[indexId] as ByteIndexPart, indexId, before)
  if (problems.length > 0) {
    throw new InputRefusedError(toInputProblems(problems))
  }
}

/**
 * Throws a `ModelError` when the first model is not correct.
 */
export const createStore = (options: StoreOptions = {}): ModelSubsystem<Model> => {
  const id = options.id ?? 'store'
  const first = validateModel(options.model === undefined ? { definitions: [], entities: [] } : options.model)
  if (!first.ok) {
    throw new ModelError(first.problems)
  }
  const types = OPERATIONS.map((operation) => `${id}/${operation}`)

  return {
    id,
    inputs: types,
    initial: deepFreeze(first.model),
    apply: (part: Model, input: RecordedInput, context: ApplyContext): Model => {
      const operation = OPERATIONS.find((name) => `${id}/${name}` === input.type)
      if (operation === undefined) {
        return refuse(`The store "${id}" does not apply the input type "${input.type}"`, ['type'])
      }
      const next = handlers[operation](part, input.payload)
      if (options.byteIndex !== undefined) {
        checkBytes(next, context, options.byteIndex, id, part)
      }
      return next
    },
  }
}

/**
 * The functions that make the inputs of a store. Default ID: `store`.
 */
export const storeInputs = (id = 'store'): StoreInputs => ({
  replaceModel: (model) => ({ type: `${id}/replace-model`, payload: { model } }),
  addEntity: (entity, index) => ({
    type: `${id}/add-entity`,
    payload: index === undefined ? { entity } : { entity, index },
  }),
  removeEntity: (entity) => ({ type: `${id}/remove-entity`, payload: { entity } }),
  setField: (payload) => ({ type: `${id}/set-field`, payload }),
  clearField: (payload) => ({ type: `${id}/clear-field`, payload }),
  addReference: (payload) => ({ type: `${id}/add-reference`, payload }),
  removeReference: (payload) => ({ type: `${id}/remove-reference`, payload }),
  setEntityEnabled: (payload) => ({ type: `${id}/set-entity-enabled`, payload }),
  setComponentEnabled: (payload) => ({ type: `${id}/set-component-enabled`, payload }),
  addAsset: (asset, index) => ({
    type: `${id}/add-asset`,
    payload: index === undefined ? { asset } : { asset, index },
  }),
  removeAsset: (asset) => ({ type: `${id}/remove-asset`, payload: { asset } }),
  setAssetEnabled: (payload) => ({ type: `${id}/set-asset-enabled`, payload }),
  addComponentType: (payload) => ({ type: `${id}/add-component-type`, payload }),
  removeComponentType: (payload) => ({ type: `${id}/remove-component-type`, payload }),
  addField: (payload) => ({ type: `${id}/add-field`, payload }),
  removeField: (payload) => ({ type: `${id}/remove-field`, payload }),
  addComponent: (payload) => ({ type: `${id}/add-component`, payload }),
  removeComponent: (payload) => ({ type: `${id}/remove-component`, payload }),
  replaceDefinitions: (payload) => ({ type: `${id}/replace-definitions`, payload }),
})
