import { describe, expect, it } from 'vitest'
import { FIELD_TYPES } from './model.js'
import type { Model } from './model.js'
import { isEqual } from './equality.js'
import { validateModel } from './validate-model.js'

const CT = 'ct_3f2a9c1e-8b47-4d0a-9e51-6c2f7a1b0d34'
const CT2 = 'ct_7d1e2f30-4a5b-4c6d-8e7f-90a1b2c3d4e5'
const FLD = 'fld_b81d04e7-2c6f-4a39-8d15-0e9a7f3c5b62'
const FLD2 = 'fld_11111111-2222-4333-8444-555555555555'
const ENT = 'e_c0d5e6f1-7a82-4b93-a104-5d6e7f8091a2'
const ENT2 = 'e_aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee'
const FLD3 = 'fld_22222222-3333-4444-8555-666666666666'
const FLD4 = 'fld_33333333-4444-4555-8666-777777777777'
const FLD5 = 'fld_44444444-5555-4666-8777-888888888888'
const FLD6 = 'fld_55555555-6666-4777-8888-000000000006'
const FLD7 = 'fld_55555555-6666-4777-8888-000000000007'
const FLD8 = 'fld_55555555-6666-4777-8888-000000000008'
const FLD9 = 'fld_55555555-6666-4777-8888-000000000009'
const FLD10 = 'fld_55555555-6666-4777-8888-000000000010'
const FLD11 = 'fld_55555555-6666-4777-8888-000000000011'
const ENT3 = 'e_bbbbbbbb-cccc-4ddd-8eee-ffffffffffff'
const MISSING = 'e_00000000-0000-4000-8000-000000000000'
const CT3 = 'ct_55555555-6666-4777-8888-999999999999'
const CT4 = 'ct_66666666-7777-4888-9999-aaaaaaaaaaaa'
const C1 = 'c_7a1e4b2d-9c3f-4e58-b6a0-1d2c3e4f5a6b'
const C2 = 'c_8b2f5c3e-0d4a-4f69-8c71-2e3d4f5a6b7c'

const appBar = (overrides: Record<string, unknown> = {}): Record<string, unknown> => ({
  id: CT,
  label: 'AppBar',
  fields: [{ id: FLD, label: 'title', type: 'string' }],
  ...overrides,
})

let componentCount = 0

const componentId = (): string => `c_00000000-0000-4000-8000-${String(++componentCount).padStart(12, '0')}`

const component = (
  fields: Record<string, unknown> = { [FLD]: 'Wishem' },
  type: string = CT,
  extra: Record<string, unknown> = {},
): Record<string, unknown> => ({ id: componentId(), type, fields, ...extra })

const entity = (
  components: unknown = [component()],
  id = ENT,
  extra: Record<string, unknown> = {},
): Record<string, unknown> => ({ id, components, ...extra })

const model = (definitions: unknown[] = [appBar()], entities: unknown[] = [entity()]) => ({ definitions, entities })

const errors = (data: unknown) => {
  const result = validateModel(data)
  if (result.ok) {
    throw new Error('expected the model to be not correct')
  }
  return result.problems
}

