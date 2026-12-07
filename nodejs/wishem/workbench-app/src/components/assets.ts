import {
  isBytesHash,
  type Asset,
  type ComponentTypeDefinition,
  type FieldDefinition,
  type Id,
  type ImageItem,
  type Model,
} from '@thrashplay/wishem-core'
import { shortId } from './entity-name.js'

export interface AssetItem {
  id: Id
  label: string
  shortId: string
  enabled: boolean
  uses: number
  /**
   * The hash of the first image of the asset.
   */
  hash?: string
}

/**
 * The labels of the components of the asset in their order, or `Asset`.
 */
export const assetLabel = (asset: Asset, definitions: readonly ComponentTypeDefinition[]): string => {
  const labels = asset.components.flatMap((component) => {
    const definition = definitions.find(({ id }) => id === component.type)
    return definition ? [definition.label] : []
  })
  return labels.length === 0 ? 'Asset' : labels.join(', ')
}

/**
 * The label of the asset and its short ID, for example `Image, Sound · a_5f0e1d2c`.
 */
export const assetText = (asset: Asset, definitions: readonly ComponentTypeDefinition[]): string =>
  `${assetLabel(asset, definitions)} · ${shortId(asset.id)}`

/**
 * True when the field has no `requires`, or the asset has a component of the required type.
 */
export const meetsRequirement = (asset: Asset, field: FieldDefinition): boolean =>
  typeof field.requires !== 'string' || asset.components.some((component) => component.type === field.requires)

/**
 * The number of `asset` values, `asset-list` items, and `image-list` candidates that name each ID, in the components of the entities and of the assets.
 *
 * A disabled component counts. A value under a field that the definition does not have does not count.
 */
export const assetUses = (model: Model): Map<Id, number> => {
  const uses = new Map<Id, number>()
  for (const owner of [...model.entities, ...model.assets]) {
    for (const component of owner.components) {
      const definition = model.definitions.find(({ id }) => id === component.type)
      for (const field of definition?.fields ?? []) {
        const value = component.fields[field.id]
        const named =
          field.type === 'asset' && typeof value === 'string' ? [value]
          : field.type === 'asset-list' && Array.isArray(value) ? (value as readonly Id[])
          : field.type === 'image-list' && Array.isArray(value) ?
            (value as readonly ImageItem[]).flatMap(({ candidate }) => (candidate === undefined ? [] : [candidate]))
          : []
        for (const id of named) {
          uses.set(id, (uses.get(id) ?? 0) + 1)
        }
      }
    }
  }
  return uses
}

const acceptsImage = (item: string): boolean => item === '*/*' || item.startsWith('image/')

/**
 * The first hash, in the order of the components and of their fields, of a `bytes` field that accepts an image.
 */
export const assetImageHash = (asset: Asset, definitions: readonly ComponentTypeDefinition[]): string | undefined => {
  for (const component of asset.components) {
    const definition = definitions.find(({ id }) => id === component.type)
    for (const field of definition?.fields ?? []) {
      const value = component.fields[field.id]
      if (field.type === 'bytes' && (field.accept ?? []).some(acceptsImage) && isBytesHash(value)) {
        return value
      }
    }
  }
  return undefined
}

/**
 * One item for each asset of the model, in the order of the model.
 */
export const assetItems = (model: Model): AssetItem[] => {
  const uses = assetUses(model)
  return model.assets.map((asset) => {
    const hash = assetImageHash(asset, model.definitions)
    return {
      id: asset.id,
      label: assetLabel(asset, model.definitions),
      shortId: shortId(asset.id),
      enabled: asset.enabled,
      uses: uses.get(asset.id) ?? 0,
      ...(hash === undefined ? {} : { hash }),
    }
  })
}
