import { describe, expect, it } from 'vitest'
import type { ComponentTypeDefinition, Entity } from '@thrashplay/wishem-core'
import { COLOR_FIELD, COLOR_TYPE, COUNT_FIELD, COUNTER_TYPE, SAMPLE_ENTITY } from '@thrashplay/wishem-sample-product'
import { entityName, fileStem, nameOf, shortId } from './entity-name.js'
import { comp } from '../test/components.js'

const definitions: ComponentTypeDefinition[] = [
  { id: COLOR_TYPE, label: 'Color', fields: [{ id: COLOR_FIELD, label: 'color', type: 'string' }] },
  { id: COUNTER_TYPE, label: 'Counter', fields: [{ id: COUNT_FIELD, label: 'count', type: 'number' }] },
]

const sample: Entity = {
  id: SAMPLE_ENTITY,
  enabled: true,
  components: [
    comp(SAMPLE_ENTITY, COLOR_TYPE, { [COLOR_FIELD]: '#1d4ed8' }),
    comp(SAMPLE_ENTITY, COUNTER_TYPE, { [COUNT_FIELD]: 0 }),
  ],
}

describe('entityName', () => {
  it('joins the labels of the component types with a comma and a space', () => {
    expect(entityName(sample, definitions)).toBe('Color, Counter')
  })

  it('uses the order of the components, not the order of the definitions', () => {
    const entity: Entity = {
      id: 'e_1',
      enabled: true,
      components: [comp('e_1', COUNTER_TYPE, { [COUNT_FIELD]: 1 }), comp('e_1', COLOR_TYPE, { [COLOR_FIELD]: 'x' })],
    }
    expect(entityName(entity, definitions)).toBe('Counter, Color')
    expect(entityName(entity, [...definitions].reverse())).toBe('Counter, Color')
  })

  it('has one label for each component, also for two components of one type', () => {
    const entity: Entity = {
      id: 'e_1',
      enabled: true,
      components: [
        comp('e_1', COUNTER_TYPE, { [COUNT_FIELD]: 1 }),
        comp('e_1', COLOR_TYPE, { [COLOR_FIELD]: 'x' }),
        { ...comp('e_1', COLOR_TYPE), id: 'c_second', fields: { [COLOR_FIELD]: 'y' } },
      ],
    }
    expect(entityName(entity, definitions)).toBe('Counter, Color, Color')
  })

  it('does not depend on the flags', () => {
    const entity: Entity = {
      id: 'e_1',
      enabled: false,
      components: [{ ...comp('e_1', COUNTER_TYPE), enabled: false }, comp('e_1', COLOR_TYPE)],
    }
    expect(entityName(entity, definitions)).toBe('Counter, Color')
  })

  it('names only the components that the entity has', () => {
    const entity: Entity = { id: 'e_1', enabled: true, components: [comp('e_1', COUNTER_TYPE)] }
    expect(entityName(entity, definitions)).toBe('Counter')
  })

  it('is No components for an entity with no component', () => {
    expect(entityName({ id: 'e_1', enabled: true, components: [] }, definitions)).toBe('No components')
  })

  it('is No components when no definition matches', () => {
    expect(entityName(sample, [])).toBe('No components')
  })
})

describe('shortId', () => {
  it('is the first 10 characters of the ID', () => {
    expect(shortId(SAMPLE_ENTITY)).toBe('e_99969ed3')
  })

  it('keeps a short ID as it is', () => {
    expect(shortId('e_1')).toBe('e_1')
  })
})

const ROOM: ComponentTypeDefinition = {
  id: 'ct_room',
  label: 'Room',
  fields: [{ id: 'fld_name', label: 'Name', type: 'string' }],
}
const DOOR: ComponentTypeDefinition = { id: 'ct_door', label: 'Door', fields: [] }
const part = (id: string, type: string, fields: Record<string, string | number> = {}, enabled = true) => ({
  id,
  type,
  enabled,
  fields,
})
const owner = (...components: Entity['components']): Entity => ({ id: 'e_1', enabled: true, components })
const typed = (id: string, ...fields: ComponentTypeDefinition['fields']): ComponentTypeDefinition => ({
  id,
  label: id,
  fields,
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

describe('entityName with a name', () => {
  it('gives the names of two rooms', () => {
    expect(entityName(owner(part('c_1', 'ct_room', { fld_name: 'First room' })), [ROOM])).toBe('First room')
    expect(entityName(owner(part('c_2', 'ct_room', { fld_name: 'Second room' })), [ROOM])).toBe('Second room')
  })

  it('gives the label of the type for a name of only spaces', () => {
    expect(entityName(owner(part('c_1', 'ct_room', { fld_name: '   ' })), [ROOM])).toBe('Room')
  })

  it('gives the name in place of all labels', () => {
    const entity = owner(part('c_1', 'ct_door'), part('c_2', 'ct_room', { fld_name: 'Hall' }))
    expect(entityName(entity, [ROOM, DOOR])).toBe('Hall')
  })

  it('gives Door for an entity with no name field', () => {
    expect(entityName(owner(part('c_1', 'ct_door')), [DOOR])).toBe('Door')
  })
})

describe('fileStem', () => {
  it.each([
    ['assets/iron-ring.png', 'iron-ring'],
    ['assets/my.ring.png', 'my.ring'],
    ['assets/ring', 'ring'],
    ['assets/.ring', '.ring'],
  ])('gives the stem of %s', (path, stem) => {
    expect(fileStem(path)).toBe(stem)
  })

  it('gives nothing for an empty stem', () => {
    expect(fileStem('assets/')).toBeUndefined()
    expect(fileStem('')).toBeUndefined()
  })
})
