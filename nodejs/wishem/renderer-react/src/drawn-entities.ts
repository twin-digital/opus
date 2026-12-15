import { enabledComponents, type Id, type Model } from '@thrashplay/wishem-core'
import type { ViewTable } from './collect-views.js'
import { findHolds } from './hold.js'

/**
 * The top-level entities that `Renderer` draws with no `entities`, in the order of the entities.
 */
export const drawnEntities = (views: ViewTable, model: Model): readonly Id[] => {
  const { held } = findHolds(views, model)
  const definitions = new Set(model.definitions.map(({ id }) => id))
  return model.entities
    .filter(
      (entity) =>
        !held.has(entity.id) && enabledComponents(entity).some(({ type }) => views.has(type) && definitions.has(type)),
    )
    .map(({ id }) => id)
}
