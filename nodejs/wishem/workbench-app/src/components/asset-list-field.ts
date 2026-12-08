import type { FieldDefinition, Id, Model } from '@thrashplay/wishem-core'
import { assetImageHash, assetText, meetsRequirement } from './assets.js'

export interface AssetOption {
  /**
   * The ID of the asset.
   */
  id: Id
  /**
   * For example `Image, Generation · a_5f0e1d2c`.
   */
  text: string
  /**
   * The hash of the first image of the asset.
   */
  hash?: string
  /**
   * The first state of the thumbnail. For a specimen only.
   */
  initial?: 'loading' | 'not-shown' | 'held'
}

/**
 * The assets of the model that meet `requires` of the field, in the order of the model.
 *
 * The flag `enabled` has no effect.
 */
export const assetListView = (model: Model, field: FieldDefinition): { assets: AssetOption[] } => ({
  assets: model.assets
    .filter((asset) => meetsRequirement(asset, field))
    .map((asset) => {
      const hash = assetImageHash(asset, model.definitions)
      return { id: asset.id, text: assetText(asset, model.definitions), ...(hash === undefined ? {} : { hash }) }
    }),
})