describe('validateModel', () => {
  describe('a model is definitions and authored state', () => {
    it('accepts one component type and one entity', () => {
      const result = validateModel(model())
      expect(result.ok).toBe(true)
      if (result.ok) {
        expect(result.model.definitions).toHaveLength(1)
        expect(result.model.entities).toHaveLength(1)
        expect(result.warnings).toEqual([])
      }
    })

    it('accepts an empty model', () => {
      const result = validateModel({ definitions: [], entities: [] })
      expect(result.ok && result.model).toEqual({ definitions: [], entities: [], assets: [] })
      expect(result.ok && result.warnings).toEqual([])
    })

    it('names `entities` when it is not a list', () => {
      const problems = errors({ definitions: [], entities: {} })
      expect(problems).toHaveLength(1)
      expect(problems[0]?.path).toEqual(['entities'])
      expect(problems[0]?.message).toContain('entities')
      expect(problems[0]?.severity).toBe('error')
    })

    it('rejects data that is not an object', () => {
      expect(errors(null)[0]?.path).toEqual([])
      expect(errors([])[0]?.path).toEqual([])
    })

    it('names `definitions` when it is missing', () => {
      const problems = errors({ entities: [] })
      expect(problems).toHaveLength(1)
      expect(problems[0]?.path).toEqual(['definitions'])
      expect(problems[0]?.message).toContain('definitions')
    })

    it('names both lists when both are missing', () => {
      expect(errors({}).map((problem) => problem.path)).toEqual([['definitions'], ['entities']])
    })
  })

  describe('definitions are data', () => {
    it('gives the component type and its field', () => {
      const result = validateModel(model([appBar()], []))
      expect(result.ok && result.model.definitions[0]).toEqual({
        id: CT,
        label: 'AppBar',
        fields: [{ id: FLD, label: 'title', type: 'string' }],
      })
    })

    it('names the component type and the field for a type that is not known', () => {
      const bad = appBar({ fields: [{ id: FLD, label: 'title', type: 'date' }] })
      const problems = errors(model([bad], []))
      expect(problems[0]?.path).toEqual(['definitions', 0, 'fields', 0, 'type'])
      expect(problems[0]?.message).toContain('AppBar')
      expect(problems[0]?.message).toContain('title')
      expect(problems[0]?.message).toContain('has the type "date"')
      expect(problems[0]?.message).toBe(
        'Field "title" of Component type "AppBar" has the type "date", but the types are "string", "number", "boolean", "reference", "reference-list", "bytes", "asset", "asset-list", "image-list", "component", "component-list"',
      )
    })

    it('accepts a component type with a field of each type and keeps each type', () => {
      const fields = [
        { id: FLD, label: 'a', type: 'string' },
        { id: FLD2, label: 'b', type: 'number' },
        { id: FLD3, label: 'c', type: 'boolean' },
        { id: FLD4, label: 'd', type: 'reference' },
        { id: FLD5, label: 'e', type: 'reference-list' },
        { id: FLD6, label: 'f', type: 'bytes', accept: ['image/*'] },
        { id: FLD7, label: 'g', type: 'asset' },
        { id: FLD8, label: 'h', type: 'asset-list' },
        { id: FLD9, label: 'i', type: 'image-list' },
        { id: FLD10, label: 'j', type: 'component' },
        { id: FLD11, label: 'k', type: 'component-list' },
      ]
      const result = validateModel(model([appBar({ fields })], []))
      expect(FIELD_TYPES).toHaveLength(11)
      expect(result.ok && result.model.definitions[0]?.fields.map((field) => field.type)).toEqual(
        FIELD_TYPES as unknown as string[],
      )
    })

    describe('the key smooth', () => {
      const withField = (field: Record<string, unknown>) =>
        model([appBar({ fields: [{ id: FLD, label: 'x', ...field }] })], [])

      it('keeps smooth: true on a number field', () => {
        const result = validateModel(withField({ type: 'number', smooth: true }))
        expect(result.ok && result.model.definitions[0]?.fields[0]).toEqual({
          id: FLD,
          label: 'x',
          type: 'number',
          smooth: true,
        })
      })

      it('drops smooth: false and a missing smooth', () => {
        for (const field of [{ type: 'number', smooth: false }, { type: 'number' }]) {
          const result = validateModel(withField(field))
          expect(result.ok && result.model.definitions[0]?.fields[0]).toEqual({ id: FLD, label: 'x', type: 'number' })
        }
      })

      it('rejects smooth on a string field', () => {
        const problems = errors(withField({ type: 'string', smooth: true }))
        expect(problems).toHaveLength(1)
        expect(problems[0]?.path).toEqual(['definitions', 0, 'fields', 0, 'smooth'])
        expect(problems[0]?.message).toBe(
          'Field "x" of Component type "AppBar" has `smooth`, but only a field of the type "number" has it',
        )
      })

      it('rejects a smooth that is not true or false', () => {
        const problems = errors(withField({ type: 'number', smooth: 'yes' }))
        expect(problems).toHaveLength(1)
        expect(problems[0]?.path).toEqual(['definitions', 0, 'fields', 0, 'smooth'])
        expect(problems[0]?.message).toBe(
          'Field "x" of Component type "AppBar" has `smooth` "yes", which is not true or false',
        )
      })

      it('checks the values of a smooth field as for a number field', () => {
        const defs = [appBar({ fields: [{ id: FLD, label: 'x', type: 'number', smooth: true }] })]
        expect(validateModel(model(defs, [entity([component({ [FLD]: 12.5 })])])).ok).toBe(true)
        expect(validateModel(model(defs, [entity([component({ [FLD]: '12' })])])).ok).toBe(false)
      })
    })

    it('rejects a component type with no `fields` list', () => {
      const problems = errors(model([{ id: CT, label: 'AppBar' }], []))
      expect(problems[0]?.path).toEqual(['definitions', 0, 'fields'])
      expect(problems[0]?.message).toContain('AppBar')
    })

    it('rejects a definition that is not an object', () => {
      const problems = errors(model(['x'], []))
      expect(problems).toHaveLength(1)
      expect(problems[0]?.path).toEqual(['definitions', 0])
    })

    it('rejects a field that is not an object', () => {
      const problems = errors(model([appBar({ fields: ['x'] })], []))
      expect(problems).toHaveLength(1)
      expect(problems[0]?.path).toEqual(['definitions', 0, 'fields', 0])
    })
  })

  describe('IDs and labels', () => {
    it('accepts a change of label with no change to the entities', () => {
      const result = validateModel(
        model([appBar({ label: 'Header' })], [entity([component({ [FLD]: 'Wishem' }, CT, { id: C1 })])]),
      )
      expect(result.ok && result.model.definitions[0]?.label).toBe('Header')
      expect(result.ok && result.model.definitions[0]?.id).toBe(CT)
      expect(result.ok && result.model.entities).toEqual([
        { id: ENT, enabled: true, components: [{ id: C1, type: CT, enabled: true, fields: { [FLD]: 'Wishem' } }] },
      ])
    })

    it('names an ID with no prefix', () => {
      const id = '3f2a9c1e-8b47-4d0a-9e51-6c2f7a1b0d34'
      const problems = errors(model([appBar({ id })], []))
      expect(problems[0]?.path).toEqual(['definitions', 0, 'id'])
      expect(problems[0]?.message).toContain(id)
    })

    it('names the field and the necessary prefix for an ID of a different kind', () => {
      const bad = appBar({
        fields: [{ id: 'ct_b81d04e7-2c6f-4a39-8d15-0e9a7f3c5b62', label: 'title', type: 'string' }],
      })
      const problems = errors(model([bad], []))
      expect(problems[0]?.path).toEqual(['definitions', 0, 'fields', 0, 'id'])
      expect(problems[0]?.message).toContain('title')
      expect(problems[0]?.message).toContain('fld_')
    })

    it('names the prefix of a field for a component type that has a field ID', () => {
      const problems = errors(model([appBar({ id: FLD })], []))
      expect(problems[0]?.path).toEqual(['definitions', 0, 'id'])
      expect(problems[0]?.message).toContain('the prefix "fld_"')
      expect(problems[0]?.message).toContain('the prefix "ct_"')
    })

    it('names an ID of the wrong form', () => {
      const problems = errors(model([appBar({ id: 'app-bar' })], []))
      expect(problems[0]?.message).toContain('app-bar')
    })

    it('rejects an ID with a UUID that is not in lowercase', () => {
      const id = 'ct_3F2A9C1E-8B47-4D0A-9E51-6C2F7A1B0D34'
      const message = errors(model([appBar({ id })], []))[0]?.message
      expect(message).toContain(id)
      expect(message).toContain('UUID in lowercase')
    })

    it.each([
      ['text before the prefix', `x${CT}`],
      ['text after the UUID', `${CT}0`],
      ['a hyphen in place of the underscore', CT.replace('_', '-')],
      ['a first group of 7 characters', CT.replace('3f2a9c1e', '3f2a9c1')],
      ['a last group of 11 characters', CT.slice(0, -1)],
      ['a character that is not hexadecimal', CT.replace('3f2a9c1e', 'zf2a9c1e')],
      ['no hyphen between the third and fourth group', CT.replace('4d0a-9e51', '4d0a9e51')],
    ])('rejects an ID with %s', (_name, id) => {
      const problems = errors(model([appBar({ id })], []))
      expect(problems).toHaveLength(1)
      expect(problems[0]?.path).toEqual(['definitions', 0, 'id'])
      expect(problems[0]?.message).toContain(id)
    })

    it.each([
      ['a component type', () => model([appBar({ id: 42 })], []), ['definitions', 0, 'id']],
      [
        'a field',
        () => model([appBar({ fields: [{ id: 42, label: 'title', type: 'string' }] })], []),
        ['definitions', 0, 'fields', 0, 'id'],
      ],
      ['an entity', () => model([appBar()], [entity([], 42 as unknown as string)]), ['entities', 0, 'id']],
    ])('rejects an ID that is not a string for %s', (_name, build, path) => {
      const problems = errors(build())
      expect(problems).toHaveLength(1)
      expect(problems[0]?.path).toEqual(path)
    })

    it('names the entity ID when it has the wrong prefix', () => {
      const problems = errors(model([appBar()], [entity([], FLD)]))
      expect(problems[0]?.path).toEqual(['entities', 0, 'id'])
      expect(problems[0]?.message).toContain('e_')
    })

    it.each([
      ['first', 4],
      ['second', 13],
      ['third', 18],
      ['fourth', 23],
      ['last', 28],
    ])('rejects an ID with an uppercase letter in the %s group of the UUID', (_name, position) => {
      const id = `${CT.slice(0, position)}${CT.charAt(position).toUpperCase()}${CT.slice(position + 1)}`
      expect(id).not.toBe(CT)
      const problems = errors(model([appBar({ id })], []))
      expect(problems).toHaveLength(1)
      expect(problems[0]?.message).toContain('UUID in lowercase')
    })

    it('names the necessary prefix for a field ID that has the prefix of an entity', () => {
      const bad = appBar({ fields: [{ id: ENT, label: 'title', type: 'string' }] })
      const message = errors(model([bad], []))[0]?.message
      expect(message).toContain('e_')
      expect(message).toContain('"fld_" is necessary')
    })

    it('names a duplicate component type ID', () => {
      const problems = errors(model([appBar(), appBar({ label: 'Other' })], []))
      expect(problems).toHaveLength(1)
      expect(problems[0]?.path).toEqual(['definitions', 1, 'id'])
      expect(problems[0]?.message).toContain(CT)
    })

    it('names a duplicate field ID in one component type', () => {
      const bad = appBar({
        fields: [
          { id: FLD, label: 'a', type: 'string' },
          { id: FLD, label: 'b', type: 'string' },
        ],
      })
      const problems = errors(model([bad], []))
      expect(problems).toHaveLength(1)
      expect(problems[0]?.path).toEqual(['definitions', 0, 'fields', 1, 'id'])
      expect(problems[0]?.message).toContain(FLD)
    })

    it('accepts one field ID in two component types', () => {
      const other = appBar({ id: CT2, label: 'Other' })
      expect(validateModel(model([appBar(), other], [])).ok).toBe(true)
    })

    it('names a duplicate entity ID', () => {
      const problems = errors(model([appBar()], [entity(), entity()]))
      expect(problems).toHaveLength(1)
      expect(problems[0]?.path).toEqual(['entities', 1])
      expect(problems[0]?.message).toContain(ENT)
    })

    it('keeps the path of the ID for an owner ID of a wrong form', () => {
      const problems = errors(model([appBar()], [entity(), entity([], 'x_wrong')]))
      expect(problems.map((problem) => problem.path)).toEqual([['entities', 1, 'id']])
    })

    it('names the field with an empty label', () => {
      const bad = appBar({ fields: [{ id: FLD, label: '', type: 'string' }] })
      const problems = errors(model([bad], []))
      expect(problems[0]?.path).toEqual(['definitions', 0, 'fields', 0, 'label'])
      expect(problems[0]?.message).toContain(FLD)
    })

    it('names the component type with an empty label', () => {
      const problems = errors(model([appBar({ label: '' })], []))
      expect(problems[0]?.path).toEqual(['definitions', 0, 'label'])
    })

    it.each([
      ['a number', 42],
      ['a missing label', undefined],
      ['null', null],
    ])('rejects a label that is %s', (_name, label) => {
      const type = errors(model([appBar({ label })], []))
      expect(type).toHaveLength(1)
      expect(type[0]?.path).toEqual(['definitions', 0, 'label'])
      const field = errors(model([appBar({ fields: [{ id: FLD, label, type: 'string' }] })], []))
      expect(field).toHaveLength(1)
      expect(field[0]?.path).toEqual(['definitions', 0, 'fields', 0, 'label'])
    })

    it('accepts a label of one character that is a space', () => {
      expect(validateModel(model([appBar({ label: ' ' })], [])).ok).toBe(true)
    })
  })

  describe('authored state agrees with the definitions', () => {
    it('accepts an entity with one component', () => {
      expect(validateModel(model()).ok).toBe(true)
    })

    it('names the entity and the key for a component type that is not defined', () => {
      const key = 'ct_9a9a9a9a-0000-4000-8000-000000000000'
      const problems = errors(model([appBar()], [entity([component({}, key, { id: C1 })])]))
      expect(problems[0]?.path).toEqual(['entities', 0, 'components', 0, 'type'])
      expect(problems[0]?.message).toContain(ENT)
      expect(problems[0]?.message).toContain(C1)
      expect(problems[0]?.message).toContain(key)
    })

    it('names the entity, the component type, and the key for a field that is not declared', () => {
      const problems = errors(model([appBar()], [entity([component({ [FLD2]: 'x' })])]))
      expect(problems[0]?.path).toEqual(['entities', 0, 'components', 0, 'fields', FLD2])
      expect(problems[0]?.message).toContain(ENT)
      expect(problems[0]?.message).toContain('AppBar')
      expect(problems[0]?.message).toContain(FLD2)
    })

    it('names the entity and the field for a value of the wrong type', () => {
      const problems = errors(model([appBar()], [entity([component({ [FLD]: 42 })])]))
      expect(problems[0]?.path).toEqual(['entities', 0, 'components', 0, 'fields', FLD])
      expect(problems[0]?.message).toContain(ENT)
      expect(problems[0]?.message).toContain('title')
    })

    describe('values of the four types', () => {
      const fields = [
        { id: FLD, label: 'a', type: 'string' },
        { id: FLD2, label: 'b', type: 'number' },
        { id: FLD3, label: 'c', type: 'boolean' },
        { id: FLD4, label: 'd', type: 'reference' },
      ]
      const typed = appBar({ fields })
      const withValues = (values: Record<string, unknown>, others: unknown[] = []) =>
        model([typed], [entity([component(values)]), ...others])

      it('accepts a value of each type', () => {
        const result = validateModel(withValues({ [FLD]: 'x', [FLD2]: -2.5, [FLD3]: false, [FLD4]: ENT }))
        expect(result.ok).toBe(true)
        expect(result.ok && result.model.entities[0]?.components[0]?.fields).toEqual({
          [FLD]: 'x',
          [FLD2]: -2.5,
          [FLD3]: false,
          [FLD4]: ENT,
        })
      })

      it.each([
        ['a string field with 42', FLD, 42, 'string'],
        ['a number field with "42"', FLD2, '42', 'number'],
        ['a boolean field with "true"', FLD3, 'true', 'boolean'],
        ['a reference field with 7', FLD4, 7, 'reference'],
        ['a number field with null', FLD2, null, 'number'],
        ['a boolean field with 1', FLD3, 1, 'boolean'],
      ])('names the entity, the field, and the type for %s', (_name, field, value, type) => {
        const problems = errors(withValues({ [field]: value }))
        expect(problems).toHaveLength(1)
        expect(problems[0]?.path).toEqual(['entities', 0, 'components', 0, 'fields', field])
        const label = fields.find((candidate) => candidate.id === field)?.label
        expect(problems[0]?.message).toContain(ENT)
        expect(problems[0]?.message).toContain(`for the field "${label}" of "AppBar"`)
        expect(problems[0]?.message).toContain(`"${type}"`)
      })

      it.each([
        ['NaN', Number.NaN],
        ['Infinity', Number.POSITIVE_INFINITY],
        ['-Infinity', Number.NEGATIVE_INFINITY],
      ])('rejects %s for a number field', (name, value) => {
        const problems = errors(withValues({ [FLD2]: value }))
        expect(problems).toHaveLength(1)
        expect(problems[0]?.path).toEqual(['entities', 0, 'components', 0, 'fields', FLD2])
        expect(problems[0]?.message).toContain(`has the value ${name} for the field`)
      })

      it.each([
        ['a number', FLD, 42, 'has the value 42 for'],
        ['a boolean', FLD2, true, 'has the value true for'],
        ['null', FLD2, null, 'has the value null for'],
        ['a string', FLD2, '42', 'has the value "42" for'],
        ['an object', FLD3, { a: 1 }, 'has the value {"a":1} for'],
      ])('shows %s as its value in the message of a type mismatch', (_name, field, value, text) => {
        const problems = errors(withValues({ [field]: value }))
        expect(problems).toHaveLength(1)
        expect(problems[0]?.message).toContain(text)
      })

      it('accepts a reference to a later entity and a reference of an entity to itself', () => {
        const later = entity([component({ [FLD4]: ENT2 })], ENT)
        const self = entity([component({ [FLD4]: ENT2 })], ENT2)
        expect(validateModel(model([typed], [later, entity([], ENT2)])).ok).toBe(true)
        expect(validateModel(model([typed], [self])).ok).toBe(true)
      })

      it('accepts a reference to an earlier entity', () => {
        const first = entity([], ENT)
        const second = entity([component({ [FLD4]: ENT })], ENT2)
        expect(validateModel(model([typed], [first, second])).ok).toBe(true)
      })

      it('names the entity, the field, and the ID for a reference to an entity that does not exist', () => {
        const missing = 'e_00000000-0000-4000-8000-000000000000'
        const problems = errors(withValues({ [FLD4]: missing }))
        expect(problems).toHaveLength(1)
        expect(problems[0]?.path).toEqual(['entities', 0, 'components', 0, 'fields', FLD4])
        expect(problems[0]?.message).toContain(ENT)
        expect(problems[0]?.message).toContain('the field "d" of "AppBar"')
        expect(problems[0]?.message).toContain(missing)
      })

      it('names each reference to an entity that does not exist', () => {
        const missing = 'e_00000000-0000-4000-8000-000000000000'
        const other = 'e_00000000-0000-4000-8000-000000000001'
        const second = entity([component({ [FLD4]: other })], ENT2)
        const problems = errors(withValues({ [FLD4]: missing }, [second]))
        expect(problems.map((problem) => problem.path)).toEqual([
          ['entities', 0, 'components', 0, 'fields', FLD4],
          ['entities', 1, 'components', 0, 'fields', FLD4],
        ])
        expect(problems[0]?.message).toContain(missing)
        expect(problems[1]?.message).toContain(other)
      })

      it('names the entity and the field for a reference that is not an entity ID', () => {
        const problems = errors(withValues({ [FLD4]: 'hero' }))
        expect(problems).toHaveLength(1)
        expect(problems[0]?.path).toEqual(['entities', 0, 'components', 0, 'fields', FLD4])
        expect(problems[0]?.message).toContain(ENT)
        expect(problems[0]?.message).toContain('"hero"')
        expect(problems[0]?.message).toContain('the field "d" of "AppBar"')
      })

      it('names the prefix e_ for a reference with the prefix ct_', () => {
        const problems = errors(withValues({ [FLD4]: CT }))
        expect(problems).toHaveLength(1)
        expect(problems[0]?.path).toEqual(['entities', 0, 'components', 0, 'fields', FLD4])
        expect(problems[0]?.message).toContain('"e_"')
        expect(problems[0]?.message).toContain('"ct_"')
      })

      it('reports a wrong type and a reference that does not exist together', () => {
        const missing = 'e_00000000-0000-4000-8000-000000000000'
        const problems = errors(withValues({ [FLD2]: 'x', [FLD4]: missing }))
        expect(problems.map((problem) => problem.path)).toEqual([
          ['entities', 0, 'components', 0, 'fields', FLD2],
          ['entities', 0, 'components', 0, 'fields', FLD4],
        ])
      })
    })

    describe('values of the type reference-list', () => {
      const typed = appBar({ fields: [{ id: FLD5, label: 'cards', type: 'reference-list' }] })
      const holder = (value: unknown, id = ENT) => entity([component({ [FLD5]: value })], id)
      const withList = (value: unknown) => model([typed], [holder(value), entity([], ENT2), entity([], ENT3)])
      const listPath = (...rest: number[]) => ['entities', 0, 'components', 0, 'fields', FLD5, ...rest]

      it('accepts a list of two entities in that order', () => {
        const result = validateModel(withList([ENT3, ENT2]))
        expect(result.ok && result.model.entities[0]?.components[0]?.fields[FLD5]).toEqual([ENT3, ENT2])
      })

      it('accepts an empty list and keeps it', () => {
        const result = validateModel(withList([]))
        expect(result.ok && result.model.entities[0]?.components[0]?.fields).toEqual({ [FLD5]: [] })
      })

      it('accepts a list that names its own entity', () => {
        expect(validateModel(withList([ENT])).ok).toBe(true)
      })

      it('accepts an omitted field', () => {
        const result = validateModel(model([typed], [entity([component({})])]))
        expect(result.ok && result.model.entities[0]?.components[0]?.fields).toEqual({})
      })

      it('names the entity, the field, and the type for a string', () => {
        const problems = errors(withList(ENT2))
        expect(problems).toHaveLength(1)
        expect(problems[0]?.path).toEqual(listPath())
        expect(problems[0]?.message).toContain(ENT)
        expect(problems[0]?.message).toContain('"cards"')
        expect(problems[0]?.message).toContain('"reference-list"')
      })

      it('names the index of an item that is not an entity ID', () => {
        const problems = errors(withList(['hero']))
        expect(problems).toHaveLength(1)
        expect(problems[0]?.path).toEqual(listPath(0))
        expect(problems[0]?.message).toContain(ENT)
        expect(problems[0]?.message).toContain('"hero"')
      })

      it.each([
        ['an object', {}],
        ['null', null],
        ['a number', 3],
      ])('names the entity and the field for %s', (_name, value) => {
        const problems = errors(withList(value))
        expect(problems).toHaveLength(1)
        expect(problems[0]?.path).toEqual(listPath())
        expect(problems[0]?.message).toContain('"cards"')
        expect(problems[0]?.message).toContain('"reference-list"')
      })

      it('names an item that is not a string', () => {
        const problems = errors(withList([ENT2, 7]))
        expect(problems).toHaveLength(1)
        expect(problems[0]?.path).toEqual(listPath(1))
      })

      it('names the ID and the index of an item that names no entity', () => {
        const problems = errors(withList([ENT2, MISSING]))
        expect(problems).toHaveLength(1)
        expect(problems[0]?.path).toEqual(listPath(1))
        expect(problems[0]?.message).toContain(ENT)
        expect(problems[0]?.message).toContain(MISSING)
        expect(problems[0]?.message).toContain('the index 1')
      })

      it('names the ID and the later index of an ID two times', () => {
        const problems = errors(withList([ENT2, ENT3, ENT2]))
        expect(problems).toHaveLength(1)
        expect(problems[0]?.path).toEqual(listPath(2))
        expect(problems[0]?.message).toContain(ENT)
        expect(problems[0]?.message).toContain(ENT2)
        expect(problems[0]?.message).toContain('the index 2')
      })

      it('names each item that has a fault', () => {
        const problems = errors(withList(['hero', MISSING]))
        expect(problems.map((problem) => problem.path)).toEqual([listPath(0), listPath(1)])
      })
    })

    it('accepts an omitted field', () => {
      expect(validateModel(model([appBar()], [entity([component({})])])).ok).toBe(true)
    })

    it('rejects an entity with no `components` list', () => {
      const problems = errors(model([appBar()], [{ id: ENT }]))
      expect(problems[0]?.path).toEqual(['entities', 0, 'components'])
      expect(problems[0]?.message).toContain(ENT)
    })

    it.each([
      ['a string', 'x'],
      ['null', null],
      ['a record by component type', { [CT]: { [FLD]: 'x' } }],
      ['an empty record', {}],
    ])('names the entity and says that `components` is not a list for %s', (_name, components) => {
      const problems = errors(model([appBar()], [{ id: ENT, components }]))
      expect(problems).toHaveLength(1)
      expect(problems[0]?.path).toEqual(['entities', 0, 'components'])
      expect(problems[0]?.message).toContain(ENT)
      expect(problems[0]?.message).toContain('is not a list')
    })

    it('accepts an empty list of components', () => {
      expect(validateModel(model([appBar()], [entity([])])).ok).toBe(true)
    })

    it('rejects an entity that is not an object', () => {
      const problems = errors(model([appBar()], ['x']))
      expect(problems).toHaveLength(1)
      expect(problems[0]?.path).toEqual(['entities', 0])
    })

    it('names the entity and the index for a component that is not an object', () => {
      const problems = errors(model([appBar()], [entity([component(), 'x'])]))
      expect(problems).toHaveLength(1)
      expect(problems[0]?.path).toEqual(['entities', 0, 'components', 1])
      expect(problems[0]?.message).toContain(ENT)
    })

    it.each([
      ['null', null],
      ['a boolean', true],
      ['an object', {}],
      ['a list', ['a']],
    ])('rejects the value %s for a string field', (_name, value) => {
      const problems = errors(model([appBar()], [entity([component({ [FLD]: value })])]))
      expect(problems).toHaveLength(1)
      expect(problems[0]?.path).toEqual(['entities', 0, 'components', 0, 'fields', FLD])
    })

    it('gives every problem of a model with more than one', () => {
      const entities = [entity([component({ [FLD]: 1 })]), entity([component({ [FLD]: 2 })], ENT2)]
      expect(errors(model([appBar()], entities))).toHaveLength(2)
    })

    it('accepts two entities with different IDs', () => {
      expect(validateModel(model([appBar()], [entity(), entity([], ENT2)])).ok).toBe(true)
    })

    it('keeps the order of the definitions and of the entities', () => {
      const other = appBar({ id: CT2, label: 'Other' })
      const result = validateModel(model([appBar(), other], [entity([], ENT2), entity()]))
      expect(result.ok && result.model.definitions.map((d) => d.id)).toEqual([CT, CT2])
      expect(result.ok && result.model.entities.map((e) => e.id)).toEqual([ENT2, ENT])
    })

    it('uses the first component type for the fields when two have one ID', () => {
      const second = appBar({ label: 'Other', fields: [{ id: FLD2, label: 'other', type: 'string' }] })
      const problems = errors(model([appBar(), second], [entity()]))
      expect(problems).toHaveLength(1)
      expect(problems[0]?.path).toEqual(['definitions', 1, 'id'])
    })
  })

  describe('component types with the same label', () => {
    it('warns with the label and the two IDs and keeps the model correct', () => {
      const result = validateModel(model([appBar(), appBar({ id: CT2 })], []))
      expect(result.ok).toBe(true)
      if (result.ok) {
        expect(result.warnings).toHaveLength(1)
        const warning = result.warnings.at(0)
        expect(warning?.severity).toBe('warning')
        expect(warning?.message).toContain('AppBar')
        expect(warning?.message).toContain(CT)
        expect(warning?.message).toContain(CT2)
        expect(warning?.path).toEqual(['definitions', 1, 'label'])
      }
    })

    it('gives the index of the later definition when another definition lies between', () => {
      const result = validateModel(model([appBar(), appBar({ id: CT2, label: 'Other' }), appBar({ id: CT3 })], []))
      expect(result.ok && result.warnings.map((warning) => warning.path)).toEqual([['definitions', 2, 'label']])
    })

    it('warns for each component type that repeats a label', () => {
      const result = validateModel(model([appBar(), appBar({ id: CT2 }), appBar({ id: CT3 })], []))
      expect(result.ok && result.warnings).toHaveLength(2)
      if (result.ok) {
        expect(result.warnings.map((warning) => warning.path)).toEqual([
          ['definitions', 1, 'label'],
          ['definitions', 2, 'label'],
        ])
        expect(result.warnings.every((warning) => warning.message.includes(CT))).toBe(true)
        expect(result.warnings.some((warning) => warning.message.includes(CT2))).toBe(true)
        expect(result.warnings.some((warning) => warning.message.includes(CT3))).toBe(true)
      }
    })

    it('names the earlier ID and then the later ID in the message', () => {
      const result = validateModel(model([appBar(), appBar({ id: CT2 })], []))
      expect(result.ok && result.warnings.map((warning) => warning.message)).toEqual([
        `Component types ${CT} and ${CT2} have the same label "AppBar"`,
      ])
    })

    it('gives the warnings in the order of the first definition of each label', () => {
      const definitions = [
        appBar(),
        appBar({ id: CT2, label: 'Other' }),
        appBar({ id: CT3, label: 'Other' }),
        appBar({ id: CT4 }),
      ]
      const result = validateModel(model(definitions, []))
      expect(result.ok && result.warnings.map((warning) => warning.path)).toEqual([
        ['definitions', 3, 'label'],
        ['definitions', 2, 'label'],
      ])
    })

    it('does not warn for component types with different labels', () => {
      const result = validateModel(model([appBar(), appBar({ id: CT2, label: 'Other' })], []))
      expect(result.ok && result.warnings).toEqual([])
    })
  })
  describe('a list of references shares no array with the input', () => {
    it('gives a new array with the same IDs in the same order', () => {
      const list = [ENT2, ENT]
      const definitions = [{ id: CT, label: 'Deck', fields: [{ id: FLD5, label: 'cards', type: 'reference-list' }] }]
      const entities = [entity([component({ [FLD5]: list })]), entity([], ENT2)]
      const result = validateModel({ definitions, entities })
      expect(result.ok).toBe(true)
      if (result.ok) {
        const copy = result.model.entities[0]?.components[0]?.fields[FLD5]
        expect(copy).toEqual([ENT2, ENT])
        expect(copy).not.toBe(list)
      }
    })
    it('gives a new array for an empty list', () => {
      const list: string[] = []
      const definitions = [{ id: CT, label: 'Deck', fields: [{ id: FLD5, label: 'cards', type: 'reference-list' }] }]
      const result = validateModel({ definitions, entities: [entity([component({ [FLD5]: list })])] })
      expect(result.ok).toBe(true)
      if (result.ok) {
        const copy = result.model.entities[0]?.components[0]?.fields[FLD5]
        expect(copy).toEqual([])
        expect(copy).not.toBe(list)
      }
    })
  })
})

