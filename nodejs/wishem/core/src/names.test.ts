import { describe, expect, it } from 'vitest'
import type { ComponentOwner, ComponentTypeDefinition } from './model.js'
import { entityNames, isNameField, nameFieldOf, nameFields, nameOf, typeLabels } from './names.js'

const ROOM: ComponentTypeDefinition = {
  id: 'ct_room',
  label: 'Room',
  fields: [{ id: 'fld_name', label: 'Name', type: 'string' }],
}
const part = (id: string, type: string, fields: Record<string, string | number> = {}, enabled = true) => ({
  id,
  type,
  enabled,
  fields,
})
const owner = (...components: ComponentOwner['components']): ComponentOwner => ({
  id: 'e_1',
  enabled: true,
  components,
})
const typed = (id: string, ...fields: ComponentTypeDefinition['fields']): ComponentTypeDefinition => ({
  id,
  label: id,
  fields,
})

describe('isNameField', () => {
  it('is true for a string field whose label is Name, with the case and the end spaces ignored', () => {
    expect(isNameField({ id: 'f', label: '  nAmE ', type: 'string' })).toBe(true)
  })

  it('is false for a number field with the label Name and for a string field with another label', () => {
    expect(isNameField({ id: 'f', label: 'Name', type: 'number' })).toBe(false)
    expect(isNameField({ id: 'f', label: 'Names', type: 'string' })).toBe(false)
  })
})

describe('nameOf', () => {
  it('gives the value of the string field Name with no spaces at its ends', () => {
    expect(nameOf(owner(part('c_1', 'ct_room', { fld_name: '  First room ' })), [ROOM])).toBe('First room')
  })

  it('ignores the case and the spaces of the label', () => {
    const type = typed('ct_a', { id: 'fld_a', label: '  nAmE ', type: 'string' })
    expect(nameOf(owner(part('c_1', 'ct_a', { fld_a: 'Hall' })), [type])).toBe('Hall')
  })

  it('takes the string field, not a number field with the label Name', () => {
    const type = typed(
      'ct_a',
      { id: 'fld_n', label: 'Name', type: 'number' },
      { id: 'fld_s', label: 'name', type: 'string' },
    )
    expect(nameOf(owner(part('c_1', 'ct_a', { fld_n: 'seven', fld_s: 'Hall' })), [type])).toBe('Hall')
  })

  it('gives nothing for a string field with a different label', () => {
    const type = typed('ct_a', { id: 'fld_a', label: 'Names', type: 'string' })
    expect(nameOf(owner(part('c_1', 'ct_a', { fld_a: 'Hall' })), [type])).toBeUndefined()
  })

  it('gives nothing for no value, a value of only spaces, and a value that is not a string', () => {
    expect(nameOf(owner(part('c_1', 'ct_room')), [ROOM])).toBeUndefined()
    expect(nameOf(owner(part('c_1', 'ct_room', { fld_name: '   ' })), [ROOM])).toBeUndefined()
    expect(nameOf(owner(part('c_1', 'ct_room', { fld_name: 3 })), [ROOM])).toBeUndefined()
  })

  it('goes on to the next component after an empty value', () => {
    const entity = owner(part('c_1', 'ct_room', { fld_name: ' ' }), part('c_2', 'ct_room', { fld_name: 'Second room' }))
    expect(nameOf(entity, [ROOM])).toBe('Second room')
  })

  it('takes the first match in the order of the components', () => {
    const other = typed('ct_b', { id: 'fld_b', label: 'Name', type: 'string' })
    const entity = owner(part('c_1', 'ct_b', { fld_b: 'B' }), part('c_2', 'ct_room', { fld_name: 'A' }))
    expect(nameOf(entity, [ROOM, other])).toBe('B')
  })

  it('takes the first match in the order of the fields of the type', () => {
    const type = typed(
      'ct_a',
      { id: 'fld_x', label: 'Name', type: 'string' },
      { id: 'fld_y', label: 'Name', type: 'string' },
    )
    expect(nameOf(owner(part('c_1', 'ct_a', { fld_y: 'Y', fld_x: 'X' })), [type])).toBe('X')
  })

  it('counts a disabled component', () => {
    expect(nameOf(owner(part('c_1', 'ct_room', { fld_name: 'Hall' }, false)), [ROOM])).toBe('Hall')
  })

  it('skips a component whose type has no definition', () => {
    const entity = owner(part('c_1', 'ct_unknown', { fld_name: 'Lost' }), part('c_2', 'ct_room', { fld_name: 'Hall' }))
    expect(nameOf(entity, [ROOM])).toBe('Hall')
  })
})

