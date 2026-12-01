import type { Asset, FieldDefinition, FieldValue, Model } from '@thrashplay/wishem-core'
import { shortId } from './entity-name.js'
import type { ComponentOptionGroup, ReferenceState } from './FieldRow.js'

/**
 * For example `Image, Sound · a_5f0e1d2c`.
 */
const optionText = (model: Model, asset: Asset): string => {
  const labels = asset.components.flatMap((component) => {
    const definition = model.definitions.find(({ id }) => id === component.type)
    return definition ? [definition.label] : []
  })
  return `${labels.length === 0 ? 'Asset' : labels.join(', ')} · ${shortId(asset.id)}`
}

const meetsRequirement = (asset: Asset, field: FieldDefinition): boolean =>
  typeof field.requires !== 'string' || asset.components.some((component) => component.type === field.requires)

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
    .map((asset) => ({ id: asset.id, text: optionText(model, asset) }))
  const groups: ComponentOptionGroup[] = options.length === 0 ? [] : [{ options }]
  if (typeof value !== 'string') {
    return { groups }
  }
  const stored = model.assets.find((asset) => asset.id === value)
  return { groups, reference: { text: stored ? optionText(model, stored) : shortId(value) } }
}