describe('validateModel: the order, the IDs, and the flag enabled of components', () => {
  const colorType = appBar({ id: CT2, label: 'Color', fields: [{ id: FLD2, label: 'color', type: 'string' }] })

  describe('the components of an entity are an ordered list', () => {
    it('accepts the entity of the list form and gives each key', () => {
      const data = model(
        [appBar()],
        [entity([component({ [FLD]: 'Wishem' }, CT, { id: C1, enabled: true })], ENT, { enabled: true })],
      )
      const result = validateModel(data)
      expect(result.ok && result.model.entities[0]).toEqual({
        id: ENT,
        enabled: true,
        components: [{ id: C1, type: CT, enabled: true, fields: { [FLD]: 'Wishem' } }],
      })
    })

    it('accepts two components of one type, each with its own value, in order', () => {
      const data = model(
        [colorType],
        [
          entity([
            component({ [FLD2]: '#1d4ed8' }, CT2, { id: C1 }),
            component({ [FLD2]: '#b91c1c' }, CT2, { id: C2 }),
          ]),
        ],
      )
      const result = validateModel(data)
      expect(result.ok && result.model.entities[0]?.components.map((c) => [c.id, c.fields[FLD2]])).toEqual([
        [C1, '#1d4ed8'],
        [C2, '#b91c1c'],
      ])
    })

    it('keeps the order of the components', () => {
      const first = component({ [FLD]: 'a' }, CT, { id: C1 })
      const second = component({ [FLD]: 'b' }, CT, { id: C2 })
      const result = validateModel(model([appBar()], [entity([second, first])]))
      expect(result.ok && result.model.entities[0]?.components.map((c) => c.id)).toEqual([C2, C1])
    })
  })

  describe('the ID of a component', () => {
    it('names the component and the prefix c_ for the ID of an entity', () => {
      const problems = errors(model([appBar()], [entity([component({}, CT, { id: ENT2 })])]))
      expect(problems).toHaveLength(1)
      expect(problems[0]?.path).toEqual(['entities', 0, 'components', 0, 'id'])
      expect(problems[0]?.message).toContain(ENT2)
      expect(problems[0]?.message).toContain('"c_" is necessary')
    })

    it('names the prefix e_ for an entity that has the ID of a component', () => {
      const problems = errors(model([appBar()], [entity([], C1)]))
      expect(problems[0]?.path).toEqual(['entities', 0, 'id'])
      expect(problems[0]?.message).toContain('"e_" is necessary')
    })

    it('rejects a component ID with no prefix and an ID that is not a string', () => {
      const bare = '7a1e4b2d-9c3f-4e58-b6a0-1d2c3e4f5a6b'
      expect(errors(model([appBar()], [entity([component({}, CT, { id: bare })])]))[0]?.message).toContain(bare)
      const problems = errors(model([appBar()], [entity([component({}, CT, { id: 7 })])]))
      expect(problems[0]?.path).toEqual(['entities', 0, 'components', 0, 'id'])
    })

    it('names the second entity and the ID for one ID in two entities', () => {
      const data = model(
        [appBar()],
        [entity([component({}, CT, { id: C1 })]), entity([component({}, CT, { id: C1 })], ENT2)],
      )
      const problems = errors(data)
      expect(problems).toHaveLength(1)
      expect(problems[0]?.path).toEqual(['entities', 1, 'components', 0, 'id'])
      expect(problems[0]?.message).toContain(ENT2)
      expect(problems[0]?.message).toContain(C1)
    })

    it('names the second component for one ID in one entity', () => {
      const data = model([appBar()], [entity([component({}, CT, { id: C1 }), component({}, CT, { id: C1 })])])
      const problems = errors(data)
      expect(problems).toHaveLength(1)
      expect(problems[0]?.path).toEqual(['entities', 0, 'components', 1, 'id'])
    })
  })

  describe('the flag enabled', () => {
    it('gives enabled true for an entity and a component that have no flag', () => {
      const result = validateModel(model())
      expect(result.ok && result.model.entities[0]?.enabled).toBe(true)
      expect(result.ok && result.model.entities[0]?.components[0]?.enabled).toBe(true)
    })

    it('keeps enabled false of a component and of an entity', () => {
      const data = model(
        [appBar()],
        [entity([component({}, CT, { enabled: false }), component()], ENT, { enabled: false })],
      )
      const result = validateModel(data)
      expect(result.ok && result.model.entities[0]?.enabled).toBe(false)
      expect(result.ok && result.model.entities[0]?.components.map((c) => c.enabled)).toEqual([false, true])
    })

    it('names the entity and enabled for a flag that is not a boolean', () => {
      const problems = errors(model([appBar()], [entity([], ENT, { enabled: 'no' })]))
      expect(problems).toHaveLength(1)
      expect(problems[0]?.path).toEqual(['entities', 0, 'enabled'])
      expect(problems[0]?.message).toContain(ENT)
      expect(problems[0]?.message).toContain('enabled')
    })

    it.each([
      ['a string', 'yes'],
      ['a number', 1],
      ['null', null],
    ])('names the component and enabled for a component flag that is %s', (_name, enabled) => {
      const problems = errors(model([appBar()], [entity([component({}, CT, { id: C1, enabled })])]))
      expect(problems).toHaveLength(1)
      expect(problems[0]?.path).toEqual(['entities', 0, 'components', 0, 'enabled'])
      expect(problems[0]?.message).toContain(C1)
      expect(problems[0]?.message).toContain('enabled')
    })
  })

  describe('the problems of a component have the path of D17', () => {
    it('names the type of a component that has no defined type', () => {
      const missing = 'ct_9a9a9a9a-0000-4000-8000-000000000000'
      const problems = errors(model([appBar()], [entity([component(), component({}, missing)])]))
      expect(problems[0]?.path).toEqual(['entities', 0, 'components', 1, 'type'])
    })

    it('names the type of a component with no type key', () => {
      const bare = { id: C1, fields: {} }
      const problems = errors(model([appBar()], [entity([bare])]))
      expect(problems[0]?.path).toEqual(['entities', 0, 'components', 0, 'type'])
    })

    it('names the field key of a field that is not declared', () => {
      const problems = errors(model([appBar()], [entity([component(), component({ [FLD2]: 'x' })])]))
      expect(problems[0]?.path).toEqual(['entities', 0, 'components', 1, 'fields', FLD2])
    })
  })

  describe('a component with no fields record', () => {
    it.each([
      ['no key', undefined],
      ['a list', []],
      ['null', null],
      ['a string', 'x'],
    ])('names the entity and the component for %s', (_name, fields) => {
      const bare = { id: C1, type: CT, enabled: true, ...(fields === undefined ? {} : { fields }) }
      const problems = errors(model([appBar()], [entity([bare])]))
      expect(problems).toHaveLength(1)
      expect(problems[0]?.path).toEqual(['entities', 0, 'components', 0, 'fields'])
      expect(problems[0]?.message).toContain(ENT)
      expect(problems[0]?.message).toContain(C1)
    })
  })

  describe('isEqual with the order of the components', () => {
    const first = component({ [FLD]: 'a' }, CT, { id: C1 })
    const second = component({ [FLD]: 'b' }, CT, { id: C2 })

    it('gives false for a new order of the components', () => {
      const a = validateModel(model([appBar()], [entity([first, second])]))
      const b = validateModel(model([appBar()], [entity([second, first])]))
      expect(a.ok && b.ok && isEqual(a.model, b.model)).toBe(false)
    })

    it('gives false for a new order of the entities', () => {
      const a = validateModel(model([appBar()], [entity([first]), entity([second], ENT2)]))
      const b = validateModel(model([appBar()], [entity([second], ENT2), entity([first])]))
      expect(a.ok && b.ok && isEqual(a.model, b.model)).toBe(false)
    })

    it('gives true when only the order of the keys of fields differs', () => {
      const one = component({ [FLD]: 'a', [FLD2]: 'b' }, CT, { id: C1 })
      const two = { ...one, fields: { [FLD2]: 'b', [FLD]: 'a' } }
      const type = appBar({
        fields: [
          { id: FLD, label: 'a', type: 'string' },
          { id: FLD2, label: 'b', type: 'string' },
        ],
      })
      const a = validateModel(model([type], [entity([one])]))
      const b = validateModel(model([type], [entity([two])]))
      expect(a.ok && b.ok && isEqual(a.model, b.model)).toBe(true)
    })
  })
})

