import type { FieldDefinition, FieldValue, Model } from '@thrashplay/wishem-core'
import { assetText, meetsRequirement } from './assets.js'
import { shortId } from './entity-name.js'
import type { ComponentOptionGroup, ReferenceState } from './FieldRow.js'

/**
 * The options and the state of the value of an `asset` field.
 *
 * An option is an asset of the model that meets `requires`. The flag `enabled` has no effect.
 */
export const assetFieldView = (
  model: Model,
  field: FieldDefinition,
  value: FieldValue | undefined,
): { groups: ComponentOptionGroup[]; reference?: ReferenceState } => {
  const options = model.assets
    .filter((asset) => meetsRequirement(asset, field))
    .map((asset) => ({ id: asset.id, text: assetText(asset, model.definitions) }))
  const groups: ComponentOptionGroup[] = options.length === 0 ? [] : [{ options }]
  if (typeof value !== 'string') {
    return { groups }
  }
  const stored = model.assets.find((asset) => asset.id === value)
  return { groups, reference: { text: stored ? assetText(stored, model.definitions) : shortId(value) } }
}