describe('nameFields', () => {
  it('gives each Name field in the order of the components and then of the fields, with or without a value', () => {
    const type = typed(
      'ct_a',
      { id: 'fld_x', label: 'Name', type: 'string' },
      { id: 'fld_n', label: 'Name', type: 'number' },
      { id: 'fld_y', label: 'name', type: 'string' },
    )
    const entity = owner(part('c_1', 'ct_a', { fld_y: 'Y' }), part('c_2', 'ct_room', { fld_name: 'Hall' }))
    expect(nameFields(entity, [ROOM, type])).toEqual([
      { component: 0, field: 'fld_x', value: undefined },
      { component: 0, field: 'fld_y', value: 'Y' },
      { component: 1, field: 'fld_name', value: 'Hall' },
    ])
  })

  it('gives the field of a disabled component', () => {
    expect(nameFields(owner(part('c_1', 'ct_room', { fld_name: 'Hall' }, false)), [ROOM])).toEqual([
      { component: 0, field: 'fld_name', value: 'Hall' },
    ])
  })

  it('gives no field of a component whose type has no definition', () => {
    expect(nameFields(owner(part('c_1', 'ct_unknown', { fld_name: 'Lost' })), [ROOM])).toEqual([])
  })

  it('gives the value as it is, with spaces', () => {
    expect(nameFields(owner(part('c_1', 'ct_room', { fld_name: '   ' })), [ROOM])).toEqual([
      { component: 0, field: 'fld_name', value: '   ' },
    ])
  })
})

describe('nameFieldOf', () => {
  it('gives the place that nameOf reads', () => {
    const entity = owner(part('c_1', 'ct_room', { fld_name: ' ' }), part('c_2', 'ct_room', { fld_name: ' Second ' }))
    expect(nameFieldOf(entity, [ROOM])).toEqual({ component: 1, field: 'fld_name', value: ' Second ' })
  })

  it('gives nothing when the only Name field has no value', () => {
    expect(nameFieldOf(owner(part('c_1', 'ct_room')), [ROOM])).toBeUndefined()
    expect(nameFieldOf(owner(part('c_1', 'ct_room', { fld_name: '  ' })), [ROOM])).toBeUndefined()
  })
})

const COIN: ComponentTypeDefinition = { id: 'ct_coin', label: 'Coin', fields: [] }
const GEM: ComponentTypeDefinition = { id: 'ct_gem', label: 'Gem', fields: [] }
const ent = (id: string, ...components: ComponentOwner['components']): ComponentOwner => ({
  id,
  enabled: true,
  components,
})
const texts = (definitions: ComponentTypeDefinition[], ...entities: ComponentOwner[]): string[] => [
  ...entityNames({ definitions, entities }).values(),
]

describe('typeLabels', () => {
  it('joins the labels of the types in the order of the components', () => {
    const entity = owner(part('c_1', 'ct_gem'), part('c_2', 'ct_coin'))
    expect(typeLabels(entity, [COIN, GEM])).toBe('Gem, Coin')
  })

  it('gives one label for each component, also for two components of one type', () => {
    const entity = owner(part('c_1', 'ct_coin'), part('c_2', 'ct_gem'), part('c_3', 'ct_coin'))
    expect(typeLabels(entity, [COIN, GEM])).toBe('Coin, Gem, Coin')
  })

  it('skips a component whose type has no definition', () => {
    expect(typeLabels(owner(part('c_1', 'ct_x'), part('c_2', 'ct_coin')), [COIN])).toBe('Coin')
  })

  it('gives undefined for no label', () => {
    expect(typeLabels(owner(), [COIN])).toBeUndefined()
    expect(typeLabels(owner(part('c_1', 'ct_x')), [COIN])).toBeUndefined()
  })

  it('does not depend on the flags', () => {
    expect(typeLabels(owner(part('c_1', 'ct_coin', {}, false)), [COIN])).toBe('Coin')
  })
})

describe('entityNames', () => {
  it('numbers two coins', () => {
    const map = entityNames({
      definitions: [COIN],
      entities: [ent('e_a', part('c_1', 'ct_coin')), ent('e_b', part('c_2', 'ct_coin'))],
    })
    expect([...map]).toEqual([
      ['e_a', 'Coin'],
      ['e_b', 'Coin 2'],
    ])
  })

  it('does not count a named entity', () => {
    const named = ent('e_b', part('c_2', 'ct_coin'), part('c_n', 'ct_room', { fld_name: 'Gold coin' }))
    expect(texts([COIN, ROOM], ent('e_a', part('c_1', 'ct_coin')), named, ent('e_c', part('c_3', 'ct_coin')))).toEqual([
      'Coin',
      'Gold coin',
      'Coin 2',
    ])
  })

  it('numbers the entities with no component', () => {
    expect(texts([COIN], ent('e_a'), ent('e_b'))).toEqual(['No components', 'No components 2'])
  })

  it('allows a name that is the same as a default text', () => {
    const first = ent('e_a', part('c_1', 'ct_coin'), part('c_n', 'ct_room', { fld_name: 'Coin 2' }))
    expect(texts([COIN, ROOM], first, ent('e_b', part('c_2', 'ct_coin')))).toEqual(['Coin 2', 'Coin'])
  })

  it('counts a disabled component in the base text', () => {
    expect(texts([COIN, GEM], ent('e_a', part('c_1', 'ct_coin', {}, false), part('c_2', 'ct_gem')))).toEqual([
      'Coin, Gem',
    ])
  })

  it('ignores a component whose type has no definition', () => {
    expect(texts([COIN], ent('e_a', part('c_1', 'ct_x')), ent('e_b', part('c_2', 'ct_coin')))).toEqual([
      'No components',
      'Coin',
    ])
  })

  it('keeps the model order in the map', () => {
    const map = entityNames({ definitions: [COIN], entities: [ent('e_z'), ent('e_a')] })
    expect([...map.keys()]).toEqual(['e_z', 'e_a'])
  })
})
