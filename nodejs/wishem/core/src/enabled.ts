import type { Component, Entity } from './model.js'

/** The enabled components of an enabled entity, in their order. Empty for a disabled entity. */
export const enabledComponents = (entity: Entity): readonly Component[] =>
  entity.enabled ? entity.components.filter((component) => component.enabled) : []
