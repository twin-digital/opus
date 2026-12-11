import { describe, expect, it } from 'vitest'
import type { Component, ComponentTypeDefinition, Entity, FieldValue } from './model.js'
import { POSITION_TYPE_ID, POSITION_X_FIELD_ID, POSITION_Y_FIELD_ID, positionOf } from './position.js'

const definition = (label = 'Position', id: string = POSITION_TYPE_ID): ComponentTypeDefinition => ({
  id,
  label,
  fields: [
    { id: POSITION_X_FIELD_ID, label: 'x', type: 'number' },
    { id: POSITION_Y_FIELD_ID, label: 'y', type: 'number' },
  ],
})

const place = (
  n: number,
  fields: Record<string, FieldValue>,
  enabled = true,
  type: string = POSITION_TYPE_ID,
): Component => ({ id: `c_00000000-0000-4000-8000-00000000000${n}`, type, enabled, fields })

const entityOf = (components: Component[]): Entity => ({
  id: 'e_c0d5e6f1-7a82-4b93-a104-5d6e7f8091a2',
  enabled: true,
  components,
})

const at = (x: number, y: number): Record<string, FieldValue> => ({
  [POSITION_X_FIELD_ID]: x,
  [POSITION_Y_FIELD_ID]: y,
})

describe('positionOf', () => {
  it('gives x and y of an enabled Position component', () => {
    expect(positionOf(entityOf([place(1, at(200, 120))]), [definition()])).toEqual({ x: 200, y: 120 })
  })

  it('gives undefined when the model has no definition of the type', () => {
    expect(positionOf(entityOf([place(1, at(200, 120))]), [])).toBeUndefined()
  })

  it('gives undefined when the entity has no component of the type', () => {
    const other = place(1, at(1, 2), true, 'ct_7d1e2f30-4a5b-4c6d-8e7f-90a1b2c3d4e5')
    expect(positionOf(entityOf([other]), [definition()])).toBeUndefined()
  })

  it('gives undefined for a disabled component', () => {
    expect(positionOf(entityOf([place(1, at(200, 120), false)]), [definition()])).toBeUndefined()
  })

  it('gives undefined for a disabled entity', () => {
    expect(positionOf({ ...entityOf([place(1, at(200, 120))]), enabled: false }, [definition()])).toBeUndefined()
  })

  it('uses the first enabled component of the type', () => {
    const components = [place(1, at(1, 1), false), place(2, at(30, 40)), place(3, at(50, 60))]
    expect(positionOf(entityOf(components), [definition()])).toEqual({ x: 30, y: 40 })
  })

  it('counts a missing y as 0', () => {
    expect(positionOf(entityOf([place(1, { [POSITION_X_FIELD_ID]: 7 })]), [definition()])).toEqual({ x: 7, y: 0 })
  })

  it('counts NaN and Infinity as 0', () => {
    const fields = { [POSITION_X_FIELD_ID]: Number.NaN, [POSITION_Y_FIELD_ID]: Number.POSITIVE_INFINITY }
    expect(positionOf(entityOf([place(1, fields)]), [definition()])).toEqual({ x: 0, y: 0 })
  })

  it('counts a value that is not a number as 0', () => {
    expect(
      positionOf(entityOf([place(1, { [POSITION_X_FIELD_ID]: 'a', [POSITION_Y_FIELD_ID]: 5 })]), [definition()]),
    ).toEqual({
      x: 0,
      y: 5,
    })
  })

  it('accepts a type with the label Place and the fixed ID', () => {
    expect(positionOf(entityOf([place(1, at(3, 4))]), [definition('Place')])).toEqual({ x: 3, y: 4 })
  })

  it('does not accept a type with the label Position and another ID', () => {
    const other = 'ct_7d1e2f30-4a5b-4c6d-8e7f-90a1b2c3d4e5'
    expect(positionOf(entityOf([place(1, at(3, 4), true, other)]), [definition('Position', other)])).toBeUndefined()
  })
})
