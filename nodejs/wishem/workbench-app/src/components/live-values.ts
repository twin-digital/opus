import type { FieldDefinition, FieldValue, Id } from '@thrashplay/wishem-core'
import type { AssetOption } from './asset-list-field.js'
import { shortId } from './entity-name.js'
import type { ComponentOptionGroup, ReferenceOption } from './FieldRow.js'

export interface LiveRow {
  value: FieldValue | undefined
  /**
   * The saved value, only when it is different from the live value.
   */
  saved?: { value: FieldValue | undefined }
}

export interface SavedTextContext {
  options?: readonly ReferenceOption[]
  groups?: readonly ComponentOptionGroup[]
  assets?: readonly AssetOption[]
}

const equal = (a: unknown, b: unknown): boolean => {
  if (Object.is(a, b)) {
    return true
  }
  if (typeof a !== 'object' || typeof b !== 'object' || a === null || b === null) {
    return false
  }
  if (Array.isArray(a) || Array.isArray(b)) {
    return (
      Array.isArray(a) && Array.isArray(b) && a.length === b.length && a.every((item, index) => equal(item, b[index]))
    )
  }
  const left = Object.entries(a)
  const right = b as Record<string, unknown>
  return left.length === Object.keys(b).length && left.every(([key, item]) => key in right && equal(item, right[key]))
}

/**
 * The value that a row shows, and the saved value when it is different. With no live component, the row shows the saved value.
 */
export const liveRow = (
  saved: Readonly<Record<Id, FieldValue>>,
  live: Readonly<Record<Id, FieldValue>> | undefined,
  field: Id,
): LiveRow => {
  const savedValue: FieldValue | undefined = saved[field]
  if (live === undefined) {
    return { value: savedValue }
  }
  const value: FieldValue | undefined = live[field]
  return equal(value, savedValue) ? { value } : { value, saved: { value: savedValue } }
}

/**
 * The text after `Saved value: `.
 */
export const savedText = (
  field: FieldDefinition,
  value: FieldValue | undefined,
  { options = [], groups = [], assets = [] }: SavedTextContext,
): string => {
  if (value === undefined) {
    return 'no value'
  }
  if (typeof value === 'object') {
    return `${value.length} ${value.length === 1 ? 'item' : 'items'}`
  }
  if (typeof value === 'boolean') {
    return value ? 'on' : 'off'
  }
  if (field.type === 'reference' || field.type === 'component' || field.type === 'asset') {
    const id = String(value)
    const found =
      options.find((option) => option.id === id) ??
      groups.flatMap((group) => group.options).find((option) => option.id === id) ??
      assets.find((option) => option.id === id)
    return found?.text ?? shortId(id)
  }
  return String(value)
}
