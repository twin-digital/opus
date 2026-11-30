import { describe, expect, it } from 'vitest'
import type { ComponentTypeDefinition } from './model.js'
import { fieldName, isPropName, mappedProps, newPropMap, propNames } from './prop-names.js'

const RESERVED = ['wishem', 'key']

const definition = (...labels: string[]): ComponentTypeDefinition => ({
  id: 'ct_00000000-0000-4000-8000-000000000001',
  label: 'Thing',
  fields: labels.map((label, index) => ({ id: `fld_${String(index)}`, label, type: 'string' })),
})

describe('fieldName', () => {
  it('keeps a label of one word', () => {
    expect(fieldName('title')).toBe('title')
  })

  it('joins the words of a label in camel case', () => {
    expect(fieldName('Max health')).toBe('maxHealth')
  })

  it('keeps a label that has the form of a name', () => {
    expect(fieldName('maxHealth')).toBe('maxHealth')
  })

  it('divides the label at each run of characters that are not letters or digits', () => {
    expect(fieldName('  max -- health_points!')).toBe('maxHealthPoints')
  })

  it('changes only the first character of each word', () => {
    expect(fieldName('Max HEALTH')).toBe('maxHEALTH')
  })

  it('keeps each of the digits 0 to 9 in a name', () => {
    expect(fieldName('a 0 1 2 3 4 5 6 7 8 9')).toBe('a0123456789')
  })

  it('gives an empty name for a label with no letter or digit', () => {
    expect(fieldName('--- !!')).toBe('')
  })
})

describe('propNames', () => {
  it('gives one prop for each field, in the order of the definition', () => {
    const result = propNames(definition('Zeta', 'alpha', 'Mid value'))
    expect(result.props.map((prop) => prop.name)).toEqual(['zeta', 'alpha', 'midValue'])
    expect(result.props.map((prop) => prop.field.id)).toEqual(['fld_0', 'fld_1', 'fld_2'])
    expect(result.problems).toEqual([])
  })

  it('gives no prop for an empty name, and reports it', () => {
    const result = propNames(definition('title', '???'))
    expect(result.problems).toEqual([{ kind: 'empty-name', field: 'fld_1' }])
    expect(result.props.map((prop) => prop.name)).toEqual(['title'])
  })

  it('reports a name that starts with a digit', () => {
    const result = propNames(definition('2nd line'))
    expect(result.problems).toEqual([{ kind: 'name-starts-with-digit', field: 'fld_0', name: '2ndLine' }])
  })

  it('reports a reserved name, and gives no prop for the field', () => {
    const result = propNames(definition('title', 'Wishem', 'Key'), RESERVED)
    expect(result.problems).toEqual([
      { kind: 'reserved-name', field: 'fld_1', name: 'wishem' },
      { kind: 'reserved-name', field: 'fld_2', name: 'key' },
    ])
    expect(result.props.map((prop) => prop.name)).toEqual(['title'])
  })

  it('reports a name that starts with the digit 9', () => {
    const result = propNames(definition('9th line'))
    expect(result.problems).toEqual([{ kind: 'name-starts-with-digit', field: 'fld_0', name: '9thLine' }])
  })

  it('gives a prop for a field with a name that starts with a digit', () => {
    const result = propNames(definition('title', '2nd line'))
    expect(result.props.map((prop) => prop.name)).toEqual(['title', '2ndLine'])
  })

  it('reserves only the names wishem and key, with this case', () => {
    const result = propNames(definition('ref', 'wISHEM', 'Keys'), RESERVED)
    expect(result.problems).toEqual([])
    expect(result.props.map((prop) => prop.name)).toEqual(['ref', 'wISHEM', 'keys'])
  })

  it('reports a name that starts with the digit 0', () => {
    const result = propNames(definition('0th line'))
    expect(result.problems).toEqual([{ kind: 'name-starts-with-digit', field: 'fld_0', name: '0thLine' }])
  })

  it('does not report a digit after the first character of a name', () => {
    const result = propNames(definition('Line 2', 'title1'))
    expect(result.problems).toEqual([])
    expect(result.props.map((prop) => prop.name)).toEqual(['line2', 'title1'])
  })

  it('reports each empty name, and no name that two fields share', () => {
    const result = propNames(definition('???', '---'))
    expect(result.problems).toEqual([
      { kind: 'empty-name', field: 'fld_0' },
      { kind: 'empty-name', field: 'fld_1' },
    ])
    expect(result.props).toEqual([])
  })

  it('reports two labels with one name, and keeps the first field only', () => {
    const result = propNames(definition('Max health', 'other', 'max-health'))
    expect(result.problems).toEqual([{ kind: 'same-name', name: 'maxHealth', fields: ['fld_0', 'fld_2'] }])
    expect(result.props.map((prop) => prop.field.id)).toEqual(['fld_0', 'fld_1'])
  })
})

