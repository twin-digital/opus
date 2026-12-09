import type { ComponentOwner, Id, Model } from '@thrashplay/wishem-core'

export interface OwnerCount {
  entities: number
  assets: number
}

const countOwners = (owners: readonly ComponentOwner[], uses: (owner: ComponentOwner) => boolean): number =>
  owners.filter(uses).length

const count = (model: Model, uses: (owner: ComponentOwner) => boolean): OwnerCount => ({
  entities: countOwners(model.entities, uses),
  assets: countOwners(model.assets, uses),
})

/**
 * The entities and the assets of the model with a component of the type.
 */
export const typeUse = (model: Model, type: Id): OwnerCount =>
  count(model, (owner) => owner.components.some((component) => component.type === type))

/**
 * The entities and the assets of the model with a component of the type that has a value for the field.
 */
export const fieldUse = (model: Model, type: Id, field: Id): OwnerCount =>
  count(model, (owner) => owner.components.some((component) => component.type === type && field in component.fields))

/**
 * The count with its verb, for example `1 entity has` or `2 entities and 1 asset have`.
 */
export const countText = ({ entities, assets }: OwnerCount): string => {
  const parts = [
    ...(entities > 0 ? [`${entities} ${entities === 1 ? 'entity' : 'entities'}`] : []),
    ...(assets > 0 ? [`${assets} ${assets === 1 ? 'asset' : 'assets'}`] : []),
  ]
  if (parts.length === 0) {
    return '0 entities have'
  }
  return `${parts.join(' and ')} ${parts.length === 1 && (entities === 1 || assets === 1) ? 'has' : 'have'}`
}
