import type { Asset, Component, ComponentOwner, Id } from './model.js'

/**
 * The enabled components of an enabled entity or asset, in their order. Empty for a disabled owner.
 */
export const enabledComponents = (owner: ComponentOwner): readonly Component[] =>
  owner.enabled ? owner.components.filter((component) => component.enabled) : []

/**
 * The first enabled component of the type of an enabled asset, or `undefined`.
 */
export const assetComponent = (
  model: { readonly assets: readonly Asset[] },
  asset: Id,
  componentType: Id,
): Component | undefined => {
  const owner = model.assets.find((candidate) => candidate.id === asset)
  return owner === undefined ? undefined : (
      enabledComponents(owner).find((component) => component.type === componentType)
    )
}
