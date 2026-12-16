import type { CodePart, Model } from '@thrashplay/wishem-core'
import { describe, expect, it } from 'vitest'
import { typeList } from './type-list.js'

const ID = (n: number) => `ct_0c01ce00-0000-4000-8000-00000000000${String(n)}`
const COIN = ID(1)
const IMAGE = ID(2)
const ITEM = ID(3)

const modelOf = (
  definitions: { id: string; label: string }[],
  owners: { entities?: string[][]; assets?: string[][] } = {},
) => {
  const make = (prefix: string, list: string[][]) =>
    list.map((types, i) => ({
      id: `${prefix}_${String(i)}`,
      enabled: true,
      components: types.map((type, j) => ({
        id: `c_${prefix}${String(i)}${String(j)}`,
        type,
        enabled: true,
        fields: {},
      })),
    }))
  return {
    definitions: definitions.map((d) => ({ ...d, fields: [] })),
    entities: make('e', owners.entities ?? []),
    assets: make('a', owners.assets ?? []),
  } as unknown as Model
}

const sidecar = (type: string | undefined) => JSON.stringify(type === undefined ? {} : { componentType: type })

const basic = modelOf([
  { id: ITEM, label: 'item' },
  { id: COIN, label: 'Coin' },
  { id: IMAGE, label: 'Image' },
])

describe('typeList rows', () => {
  it('orders by label with case ignored', () => {
    expect(typeList(basic, {}).rows.map((r) => r.label)).toEqual(['Coin', 'Image', 'item'])
  })

  it('orders types with equal labels by ID', () => {
    const model = modelOf([
      { id: ID(9), label: 'Same' },
      { id: ID(4), label: 'same' },
    ])
    expect(typeList(model, {}).rows.map((r) => r.id)).toEqual([ID(4), ID(9)])
  })

  it('gives the uses of each type', () => {
    const model = modelOf(
      [
        { id: COIN, label: 'Coin' },
        { id: IMAGE, label: 'Image' },
      ],
      { entities: [[COIN], [COIN, COIN]], assets: [[COIN]] },
    )
    const rows = typeList(model, {}).rows
    expect(rows[0]?.uses).toEqual({ entities: 2, assets: 1 })
    expect(rows[1]?.uses).toEqual({ entities: 0, assets: 0 })
  })

  it('marks Script from the sidecar, also with no code file', () => {
    const list = typeList(basic, { 'scripts/Coin.script.json': sidecar(COIN) })
    expect(list.rows.map((r) => [r.label, r.script])).toEqual([
      ['Coin', true],
      ['Image', false],
      ['item', false],
    ])
    expect(list.loose).toEqual([])
  })

  it('marks View from one view and from two views', () => {
    const one = typeList(basic, { 'views/A.view.json': sidecar(COIN) })
    expect(one.rows.map((r) => r.view)).toEqual([true, false, false])
    const two = typeList(basic, { 'views/A.view.json': sidecar(IMAGE), 'views/B.view.json': sidecar(IMAGE) })
    expect(two.rows.map((r) => r.view)).toEqual([false, true, false])
  })

  it('marks nothing with an empty code part', () => {
    const list = typeList(basic, {})
    expect(list.rows.every((r) => !r.script && !r.view)).toBe(true)
    expect(list.loose).toEqual([])
  })

  it('gives no rows for a model with no type', () => {
    expect(typeList(modelOf([]), {})).toEqual({ rows: [], loose: [] })
  })
})

describe('typeList loose files', () => {
  const part: CodePart = {
    'scripts/Orphan.script.json': sidecar('ct_none'),
    'scripts/NoType.script.json': sidecar(undefined),
    'views/Broken.view.json': '{',
    'views/List.view.json': '[]',
    'views/Gone.view.json': sidecar('ct_none'),
  }

  it('lists each sidecar that names no type, with file name and kind', () => {
    expect(typeList(basic, part).loose).toEqual([
      { kind: 'view', file: 'Broken.tsx', sidecar: 'views/Broken.view.json' },
      { kind: 'view', file: 'Gone.tsx', sidecar: 'views/Gone.view.json' },
      { kind: 'view', file: 'List.tsx', sidecar: 'views/List.view.json' },
      { kind: 'script', file: 'NoType.ts', sidecar: 'scripts/NoType.script.json' },
      { kind: 'script', file: 'Orphan.ts', sidecar: 'scripts/Orphan.script.json' },
    ])
  })

  it('orders by file name with case ignored', () => {
    const list = typeList(basic, {
      'scripts/b.script.json': '{',
      'scripts/A.script.json': '{',
      'scripts/c.script.json': '{',
    })
    expect(list.loose.map((l) => l.file)).toEqual(['A.ts', 'b.ts', 'c.ts'])
  })

  it('ignores a path outside the two patterns', () => {
    const list = typeList(basic, {
      'scripts/Coin.script.gen.ts': 'x',
      'views/sub/A.view.json': '{',
      'scripts/Coin.ts': 'x',
    })
    expect(list.loose).toEqual([])
  })

  it('gives an equal result for the same input', () => {
    expect(typeList(basic, part)).toEqual(typeList(basic, part))
  })
})
