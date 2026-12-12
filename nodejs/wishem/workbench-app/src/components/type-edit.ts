import type {
  ComponentOwner,
  ComponentTypeDefinition,
  FieldDefinition,
  FieldType,
  Id,
  Model,
} from '@thrashplay/wishem-core'

export interface FieldDraft {
  label: string
  type: FieldType
  /**
   * The text of `Accepted media types`.
   */
  accept: string
  /**
   * The ID of the asset type. The empty string is `Any asset`.
   */
  assetType: Id
}

export type DraftResult = { ok: true; field: FieldDefinition } | { ok: false; error: string; on: 'label' | 'accept' }

export interface OwnerCount {
  entities: number
  assets: number
}

const EMPTY_LABEL = 'Type a label.'

/**
 * The error of a field label, or undefined. `self` is the ID of the field that gets the label.
 */
export const fieldLabelError = (label: string, type: ComponentTypeDefinition, self?: Id): string | undefined => {
  const text = label.trim()
  if (text === '') {
    return EMPTY_LABEL
  }
  return type.fields.some((field) => field.id !== self && field.label === text) ?
      `The type ${type.label} has a field with the label ${text}.`
    : undefined
}

/**
 * The error of a type label, or undefined. `self` is the ID of the type that gets the label.
 */
export const typeLabelError = (label: string, model: Model, self?: Id): string | undefined => {
  const text = label.trim()
  if (text === '') {
    return EMPTY_LABEL
  }
  return model.definitions.some((definition) => definition.id !== self && definition.label === text) ?
      `A component type has the label ${text}.`
    : undefined
}

/**
 * The field that a draft makes, or the first error of the draft.
 */
export const fieldFromDraft = (draft: FieldDraft, type: ComponentTypeDefinition, id: Id): DraftResult => {
  const error = fieldLabelError(draft.label, type)
  if (error !== undefined) {
    return { ok: false, error, on: 'label' }
  }
  const field: FieldDefinition = { id, label: draft.label.trim(), type: draft.type }
  if (draft.type === 'bytes') {
    const accept = draft.accept
      .split(',')
      .map((item) => item.trim())
      .filter((item) => item !== '')
    if (accept.length === 0) {
      return { ok: false, error: 'Type one media type or more.', on: 'accept' }
    }
    field.accept = accept
  }
  if ((draft.type === 'asset' || draft.type === 'asset-list') && draft.assetType !== '') {
    field.requires = draft.assetType
  }
  return { ok: true, field }
}

const countOwners = (model: Model, has: (owner: ComponentOwner) => boolean): OwnerCount => ({
  entities: model.entities.filter(has).length,
  assets: model.assets.filter(has).length,
})

/**
 * The entities and assets with a component of the type that holds a value for the field.
 */
export const valueCount = (model: Model, type: Id, field: Id): OwnerCount =>
  countOwners(model, (owner) =>
    owner.components.some((component) => component.type === type && Object.hasOwn(component.fields, field)),
  )

/**
 * The entities and assets with a component of the type.
 */
export const useCount = (model: Model, type: Id): OwnerCount =>
  countOwners(model, (owner) => owner.components.some((component) => component.type === type))

/**
 * The count as text, such as `2 entities` or `1 entity and 1 asset`. A count of zero for both gives `0 entities`.
 */
export const countText = (count: OwnerCount): string => {
  const parts: string[] = []
  if (count.entities > 0) {
    parts.push(`${String(count.entities)} ${count.entities === 1 ? 'entity' : 'entities'}`)
  }
  if (count.assets > 0) {
    parts.push(`${String(count.assets)} ${count.assets === 1 ? 'asset' : 'assets'}`)
  }
  return parts.length === 0 ? '0 entities' : parts.join(' and ')
}
