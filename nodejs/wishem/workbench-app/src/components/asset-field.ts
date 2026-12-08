import type { Asset, AssetFilesPart, FieldDefinition, FieldValue, Model } from '@thrashplay/wishem-core'
import { assetText, meetsRequirement, pathsOf } from './assets.js'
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
  files?: AssetFilesPart,
): { groups: ComponentOptionGroup[]; reference?: ReferenceState } => {
  const textOf = (asset: Asset) => assetText(asset, model.definitions, pathsOf(files, asset.id))
  const options = model.assets
    .filter((asset) => meetsRequirement(asset, field))
    .map((asset) => ({ id: asset.id, text: textOf(asset) }))
  const groups: ComponentOptionGroup[] = options.length === 0 ? [] : [{ options }]
  if (typeof value !== 'string') {
    return { groups }
  }
  const stored = model.assets.find((asset) => asset.id === value)
  return { groups, reference: { text: stored ? textOf(stored) : shortId(value) } }
}
