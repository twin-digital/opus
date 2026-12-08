import {
  checkComponentReference,
  describeComponentCycle,
  describeRequirementItem,
  isEqual,
  isFieldRequirementList,
  type Component,
  type ComponentTypeDefinition,
  type FieldDefinition,
  type FieldValue,
  type Id,
  type ReferenceScope,
} from '@thrashplay/wishem-core'
import type { LoadedScript, RefProps } from '@thrashplay/wishem-scripts'
import type { StoreWrite } from './part.js'

/**
 * The error of a write through a reference that is not valid.
 */
export class ReferenceWriteError extends Error {
  override name = 'ReferenceWriteError' as const
  readonly prop: string
  /**
   * The kind of the reason.
   */
  readonly reason: 'no-value' | 'no-target' | 'requirement'
  /**
   * The text of the reason.
   */
  readonly detail: string

  constructor(prop: string, reason: ReferenceWriteError['reason'], detail: string) {
    super(`The reference "${prop}" is not valid: ${detail}.`)
    this.prop = prop
    this.reason = reason
    this.detail = detail
  }
}

/**
 * The error of a write through a reference into a component on the path of a task result. `cycle` is the path
 * followed by the target.
 */
export class TaskCycleError extends Error {
  override name = 'TaskCycleError' as const
  readonly prop: string
  readonly cycle: readonly Id[]

  constructor(prop: string, cycle: readonly Id[]) {
    super(`The write through the reference "${prop}" enters a cycle: ${describeComponentCycle(cycle)}.`)
    this.prop = prop
    this.cycle = cycle
  }
}

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value)

/**
 * The `component` field of the prop. Throws for a prop that is not a `component` field.
 */
const componentField = (script: LoadedScript, definition: ComponentTypeDefinition, prop: string): FieldDefinition => {
  const id = Object.hasOwn(script.props, prop) ? script.props[prop] : undefined
  const field = definition.fields.find((candidate) => candidate.id === id)
  if (field?.type !== 'component') {
    throw new TypeError(`The prop "${prop}" is not a field of the type "component".`)
  }
  return field
}

const freezeItem = (item: unknown) =>
  isRecord(item) ?
    Object.freeze({ ...item, ...(isRecord(item.notes) ? { notes: Object.freeze({ ...item.notes }) } : {}) })
  : item

/**
 * A frozen copy of a list, with a frozen copy of each object item and of its `notes`.
 */
const freezeValue = (value: FieldValue | undefined): FieldValue | undefined =>
  Array.isArray(value) ? (Object.freeze((value as readonly unknown[]).map(freezeItem)) as FieldValue) : value

/**
 * The read `ref` of the context of one handler.
 */
export const createRef =
  (scope: ReferenceScope, script: LoadedScript, definition: ComponentTypeDefinition, component: Component) =>
  (name: string): RefProps | undefined => {
    const field = componentField(script, definition, name)
    const value = component.fields[field.id]
    if (typeof value !== 'string') {
      return undefined
    }
    const check = checkComponentReference(scope, field, value)
    if (!check.ok) {
      return undefined
    }
    return Object.freeze(
      Object.fromEntries(
        Object.entries(check.props).map(([item, id]) => [item, freezeValue(check.target.component.fields[id])]),
      ),
    )
  }

/**
 * The writes of `through`, in the order of its keys. Throws `TypeError` or `ReferenceWriteError`. With `path`, a write
 * that changes a field of a component of the own store on `path` throws `TaskCycleError`.
 */
export const throughWrites = (
  scope: ReferenceScope,
  script: LoadedScript,
  definition: ComponentTypeDefinition,
  component: Component,
  through: unknown,
  path: readonly Id[] = [],
): StoreWrite[] => {
  if (!isRecord(through)) {
    throw new TypeError('The value of "through" is not an object.')
  }
  const writes: StoreWrite[] = []
  const pending = new Map<string, FieldValue | undefined>()
  for (const [prop, names] of Object.entries(through)) {
    const field = componentField(script, definition, prop)
    if (!isRecord(names)) {
      throw new TypeError(`The value of "through.${prop}" is not an object.`)
    }
    const requires = isFieldRequirementList(field.requires) ? field.requires : []
    for (const name of Object.keys(names)) {
      if (!requires.some((item) => item.name === name)) {
        throw new TypeError(`The reference "${prop}" has no name "${name}" in its requirement.`)
      }
    }
    const value = component.fields[field.id]
    if (typeof value !== 'string') {
      throw new ReferenceWriteError(prop, 'no-value', 'the field has no value')
    }
    const check = checkComponentReference(scope, field, value)
    if (!check.ok) {
      throw new ReferenceWriteError(
        prop,
        check.reason,
        check.reason === 'no-target' ?
          `no component has the ID ${value}`
        : `the component ${check.target.component.id} of the type "${check.target.definition.label}" has no field ${describeRequirementItem(check.unmet)}`,
      )
    }
    for (const [name, next] of Object.entries(names)) {
      const fieldId = check.props[name]
      const key = `${check.target.store}\n${check.target.component.id}\n${fieldId}`
      const current = pending.has(key) ? pending.get(key) : check.target.component.fields[fieldId]
      if (next === undefined ? current === undefined : isEqual(current, next)) {
        continue
      }
      const payload = { component: check.target.component.id, field: fieldId }
      const own = check.target.store === scope[0]?.store ? {} : { store: check.target.store }
      if (path.includes(payload.component) && check.target.store === scope[0]?.store) {
        throw new TaskCycleError(prop, [...path, payload.component])
      }
      writes.push(
        next === undefined ?
          { type: 'clear-field', payload, script: script.name, ...own }
        : { type: 'set-field', payload: { ...payload, value: next as FieldValue }, script: script.name, ...own },
      )
      pending.set(key, next as FieldValue | undefined)
    }
  }
  return writes
}
