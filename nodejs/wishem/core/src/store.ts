import { InputRefusedError } from '@thrashplay/wishem-hub'
import type { InputProblem, Input, ModelSubsystem, RecordedInput } from '@thrashplay/wishem-hub'
import { ModelError } from './errors.js'
import { deepFreeze, isEqual } from './equality.js'
import type { Component, Entity, FieldValue, Id, Model, Problem } from './model.js'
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

/** The form of an entity in an input: `enabled` is optional, and the default is `true`. */
export interface NewEntity {
  id: Id
  enabled?: boolean
  components: (Omit<Component, 'enabled'> & { enabled?: boolean })[]
}

export interface AddEntityPayload {
  entity: NewEntity
  /** The position of the entity, an integer from 0 to the number of entities. Default: the end. */
  index?: number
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

const addEntity = (part: Model, payload: unknown): Model => {
  const { entity, index } = requirePayload(payload)
  if (!isRecord(entity)) {
    return refuse('The payload has no "entity" object', ['payload', 'entity'])
  }
  const problems: InputProblem[] = []
  if (typeof entity.id !== 'string') {
    problems.push({ message: 'The entity has no string "id" key', path: ['payload', 'entity', 'id'] })
  }
  if (!Array.isArray(entity.components)) {
    problems.push({ message: 'The entity has no "components" list', path: ['payload', 'entity', 'components'] })
  }
  const count = part.entities.length
  const requested = index === undefined ? count : index
  const at = isPosition(requested, count) ? requested : undefined
  if (at === undefined) {
    problems.push({ message: `The index is not an integer from 0 to ${count}`, path: ['payload', 'index'] })
  }
  if (at === undefined || problems.length > 0) {
    throw new InputRefusedError(problems)
  }
  if (part.entities.some((existing) => existing.id === entity.id)) {
    return refuse(`An entity has the ID "${String(entity.id)}"`, ['payload', 'entity', 'id'])
  }
  const taken = new Set(part.entities.flatMap((existing) => existing.components.map((component) => component.id)))
  const newComponents = entity.components as unknown[]
  const clash = newComponents.findIndex((component) => isRecord(component) && taken.has(component.id as string))
  if (clash >= 0) {
    return refuse(`A component has the ID "${String((newComponents[clash] as { id: unknown }).id)}"`, [
      'payload',
      'entity',
      'components',
      clash,
      'id',
    ])
  }
  const checked = check({
    definitions: part.definitions,
    assets: part.assets,
    entities: [...part.entities.slice(0, at), entity, ...part.entities.slice(at)],
  })
  return deepFreeze({
    definitions: part.definitions,
    assets: part.assets,
    entities: [...part.entities.slice(0, at), ...checked.entities.slice(at, at + 1), ...part.entities.slice(at)],
  })
}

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

interface Target {
  fields: Record<string, unknown>
  /** The index of the entity of the component. */
  index: number
  entity: Entity
  component: Component
  field: string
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

  const index = part.entities.findIndex((entity) => entity.components.some((component) => component.id === componentId))
  const entity = index < 0 ? undefined : part.entities[index]
  const component = entity?.components.find((candidate) => candidate.id === componentId)
  if (entity === undefined || component === undefined) {
    return refuse(`No component has the ID "${String(componentId)}"`, ['payload', 'component'])
  }
  const type = part.definitions.find((definition) => definition.id === component.type)
  if (typeof field !== 'string' || type?.fields.some((definition) => definition.id === field) !== true) {
    return refuse(`The component type "${type?.label ?? component.type}" has no field with the ID "${String(field)}"`, [
      'payload',
      'field',
    ])
  }
  return { fields, index, entity, component, field }
}

/** Gives the part with the component of the target replaced by a checked component that has `fields`. */
const withFields = (part: Model, { index, entity, component }: Target, fields: Record<Id, FieldValue>): Model => {
  const swap = (replacement: Component): Component[] =>
    entity.components.map((existing) => (existing.id === component.id ? replacement : existing))
  const checked = check({
    definitions: part.definitions,
    assets: part.assets,
    entities: part.entities.map((existing, position) =>
      position === index ? { ...entity, components: swap({ ...component, fields }) } : existing,
    ),
  })
  const checkedComponent = checked.entities[index].components.find((candidate) => candidate.id === component.id)
  const next: Entity = { ...entity, components: swap(checkedComponent ?? component) }
  return deepFreeze({
    definitions: part.definitions,
    assets: part.assets,
    entities: part.entities.map((existing, position) => (position === index ? next : existing)),
  })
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

const setComponentEnabled = (part: Model, payload: unknown): Model => {
  const fields = requirePayload(payload)
  const id = requireString(fields, 'component')
  const enabled = requireEnabled(fields)
  const index = part.entities.findIndex((entity) => entity.components.some((component) => component.id === id))
  const entity = index < 0 ? undefined : part.entities[index]
  const component = entity?.components.find((candidate) => candidate.id === id)
  if (entity === undefined || component === undefined) {
    return refuse(`No component has the ID "${id}"`, ['payload', 'component'])
  }
  if (component.enabled === enabled) {
    return part
  }
  const next: Entity = {
    ...entity,
    components: entity.components.map((existing) => (existing === component ? { ...component, enabled } : existing)),
  }
  return deepFreeze({
    definitions: part.definitions,
    assets: part.assets,
    entities: part.entities.map((existing, position) => (position === index ? next : existing)),
  })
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
})
