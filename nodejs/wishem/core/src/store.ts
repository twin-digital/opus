import { InputRefusedError } from '@thrashplay/wishem-hub'
import type { InputProblem, Input, ModelSubsystem, RecordedInput } from '@thrashplay/wishem-hub'
import { ModelError } from './errors.js'
import { deepFreeze, isEqual } from './equality.js'
import type { Component, ComponentOwner, Entity, FieldValue, Id, Model, Problem } from './model.js'
import { validateModel } from './validate-model.js'

export interface StoreOptions {
  /** Default `store`. */
  id?: string
  /** The first model. Default: a model with no definitions and no entities. */
  model?: unknown
}

export interface ReplaceModelPayload {
  model: Model
}

/** The form of an entity or an asset in an input: `enabled` is optional, and the default is `true`. */
export interface NewComponentOwner {
  id: Id
  enabled?: boolean
  components: (Omit<Component, 'enabled'> & { enabled?: boolean })[]
}

export type NewEntity = NewComponentOwner
export type NewAsset = NewComponentOwner

export interface AddEntityPayload {
  entity: NewEntity
  /** The position of the entity, an integer from 0 to the number of entities. Default: the end. */
  index?: number
}

export interface AddAssetPayload {
  asset: NewAsset
  /** The position of the asset, an integer from 0 to the number of assets. Default: the end. */
  index?: number
}

export interface RemoveAssetPayload {
  /** The ID of the asset. */
  asset: Id
}

export interface SetAssetEnabledPayload {
  asset: Id
  enabled: boolean
}

export interface RemoveEntityPayload {
  /** The ID of the entity. */
  entity: Id
}

export interface SetFieldPayload {
  /** The ID of the component. */
  component: Id
  /** The ID of the field. */
  field: Id
  value: FieldValue
}

export interface ClearFieldPayload {
  /** The ID of the component. */
  component: Id
  /** The ID of the field. */
  field: Id
}

export interface ReferencePayload {
  /** The ID of the component that holds the list. */
  component: Id
  /** The ID of a `reference-list` field. */
  field: Id
  /** The ID of the entity to add or to remove. */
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

/** Returns the checked model, or throws the problems of `validateModel`. */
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

/** The two lists that hold components, with the words of their problems. */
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
  /** The list that holds the owner of the component. */
  list: OwnerList
  /** The index of the owner of the component in that list. */
  index: number
  owner: ComponentOwner
  component: Component
  field: string
}

/** Finds a component by its ID in the entities, and then in the assets. */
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

/** Checks the keys `component` and `field` of a payload, and that each names a thing of the part. */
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

/** Gives the part with the owner at `index` of `list` replaced by `owner`. */
const withOwner = (part: Model, list: OwnerList, index: number, owner: ComponentOwner): Model => ({
  definitions: part.definitions,
  entities: list === 'entities' ? part.entities.map((existing, i) => (i === index ? owner : existing)) : part.entities,
  assets: list === 'assets' ? part.assets.map((existing, i) => (i === index ? owner : existing)) : part.assets,
})

/** Gives the part with the component of the target replaced by a checked component that has `fields`. */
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

/** Locates the list of a `reference-list` field, and gives its items, or `undefined` when it has no value. */
const locateList = (part: Model, payload: unknown) => {
  const target = locate(part, payload, [])
  const reference = requireString(target.fields, 'reference')
  const type = part.definitions
    .find((definition) => definition.id === target.component.type)
    ?.fields.find((definition) => definition.id === target.field)
  if (type?.type !== 'reference-list') {
    return refuse(`The field "${type?.label ?? target.field}" does not have the type "reference-list"`, [
      'payload',
      'field',
    ])
  }
  const { fields } = target.component
  const items = Object.hasOwn(fields, target.field) ? fields[target.field] : undefined
  return { target, reference, fields, items: items as readonly Id[] | undefined }
}

const addReference = (part: Model, payload: unknown): Model => {
  const { target, reference, fields, items } = locateList(part, payload)
  if (!part.entities.some((entity) => entity.id === reference)) {
    return refuse(`No entity has the ID "${reference}"`, ['payload', 'reference'])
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
}

/** Throws a `ModelError` when the first model is not correct. */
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
    apply: (part: Model, input: RecordedInput): Model => {
      const operation = OPERATIONS.find((name) => `${id}/${name}` === input.type)
      if (operation === undefined) {
        return refuse(`The store "${id}" does not apply the input type "${input.type}"`, ['type'])
      }
      return handlers[operation](part, input.payload)
    },
  }
}

/** The functions that make the inputs of a store. Default ID: `store`. */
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
})
