import type { Component, ComponentOwner } from './model.js'

/** The enabled components of an enabled entity or asset, in their order. Empty for a disabled owner. */
export const enabledComponents = (owner: ComponentOwner): readonly Component[] =>
  owner.enabled ? owner.components.filter((component) => component.enabled) : []
