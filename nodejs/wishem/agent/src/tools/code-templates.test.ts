import { FIELD_TYPES } from '@thrashplay/wishem-core'
import type { ComponentTypeDefinition, FieldDefinition } from '@thrashplay/wishem-core'
import { afterAll, describe, expect, it } from 'vitest'
import { sharedChecker, wishemPath } from '../test-support.js'
import { addPropNames, scriptTemplate, viewTemplate } from './code-templates.js'

const TYPE = 'ct_11111111-1111-4111-8111-111111111111'
const field = (label: string, type: FieldDefinition['type'], index: number): FieldDefinition => ({
  id: `fld_00000000-0000-4000-8000-${String(index).padStart(12, '0')}`,
  label,
  type,
})

const shared = sharedChecker()
afterAll(async () => {
  await shared.close()
})

const TEST_TIMEOUT = 60_000

describe('addPropNames', () => {
  it('makes camel case names in the order of the fields', () => {
    const fields = [field('Hit points', 'number', 1), field('score', 'number', 2)]
    const result = addPropNames({}, fields, [])
    expect(result).toEqual({
      ok: true,
      names: ['hitPoints', 'score'],
      map: { hitPoints: fields[0].id, score: fields[1].id },
    })
  })

  it('gives the suffix 2 to a reserved name', () => {
    const fields = [field('Through', 'number', 1)]
    expect(addPropNames({}, fields, ['through', 'newAssets'])).toMatchObject({ ok: true, names: ['through2'] })
  })

  it('gives the smallest free number for a name in the map and for a name of the same call', () => {
    const fields = [field('Lives', 'number', 1), field('lives', 'number', 2)]
    const result = addPropNames({ lives: 'fld_a', lives2: 'fld_b' }, fields, [])
    expect(result).toEqual({
      ok: true,
      names: ['lives3', 'lives4'],
      map: { lives: 'fld_a', lives2: 'fld_b', lives3: fields[0].id, lives4: fields[1].id },
    })
  })

  it('keeps the map and its order', () => {
    const fields = [field('New', 'string', 1)]
    const result = addPropNames({ z: 'fld_z', a: 'fld_a' }, fields, [])
    expect(result.ok && Object.keys(result.map)).toEqual(['z', 'a', 'new'])
  })

  it('refuses an empty name and a name that starts with a digit', () => {
    expect(addPropNames({}, [field('!!', 'string', 1)], [])).toEqual({
      ok: false,
      text: 'The field "!!" gives no prop name. Rename the field.',
    })
    expect(addPropNames({}, [field('3d size', 'string', 1)], [])).toEqual({
      ok: false,
      text: 'The field "3d size" gives no prop name. Rename the field.',
    })
  })
})

describe('the templates', () => {
  const definitions = (fields: FieldDefinition[]): ComponentTypeDefinition[] => [{ id: TYPE, label: 'Player', fields }]
  const check = async (kind: 'script' | 'view', label: string, fields: FieldDefinition[]) => {
    const named = addPropNames({}, fields, [])
    if (!named.ok) {
      throw new Error(named.text)
    }
    const props = named.names.map((name, index) => ({ name, label: fields[index].label, type: fields[index].type }))
    const code = kind === 'script' ? scriptTemplate('Player') : viewTemplate(label, props, 'Player')
    const sidecar = JSON.stringify({
      ...(kind === 'view' ? { kind: 'react' } : {}),
      componentType: TYPE,
      props: named.map,
    })
    const folder = wishemPath(kind === 'script' ? 'sample-product/scripts' : 'sample-product/views/react')
    return shared.get().checkCode(kind, 'Player', code, sidecar, definitions(fields), { folder, texts: {} })
  }
  const all = FIELD_TYPES.map((type, index) => field(`Field ${type}`, type, index + 1))

  for (const kind of ['script', 'view'] as const) {
    it(
      `gives a ${kind} with no problem for a type with a field of each type`,
      async () => {
        expect((await check(kind, 'Player', all)).problems).toEqual([])
      },
      TEST_TIMEOUT,
    )

    it(
      `gives a ${kind} with no problem for a type with no field`,
      async () => {
        expect((await check(kind, 'Player', [])).problems).toEqual([])
      },
      TEST_TIMEOUT,
    )
  }

  it(
    'gives a view with no problem for the labels class and a "<b>"',
    async () => {
      const fields = [field('class', 'string', 1), field(`a "<b>" {x} it's`, 'number', 2), field('plain', 'string', 3)]
      expect((await check('view', `a "<b>" {x} it's`, fields)).problems).toEqual([])
    },
    TEST_TIMEOUT,
  )

  it('writes each text as a JSON string and uses a constant View', () => {
    const text = viewTemplate('a "<b>"', [{ name: 'class', label: 'class', type: 'string' }], 'Player')
    expect(text).toContain(JSON.stringify('a "<b>"'))
    expect(text).toContain('props.class')
    expect(text).toContain('const View = (props: Props)')
    expect(viewTemplate('Empty', [], 'Player')).not.toContain('import')
  })
})