describe('newPropMap', () => {
  it('gives the names of the labels, in the order of the fields', () => {
    const result = newPropMap(definition('Zeta', 'alpha', 'Mid value'))

    expect(result.props).toEqual({ zeta: 'fld_0', alpha: 'fld_1', midValue: 'fld_2' })
    expect(Object.keys(result.props)).toEqual(['zeta', 'alpha', 'midValue'])
    expect(result.problems).toEqual([])
  })

  it('gives an empty map and no problem for a definition with no field', () => {
    expect(newPropMap(definition())).toEqual({ props: {}, problems: [] })
  })

  it('gives the problem empty-name', () => {
    expect(newPropMap(definition('title', '???')).problems).toEqual([{ kind: 'empty-name', field: 'fld_1' }])
  })

  it('gives the problem name-starts-with-digit', () => {
    expect(newPropMap(definition('2nd line')).problems).toEqual([
      { kind: 'name-starts-with-digit', field: 'fld_0', name: '2ndLine' },
    ])
  })

  it('gives the problem reserved-name', () => {
    expect(newPropMap(definition('title', 'Key'), RESERVED).problems).toEqual([
      { kind: 'reserved-name', field: 'fld_1', name: 'key' },
    ])
  })

  it('gives the problem same-name, and maps the name to the first field', () => {
    const result = newPropMap(definition('Max health', 'max-health'))

    expect(result.problems).toEqual([{ kind: 'same-name', name: 'maxHealth', fields: ['fld_0', 'fld_1'] }])
    expect(result.props).toEqual({ maxHealth: 'fld_0' })
  })
})

describe('mappedProps', () => {
  it('gives the entries in the order of the map, not of the definition', () => {
    const result = mappedProps({ second: 'fld_1', first: 'fld_0' }, definition('One', 'Two'))

    expect(result.props.map(({ name, field }) => [name, field.id])).toEqual([
      ['second', 'fld_1'],
      ['first', 'fld_0'],
    ])
    expect(result.problems).toEqual([])
  })

  it('does not use the label of a field', () => {
    const result = mappedProps({ title: 'fld_0' }, definition('Heading'))

    expect(result.props.map(({ name }) => name)).toEqual(['title'])
    expect(result.props[0]?.field.label).toBe('Heading')
  })

  it('does not find a field by a label that has the name of the map', () => {
    const result = mappedProps({ title: 'fld_9' }, definition('title'))

    expect(result.props).toEqual([])
    expect(result.problems).toEqual([{ kind: 'field-not-defined', name: 'title', field: 'fld_9' }])
  })

  it('gives field-not-defined and no entry for a field that the definition does not have', () => {
    const result = mappedProps({ title: 'fld_0', subtitle: 'fld_9' }, definition('Title'))

    expect(result.props.map(({ name }) => name)).toEqual(['title'])
    expect(result.problems).toEqual([{ kind: 'field-not-defined', name: 'subtitle', field: 'fld_9' }])
  })

  it('gives reserved-name and no entry for wishem and key', () => {
    const result = mappedProps({ wishem: 'fld_0', key: 'fld_0', title: 'fld_0' }, definition('Title'), RESERVED)

    expect(result.props.map(({ name }) => name)).toEqual(['title'])
    expect(result.problems).toEqual([
      { kind: 'reserved-name', name: 'wishem' },
      { kind: 'reserved-name', name: 'key' },
    ])
  })

  it('gives two entries for two names of one field', () => {
    const result = mappedProps({ title: 'fld_0', heading: 'fld_0' }, definition('Title'))

    expect(result.props.map(({ name, field }) => [name, field.id])).toEqual([
      ['title', 'fld_0'],
      ['heading', 'fld_0'],
    ])
  })

  it('gives no entry and no problem for an empty map', () => {
    expect(mappedProps({}, definition('Title'))).toEqual({ props: [], problems: [] })
  })
})

describe('isPropName', () => {
  it('accepts a letter followed by letters and digits', () => {
    expect(isPropName('maxHealth2')).toBe(true)
    expect(isPropName('a')).toBe(true)
  })

  it('accepts a capital letter at the start', () => {
    expect(isPropName('MaxHealth')).toBe(true)
  })

  it('rejects an empty text, a leading digit, and other characters', () => {
    expect(isPropName('')).toBe(false)
    expect(isPropName('2nd')).toBe(false)
    expect(isPropName('max-health')).toBe(false)
    expect(isPropName('max health')).toBe(false)
    expect(isPropName('_a')).toBe(false)
  })
})

describe('with no reserved name', () => {
  it('gives a prop for the labels Wishem and Key', () => {
    const result = propNames(definition('title', 'Wishem', 'Key'))
    expect(result.problems).toEqual([])
    expect(result.props.map((prop) => prop.name)).toEqual(['title', 'wishem', 'key'])
  })

  it('maps the names wishem and key in a prop map', () => {
    const result = mappedProps({ wishem: 'fld_0', key: 'fld_0' }, definition('Title'))
    expect(result.problems).toEqual([])
    expect(result.props.map(({ name }) => name)).toEqual(['wishem', 'key'])
  })

  it('writes the names wishem and key in a new prop map', () => {
    const result = newPropMap(definition('Wishem', 'Key'))
    expect(result.props).toEqual({ wishem: 'fld_0', key: 'fld_1' })
    expect(result.problems).toEqual([])
  })
})

describe('with the reserved names', () => {
  it('compares a name with the case of the reserved name', () => {
    expect(mappedProps({ Key: 'fld_0' }, definition('Title'), RESERVED).problems).toEqual([])
  })

  it('writes no entry for a reserved name in a new prop map', () => {
    const result = newPropMap(definition('title', 'Wishem'), RESERVED)
    expect(result.props).toEqual({ title: 'fld_0' })
    expect(result.problems).toEqual([{ kind: 'reserved-name', field: 'fld_1', name: 'wishem' }])
  })
})
