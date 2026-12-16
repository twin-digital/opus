import type { Id } from './model.js'
import { isNameField } from './names.js'
import { PROBLEM_LIMITS } from './problems.js'
import type { ProblemThing } from './problems.js'

type Path = readonly (string | number)[]
type Raw = Readonly<Record<string, unknown>>

const isRaw = (value: unknown): value is Raw => typeof value === 'object' && value !== null && !Array.isArray(value)

const id = (value: unknown): Id | undefined =>
  typeof value === 'string' && value.length > 0 && value.length <= PROBLEM_LIMITS.id ? value : undefined

const short = (value: string): string => value.slice(0, 10)

const named = (value: unknown, fallback: string): string =>
  typeof value === 'string' && value.length > 0 ? value : short(fallback)

const cut = (label: string): string =>
  label.length > PROBLEM_LIMITS.label ? `${label.slice(0, PROBLEM_LIMITS.label - 1)}…` : label

/**
 * The item of a list of the data at an index of the path, or `undefined`.
 */
const item = (data: Raw, key: string, index: string | number | undefined): Raw | undefined => {
  const list = Object.hasOwn(data, key) ? data[key] : undefined
  if (!Array.isArray(list) || typeof index !== 'number' || !Number.isInteger(index) || index < 0) {
    return undefined
  }
  const found: unknown = list[index]
  return isRaw(found) ? found : undefined
}

const definition = (data: Raw, typeId: Id): Raw | undefined => {
  const list = Object.hasOwn(data, 'definitions') ? data.definitions : undefined
  return Array.isArray(list) ?
      list.find((candidate): candidate is Raw => isRaw(candidate) && candidate.id === typeId)
    : undefined
}

/**
 * The name of a raw owner: the rule of `nameOf`, with a type check of each read.
 */
const rawName = (data: Raw, owner: Raw): string | undefined => {
  const definitions = Object.hasOwn(data, 'definitions') ? data.definitions : undefined
  if (!Array.isArray(definitions) || !Array.isArray(owner.components)) {
    return undefined
  }
  for (const component of owner.components as unknown[]) {
    if (!isRaw(component) || !isRaw(component.fields)) {
      continue
    }
    const type = definitions.find((candidate): candidate is Raw => isRaw(candidate) && candidate.id === component.type)
    if (!Array.isArray(type?.fields)) {
      continue
    }
    for (const field of type.fields as unknown[]) {
      if (!isRaw(field) || typeof field.id !== 'string' || typeof field.label !== 'string') {
        continue
      }
      const value = Object.hasOwn(component.fields, field.id) ? component.fields[field.id] : undefined
      if (field.type === 'string' && isNameField({ id: field.id, label: field.label, type: 'string' })) {
        if (typeof value === 'string' && value.trim() !== '') {
          return value.trim()
        }
      }
    }
  }
  return undefined
}

const fieldLabel = (type: Raw | undefined, fieldId: Id): string => {
  const fields = type !== undefined && Array.isArray(type.fields) ? (type.fields as unknown[]) : []
  const field = fields.find((candidate): candidate is Raw => isRaw(candidate) && candidate.id === fieldId)
  return named(field?.label, fieldId)
}

/**
 * Names the thing that a path of a problem of the model data points at. The data is raw, so each read checks the type.
 * Gives `undefined` when the path names no ID.
 *
 * ```ts
 * modelProblemThing(data, ['entities', 0, 'components', 1, 'fields', fieldId])
 * // { kind: 'field', entity, component, componentType, field, label: 'Entity e_0000000 · Health · Max' }
 * ```
 */
export const modelProblemThing = (data: unknown, path: Path): ProblemThing | undefined => {
  if (!isRaw(data)) {
    return undefined
  }
  const [key, index, section, componentIndex, member, fieldKey] = path
  if (key === 'definitions') {
    const type = item(data, 'definitions', index)
    const typeId = id(type?.id)
    if (type === undefined || typeId === undefined) {
      return undefined
    }
    const base = named(type.label, typeId)
    if (section !== 'fields') {
      return { kind: 'component-type', componentType: typeId, label: cut(base) }
    }
    const fields = Array.isArray(type.fields) ? (type.fields as unknown[]) : []
    const field: unknown = typeof componentIndex === 'number' ? fields[componentIndex] : undefined
    if (!isRaw(field)) {
      return undefined
    }
    const fieldId = id(field.id)
    if (fieldId === undefined) {
      return { kind: 'component-type', componentType: typeId, label: cut(base) }
    }
    return {
      kind: 'component-type',
      componentType: typeId,
      field: fieldId,
      label: cut(`${base} · ${named(field.label, fieldId)}`),
    }
  }
  if (key !== 'entities' && key !== 'assets') {
    return undefined
  }
  const owner = item(data, key, index)
  const ownerId = id(owner?.id)
  if (owner === undefined || ownerId === undefined) {
    return undefined
  }
  const isAsset = key === 'assets'
  const name = isAsset ? undefined : rawName(data, owner)
  const ownerLabel =
    isAsset ? `Asset ${short(ownerId)}`
    : name === undefined ? `Entity ${short(ownerId)}`
    : `${name} (${short(ownerId)})`
  if (section !== 'components' || path.length < 4) {
    return isAsset ?
        { kind: 'asset', asset: ownerId, label: cut(ownerLabel) }
      : { kind: 'entity', entity: ownerId, label: cut(ownerLabel) }
  }
  const components = Array.isArray(owner.components) ? (owner.components as unknown[]) : []
  const component: unknown = typeof componentIndex === 'number' ? components[componentIndex] : undefined
  const componentId = isRaw(component) ? id(component.id) : undefined
  if (!isRaw(component) || componentId === undefined) {
    return undefined
  }
  const typeId = id(component.type)
  const type = typeId === undefined ? undefined : definition(data, typeId)
  const withType = typeId === undefined ? ownerLabel : `${ownerLabel} · ${named(type?.label, typeId)}`
  const typePart = typeId === undefined ? {} : { componentType: typeId }
  const fieldId = member === 'fields' && typeof fieldKey === 'string' ? id(fieldKey) : undefined
  if (fieldId === undefined) {
    return isAsset ?
        { kind: 'asset', asset: ownerId, component: componentId, ...typePart, label: cut(withType) }
      : { kind: 'component', entity: ownerId, component: componentId, ...typePart, label: cut(withType) }
  }
  const label = cut(`${withType} · ${fieldLabel(type, fieldId)}`)
  return isAsset ?
      { kind: 'asset', asset: ownerId, component: componentId, ...typePart, field: fieldId, label }
    : { kind: 'field', entity: ownerId, component: componentId, ...typePart, field: fieldId, label }
}