describe('validateModel: assets', () => {
  const ASSET = 'a_5f0e1d2c-3b4a-4c5d-9e8f-7a6b5c4d3e2f'
  const ASSET2 = 'a_6a1f2e3d-4c5b-4d6e-8f9a-0b1c2d3e4f5a'
  const CA = 'c_9d8c7b6a-5f4e-4d3c-8b2a-1f0e9d8c7b6a'
  const CB = 'c_0e9d8c7b-6a5f-4e4d-9c3b-2a1f0e9d8c7b'
  const CE = 'c_3b9f1d2e-6a4c-4e7b-8d05-2f1a9c6e4b73'
  const REF = 'fld_55555555-6666-4777-8888-999999999999'

  const asset = (components: unknown = [component({ [FLD]: 'ring' }, CT, { id: CA })], id = ASSET, extra = {}) => ({
    id,
    components,
    ...extra,
  })

  const withAssets = (assets: unknown, entities: unknown[] = []) => ({
    definitions: [appBar()],
    entities,
    assets,
  })

  describe('an asset has an ID and an ordered list of components', () => {
    it('accepts one asset with one component and fills the flags', () => {
      const result = validateModel(withAssets([asset()]))
      expect(result.ok).toBe(true)
      if (result.ok) {
        expect(result.model.assets).toEqual([
          { id: ASSET, enabled: true, components: [{ id: CA, type: CT, enabled: true, fields: { [FLD]: 'ring' } }] },
        ])
      }
    })

    it('gives assets: [] when the data has no assets key', () => {
      const result = validateModel(model())
      expect(result.ok && result.model.assets).toEqual([])
      const empty = validateModel({ definitions: [], entities: [] })
      expect(empty.ok && empty.model).toEqual({ definitions: [], entities: [], assets: [] })
    })

    it('accepts a model with an asset and no entity', () => {
      expect(validateModel(withAssets([asset()])).ok).toBe(true)
    })

    it('names `assets` when it is an object', () => {
      const problems = errors(withAssets({}))
      expect(problems).toHaveLength(1)
      expect(problems[0]?.path).toEqual(['assets'])
      expect(problems[0]?.message).toBe('The model has an `assets` key that is not a list')
    })

    it('names the asset, the component, and the type for a type that is not defined', () => {
      const bad = component({}, CT2, { id: CA })
      const problems = errors(withAssets([asset([bad])]))
      expect(problems).toHaveLength(1)
      expect(problems[0]?.path).toEqual(['assets', 0, 'components', 0, 'type'])
      expect(problems[0]?.message).toBe(`Component ${CA} of Asset ${ASSET} has the type "${CT2}", which is not defined`)
    })

    it('gives false for isEqual when the two assets are in the other order', () => {
      const one = asset([component({ [FLD]: 'a' }, CT, { id: CA })], ASSET)
      const two = asset([component({ [FLD]: 'b' }, CT, { id: CB })], ASSET2)
      const a = validateModel(withAssets([one, two]))
      const b = validateModel(withAssets([two, one]))
      expect(a.ok && b.ok && isEqual(a.model, b.model)).toBe(false)
    })

    it('names the second asset and the ID for two assets with one ID', () => {
      const one = asset([component({ [FLD]: 'a' }, CT, { id: CA })], ASSET)
      const two = asset([component({ [FLD]: 'b' }, CT, { id: CB })], ASSET)
      const problems = errors(withAssets([one, two]))
      expect(problems).toHaveLength(1)
      expect(problems[0]?.path).toEqual(['assets', 1])
      expect(problems[0]?.message).toBe(`Asset ${ASSET} has an ID that another asset has`)
    })

    it('keeps the path of the ID for an asset ID of a wrong form', () => {
      const problems = errors(withAssets([asset(), asset([], ENT)]))
      expect(problems.map((problem) => problem.path)).toEqual([['assets', 1, 'id']])
    })

    it('does not share an array with the input', () => {
      const input = withAssets([asset()])
      const result = validateModel(input)
      expect(result.ok && result.model.assets).not.toBe(input.assets)
    })

    it('names the index for an asset that is not an object', () => {
      const problems = errors(withAssets(['x']))
      expect(problems).toHaveLength(1)
      expect(problems[0]?.path).toEqual(['assets', 0])
      expect(problems[0]?.message).toBe('Asset 0 is not an object')
    })

    it('names the asset for a `components` value that is not a list', () => {
      const problems = errors(withAssets([asset({})]))
      expect(problems).toHaveLength(1)
      expect(problems[0]?.path).toEqual(['assets', 0, 'components'])
      expect(problems[0]?.message).toContain(`Asset ${ASSET}`)
    })

    it('names the asset and the index for a component that is not an object', () => {
      const problems = errors(withAssets([asset([component({}, CT, { id: CA }), 'x'])]))
      expect(problems).toHaveLength(1)
      expect(problems[0]?.path).toEqual(['assets', 0, 'components', 1])
      expect(problems[0]?.message).toContain(`Asset ${ASSET}`)
    })

    it('names the asset and the component for a component with no fields record', () => {
      const bare = { id: CA, type: CT, enabled: true }
      const problems = errors(withAssets([asset([bare])]))
      expect(problems).toHaveLength(1)
      expect(problems[0]?.path).toEqual(['assets', 0, 'components', 0, 'fields'])
      expect(problems[0]?.message).toContain(`Asset ${ASSET}`)
      expect(problems[0]?.message).toContain(CA)
    })

    it('names the asset and the key for a field that is not declared', () => {
      const problems = errors(withAssets([asset([component({ [FLD2]: 'x' }, CT, { id: CA })])]))
      expect(problems).toHaveLength(1)
      expect(problems[0]?.path).toEqual(['assets', 0, 'components', 0, 'fields', FLD2])
      expect(problems[0]?.message).toContain(`Asset ${ASSET}`)
      expect(problems[0]?.message).toContain(FLD2)
    })
  })

  describe('IDs', () => {
    it('names the asset and the prefix a_ for an asset with the ID of an entity', () => {
      const problems = errors(withAssets([asset([], ENT)]))
      expect(problems).toHaveLength(1)
      expect(problems[0]?.path).toEqual(['assets', 0, 'id'])
      expect(problems[0]?.message).toBe(
        `Asset ${ENT} has the ID "${ENT}" with the prefix "e_", but the prefix "a_" is necessary`,
      )
    })

    it('names the prefix e_ for an entity with the ID of an asset', () => {
      const problems = errors({ definitions: [appBar()], entities: [entity([], ASSET)] })
      expect(problems[0]?.message).toContain('the prefix "e_" is necessary')
    })

    it('names the asset and the ID for a component of an entity and a component of an asset with one ID', () => {
      const problems = errors(
        withAssets(
          [asset([component({ [FLD]: 'a' }, CT, { id: CE })])],
          [entity([component({ [FLD]: 'b' }, CT, { id: CE })])],
        ),
      )
      expect(problems).toHaveLength(1)
      expect(problems[0]?.path).toEqual(['assets', 0, 'components', 0, 'id'])
      expect(problems[0]?.message).toBe(
        `Component ${CE} of Asset ${ASSET} has the ID "${CE}", which another component of the model has`,
      )
    })
  })

  describe('the flag enabled', () => {
    it('keeps enabled: false for a disabled asset and gives true to its components', () => {
      const result = validateModel(withAssets([asset(undefined, ASSET, { enabled: false })]))
      expect(result.ok && result.model.assets[0]?.enabled).toBe(false)
      expect(result.ok && result.model.assets[0]?.components[0]?.enabled).toBe(true)
    })

    it('names the asset and `enabled` for a flag that is not a boolean', () => {
      const problems = errors(withAssets([asset(undefined, ASSET, { enabled: 'no' })]))
      expect(problems).toHaveLength(1)
      expect(problems[0]?.path).toEqual(['assets', 0, 'enabled'])
      expect(problems[0]?.message).toContain(`Asset ${ASSET}`)
    })

    it('names the component and `enabled` for a component flag that is not a boolean', () => {
      const problems = errors(withAssets([asset([component({}, CT, { id: CA, enabled: 'no' })])]))
      expect(problems).toHaveLength(1)
      expect(problems[0]?.path).toEqual(['assets', 0, 'components', 0, 'enabled'])
      expect(problems[0]?.message).toContain(CA)
    })
  })

  describe('references from an asset', () => {
    const refType = {
      id: CT2,
      label: 'Link',
      fields: [{ id: REF, label: 'target', type: 'reference' }],
    }
    const link = (target: string) => component({ [REF]: target }, CT2, { id: CA })

    it('accepts a reference field of an asset that names an entity', () => {
      const result = validateModel({
        definitions: [appBar(), refType],
        entities: [entity()],
        assets: [asset([link(ENT)])],
      })
      expect(result.ok).toBe(true)
    })

    it('names the asset for a reference to an entity that does not exist', () => {
      const problems = errors({ definitions: [appBar(), refType], entities: [entity()], assets: [asset([link(ENT2)])] })
      expect(problems).toHaveLength(1)
      expect(problems[0]?.path).toEqual(['assets', 0, 'components', 0, 'fields', REF])
      expect(problems[0]?.message).toBe(
        `Asset ${ASSET} has the field "target" of "Link", which refers to the entity "${ENT2}", and no entity has that ID`,
      )
    })

    it('names the asset and the prefix e_ for a reference with an ID of a component', () => {
      const problems = errors({ definitions: [appBar(), refType], entities: [entity()], assets: [asset([link(C1)])] })
      expect(problems).toHaveLength(1)
      expect(problems[0]?.path).toEqual(['assets', 0, 'components', 0, 'fields', REF])
      expect(problems[0]?.message).toContain(`Asset ${ASSET}`)
      expect(problems[0]?.message).toContain('"e_" is necessary')
    })

    describe('a reference list of an asset', () => {
      const listType = { id: CT2, label: 'Group', fields: [{ id: REF, label: 'members', type: 'reference-list' }] }
      const group = (members: unknown[]) => component({ [REF]: members }, CT2, { id: CA })
      const check = (members: unknown[]) =>
        errors({ definitions: [appBar(), listType], entities: [entity()], assets: [asset([group(members)])] })

      it('names the index for an item that repeats an earlier item', () => {
        const problems = check([ENT, ENT])
        expect(problems).toHaveLength(1)
        expect(problems[0]?.path).toEqual(['assets', 0, 'components', 0, 'fields', REF, 1])
        expect(problems[0]?.message).toContain(`Asset ${ASSET}`)
        expect(problems[0]?.message).toContain('repeats')
      })

      it('names the index for an item that is not an entity ID', () => {
        const problems = check([ENT, C1])
        expect(problems).toHaveLength(1)
        expect(problems[0]?.path).toEqual(['assets', 0, 'components', 0, 'fields', REF, 1])
        expect(problems[0]?.message).toContain('"e_" is necessary')
      })
    })

    describe('a component field and an asset field of an asset', () => {
      const useType = {
        id: CT2,
        label: 'Use',
        fields: [
          { id: REF, label: 'part', type: 'component' },
          { id: FLD2, label: 'icon', type: 'asset' },
        ],
      }
      const check = (fields: Record<string, unknown>) =>
        errors({
          definitions: [appBar(), useType],
          entities: [],
          assets: [asset([component(fields, CT2, { id: CA })])],
        })

      it('names the prefix c_ for a component field with an ID that is not a component ID', () => {
        const problems = check({ [REF]: ENT })
        expect(problems).toHaveLength(1)
        expect(problems[0]?.path).toEqual(['assets', 0, 'components', 0, 'fields', REF])
        expect(problems[0]?.message).toContain('"c_" is necessary')
      })

      it('names the prefix a_ for an asset field with an ID that is not an asset ID', () => {
        const problems = check({ [FLD2]: ENT })
        expect(problems).toHaveLength(1)
        expect(problems[0]?.path).toEqual(['assets', 0, 'components', 0, 'fields', FLD2])
        expect(problems[0]?.message).toContain('"a_" is necessary')
      })
    })
  })
})

describe('validateModel: bytes and asset fields', () => {
  const ASSET = 'a_5f0e1d2c-3b4a-4c5d-9e8f-7a6b5c4d3e2f'
  const ASSET2 = 'a_6a1f2e3d-4c5b-4d6e-8f9a-0b1c2d3e4f5a'
  const CA = 'c_9d8c7b6a-5f4e-4d3c-8b2a-1f0e9d8c7b6a'
  const CB = 'c_0e9d8c7b-6a5f-4e4d-9c3b-2a1f0e9d8c7b'
  const CC = 'c_1f0e9d8c-7b6a-4f5e-8d4c-3b2a1f0e9d8c'
  const IMAGE = 'ct_0b6c1f4e-2d3a-4e5f-8a9b-1c2d3e4f5a6b'
  const PICTURE = 'ct_2c3d4e5f-6a7b-4c8d-9e0f-1a2b3c4d5e6f'
  const BYTES = 'fld_1a2b3c4d-5e6f-4a7b-8c9d-0e1f2a3b4c5d'
  const USE = 'fld_3d4e5f6a-7b8c-4d9e-8f0a-1b2c3d4e5f6a'
  const HASH = 'sha256-e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855'

  const bytesField = (extra: Record<string, unknown> = { accept: ['image/*'] }) => ({
    id: BYTES,
    label: 'bytes',
    type: 'bytes',
    ...extra,
  })
  const imageType = (extra?: Record<string, unknown>) => ({ id: IMAGE, label: 'Image', fields: [bytesField(extra)] })
  const pictureType = (extra: Record<string, unknown> = { requires: IMAGE }) => ({
    id: PICTURE,
    label: 'Picture',
    fields: [{ id: USE, label: 'image', type: 'asset', ...extra }],
  })
  const image = (value: unknown, id = CA, extra: Record<string, unknown> = {}) => ({
    id,
    type: IMAGE,
    fields: { [BYTES]: value },
    ...extra,
  })
  const picture = (value: unknown, id = CB) => ({ id, type: PICTURE, fields: { [USE]: value } })
  const assetOf = (components: unknown[], id = ASSET) => ({ id, components })
  const data = (definitions: unknown[], entities: unknown[], assets: unknown[]) => ({
    definitions,
    entities,
    assets,
  })

  describe('a value of a bytes field is a content hash', () => {
    it('accepts a content hash in an asset and in an entity', () => {
      const result = validateModel(
        data([imageType()], [{ id: ENT, components: [image(HASH, CC)] }], [assetOf([image(HASH)])]),
      )
      expect(result.ok).toBe(true)
      if (result.ok) {
        expect(result.model.assets[0]?.components[0]?.fields).toEqual({ [BYTES]: HASH })
        expect(result.model.entities[0]?.components[0]?.fields).toEqual({ [BYTES]: HASH })
      }
    })

    it('names the asset, the field, and the form for a hash in uppercase', () => {
      const value = `sha256-${HASH.slice(7).toUpperCase()}`
      const problems = errors(data([imageType()], [], [assetOf([image(value)])]))
      expect(problems).toHaveLength(1)
      expect(problems[0]?.path).toEqual(['assets', 0, 'components', 0, 'fields', BYTES])
      expect(problems[0]?.message).toBe(
        `Asset ${ASSET} has the value "${value}" for the field "bytes" of "Image", which is not "sha256-" and 64 hexadecimal digits in lowercase`,
      )
    })

    it('names the entity for a hash in uppercase in a component of an entity', () => {
      const problems = errors(data([imageType()], [{ id: ENT, components: [image(HASH.toUpperCase())] }], []))
      expect(problems[0]?.path).toEqual(['entities', 0, 'components', 0, 'fields', BYTES])
      expect(problems[0]?.message).toContain(`Entity ${ENT} has the value`)
    })

    it('names the field and the type bytes for a number', () => {
      const problems = errors(data([imageType()], [], [assetOf([image(42)])]))
      expect(problems).toHaveLength(1)
      expect(problems[0]?.path).toEqual(['assets', 0, 'components', 0, 'fields', BYTES])
      expect(problems[0]?.message).toBe(
        `Asset ${ASSET} has the value 42 for the field "bytes" of "Image", but the type of the field is "bytes"`,
      )
    })

    it('refuses a hash of 8 digits', () => {
      const problems = errors(data([imageType()], [], [assetOf([image('sha256-e3b0c442')])]))
      expect(problems).toHaveLength(1)
    })

    it('does not check that bytes with the hash exist', () => {
      const other = `sha256-${'0'.repeat(64)}`
      expect(validateModel(data([imageType()], [], [assetOf([image(other)])])).ok).toBe(true)
    })
  })

  describe('a bytes field has a list of the media types that it accepts', () => {
    it('keeps accept in the validated model', () => {
      const result = validateModel(data([imageType({ accept: ['image/*', 'audio/ogg'] })], [], []))
      expect(result.ok && result.model.definitions[0]?.fields[0]).toEqual({
        id: BYTES,
        label: 'bytes',
        type: 'bytes',
        accept: ['image/*', 'audio/ogg'],
      })
    })

    it('names the field and accept when accept is missing', () => {
      const problems = errors(data([imageType({})], [], []))
      expect(problems).toHaveLength(1)
      expect(problems[0]?.path).toEqual(['definitions', 0, 'fields', 0, 'accept'])
      expect(problems[0]?.message).toBe(
        'Field "bytes" of Component type "Image" has the type "bytes" and no `accept` list with one media type or more',
      )
    })

    it('names the field and accept when accept is empty', () => {
      const problems = errors(data([imageType({ accept: [] })], [], []))
      expect(problems[0]?.path).toEqual(['definitions', 0, 'fields', 0, 'accept'])
      expect(problems[0]?.message).toContain('no `accept` list with one media type or more')
    })

    it('names the field and accept when accept is not a list', () => {
      const problems = errors(data([imageType({ accept: 'image/*' })], [], []))
      expect(problems[0]?.path).toEqual(['definitions', 0, 'fields', 0, 'accept'])
    })

    it.each([['image'], ['*/png'], ['Image/PNG']])('names the index of the media type %s', (bad) => {
      const problems = errors(data([imageType({ accept: ['image/png', bad] })], [], []))
      expect(problems).toHaveLength(1)
      expect(problems[0]?.path).toEqual(['definitions', 0, 'fields', 0, 'accept', 1])
      expect(problems[0]?.message).toBe(
        `Field "bytes" of Component type "Image" has the media type "${bad}" in \`accept\`, which is not "<type>/<subtype>", "<type>/*", or "*/*" in lowercase`,
      )
    })

    it('names a media type that is not a string', () => {
      const problems = errors(data([imageType({ accept: [7] })], [], []))
      expect(problems[0]?.path).toEqual(['definitions', 0, 'fields', 0, 'accept', 0])
      expect(problems[0]?.message).toContain('has the media type 7 in `accept`')
    })
  })

  describe('a value of an asset field is the ID of an asset', () => {
    const types = [imageType(), pictureType()]

    it('accepts an entity that uses an asset', () => {
      const result = validateModel(data(types, [{ id: ENT, components: [picture(ASSET)] }], [assetOf([image(HASH)])]))
      expect(result.ok).toBe(true)
      expect(result.ok && result.model.entities[0]?.components[0]?.fields).toEqual({ [USE]: ASSET })
    })

    it('names the entity, the field, and the ID for an ID that no asset has', () => {
      const missing = 'a_00000000-0000-4000-8000-000000000000'
      const problems = errors(data(types, [{ id: ENT, components: [picture(missing)] }], [assetOf([image(HASH)])]))
      expect(problems).toHaveLength(1)
      expect(problems[0]?.path).toEqual(['entities', 0, 'components', 0, 'fields', USE])
      expect(problems[0]?.message).toBe(
        `Entity ${ENT} has the field "image" of "Picture", which refers to the asset "${missing}", and no asset has that ID`,
      )
    })

    it('names the field and the prefix a_ for the ID of an entity', () => {
      const problems = errors(data(types, [{ id: ENT, components: [picture(ENT)] }], [assetOf([image(HASH)])]))
      expect(problems).toHaveLength(1)
      expect(problems[0]?.path).toEqual(['entities', 0, 'components', 0, 'fields', USE])
      expect(problems[0]?.message).toBe(
        `Entity ${ENT} has the field "image" of "Picture", which has the ID "${ENT}" with the prefix "e_", but the prefix "a_" is necessary`,
      )
    })

    it('names the ID that is not an ID', () => {
      const problems = errors(data(types, [{ id: ENT, components: [picture('ring')] }], [assetOf([image(HASH)])]))
      expect(problems[0]?.message).toBe(
        `Entity ${ENT} has the field "image" of "Picture", which has the ID "ring", which is not "a_" and a UUID in lowercase`,
      )
    })

    it('accepts an asset that names another asset', () => {
      const result = validateModel(
        data(types, [], [assetOf([image(HASH)], ASSET2), assetOf([picture(ASSET2, CC)], ASSET)]),
      )
      expect(result.ok).toBe(true)
    })

    it('accepts an asset that names itself', () => {
      const result = validateModel(data([pictureType({})], [], [assetOf([picture(ASSET)])]))
      expect(result.ok).toBe(true)
    })

    it('names the asset for an asset that names no asset', () => {
      const missing = 'a_00000000-0000-4000-8000-000000000000'
      const problems = errors(data([pictureType({})], [], [assetOf([picture(missing)])]))
      expect(problems[0]?.path).toEqual(['assets', 0, 'components', 0, 'fields', USE])
      expect(problems[0]?.message).toContain(`Asset ${ASSET} has the field "image" of "Picture", which refers to`)
    })
  })

  describe('an asset field can require a component type', () => {
    it('accepts an asset with the required component and keeps requires', () => {
      const result = validateModel(
        data([imageType(), pictureType()], [{ id: ENT, components: [picture(ASSET)] }], [assetOf([image(HASH)])]),
      )
      expect(result.ok && result.model.definitions[1]?.fields[0]).toEqual({
        id: USE,
        label: 'image',
        type: 'asset',
        requires: IMAGE,
      })
    })

    it('names the entity, the field, the asset, and the label for an asset with no such component', () => {
      const problems = errors(
        data(
          [imageType(), pictureType(), appBar()],
          [{ id: ENT, components: [picture(ASSET)] }],
          [assetOf([component({ [FLD]: 'x' }, CT, { id: CC })])],
        ),
      )
      expect(problems).toHaveLength(1)
      expect(problems[0]?.path).toEqual(['entities', 0, 'components', 0, 'fields', USE])
      expect(problems[0]?.message).toBe(
        `Entity ${ENT} has the field "image" of "Picture", which refers to the asset "${ASSET}", which has no component of the type "Image"`,
      )
    })

    it('accepts a disabled component and a disabled asset', () => {
      const result = validateModel(
        data(
          [imageType(), pictureType()],
          [{ id: ENT, components: [picture(ASSET)] }],
          [{ id: ASSET, enabled: false, components: [image(HASH, CA, { enabled: false })] }],
        ),
      )
      expect(result.ok).toBe(true)
    })

    it('names the field and requires for a component type that is not defined', () => {
      const missing = 'ct_00000000-0000-4000-8000-000000000000'
      const problems = errors(data([pictureType({ requires: missing })], [], []))
      expect(problems).toHaveLength(1)
      expect(problems[0]?.path).toEqual(['definitions', 0, 'fields', 0, 'requires'])
      expect(problems[0]?.message).toBe(
        `Field "image" of Component type "Picture" requires the component type "${missing}", which is not defined`,
      )
    })

    it('names the requires problems in the order of the definitions', () => {
      const first = 'ct_00000000-0000-4000-8000-000000000001'
      const second = 'ct_00000000-0000-4000-8000-000000000002'
      const other = { ...pictureType({ requires: second }), id: CT3, label: 'Photo' }
      const problems = errors(data([pictureType({ requires: first }), other], [], []))
      expect(problems.map((problem) => problem.path)).toEqual([
        ['definitions', 0, 'fields', 0, 'requires'],
        ['definitions', 1, 'fields', 0, 'requires'],
      ])
    })

    it('accepts requires for a component type that the definitions list later', () => {
      expect(validateModel(data([pictureType(), imageType()], [], [])).ok).toBe(true)
    })

    it('names requires when it is not a string', () => {
      const problems = errors(data([pictureType({ requires: 5 })], [], []))
      expect(problems[0]?.path).toEqual(['definitions', 0, 'fields', 0, 'requires'])
    })
  })

  describe('the keys accept and requires belong to their field types', () => {
    it('names the field, accept, and the type bytes for a string field with accept', () => {
      const bad = {
        id: CT,
        label: 'AppBar',
        fields: [{ id: FLD, label: 'title', type: 'string', accept: ['image/*'] }],
      }
      const problems = errors(data([bad], [], []))
      expect(problems).toHaveLength(1)
      expect(problems[0]?.path).toEqual(['definitions', 0, 'fields', 0, 'accept'])
      expect(problems[0]?.message).toBe(
        'Field "title" of Component type "AppBar" has `accept`, but only a field of the type "bytes" has it',
      )
    })

    it('names the field, requires, and the type asset for a reference field with requires', () => {
      const bad = { id: CT, label: 'AppBar', fields: [{ id: FLD, label: 'owner', type: 'reference', requires: IMAGE }] }
      const problems = errors(data([bad], [], []))
      expect(problems).toHaveLength(1)
      expect(problems[0]?.path).toEqual(['definitions', 0, 'fields', 0, 'requires'])
      expect(problems[0]?.message).toBe(
        'Field "owner" of Component type "AppBar" has `requires`, but only a field of the type "asset", "asset-list", "component", or "component-list" has it',
      )
    })

    it('refuses accept on an asset field and requires on a bytes field', () => {
      const a = errors(data([pictureType({ accept: ['image/*'] })], [], []))
      expect(a[0]?.path).toEqual(['definitions', 0, 'fields', 0, 'accept'])
      const b = errors(data([imageType({ accept: ['image/*'], requires: IMAGE })], [], []))
      expect(b[0]?.path).toEqual(['definitions', 0, 'fields', 0, 'requires'])
    })

    it('leaves accept and requires out of the other fields', () => {
      const result = validateModel(data([appBar()], [], []))
      expect(result.ok && result.model.definitions[0]?.fields[0]).toEqual({ id: FLD, label: 'title', type: 'string' })
      expect(result.ok && 'accept' in (result.model.definitions[0]?.fields[0] ?? {})).toBe(false)
    })

    it('leaves requires out of an asset field that has none', () => {
      const result = validateModel(data([pictureType({})], [], []))
      expect(result.ok && 'requires' in (result.model.definitions[0]?.fields[0] ?? {})).toBe(false)
    })

    it('does not share the accept array with the input', () => {
      const accept = ['image/*']
      const result = validateModel(data([imageType({ accept })], [], []))
      accept.push('audio/*')
      expect(result.ok && result.model.definitions[0]?.fields[0]?.accept).toEqual(['image/*'])
    })
  })
})

