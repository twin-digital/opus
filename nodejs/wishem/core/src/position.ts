import { enabledComponents } from './enabled.js'
import type { ComponentTypeDefinition, Entity } from './model.js'

/**
 * The ID of the component type that places an entity.
 */
export const POSITION_TYPE_ID = 'ct_5994c154-8574-4b2e-a8ce-732c5d4c3159'

/**
 * The ID of the field `x` of the type `Position`.
 */
export const POSITION_X_FIELD_ID = 'fld_eb7270db-cc2c-4c2e-b20d-8343eaf13d88'

/**
 * The ID of the field `y` of the type `Position`.
 */
export const POSITION_Y_FIELD_ID = 'fld_1ed7b2ab-88ad-4ac3-a18c-296b7f42b0e5'

export interface EntityPosition {
  readonly x: number
  readonly y: number
}

const coordinate = (value: unknown): number => (typeof value === 'number' && Number.isFinite(value) ? value : 0)

/**
 * The position of the entity, or `undefined` when it has none.
 * The model must have the definition with `POSITION_TYPE_ID`, and the entity an enabled component of that type.
 * The first enabled component of the type counts. A value that is not a finite number counts as 0.
 */
export const positionOf = (
  entity: Entity,
  definitions: readonly ComponentTypeDefinition[],
): EntityPosition | undefined => {
  if (!definitions.some(({ id }) => id === POSITION_TYPE_ID)) {
    return undefined
  }
  const component = enabledComponents(entity).find(({ type }) => type === POSITION_TYPE_ID)
  return component === undefined ? undefined : (
      { x: coordinate(component.fields[POSITION_X_FIELD_ID]), y: coordinate(component.fields[POSITION_Y_FIELD_ID]) }
    )
}