describe('validateModel: component fields', () => {
  const TARGET = 'fld_6a7b8c9d-0e1f-4a2b-8c3d-4e5f6a7b8c9d'
  const GEN = 'ct_2b3c4d5e-6f7a-4b8c-9d0e-1f2a3b4c5d6e'
  const OWNER_ASSET = 'a_5f0e1d2c-3b4a-4c5d-9e8f-7a6b5c4d3e2f'
  const CASSET = 'c_9d8c7b6a-5f4e-4d3c-8b2a-1f0e9d8c7b6a'
  const CSELF = 'c_4d5e6f7a-8b9c-4d0e-9f1a-3b4c5d6e7f8a'
  const NONE = 'c_00000000-0000-4000-8000-000000000000'
  const REQ = [{ name: 'image', type: 'bytes', accept: 'image/*' }]
  const thing = 'Field "target" of Component type "Generator"'
  const base = ['definitions', 0, 'fields', 0, 'requires']

  const generator = (extra: Record<string, unknown> = {}) => ({
    id: GEN,
    label: 'Generator',
    fields: [{ id: TARGET, label: 'target', type: 'component', ...extra }],
  })
  const holder = (value: unknown, id = CSELF) => ({ id, type: GEN, fields: { [TARGET]: value } })
  const withValue = (value: unknown) => ({
    definitions: [generator()],
    entities: [{ id: ENT, components: [holder(value)] }],
  })
  const defs = (requires: unknown) => ({ definitions: [generator({ requires })], entities: [] })

  describe('requires belongs to its field type', () => {
    it('refuses requires on a string field with the new text', () => {
      const bad = { id: CT, label: 'AppBar', fields: [{ id: FLD, label: 'title', type: 'string', requires: [] }] }
      const problems = errors({ definitions: [bad], entities: [] })
      expect(problems[0]?.message).toBe(
        'Field "title" of Component type "AppBar" has `requires`, but only a field of the type "asset", "asset-list", "component", or "component-list" has it',
      )
    })

    it('refuses a list on an asset field', () => {
      const bad = {
        id: CT,
        label: 'AppBar',
        fields: [{ id: FLD, label: 'pic', type: 'asset', requires: [{ name: 'image', type: 'bytes' }] }],
      }
      const problems = errors({ definitions: [bad], entities: [] })
      expect(problems[0]?.path).toEqual(base)
      expect(problems[0]?.message).toContain('requires the component type')
    })

    it('keeps the list in the validated model', () => {
      const result = validateModel(defs(REQ))
      expect(result.ok && result.model.definitions[0]?.fields[0]?.requires).toEqual(REQ)
    })

    it('accepts an empty list and no requires', () => {
      expect(validateModel(defs([])).ok).toBe(true)
      expect(validateModel({ definitions: [generator()], entities: [] }).ok).toBe(true)
    })

    it('does not share the list with the input', () => {
      const requires = [{ name: 'image', type: 'bytes' }]
      const result = validateModel(defs(requires))
      requires[0].name = 'other'
      expect(result.ok && result.model.definitions[0]?.fields[0]?.requires).toEqual([{ name: 'image', type: 'bytes' }])
    })
  })

  describe('the list requires', () => {
    it('refuses a value that is not a list', () => {
      const problems = errors(defs('image'))
      expect(problems).toHaveLength(1)
      expect(problems[0]?.path).toEqual(base)
      expect(problems[0]?.message).toBe(`${thing} has the type "component" and \`requires\` that is not a list`)
    })

    it('refuses an item that is not an object', () => {
      const problems = errors(defs(['image']))
      expect(problems[0]?.path).toEqual([...base, 0])
      expect(problems[0]?.message).toBe(`${thing} has the item 0 of \`requires\`, which is not an object`)
    })

    it('refuses a name that is not a prop name', () => {
      for (const name of ['the image', '2d']) {
        const problems = errors(defs([{ name, type: 'string' }]))
        expect(problems[0]?.path).toEqual([...base, 0, 'name'])
        expect(problems[0]?.message).toBe(
          `${thing} has the name "${name}" at the index 0 of \`requires\`, which is not a letter and then letters and digits`,
        )
      }
    })

    it('refuses a name that is not a string', () => {
      const problems = errors(defs([{ name: 5, type: 'string' }]))
      expect(problems[0]?.message).toContain('has the name 5 at the index 0')
    })

    it('refuses a name two times', () => {
      const problems = errors(
        defs([
          { name: 'image', type: 'string' },
          { name: 'image', type: 'number' },
        ]),
      )
      expect(problems).toHaveLength(1)
      expect(problems[0]?.path).toEqual([...base, 1, 'name'])
      expect(problems[0]?.message).toBe(`${thing} has the name "image" two times in \`requires\``)
    })

    it('refuses a type that is not known, and accepts component', () => {
      const problems = errors(defs([{ name: 'a', type: 'date' }]))
      expect(problems[0]?.path).toEqual([...base, 0, 'type'])
      expect(problems[0]?.message).toBe(
        `${thing} has the type "date" at the index 0 of \`requires\`, but the types are "string", "number", "boolean", "reference", "reference-list", "bytes", "asset", "asset-list", "image-list", "component", "component-list"`,
      )
      expect(validateModel(defs([{ name: 'a', type: 'component' }])).ok).toBe(true)
    })

    it('accepts a requirement of an image', () => {
      expect(validateModel(defs(REQ)).ok).toBe(true)
    })
  })

  describe('accept of an item', () => {
    it('refuses accept on an item that is not bytes', () => {
      const problems = errors(defs([{ name: 'image', type: 'string', accept: 'image/*' }]))
      expect(problems[0]?.path).toEqual([...base, 0, 'accept'])
      expect(problems[0]?.message).toBe(
        `${thing} has \`accept\` at the index 0 of \`requires\`, but only an item of the type "bytes" has it`,
      )
    })

    it('refuses a media type of the wrong form', () => {
      const problems = errors(defs([{ name: 'image', type: 'bytes', accept: 'image' }]))
      expect(problems[0]?.path).toEqual([...base, 0, 'accept'])
      expect(problems[0]?.message).toBe(
        `${thing} has the media type "image" at the index 0 of \`requires\`, which is not "<type>/<subtype>", "<type>/*", or "*/*" in lowercase`,
      )
    })

    it('accepts the three forms and no accept', () => {
      for (const accept of ['image/png', 'image/*', '*/*', undefined]) {
        const item = accept === undefined ? { name: 'a', type: 'bytes' } : { name: 'a', type: 'bytes', accept }
        expect(validateModel(defs([item])).ok).toBe(true)
      }
    })
  })

  describe('a value of a component field', () => {
    it('names the entity and the prefix for the ID of an entity', () => {
      const problems = errors(withValue(ENT2))
      expect(problems).toHaveLength(1)
      expect(problems[0]?.path).toEqual(['entities', 0, 'components', 0, 'fields', TARGET])
      expect(problems[0]?.message).toBe(
        `Entity ${ENT} has the field "target" of "Generator", which has the ID "${ENT2}" with the prefix "e_", but the prefix "c_" is necessary`,
      )
    })

    it('refuses a value of the wrong form', () => {
      const problems = errors(withValue('c_nope'))
      expect(problems[0]?.message).toBe(
        `Entity ${ENT} has the field "target" of "Generator", which has the ID "c_nope", which is not "c_" and a UUID in lowercase`,
      )
    })

    it('refuses a value that is not a string', () => {
      const problems = errors(withValue(42))
      expect(problems[0]?.message).toBe(
        `Entity ${ENT} has the value 42 for the field "target" of "Generator", but the type of the field is "component"`,
      )
    })

    it('accepts the ID of its own component and keeps the value', () => {
      const result = validateModel(withValue(CSELF))
      expect(result.ok && result.model.entities[0]?.components[0]?.fields[TARGET]).toBe(CSELF)
    })

    it('accepts the ID of a component of an asset', () => {
      const result = validateModel({
        definitions: [generator()],
        entities: [{ id: ENT, components: [holder(CASSET)] }],
        assets: [{ id: OWNER_ASSET, components: [{ id: CASSET, type: GEN, fields: {} }] }],
      })
      expect(result.ok).toBe(true)
    })

    it('accepts a value that names no component', () => {
      const result = validateModel(withValue(NONE))
      expect(result.ok && result.model.entities[0]?.components[0]?.fields[TARGET]).toBe(NONE)
    })
  })

  describe('a reference that is not valid is a warning', () => {
    const SPRITE = 'ct_7c1e2d3f-4a5b-4c6d-8e7f-9a0b1c2d3e4f'
    const IMAGE = 'fld_8d2f3e4a-5b6c-4d7e-9f8a-0b1c2d3e4f5a'
    const spriteType = (label = 'image', accept: string[] = ['image/*']) => ({
      id: SPRITE,
      label: 'Sprite',
      fields: [{ id: IMAGE, label, type: 'bytes', accept }],
    })
    const spriteAsset = (enabled = true) => ({
      id: OWNER_ASSET,
      enabled,
      components: [{ id: CASSET, type: SPRITE, enabled, fields: {} }],
    })
    const warnings = (data: unknown, targets?: Model[]) => {
      const result = validateModel(data, { targets })
      if (!result.ok) {
        throw new Error(`expected a correct model: ${JSON.stringify(result.problems)}`)
      }
      return result.warnings
    }
    const productModel = () => {
      const result = validateModel({ definitions: [spriteType()], entities: [], assets: [spriteAsset()] })
      if (!result.ok) {
        throw new Error('the product is not correct')
      }
      return result.model
    }
    const workbench = (
      requires: unknown,
      value: unknown = CASSET,
      definitions: unknown[] = [generator({ requires })],
    ) => ({
      definitions,
      entities: [{ id: ENT, components: [holder(value)] }],
    })

    it('warns with the entity, the field, and the ID when no component has the ID', () => {
      const list = warnings(withValue(NONE))
      expect(list).toEqual([
        {
          severity: 'warning',
          message: `Entity ${ENT} has the field "target" of "Generator", which refers to the component "${NONE}", and no component has that ID`,
          path: ['entities', 0, 'components', 0, 'fields', TARGET],
        },
      ])
    })

    it('warns with the first item that the target does not meet', () => {
      const data = {
        definitions: [spriteType('picture'), generator({ requires: REQ })],
        entities: [{ id: ENT, components: [holder(CASSET)] }],
        assets: [spriteAsset()],
      }
      expect(warnings(data)).toEqual([
        {
          severity: 'warning',
          message: `Entity ${ENT} has the field "target" of "Generator", which refers to the component "${CASSET}" of the type "Sprite", which has no field "image" of the type "bytes" that accepts "image/*"`,
          path: ['entities', 0, 'components', 0, 'fields', TARGET],
        },
      ])
    })

    it('names an item with no accept without the media type', () => {
      const data = {
        definitions: [spriteType('picture'), generator({ requires: [{ name: 'image', type: 'bytes' }] })],
        entities: [{ id: ENT, components: [holder(CASSET)] }],
        assets: [spriteAsset()],
      }
      expect(warnings(data)[0]?.message).toMatch(/which has no field "image" of the type "bytes"$/)
    })

    it('gives no warning for a target that meets the requirement', () => {
      const data = {
        definitions: [spriteType(), generator({ requires: REQ })],
        entities: [{ id: ENT, components: [holder(CASSET)] }],
        assets: [spriteAsset()],
      }
      expect(warnings(data)).toEqual([])
    })

    it('gives no warning for a target with a field whose prop name is the item', () => {
      const tile = {
        id: SPRITE,
        label: 'Room',
        fields: [{ id: IMAGE, label: 'Tile size', type: 'number' }],
      }
      const data = {
        definitions: [tile, generator({ requires: [{ name: 'tileSize', type: 'number' }] })],
        entities: [{ id: ENT, components: [holder(CASSET)] }],
        assets: [spriteAsset()],
      }
      expect(warnings(data)).toEqual([])
    })

    it('gives no warning for a disabled target', () => {
      const data = {
        definitions: [spriteType(), generator({ requires: REQ })],
        entities: [{ id: ENT, components: [holder(CASSET)] }],
        assets: [spriteAsset(false)],
      }
      expect(warnings(data)).toEqual([])
    })

    it('warns for a disabled target that does not meet the requirement', () => {
      const data = {
        definitions: [spriteType('picture'), generator({ requires: REQ })],
        entities: [{ id: ENT, components: [holder(CASSET)] }],
        assets: [spriteAsset(false)],
      }
      expect(warnings(data)).toHaveLength(1)
    })

    it('warns for a reference of a component of an asset, with the path and the text of the asset', () => {
      const data = {
        definitions: [generator()],
        entities: [],
        assets: [{ id: OWNER_ASSET, components: [holder(NONE, CASSET)] }],
      }
      expect(warnings(data)).toEqual([
        {
          severity: 'warning',
          message: `Asset ${OWNER_ASSET} has the field "target" of "Generator", which refers to the component "${NONE}", and no component has that ID`,
          path: ['assets', 0, 'components', 0, 'fields', TARGET],
        },
      ])
    })

    it('keeps the value and the model correct', () => {
      const result = validateModel(withValue(NONE))
      expect(result.ok && result.model.entities[0]?.components[0]?.fields[TARGET]).toBe(NONE)
    })

    it('gives the warnings in the order of the values, before the label warnings', () => {
      const second = 'e_bbbbbbbb-cccc-4ddd-8eee-ffffffffffff'
      const data = {
        definitions: [generator(), { ...generator(), id: 'ct_99999999-6f7a-4b8c-9d0e-1f2a3b4c5d6e' }],
        entities: [
          { id: ENT, components: [holder(NONE)] },
          { id: second, components: [holder(NONE, 'c_5e6f7a8b-9c0d-4e1f-8a2b-4c5d6e7f8a9b')] },
        ],
      }
      expect(warnings(data).map((warning) => warning.path)).toEqual([
        ['entities', 0, 'components', 0, 'fields', TARGET],
        ['entities', 1, 'components', 0, 'fields', TARGET],
        ['definitions', 1, 'label'],
      ])
    })

    it('finds a target in the targets', () => {
      expect(warnings(workbench(REQ), [productModel()])).toEqual([])
    })

    it('warns with no targets', () => {
      const list = warnings(workbench(REQ))
      expect(list).toHaveLength(1)
      expect(list[0]?.message).toContain(`refers to the component "${CASSET}", and no component has that ID`)
    })

    it('warns when the target in the targets does not meet the requirement', () => {
      const result = validateModel({ definitions: [spriteType('picture')], entities: [], assets: [spriteAsset()] })
      if (!result.ok) {
        throw new Error('the product is not correct')
      }
      expect(warnings(workbench(REQ), [result.model])[0]?.message).toContain('which has no field "image"')
    })

    it('finds a target in the own model before the targets', () => {
      const data = {
        definitions: [spriteType('picture'), generator({ requires: REQ })],
        entities: [{ id: ENT, components: [holder(CASSET)] }],
        assets: [spriteAsset()],
      }
      expect(warnings(data, [productModel()])).toHaveLength(1)
    })

    describe('a list of images and one image', () => {
      const LIST_TYPE = 'ct_0b6c1f4e-2d3a-4e5f-8a9b-1c2d3e4f5a6b'
      const LIST_FIELD = 'fld_1a2b3c4d-5e6f-4a7b-8c9d-0e1f2a3b4c5d'
      const targetType = (label: string, type: string) => ({
        id: LIST_TYPE,
        label: 'Frames',
        fields: [{ id: LIST_FIELD, label, type, ...(type === 'bytes' ? { accept: ['image/*'] } : {}) }],
      })
      const frames = (label: string, type: string, requires: unknown) => ({
        definitions: [targetType(label, type), generator({ requires })],
        entities: [{ id: ENT, components: [holder(CASSET)] }],
        assets: [{ id: OWNER_ASSET, components: [{ id: CASSET, type: LIST_TYPE, fields: {} }] }],
      })
      const LIST_ITEM = { name: 'images', type: 'image-list' }

      it('warns for a field of one image against a requirement of a list', () => {
        const list = warnings(frames('images', 'bytes', [LIST_ITEM]))
        expect(list).toHaveLength(1)
        expect(list[0]?.message).toBe(
          `Entity ${ENT} has the field "target" of "Generator", which refers to the component "${CASSET}" of the type "Frames", which has no field "images" of the type "image-list"`,
        )
      })

      it('warns for a field of a list against a requirement of one image', () => {
        const list = warnings(frames('image', 'image-list', REQ))
        expect(list).toHaveLength(1)
        expect(list[0]?.message).toBe(
          `Entity ${ENT} has the field "target" of "Generator", which refers to the component "${CASSET}" of the type "Frames", which has no field "image" of the type "bytes" that accepts "image/*"`,
        )
      })

      it('gives no warning for a field of a list against a requirement of a list', () => {
        expect(warnings(frames('images', 'image-list', [LIST_ITEM]))).toEqual([])
      })

      it('refuses accept on an item of the type image-list', () => {
        const problems = errors(frames('images', 'image-list', [{ ...LIST_ITEM, accept: 'image/*' }]))
        expect(problems).toHaveLength(1)
        expect(problems[0]?.path).toEqual(['definitions', 1, 'fields', 0, 'requires', 0, 'accept'])
        expect(problems[0]?.message).toContain('has `accept` at the index 0 of `requires`')
      })
    })
  })
})

describe('validateModel: asset-list fields', () => {
  const FIRST = 'a_5f0e1d2c-3b4a-4c5d-9e8f-7a6b5c4d3e2f'
  const SECOND = 'a_6a1f2e3d-4c5b-4d6e-8f9a-0b1c2d3e4f5a'
  const THIRD = 'a_7b2a3f4e-5d6c-4e7f-9a0b-1c2d3e4f5a6b'
  const NONE = 'a_00000000-0000-4000-8000-000000000000'
  const IMAGE = 'ct_0b6c1f4e-2d3a-4e5f-8a9b-1c2d3e4f5a6b'
  const GEN = 'ct_2c3d4e5f-6a7b-4c8d-9e0f-1a2b3c4d5e6f'
  const BYTES = 'fld_1a2b3c4d-5e6f-4a7b-8c9d-0e1f2a3b4c5d'
  const OUTPUTS = 'fld_3d4e5f6a-7b8c-4d9e-8f0a-1b2c3d4e5f6a'
  const HASH = 'sha256-e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855'
  const CG = 'c_9d8c7b6a-5f4e-4d3c-8b2a-1f0e9d8c7b6a'

  const imageType = {
    id: IMAGE,
    label: 'Image',
    fields: [{ id: BYTES, label: 'bytes', type: 'bytes', accept: ['image/*'] }],
  }
  const genType = (extra: Record<string, unknown> = {}) => ({
    id: GEN,
    label: 'Generator',
    fields: [{ id: OUTPUTS, label: 'outputs', type: 'asset-list', ...extra }],
  })
  const image = () => ({ id: componentId(), type: IMAGE, fields: { [BYTES]: HASH } })
  const asset = (id: string, withImage = true) => ({ id, components: withImage ? [image()] : [] })
  const generator = (value: unknown, id = ENT) => ({
    id,
    components: [{ id: CG, type: GEN, fields: value === undefined ? {} : { [OUTPUTS]: value } }],
  })
  const data = (
    value: unknown,
    extra: Record<string, unknown> = {},
    assets: unknown[] = [asset(FIRST), asset(SECOND)],
  ) => ({
    definitions: [imageType, genType(extra)],
    entities: [generator(value)],
    assets,
  })
  const THING = `Entity ${ENT} has the field "outputs" of "Generator", which`
  const PATH = ['entities', 0, 'components', 0, 'fields', OUTPUTS]

  describe('a value is a list of asset IDs', () => {
    it('accepts two assets and keeps the order', () => {
      const result = validateModel(data([SECOND, FIRST]))
      expect(result.ok && result.model.entities[0]?.components[0]?.fields).toEqual({ [OUTPUTS]: [SECOND, FIRST] })
    })

    it('accepts an empty list as a value that differs from no value', () => {
      const empty = validateModel(data([]))
      expect(empty.ok && empty.model.entities[0]?.components[0]?.fields).toEqual({ [OUTPUTS]: [] })
      const none = validateModel(data(undefined))
      expect(none.ok && none.model.entities[0]?.components[0]?.fields).toEqual({})
    })

    it('shares no array with the input', () => {
      const list = [FIRST]
      const result = validateModel(data(list))
      expect(result.ok && result.model.entities[0]?.components[0]?.fields[OUTPUTS]).not.toBe(list)
    })

    it('names the entity, the field, and the type for a value that is not a list', () => {
      const problems = errors(data(FIRST))
      expect(problems).toHaveLength(1)
      expect(problems[0]?.path).toEqual(PATH)
      expect(problems[0]?.message).toBe(
        `Entity ${ENT} has the value "${FIRST}" for the field "outputs" of "Generator", but the type of the field is "asset-list"`,
      )
    })

    it('names the prefix a_ for the ID of an entity at the index 0', () => {
      const problems = errors(data([ENT]))
      expect(problems).toHaveLength(1)
      expect(problems[0]?.path).toEqual([...PATH, 0])
      expect(problems[0]?.message).toBe(
        `${THING} has an item at the index 0 that has the ID "${ENT}" with the prefix "e_", but the prefix "a_" is necessary`,
      )
    })

    it('names the ID and the index for an item that no asset has', () => {
      const problems = errors(data([FIRST, NONE]))
      expect(problems).toHaveLength(1)
      expect(problems[0]?.path).toEqual([...PATH, 1])
      expect(problems[0]?.message).toBe(
        `${THING} has an item at the index 1 that refers to the asset "${NONE}", and no asset has that ID`,
      )
    })

    it('names the index of an ID that the list holds two times', () => {
      const problems = errors(data([FIRST, SECOND, FIRST]))
      expect(problems).toHaveLength(1)
      expect(problems[0]?.path).toEqual([...PATH, 2])
      expect(problems[0]?.message).toBe(
        `${THING} has an item at the index 2 that repeats the ID "${FIRST}" of an earlier item`,
      )
    })

    it('names the index of an item that is not a string', () => {
      const number = errors(data([FIRST, 7]))
      expect(number).toHaveLength(1)
      expect(number[0]?.path).toEqual([...PATH, 1])
      expect(number[0]?.message).toBe(`${THING} has an item at the index 1 that has an ID that is not a string`)
      const none = errors(data([null]))
      expect(none).toHaveLength(1)
      expect(none[0]?.path).toEqual([...PATH, 0])
      expect(none[0]?.message).toBe(`${THING} has an item at the index 0 that has an ID that is not a string`)
    })

    it('accepts a list in an asset that names itself', () => {
      const sheet = { id: FIRST, components: [{ id: CG, type: GEN, fields: { [OUTPUTS]: [FIRST] } }] }
      const result = validateModel({ definitions: [genType()], entities: [], assets: [sheet] })
      expect(result.ok).toBe(true)
    })
  })

  describe('requires', () => {
    it('accepts assets with the required component and keeps requires', () => {
      const result = validateModel(data([FIRST, SECOND], { requires: IMAGE }))
      expect(result.ok && result.model.definitions[1]?.fields[0]).toEqual({
        id: OUTPUTS,
        label: 'outputs',
        type: 'asset-list',
        requires: IMAGE,
      })
    })

    it('names the index, the asset, and the label for an item with no such component', () => {
      const problems = errors(data([FIRST, THIRD], { requires: IMAGE }, [asset(FIRST), asset(THIRD, false)]))
      expect(problems).toHaveLength(1)
      expect(problems[0]?.path).toEqual([...PATH, 1])
      expect(problems[0]?.message).toBe(
        `${THING} has an item at the index 1 that refers to the asset "${THIRD}", which has no component of the type "Image"`,
      )
    })

    it('names the field and requires for a component type that is not defined', () => {
      const missing = 'ct_00000000-0000-4000-8000-000000000000'
      const problems = errors(data([], { requires: missing }))
      expect(problems).toHaveLength(1)
      expect(problems[0]?.path).toEqual(['definitions', 1, 'fields', 0, 'requires'])
      expect(problems[0]?.message).toBe(
        `Field "outputs" of Component type "Generator" requires the component type "${missing}", which is not defined`,
      )
    })

    it('names the field and requires for a list', () => {
      const problems = errors(data([], { requires: [{ name: 'image', type: 'bytes' }] }))
      expect(problems).toHaveLength(1)
      expect(problems[0]?.path).toEqual(['definitions', 1, 'fields', 0, 'requires'])
    })
  })
})

describe('validateModel: image-list fields', () => {
  const FIRST = 'a_5f0e1d2c-3b4a-4c5d-9e8f-7a6b5c4d3e2f'
  const SECOND = 'a_6a1f2e3d-4c5b-4d6e-8f9a-0b1c2d3e4f5a'
  const NONE = 'a_00000000-0000-4000-8000-000000000000'
  const SNAP = 'ct_2c3d4e5f-6a7b-4c8d-9e0f-1a2b3c4d5e6f'
  const IMAGES = 'fld_3d4e5f6a-7b8c-4d9e-8f0a-1b2c3d4e5f6a'
  const H1 = 'sha256-e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855'
  const H2 = 'sha256-41ac191451363711c1db22216e91eed834d33e80357885581766ab2ffc2007d0'
  const CG = 'c_9d8c7b6a-5f4e-4d3c-8b2a-1f0e9d8c7b6a'

  const snapType = (extra: Record<string, unknown> = {}) => ({
    id: SNAP,
    label: 'Step',
    fields: [{ id: IMAGES, label: 'images', type: 'image-list', ...extra }],
  })
  const asset = (id: string) => ({ id, components: [] })
  const snap = (value: unknown, id = ENT) => ({
    id,
    components: [{ id: CG, type: SNAP, fields: value === undefined ? {} : { [IMAGES]: value } }],
  })
  const data = (
    value: unknown,
    extra: Record<string, unknown> = {},
    assets: unknown[] = [asset(FIRST), asset(SECOND)],
  ) => ({
    definitions: [snapType(extra)],
    entities: [snap(value)],
    assets,
  })
  const stored = (value: unknown) => {
    const result = validateModel(data(value))
    if (!result.ok) {
      throw new Error('expected the model to be correct')
    }
    return result.model.entities[0]?.components[0]?.fields[IMAGES] as unknown
  }
  const AT = (index: number) =>
    `Entity ${ENT} has the field "images" of "Step", which has an item at the index ${index} that`
  const PATH = ['entities', 0, 'components', 0, 'fields', IMAGES]

  describe('a value is a list of items', () => {
    it('accepts two items and keeps the order and the keys', () => {
      const value = [
        { image: H1, candidate: FIRST, notes: {} },
        { image: H2, notes: { changed: 12 } },
      ]
      expect(stored(value)).toEqual(value)
    })

    it('accepts an empty list as a value that differs from no value', () => {
      expect(stored([])).toEqual([])
      const none = validateModel(data(undefined))
      expect(none.ok && none.model.entities[0]?.components[0]?.fields).toEqual({})
    })

    it('accepts a field in a component of an asset', () => {
      const sheet = {
        id: FIRST,
        components: [{ id: CG, type: SNAP, fields: { [IMAGES]: [{ image: H1, notes: {} }] } }],
      }
      const result = validateModel({ definitions: [snapType()], entities: [], assets: [sheet] })
      expect(result.ok && result.model.assets[0]?.components[0]?.fields[IMAGES]).toEqual([{ image: H1, notes: {} }])
    })

    it('accepts the same item two times and two items of one candidate', () => {
      const item = { image: H1, candidate: FIRST, notes: { a: 1 } }
      expect(stored([item, { ...item }])).toEqual([item, item])
      expect(validateModel(data([item, { image: H2, candidate: FIRST, notes: {} }])).ok).toBe(true)
    })

    it('names the entity, the field, and the type for a value that is not a list', () => {
      const problems = errors(data({ image: H1, notes: {} }))
      expect(problems).toHaveLength(1)
      expect(problems[0]?.path).toEqual(PATH)
      expect(problems[0]?.message).toBe(
        `Entity ${ENT} has the value {"image":"${H1}","notes":{}} for the field "images" of "Step", but the type of the field is "image-list"`,
      )
    })

    it('names the index for an item that is not an object', () => {
      const problems = errors(data([H1]))
      expect(problems).toHaveLength(1)
      expect(problems[0]?.path).toEqual([...PATH, 0])
      expect(problems[0]?.message).toBe(`${AT(0)} is not an object`)
      expect(errors(data([null]))[0]?.message).toBe(`${AT(0)} is not an object`)
      expect(errors(data([[H1]]))[0]?.message).toBe(`${AT(0)} is not an object`)
    })

    it('names the index and the key for an item with a different key', () => {
      const problems = errors(
        data([
          { image: H1, notes: {} },
          { image: H2, notes: {}, reason: 'x' },
        ]),
      )
      expect(problems).toHaveLength(1)
      expect(problems[0]?.path).toEqual([...PATH, 1])
      expect(problems[0]?.message).toBe(
        `${AT(1)} has the key "reason", but an item has only "image", "candidate", and "notes"`,
      )
    })
  })

  describe('the model holds a copy', () => {
    it('gives a plain item with three keys for an item with a getter on image', () => {
      const item = { candidate: FIRST, notes: {} }
      Object.defineProperty(item, 'image', { get: () => H1, enumerable: true })
      const [copy] = stored([item]) as Record<string, unknown>[]
      expect(Object.keys(copy)).toEqual(['image', 'candidate', 'notes'])
      expect(Object.getOwnPropertyDescriptor(copy, 'image')?.value).toBe(H1)
    })

    it('gives a plain item for an item with an extra prototype', () => {
      const item = Object.assign(Object.create({ extra: 1 }) as object, { image: H1, notes: {} })
      const [copy] = stored([item]) as object[]
      expect(Object.getPrototypeOf(copy)).toBe(Object.prototype)
      expect(Object.keys(copy)).toEqual(['image', 'notes'])
    })

    it('shares no list, no item, and no notes object with the input', () => {
      const notes = { a: 1 }
      const item = { image: H1, notes }
      const list = [item]
      const result = stored(list) as { notes: unknown }[]
      expect(result).not.toBe(list)
      expect(result[0]).not.toBe(item)
      expect(result[0]?.notes).not.toBe(notes)
    })

    it('gives an item with no key candidate for a candidate with the value undefined', () => {
      const [copy] = stored([{ image: H1, candidate: undefined, notes: {} }]) as object[]
      expect('candidate' in copy).toBe(false)
      expect(Object.keys(copy)).toEqual(['image', 'notes'])
    })

    it('keeps a note named __proto__ as an own key', () => {
      const notes = JSON.parse('{"__proto__":1}') as object
      const [copy] = stored([{ image: H1, notes }]) as { notes: object }[]
      expect(Object.hasOwn(copy.notes, '__proto__')).toBe(true)
      expect(Object.getPrototypeOf(copy.notes)).toBe(Object.prototype)
      expect(Object.getOwnPropertyDescriptor(copy.notes, '__proto__')?.value).toBe(1)
    })
  })

  describe('the image is a content hash', () => {
    it('names the index and image for a hash in uppercase', () => {
      const bad = H1.replace('e3b0', 'E3B0')
      const problems = errors(data([{ image: bad, notes: {} }]))
      expect(problems).toHaveLength(1)
      expect(problems[0]?.path).toEqual([...PATH, 0, 'image'])
      expect(problems[0]?.message).toBe(
        `${AT(0)} has the image "${bad}", which is not "sha256-" and 64 hexadecimal digits in lowercase`,
      )
    })

    it('names the index and image for an item with no image', () => {
      const problems = errors(data([{ notes: {} }]))
      expect(problems).toHaveLength(1)
      expect(problems[0]?.path).toEqual([...PATH, 0, 'image'])
      expect(problems[0]?.message).toContain('has the image undefined')
    })

    it('does not check that bytes with the hash exist', () => {
      expect(validateModel(data([{ image: H2, notes: {} }])).ok).toBe(true)
    })
  })

  describe('the candidate is an asset of the model', () => {
    it('names the prefix a_ for the ID of an entity', () => {
      const problems = errors(data([{ image: H1, candidate: ENT, notes: {} }]))
      expect(problems).toHaveLength(1)
      expect(problems[0]?.path).toEqual([...PATH, 0, 'candidate'])
      expect(problems[0]?.message).toBe(
        `${AT(0)} has a candidate that has the ID "${ENT}" with the prefix "e_", but the prefix "a_" is necessary`,
      )
    })

    it('names the index, candidate, and the ID for an asset that does not exist', () => {
      const problems = errors(
        data([
          { image: H1, notes: {} },
          { image: H2, candidate: NONE, notes: {} },
        ]),
      )
      expect(problems).toHaveLength(1)
      expect(problems[0]?.path).toEqual([...PATH, 1, 'candidate'])
      expect(problems[0]?.message).toBe(
        `${AT(1)} has a candidate that refers to the asset "${NONE}", and no asset has that ID`,
      )
    })

    it('names the index for a candidate that is not a string', () => {
      const problems = errors(data([{ image: H1, candidate: 7, notes: {} }]))
      expect(problems).toHaveLength(1)
      expect(problems[0]?.path).toEqual([...PATH, 0, 'candidate'])
      expect(problems[0]?.message).toBe(`${AT(0)} has a candidate that has an ID that is not a string`)
    })
  })

  describe('the notes are a record of simple values', () => {
    it('accepts a number, a text, a boolean, and no note', () => {
      const notes = { changed: 12, dropped: 'fills 40 %', kept: true }
      expect(stored([{ image: H1, notes }])).toEqual([{ image: H1, notes }])
      expect(stored([{ image: H1, notes: {} }])).toEqual([{ image: H1, notes: {} }])
    })

    it('does not make the order of the keys a part of the value', () => {
      const a = validateModel(data([{ image: H1, notes: { a: 1, b: 2 } }]))
      const b = validateModel(data([{ image: H1, notes: { b: 2, a: 1 } }]))
      expect(a.ok && b.ok && isEqual(a.model, b.model)).toBe(true)
    })

    it('names the index and the note for a note with an object', () => {
      const problems = errors(data([{ image: H1, notes: { size: { width: 32 } } }]))
      expect(problems).toHaveLength(1)
      expect(problems[0]?.path).toEqual([...PATH, 0, 'notes', 'size'])
      expect(problems[0]?.message).toBe(
        `${AT(0)} has the note "size" with the value {"width":32}, but a note is a string, a number, or a boolean`,
      )
    })

    it('refuses a number that is not finite, null, and a list', () => {
      for (const value of [Number.NaN, Number.POSITIVE_INFINITY, null, [1]]) {
        expect(errors(data([{ image: H1, notes: { n: value } }]))).toHaveLength(1)
      }
    })

    it('names the index and notes for an item with no notes object', () => {
      for (const notes of [undefined, null, [], 'x']) {
        const problems = errors(data([{ image: H1, notes }]))
        expect(problems).toHaveLength(1)
        expect(problems[0]?.path).toEqual([...PATH, 0, 'notes'])
        expect(problems[0]?.message).toBe(`${AT(0)} has no "notes" object`)
      }
    })

    it('names the index for a note with an empty name', () => {
      const problems = errors(data([{ image: H1, notes: { '': 1 } }]))
      expect(problems).toHaveLength(1)
      expect(problems[0]?.path).toEqual([...PATH, 0, 'notes', ''])
      expect(problems[0]?.message).toBe(`${AT(0)} has a note with an empty name`)
    })
  })

  describe('an image-list field has no accept and no requires', () => {
    it('names the field, requires, and the three types', () => {
      const problems = errors(data([], { requires: 'ct_00000000-0000-4000-8000-000000000000' }))
      expect(problems).toHaveLength(1)
      expect(problems[0]?.path).toEqual(['definitions', 0, 'fields', 0, 'requires'])
      expect(problems[0]?.message).toBe(
        'Field "images" of Component type "Step" has `requires`, but only a field of the type "asset", "asset-list", "component", or "component-list" has it',
      )
    })

    it('names the field, accept, and the type bytes', () => {
      const problems = errors(data([], { accept: ['image/png'] }))
      expect(problems).toHaveLength(1)
      expect(problems[0]?.path).toEqual(['definitions', 0, 'fields', 0, 'accept'])
      expect(problems[0]?.message).toBe(
        'Field "images" of Component type "Step" has `accept`, but only a field of the type "bytes" has it',
      )
    })
  })
})

describe('validateModel: the time grows with the size of the model', () => {
  const SIZE = 2000
  const SEARCHES = ['find', 'findIndex', 'some', 'every', 'filter', 'includes', 'indexOf', 'lastIndexOf'] as const
  const hex = (prefix: string, index: number, group = '0000-4000-8000-000000000000') =>
    `${prefix}_${index.toString(16).padStart(8, '0')}-${group}`
  const assetId = (index: number) => hex('a', index)
  const IMAGE = 'ct_0b6c1f4e-2d3a-4e5f-8a9b-1c2d3e4f5a6b'
  const TYPE = 'ct_2c3d4e5f-6a7b-4c8d-9e0f-1a2b3c4d5e6f'
  const BYTES = 'fld_1a2b3c4d-5e6f-4a7b-8c9d-0e1f2a3b4c5d'
  const USE = 'fld_3d4e5f6a-7b8c-4d9e-8f0a-1b2c3d4e5f6a'
  const HASH = 'sha256-e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855'

  /**
   * Counts the items of each search of an array with 100 items or more, while `run` runs.
   */
  const countSearched = (run: () => unknown): number => {
    let count = 0
    const originals = SEARCHES.map((name) => {
      const original = Array.prototype[name] as (...args: unknown[]) => unknown
      Array.prototype[name] = function (this: unknown[], ...args: unknown[]) {
        if (this.length >= 100) {
          count += this.length
        }
        return original.apply(this, args)
      } as never
      return [name, original] as const
    })
    try {
      run()
    } finally {
      for (const [name, original] of originals) {
        Array.prototype[name] = original as never
      }
    }
    return count
  }

  it('counts less than 5 times the size for 2000 fields and 2000 number values', () => {
    const fields = Array.from({ length: SIZE }, (_, index) => ({
      id: hex('fld', index, '0000-4000-8000-000000000001'),
      label: `field ${index}`,
      type: 'number',
    }))
    const values = Object.fromEntries(fields.map((field, index) => [field.id, index]))
    const data = {
      definitions: [{ id: TYPE, label: 'Wide', fields }],
      entities: [{ id: ENT, components: [{ id: C1, type: TYPE, fields: values }] }],
    }
    let result: ReturnType<typeof validateModel> | undefined
    const count = countSearched(() => {
      result = validateModel(data)
    })
    expect(result?.ok).toBe(true)
    expect(count).toBeLessThan(SIZE * 5)
  })

  it('counts less than 5 times the size for 2000 assets and 2000 asset values', () => {
    const assets = Array.from({ length: SIZE }, (_, index) => ({ id: assetId(index), components: [] }))
    const entities = Array.from({ length: SIZE }, (_, index) => ({
      id: hex('e', index),
      components: [{ id: hex('c', index), type: TYPE, fields: { [USE]: assetId(index) } }],
    }))
    const data = {
      definitions: [{ id: TYPE, label: 'Use', fields: [{ id: USE, label: 'use', type: 'asset' }] }],
      entities,
      assets,
    }
    let result: ReturnType<typeof validateModel> | undefined
    const count = countSearched(() => {
      result = validateModel(data)
    })
    expect(result?.ok).toBe(true)
    expect(count).toBeLessThan(SIZE * 5)
  })

  it('counts less than 5 times the size for 2000 assets and 2000 asset-list items', () => {
    const assets = Array.from({ length: SIZE }, (_, index) => ({ id: assetId(index), components: [] }))
    const data = {
      definitions: [{ id: TYPE, label: 'Use', fields: [{ id: USE, label: 'uses', type: 'asset-list' }] }],
      entities: [
        {
          id: ENT,
          components: [{ id: C1, type: TYPE, fields: { [USE]: assets.map((asset) => asset.id) } }],
        },
      ],
      assets,
    }
    let result: ReturnType<typeof validateModel> | undefined
    const count = countSearched(() => {
      result = validateModel(data)
    })
    expect(result?.ok).toBe(true)
    expect(count).toBeLessThan(SIZE * 5)
  })

  describe('a repeated ID keeps the first one', () => {
    const image = (id: string) => ({ id, type: IMAGE, fields: { [BYTES]: HASH } })
    const types = [
      { id: IMAGE, label: 'Image', fields: [{ id: BYTES, label: 'bytes', type: 'bytes', accept: ['image/*'] }] },
      { id: TYPE, label: 'Use', fields: [{ id: USE, label: 'use', type: 'asset', requires: IMAGE }] },
    ]
    const A = assetId(1)
    const user = { id: ENT, components: [{ id: C1, type: TYPE, fields: { [USE]: A } }] }

    it('keeps the message of an asset ID that two assets have', () => {
      const problems = errors({
        definitions: types,
        entities: [user],
        assets: [
          { id: A, components: [image('c_00000000-0000-4000-8000-0000000000a1')] },
          { id: A, components: [] },
        ],
      })
      expect(problems.map((problem) => problem.message)).toEqual([`Asset ${A} has an ID that another asset has`])
    })

    it('uses the first asset for a use', () => {
      const withImage = { id: A, components: [image('c_00000000-0000-4000-8000-0000000000a1')] }
      const bare = { id: A, components: [] }
      expect(validateModel({ definitions: types, entities: [user], assets: [withImage, bare] }).ok).toBe(false)
      const problems = errors({ definitions: types, entities: [user], assets: [bare, withImage] })
      expect(problems.map((problem) => problem.message)).toEqual([
        `Asset ${A} has an ID that another asset has`,
        `Entity ${ENT} has the field "use" of "Use", which refers to the asset "${A}", which has no component of the type "Image"`,
      ])
    })

    it('uses the first field for a value', () => {
      const data = {
        definitions: [
          {
            id: TYPE,
            label: 'Twice',
            fields: [
              { id: USE, label: 'first', type: 'number' },
              { id: USE, label: 'second', type: 'string' },
            ],
          },
        ],
        entities: [{ id: ENT, components: [{ id: C1, type: TYPE, fields: { [USE]: 'text' } }] }],
      }
      const messages = errors(data).map((problem) => problem.message)
      expect(messages).toContain(
        `Entity ${ENT} has the value "text" for the field "first" of "Twice", but the type of the field is "number"`,
      )
    })
  })
})

describe('validateModel: a cycle of component references', () => {
  const STAGE = 'ct_aaaaaaaa-0000-4000-8000-000000000001'
  const NEXT = 'fld_aaaaaaaa-0000-4000-8000-000000000002'
  const SIDE = 'fld_aaaaaaaa-0000-4000-8000-000000000003'
  const idOf = (name: string): string => `c_cccccccc-0000-4000-8000-${name.padStart(12, '0')}`
  const entityOf = (index: number): string => `e_eeeeeeee-0000-4000-8000-${String(index).padStart(12, '0')}`
  const assetOf = (index: number): string => `a_aaaaaaaa-0000-4000-8000-${String(index).padStart(12, '0')}`
  const stage = {
    id: STAGE,
    label: 'Stage',
    fields: [
      { id: NEXT, label: 'next', type: 'component' },
      { id: SIDE, label: 'side', type: 'component' },
    ],
  }
  type Refs = Record<string, Record<string, string>>
  const stageComponent = (name: string, refs: Refs) => ({
    id: idOf(name),
    type: STAGE,
    fields: Object.fromEntries(Object.entries(refs[name] ?? {}).map(([key, target]) => [key, idOf(target)])),
  })
  /**
   * One entity for each name, in the order of the list. `refs` maps a name to its fields.
   */
  const modelOf = (names: string[], refs: Refs, assetNames: string[] = []) => ({
    definitions: [stage],
    entities: names.map((name, index) => ({ id: entityOf(index + 1), components: [stageComponent(name, refs)] })),
    assets: assetNames.map((name, index) => ({ id: assetOf(index + 1), components: [stageComponent(name, refs)] })),
  })
  const cycleWarnings = (data: unknown, targets?: Model[]) => {
    const result = validateModel(data, { targets })
    if (!result.ok) {
      throw new Error(`expected a correct model: ${JSON.stringify(result.problems)}`)
    }
    return result.warnings.filter((warning) => warning.message.includes('make a cycle'))
  }
  const text = (...names: string[]): string => names.map(idOf).join(' -> ')

  it('warns for two components that refer to each other', () => {
    const data = modelOf(['1', '2'], { '1': { [NEXT]: '2' }, '2': { [NEXT]: '1' } })
    expect(cycleWarnings(data)).toEqual([
      {
        severity: 'warning',
        message: `Entity ${entityOf(1)} has the field "next" of "Stage", which refers to the component "${idOf('2')}", and the component references make a cycle: ${text('1', '2', '1')}`,
        path: ['entities', 0, 'components', 0, 'fields', NEXT],
      },
    ])
    expect(validateModel(data).ok).toBe(true)
  })

  it('warns for a component that refers to itself', () => {
    const list = cycleWarnings(modelOf(['1'], { '1': { [NEXT]: '1' } }))
    expect(list).toHaveLength(1)
    expect(list[0]?.message.endsWith(`make a cycle: ${text('1', '1')}`)).toBe(true)
  })

  it('gives no warning for a chain', () => {
    expect(cycleWarnings(modelOf(['1', '2', '3'], { '1': { [NEXT]: '2' }, '2': { [NEXT]: '3' } }))).toEqual([])
  })

  it('warns two times for two cycles', () => {
    const data = modelOf(['1', '2', '3', '4'], {
      '1': { [NEXT]: '2' },
      '2': { [NEXT]: '1' },
      '3': { [NEXT]: '4' },
      '4': { [NEXT]: '3' },
    })
    expect(cycleWarnings(data).map((warning) => warning.path[1])).toEqual([0, 2])
  })

  it('warns for a cycle with a component of an asset', () => {
    const data = modelOf(['1'], { '1': { [NEXT]: '2' }, '2': { [NEXT]: '1' } }, ['2'])
    const list = cycleWarnings(data)
    expect(list).toHaveLength(1)
    expect(list[0]?.path).toEqual(['entities', 0, 'components', 0, 'fields', NEXT])
    expect(list[0]?.message.endsWith(`make a cycle: ${text('1', '2', '1')}`)).toBe(true)
  })

  it('warns with the path and the text of an asset when the first component is in an asset', () => {
    const data = modelOf([], { '1': { [NEXT]: '2' }, '2': { [NEXT]: '1' } }, ['1', '2'])
    const list = cycleWarnings(data)
    expect(list[0]?.path).toEqual(['assets', 0, 'components', 0, 'fields', NEXT])
    expect(list[0]?.message.startsWith(`Asset ${assetOf(1)} has the field "next"`)).toBe(true)
  })

  it('gives the shortest cycle for a group of three with a shortcut, from the first component', () => {
    const data = modelOf(['1', '2', '3'], {
      '1': { [NEXT]: '2' },
      '2': { [NEXT]: '3', [SIDE]: '1' },
      '3': { [NEXT]: '1' },
    })
    const list = cycleWarnings(data)
    expect(list).toHaveLength(1)
    expect(list[0]?.message.endsWith(`make a cycle: ${text('1', '2', '1')}`)).toBe(true)
  })

  it('names the first field whose target is in the group', () => {
    const data = modelOf(['1', '2', '3'], {
      '1': { [NEXT]: '3', [SIDE]: '2' },
      '2': { [NEXT]: '1' },
      '3': {},
    })
    const list = cycleWarnings(data)
    expect(list[0]?.path).toEqual(['entities', 0, 'components', 0, 'fields', SIDE])
    expect(list[0]?.message).toContain('the field "side"')
  })

  it('makes no edge for a reference to a component that does not exist', () => {
    const data = modelOf(['1', '2'], { '1': { [NEXT]: '9' }, '2': { [NEXT]: '1' } })
    expect(cycleWarnings(data)).toEqual([])
  })

  it('makes no edge for a reference to a model of the targets', () => {
    const product = validateModel(modelOf(['7'], { '7': { [NEXT]: '1' } }))
    if (!product.ok) {
      throw new Error('the product is not correct')
    }
    expect(cycleWarnings(modelOf(['1'], { '1': { [NEXT]: '7' } }), [product.model])).toEqual([])
  })

  it('gives the cycle warnings after the reference warnings and before the label warnings', () => {
    const data = modelOf(['1', '2'], { '1': { [NEXT]: '2', [SIDE]: '9' }, '2': { [NEXT]: '1' } })
    const result = validateModel({ ...data, definitions: [stage, { ...stage, id: CT3 }] })
    if (!result.ok) {
      throw new Error('expected a correct model')
    }
    expect(
      result.warnings.map((warning) => (warning.message.includes('make a cycle') ? 'cycle' : warning.path[0])),
    ).toEqual(['entities', 'cycle', 'definitions'])
  })

  describe('a large model', () => {
    const ring = (size: number, close = true) => {
      const names = Array.from({ length: size }, (_, index) => String(index + 1))
      const refs: Refs = {}
      names.forEach((name, index) => {
        refs[name] = index + 1 < size || close ? { [NEXT]: names[(index + 1) % size] } : {}
      })
      return modelOf(names, refs)
    }
    const time = (data: unknown) => {
      const start = performance.now()
      const warnings = cycleWarnings(data)
      return { ms: performance.now() - start, warnings }
    }

    it('gives one warning for a ring of 5000 and one for a ring of 20000, in linear time', () => {
      const small = time(ring(5000))
      const large = time(ring(20000))
      expect(small.warnings).toHaveLength(1)
      expect(large.warnings).toHaveLength(1)
      expect(large.warnings[0]?.message.endsWith(`-> ... (20000 components) -> ${idOf('1')}`)).toBe(true)
      expect(large.ms).toBeLessThan(2000)
      expect(large.ms).toBeLessThanOrEqual(12 * Math.max(small.ms, 50))
    }, 120000)

    it('gives no cycle warning for a chain of 20000', () => {
      expect(time(ring(20000, false)).warnings).toEqual([])
    }, 120000)
  })
})

describe('validateModel: component-list fields', () => {
  const PIPELINE = 'ct_2b3c4d5e-6f7a-4b8c-9d0e-1f2a3b4c5d6e'
  const STAGE = 'ct_7c1e2d3f-4a5b-4c6d-8e7f-9a0b1c2d3e4f'
  const STAGES = 'fld_6a7b8c9d-0e1f-4a2b-8c3d-4e5f6a7b8c9d'
  const OUTPUT = 'fld_8d2f3e4a-5b6c-4d7e-9f8a-0b1c2d3e4f5a'
  const CP = 'c_4d5e6f7a-8b9c-4d0e-9f1a-3b4c5d6e7f8a'
  const CA = 'c_9d8c7b6a-5f4e-4d3c-8b2a-1f0e9d8c7b6a'
  const CB = 'c_6e7f8a9b-acbd-4ecf-8031-5c6d7e8f9a01'
  const NONE = 'c_00000000-0000-4000-8000-000000000000'
  const REQ = [{ name: 'output', type: 'image-list' }]
  const thing = `Entity ${ENT} has the field "stages" of "Pipeline", which`
  const path = ['entities', 0, 'components', 0, 'fields', STAGES]

  const pipeline = (extra: Record<string, unknown> = {}) => ({
    id: PIPELINE,
    label: 'Pipeline',
    fields: [{ id: STAGES, label: 'stages', type: 'component-list', ...extra }],
  })
  const stageType = (type = 'image-list') => ({
    id: STAGE,
    label: 'Stage',
    fields: [{ id: OUTPUT, label: 'output', type }],
  })
  const data = (value: unknown, definitions: unknown[] = [pipeline(), stageType()]) => ({
    definitions,
    entities: [
      {
        id: ENT,
        components: [
          { id: CP, type: PIPELINE, fields: { [STAGES]: value } },
          { id: CA, type: STAGE, fields: {} },
          { id: CB, type: STAGE, fields: {} },
        ],
      },
    ],
  })
  const problemsOf = (model: unknown) => {
    const result = validateModel(model)
    if (result.ok) {
      throw new Error('expected an incorrect model')
    }
    return result.problems
  }
  const correct = (model: unknown, targets?: Model[]) => {
    const result = validateModel(model, { targets })
    if (!result.ok) {
      throw new Error(`expected a correct model: ${JSON.stringify(result.problems)}`)
    }
    return result
  }

  it('keeps the requires of the field', () => {
    const result = correct(data([], [pipeline({ requires: REQ }), stageType()]))
    expect(result.model.definitions[0]?.fields[0]?.requires).toEqual(REQ)
  })

  it('names the type component-list for a requires that is not a list', () => {
    const problems = problemsOf(data([], [pipeline({ requires: STAGE }), stageType()]))
    expect(problems.map((problem) => problem.message)).toEqual([
      'Field "stages" of Component type "Pipeline" has the type "component-list" and `requires` that is not a list',
    ])
  })

  it('keeps a list of two components in its order', () => {
    const result = correct(data([CB, CA]))
    expect(result.model.entities[0]?.components[0]?.fields[STAGES]).toEqual([CB, CA])
    expect(result.warnings).toEqual([])
  })

  it('keeps an empty list, as a copy', () => {
    const value: string[] = []
    const result = correct(data(value))
    value.push(CA)
    expect(result.model.entities[0]?.components[0]?.fields[STAGES]).toEqual([])
  })

  it('accepts a list in a component of an asset that names components of an entity and of an asset', () => {
    const result = correct({
      ...data(undefined),
      entities: [{ id: ENT, components: [{ id: CA, type: STAGE, fields: {} }] }],
      assets: [
        {
          id: 'a_5f0e1d2c-3b4a-4c5d-9e8f-7a6b5c4d3e2f',
          components: [
            { id: CB, type: STAGE, fields: {} },
            { id: CP, type: PIPELINE, fields: { [STAGES]: [CA, CB] } },
          ],
        },
      ],
    })
    expect(result.warnings).toEqual([])
  })

  it('names the field and the ID for one ID two times', () => {
    expect(problemsOf(data([CA, CA]))).toEqual([
      {
        severity: 'error',
        message: `${thing} has an item at the index 1 that repeats the ID "${CA}" of an earlier item`,
        path: [...path, 1],
      },
    ])
  })

  it('names the field and the type for a value that is not a list', () => {
    expect(problemsOf(data(CA))).toEqual([
      {
        severity: 'error',
        message: `Entity ${ENT} has the value "${CA}" for the field "stages" of "Pipeline", but the type of the field is "component-list"`,
        path,
      },
    ])
  })

  it.each([
    ['an entity ID', ENT],
    ['a number', 7],
  ])('refuses an item that is %s', (_name, item) => {
    expect(problemsOf(data([CA, item])).map((problem) => problem.path)).toEqual([[...path, 1]])
  })

  it('gives one warning for an item with no target, with the place of the item', () => {
    const result = correct(data([CA, NONE]))
    expect(result.warnings).toEqual([
      {
        severity: 'warning',
        message: `${thing} has an item at the index 1 that refers to the component "${NONE}", and no component has that ID`,
        path: [...path, 1],
      },
    ])
    expect(result.model.entities[0]?.components[0]?.fields[STAGES]).toEqual([CA, NONE])
  })

  it('gives one warning for an item that does not meet the requirement', () => {
    const result = correct(data([CA], [pipeline({ requires: REQ }), stageType('string')]))
    expect(result.warnings).toEqual([
      {
        severity: 'warning',
        message: `${thing} has an item at the index 0 that refers to the component "${CA}" of the type "Stage", which has no field "output" of the type "image-list"`,
        path: [...path, 0],
      },
    ])
  })

  it('finds the target of an item in the targets', () => {
    const product = correct({
      definitions: [stageType()],
      entities: [],
      assets: [{ id: 'a_5f0e1d2c-3b4a-4c5d-9e8f-7a6b5c4d3e2f', components: [{ id: NONE, type: STAGE, fields: {} }] }],
    }).model
    expect(correct(data([NONE]), [product]).warnings).toEqual([])
  })

  it('gives no cycle warning for a list that names its own component', () => {
    expect(correct(data([CP])).warnings).toEqual([])
  })

  it('gives no cycle warning for two lists that name each other', () => {
    const model = data([])
    model.entities[0].components = [
      { id: CA, type: PIPELINE, fields: { [STAGES]: [CB] } },
      { id: CB, type: PIPELINE, fields: { [STAGES]: [CA] } },
    ]
    expect(correct(model).warnings).toEqual([])
  })
})
