import { describe, expect, it } from 'vitest'
import type { Model } from '@thrashplay/wishem-core'
import {
  assetFileName,
  assetValues,
  createFileTable,
  firstAssetPaths,
  groupPaths,
  parseAssetFileMap,
  toAssetFileMap,
} from './asset-files.js'
import type { AssetValue } from './asset-files.js'
import type { ModelBytes } from './model-bytes.js'

const A1 = 'a_5f0e1d2c-3b4a-4c5d-9e8f-7a6b5c4d3e2f'
const A2 = 'a_6a1b2c3d-4e5f-4a6b-8c7d-9e0f1a2b3c4d'
const C1 = 'c_9d8c7b6a-5f4e-4d3c-8b2a-1f0e9d8c7b6a'
const C2 = 'c_1d2c3b4a-5f6e-4d7c-8b9a-0f1e2d3c4b5a'
const FLD = 'fld_1a2b3c4d-5e6f-4a7b-8c9d-0e1f2a3b4c5d'
const CT = 'ct_3f2a9c1e-8b47-4d0a-9e51-6c2f7a1b0d34'
const H1 = `sha256-${'1'.repeat(64)}`
const H2 = `sha256-${'2'.repeat(64)}`
const H3 = `sha256-${'3'.repeat(64)}`

const none: ReadonlySet<string> = new Set()
const base = { componentTypeLabel: 'Image', assetId: A1, mediaType: 'image/png', taken: none }

const value = (hash: string, asset = A1, component = C1): AssetValue => ({
  key: `${asset}|${component}|${FLD}`,
  hash,
  asset,
  component,
  field: FLD,
  typeLabel: 'Image',
})
const other = (hash: string) => value(hash, A2, C2)
const entry = (asset = A1, component = C1, path = 'assets/a.png') => ({ path, asset, component, field: FLD })
const png = () => 'image/png'

describe('assetFileName', () => {
  it('makes the name of a put name', () => {
    expect(assetFileName({ ...base, name: 'Iron Ring' })).toBe('assets/iron-ring.png')
  })

  it('adds -2 before the extension for a path that is taken', () => {
    const taken = new Set(['assets/iron-ring.png'])
    expect(assetFileName({ ...base, name: 'Iron Ring', taken })).toBe('assets/iron-ring-2.png')
    taken.add('assets/iron-ring-2.png')
    expect(assetFileName({ ...base, name: 'Iron Ring', taken })).toBe('assets/iron-ring-3.png')
  })

  it('uses the label and the first eight digits of the asset ID with no name', () => {
    expect(assetFileName(base)).toBe('assets/image-5f0e1d2c.png')
  })

  it('keeps 64 characters of a name of 80 characters', () => {
    expect(assetFileName({ ...base, name: 'a'.repeat(80) })).toBe(`assets/${'a'.repeat(64)}.png`)
  })

  it('uses the name with no put name for a name of only symbols', () => {
    expect(assetFileName({ ...base, name: '!!! ???' })).toBe('assets/image-5f0e1d2c.png')
  })

  it('changes each run of other characters to one hyphen and trims the ends', () => {
    expect(assetFileName({ ...base, name: '  --My   Big_Ring!! ' })).toBe('assets/my-big-ring.png')
  })

  it('gives a reserved device name the suffix -asset', () => {
    expect(assetFileName({ ...base, name: 'CON' })).toBe('assets/con-asset.png')
    expect(assetFileName({ ...base, name: 'com1' })).toBe('assets/com1-asset.png')
    expect(assetFileName({ ...base, name: 'LPT9' })).toBe('assets/lpt9-asset.png')
    expect(assetFileName({ ...base, name: 'com10' })).toBe('assets/com10.png')
  })

  it.each(['prn', 'aux', 'nul'])('gives the reserved device name %s the suffix -asset', (name) => {
    expect(assetFileName({ ...base, name })).toBe(`assets/${name}-asset.png`)
  })

  it('trims the hyphen that a cut at 64 characters leaves at the end', () => {
    expect(assetFileName({ ...base, name: `${'a'.repeat(63)} b` })).toBe(`assets/${'a'.repeat(63)}.png`)
  })

  it('uses the word asset for a label of only symbols', () => {
    expect(assetFileName({ ...base, componentTypeLabel: '!!' })).toBe('assets/asset-5f0e1d2c.png')
  })

  it('changes the symbols of the digits of the asset ID to hyphens', () => {
    expect(assetFileName({ ...base, assetId: 'a_AB!!CD12' })).toBe('assets/image-ab-cd12.png')
  })

  it.each([
    ['image/png', '.png'],
    ['image/jpeg', '.jpg'],
    ['image/gif', '.gif'],
    ['image/webp', '.webp'],
    ['image/svg+xml', '.svg'],
    ['audio/wav', '.wav'],
    ['audio/ogg', '.ogg'],
    ['audio/mpeg', '.mp3'],
    ['application/octet-stream', '.bin'],
    ['text/plain', '.bin'],
  ])('gives the media type %s the extension %s', (mediaType, extension) => {
    expect(assetFileName({ ...base, name: 'x', mediaType })).toBe(`assets/x${extension}`)
  })
})

describe('assetValues', () => {
  const model = {
    definitions: [
      {
        id: CT,
        label: 'Image',
        fields: [
          { id: 'fld_text', label: 'caption', type: 'string' },
          { id: FLD, label: 'bytes', type: 'bytes', accept: ['image/*'] },
        ],
      },
    ],
    entities: [
      { id: 'e_1', enabled: true, components: [{ id: 'c_e', type: CT, enabled: true, fields: { [FLD]: H3 } }] },
    ],
    assets: [
      { id: A1, enabled: true, components: [{ id: C1, type: CT, enabled: true, fields: { [FLD]: H1 } }] },
      { id: A2, enabled: true, components: [{ id: C2, type: CT, enabled: true, fields: { [FLD]: H2 } }] },
    ],
  } as unknown as Model

  it('gives the values of the assets in the order of the model and none of an entity', () => {
    const found = assetValues(model).map((item) => [item.asset, item.component, item.field, item.hash, item.typeLabel])
    expect(found).toEqual([
      [A1, C1, FLD, H1, 'Image'],
      [A2, C2, FLD, H2, 'Image'],
    ])
  })
})

describe('the map', () => {
  it('holds the path, asset, component, and field of each entry and no hash', () => {
    const entries = [entry()]
    const text = toAssetFileMap(entries)
    expect(JSON.parse(text)).toEqual({ files: entries })
    expect(text).not.toContain('sha256')
    expect(parseAssetFileMap(text, [value(H1)])).toEqual(entries)
  })

  it('writes the map as JSON with an indent of two spaces and a final newline', () => {
    expect(toAssetFileMap([entry()])).toBe(
      `{\n  "files": [\n    {\n      "path": "assets/a.png",\n      "asset": "${A1}",\n      "component": "${C1}",\n      "field": "${FLD}"\n    }\n  ]\n}\n`,
    )
  })

  it('ignores a map that is not valid', () => {
    expect(parseAssetFileMap('not json', [value(H1)])).toBeUndefined()
    expect(parseAssetFileMap('{"files": 3}', [value(H1)])).toBeUndefined()
    expect(parseAssetFileMap('null', [value(H1)])).toBeUndefined()
    expect(parseAssetFileMap('{"files": [{"path": "assets/a.png"}]}', [value(H1)])).toBeUndefined()
  })

  it.each(['../state.json', 'assets/sub/a.png'])('leaves out an entry with the path %s and reports it', (path) => {
    const refused: string[] = []
    const text = toAssetFileMap([entry(A1, C1, path)])
    expect(parseAssetFileMap(text, [value(H1)], (item) => refused.push(item))).toEqual([])
    expect(refused).toEqual([path])
  })

  it.each(['assets/.hidden', 'x/assets/a.png', 'assets/a\\b.png', 'assets/'])(
    'leaves out an entry with the path %s and reports it',
    (path) => {
      const refused: string[] = []
      const text = toAssetFileMap([entry(A1, C1, path)])
      expect(parseAssetFileMap(text, [value(H1)], (item) => refused.push(item))).toEqual([])
      expect(refused).toEqual([path])
    },
  )

  it('leaves out a refused entry and keeps the good entry', () => {
    const refused: string[] = []
    const text = toAssetFileMap([entry(A1, C1, 'assets/a\\b.png'), entry(A2, C2, 'assets/b.png')])
    expect(parseAssetFileMap(text, [value(H1), other(H2)], (item) => refused.push(item))).toEqual([
      entry(A2, C2, 'assets/b.png'),
    ])
    expect(refused).toEqual(['assets/a\\b.png'])
  })

  it('reports a refused entry that names no value of the model', () => {
    const refused: string[] = []
    const text = toAssetFileMap([entry(A2, C2, 'assets/sub/gone.png')])
    expect(parseAssetFileMap(text, [value(H1)], (item) => refused.push(item))).toEqual([])
    expect(refused).toEqual(['assets/sub/gone.png'])
  })

  it('leaves out a refused entry with no callback', () => {
    const text = toAssetFileMap([entry(A1, C1, 'assets/a\\b.png')])
    expect(parseAssetFileMap(text, [value(H1)])).toEqual([])
  })

  it('ignores an entry that names no bytes value of the model', () => {
    const text = toAssetFileMap([entry(), entry(A2, C2, 'assets/gone.png')])
    expect(parseAssetFileMap(text, [value(H1)])).toEqual([entry()])
  })
})

describe('the file table', () => {
  const plan = (table: ReturnType<typeof createFileTable>, values: AssetValue[], existing: string[] = []) =>
    table.plan({ values, existing: new Set(existing), mediaTypeOf: png })

  it('gives two paths and two writes to two values with the same hash', () => {
    const table = createFileTable()
    table.setName(H1, 'Iron Ring')
    const result = plan(table, [value(H1), other(H1)])
    expect(result.entries.map((item) => item.path)).toEqual(['assets/iron-ring.png', 'assets/iron-ring-2.png'])
    expect(result.writes).toEqual([
      { path: 'assets/iron-ring.png', hash: H1 },
      { path: 'assets/iron-ring-2.png', hash: H1 },
    ])
    expect([...result.paths]).toEqual([
      [value(H1).key, 'assets/iron-ring.png'],
      [other(H1).key, 'assets/iron-ring-2.png'],
    ])
  })

  it('keeps the path of a value that gets the hash of a different value, and writes only that path', () => {
    const table = createFileTable({
      files: new Map([
        ['assets/a.png', H1],
        ['assets/b.png', H2],
      ]),
      map: [entry(A1, C1, 'assets/a.png'), entry(A2, C2, 'assets/b.png')],
    })
    const result = plan(table, [value(H1), other(H1)], ['assets/a.png', 'assets/b.png'])
    expect(result.entries.map((item) => item.path)).toEqual(['assets/a.png', 'assets/b.png'])
    expect(result.writes).toEqual([{ path: 'assets/b.png', hash: H1 }])
    expect(result.removes).toEqual([])
  })

  it('keeps the path for a new hash also when a different value holds the old hash', () => {
    const table = createFileTable({
      files: new Map([
        ['assets/a.png', H1],
        ['assets/b.png', H1],
      ]),
      map: [entry(A1, C1, 'assets/a.png'), entry(A2, C2, 'assets/b.png')],
    })
    const result = plan(table, [value(H2), other(H1)], ['assets/a.png', 'assets/b.png'])
    expect(result.entries.map((item) => item.path)).toEqual(['assets/a.png', 'assets/b.png'])
    expect(result.writes).toEqual([{ path: 'assets/a.png', hash: H2 }])
    expect(result.removes).toEqual([])
  })

  it('gives the first value in model order the path of a map with one path in two entries', () => {
    const table = createFileTable({
      files: new Map([['assets/ring.png', H1]]),
      map: [entry(A1, C1, 'assets/ring.png'), entry(A2, C2, 'assets/ring.png')],
    })
    const result = plan(table, [value(H1), other(H1)], ['assets/ring.png'])
    expect(result.entries.map((item) => item.path)).toEqual(['assets/ring.png', 'assets/ring-2.png'])
    expect(result.writes).toEqual([{ path: 'assets/ring-2.png', hash: H1 }])
    expect(result.removes).toEqual([])
  })

  it('takes one file of the hash for each value, in model order, with no map', () => {
    const table = createFileTable({
      files: new Map([
        ['assets/a.png', H1],
        ['assets/b.png', H1],
      ]),
    })
    const result = plan(table, [value(H1), other(H1)], ['assets/a.png', 'assets/b.png'])
    expect(result.entries.map((item) => item.path)).toEqual(['assets/a.png', 'assets/b.png'])
    expect(result.writes).toEqual([])
    expect(result.removes).toEqual([])
  })

  it('removes only the path that no entry names', () => {
    const table = createFileTable({
      files: new Map([
        ['assets/a.png', H1],
        ['assets/b.png', H1],
      ]),
      map: [entry(A1, C1, 'assets/a.png'), entry(A2, C2, 'assets/b.png')],
    })
    const result = plan(table, [value(H1)], ['assets/a.png', 'assets/b.png'])
    expect(result.removes).toEqual(['assets/b.png'])
    expect(result.writes).toEqual([])
  })

  it('gives a rewound value its old path when that path is not the path of the rule of a new name', () => {
    const table = createFileTable({
      files: new Map([
        ['assets/ring.png', H1],
        ['assets/b-art.png', H1],
      ]),
      map: [entry(A1, C1, 'assets/ring.png'), entry(A2, C2, 'assets/b-art.png')],
    })
    table.setName(H1, 'Ring')
    const both = plan(table, [value(H1), other(H1)], ['assets/ring.png', 'assets/b-art.png'])
    table.commit(both)
    const removed = plan(table, [value(H1)], ['assets/ring.png', 'assets/b-art.png'])
    expect(removed.removes).toEqual(['assets/b-art.png'])
    table.commit(removed)
    table.files.delete('assets/b-art.png')
    const back = plan(table, [value(H1), other(H1)], ['assets/ring.png'])
    expect(back.entries.map((item) => item.path)).toEqual(['assets/ring.png', 'assets/b-art.png'])
  })

  it('gives the entries in the order of the values and a different path to each hash', () => {
    const table = createFileTable()
    table.setName(H1, 'Iron Ring')
    table.setName(H2, 'Iron Ring')
    const result = plan(table, [value(H1), other(H2)])
    expect(result.entries.map((item) => [item.asset, item.path])).toEqual([
      [A1, 'assets/iron-ring.png'],
      [A2, 'assets/iron-ring-2.png'],
    ])
  })

  it('gives the same map text, no write, and no removal for the same model', () => {
    const table = createFileTable()
    const first = plan(table, [value(H1)])
    table.commit(first)
    const path = first.entries[0].path
    table.files.set(path, H1)
    const second = plan(table, [value(H1)], [path])
    expect(second.text).toBe(first.text)
    expect(second.writes).toEqual([])
    expect(second.removes).toEqual([])
  })

  it('writes again a path whose file does not exist', () => {
    const table = createFileTable({ files: new Map([['assets/a.png', H1]]), map: [entry()] })
    expect(plan(table, [value(H1)], []).writes).toEqual([{ path: 'assets/a.png', hash: H1 }])
    expect(plan(table, [value(H1)], ['assets/a.png']).writes).toEqual([])
  })

  it('keeps the path for a new version whose old hash no other value holds', () => {
    const table = createFileTable({
      files: new Map([['assets/iron-ring.png', H1]]),
      map: [entry(A1, C1, 'assets/iron-ring.png')],
    })
    const result = plan(table, [value(H2)], ['assets/iron-ring.png'])
    expect(result.entries[0].path).toBe('assets/iron-ring.png')
    expect(result.writes).toEqual([{ path: 'assets/iron-ring.png', hash: H2 }])
    expect(result.removes).toEqual([])
  })

  it('keeps the name and changes the extension for a new media type, and removes the old file', () => {
    const table = createFileTable({
      files: new Map([['assets/iron-ring.png', H1]]),
      map: [entry(A1, C1, 'assets/iron-ring.png')],
    })
    const result = table.plan({
      values: [value(H2)],
      existing: new Set(['assets/iron-ring.png']),
      mediaTypeOf: () => 'image/gif',
    })
    expect(result.entries[0].path).toBe('assets/iron-ring.gif')
    expect(result.writes).toEqual([{ path: 'assets/iron-ring.gif', hash: H2 }])
    expect(result.removes).toEqual(['assets/iron-ring.png'])
  })

  it('removes the path of a hash that no value holds', () => {
    const table = createFileTable({ files: new Map([['assets/a.png', H1]]), map: [entry()] })
    const result = plan(table, [], ['assets/a.png'])
    expect(result.removes).toEqual(['assets/a.png'])
    expect(result.entries).toEqual([])
  })

  it('gives a restored value the path that the removed hash had', () => {
    const table = createFileTable()
    table.setName(H1, 'Iron Ring')
    table.commit(plan(table, [value(H1)]))
    table.files.set('assets/iron-ring.png', H1)
    table.commit(plan(table, [], ['assets/iron-ring.png']))
    table.files.delete('assets/iron-ring.png')
    expect(plan(table, [value(H1)]).entries[0].path).toBe('assets/iron-ring.png')
  })

  it('gives a restored value a new path when another hash took the path of the removed hash', () => {
    const table = createFileTable()
    table.setName(H1, 'Iron Ring')
    table.setName(H3, 'Iron Ring')
    table.commit(plan(table, [value(H1)]))
    table.files.set('assets/iron-ring.png', H1)
    table.commit(plan(table, [], ['assets/iron-ring.png']))
    table.files.delete('assets/iron-ring.png')
    const taking = plan(table, [other(H3)])
    expect(taking.entries[0].path).toBe('assets/iron-ring.png')
    table.commit(taking)
    table.files.set('assets/iron-ring.png', H3)
    const restored = plan(table, [value(H1), other(H3)], ['assets/iron-ring.png'])
    expect(restored.entries.map((item) => item.path)).toEqual(['assets/iron-ring-2.png', 'assets/iron-ring.png'])
  })

  it('does not reuse the path of a restore for a file that exists, and keeps its name', () => {
    const table = createFileTable({ restores: [entry()] })
    expect(plan(table, [value(H1)], ['assets/a.png']).entries[0].path).toBe('assets/a-2.png')
  })

  it('uses the path of a restore of the start for its hash', () => {
    const table = createFileTable({
      map: [entry(A1, C1, 'assets/ring.png')],
      restores: [entry(A1, C1, 'assets/ring.png')],
    })
    const result = plan(table, [value(H1)])
    expect(result.entries[0].path).toBe('assets/ring.png')
    expect(result.writes).toEqual([{ path: 'assets/ring.png', hash: H1 }])
  })

  it('keeps a stem that starts with a dot when the extension changes', () => {
    const table = createFileTable({ restores: [entry(A1, C1, 'assets/.hidden')] })
    expect(plan(table, [value(H1)]).entries[0].path).toBe('assets/.hidden.png')
  })

  it('keeps the dots inside a stem when the extension changes', () => {
    const table = createFileTable({ map: [entry(A1, C1, 'assets/a.b.png')] })
    const result = table.plan({ values: [value(H1)], existing: new Set(), mediaTypeOf: () => 'image/gif' })
    expect(result.entries[0].path).toBe('assets/a.b.gif')
  })

  it('gives the path of a restore the precedence over the path of the map', () => {
    const table = createFileTable({
      map: [entry(A1, C1, 'assets/map.png')],
      restores: [entry(A1, C1, 'assets/restore.png')],
    })
    expect(plan(table, [value(H1)]).entries[0].path).toBe('assets/restore.png')
  })

  it('gives a different path to a hash when the last path of its hash is used in the same plan', () => {
    const table = createFileTable()
    table.setName(H1, 'Iron Ring')
    table.setName(H3, 'Iron Ring')
    table.commit(plan(table, [value(H1)]))
    table.commit(plan(table, []))
    table.commit(plan(table, [other(H3)]))
    const result = plan(table, [other(H3), value(H1)])
    expect(result.entries.map((item) => item.path)).toEqual(['assets/iron-ring.png', 'assets/iron-ring-2.png'])
  })

  it('does not give the last path of a hash when the file table holds it for another hash', () => {
    const table = createFileTable()
    table.setName(H1, 'Iron Ring')
    table.commit(plan(table, [value(H1)]))
    table.commit(plan(table, []))
    table.files.set('assets/iron-ring.png', H3)
    const result = plan(table, [value(H1), other(H3)])
    expect(result.entries.map((item) => item.path)).toEqual(['assets/iron-ring-2.png', 'assets/iron-ring.png'])
  })

  it('does not give the last path of a hash when a file that exists holds it', () => {
    const table = createFileTable()
    table.setName(H1, 'Iron Ring')
    table.commit(plan(table, [value(H1)]))
    expect(plan(table, [value(H1)], ['assets/iron-ring.png']).entries[0].path).toBe('assets/iron-ring-2.png')
  })

  it('gives a different path to each value that held the same path before', () => {
    const table = createFileTable({
      files: new Map([['assets/ring.png', H1]]),
      map: [entry(A1, C1, 'assets/ring.png'), entry(A2, C2, 'assets/ring.png')],
    })
    const result = plan(table, [value(H2), other(H3)], ['assets/ring.png'])
    expect(result.entries.map((item) => item.path)).toEqual(['assets/ring.png', 'assets/ring-2.png'])
  })

  it('gives a counted path with the new extension when the new extension path is taken', () => {
    const table = createFileTable({
      files: new Map([['assets/ring.png', H1]]),
      map: [entry(A1, C1, 'assets/ring.png')],
    })
    const result = table.plan({
      values: [value(H2)],
      existing: new Set(['assets/ring.png', 'assets/ring.gif']),
      mediaTypeOf: () => 'image/gif',
    })
    expect(result.entries[0].path).toBe('assets/ring-2.gif')
  })

  it('prefers the put name to the old name for a value that cannot keep its path', () => {
    const table = createFileTable({
      files: new Map([['assets/iron-ring.png', H1]]),
      map: [entry(A1, C1, 'assets/iron-ring.png'), entry(A2, C2, 'assets/iron-ring.png')],
    })
    table.setName(H2, 'Gold Ring')
    expect(plan(table, [value(H1), other(H2)], ['assets/iron-ring.png']).entries[1].path).toBe('assets/gold-ring.png')
  })

  it('does not give a path of the file table to a new name', () => {
    const table = createFileTable({ files: new Map([['assets/iron-ring.png', H1]]) })
    table.setName(H3, 'Iron Ring')
    expect(plan(table, [value(H3)]).entries[0].path).toBe('assets/iron-ring-2.png')
  })

  it('gives the extension of the media type of the hash to a new name', () => {
    const table = createFileTable()
    table.setName(H1, 'Iron Ring')
    const result = table.plan({ values: [value(H1)], existing: new Set(), mediaTypeOf: () => 'image/gif' })
    expect(result.entries[0].path).toBe('assets/iron-ring.gif')
  })

  it('gives a restored value the last path of its hash when the name does not give that path', () => {
    const table = createFileTable({ map: [entry(A1, C1, 'assets/ring.png')] })
    table.commit(plan(table, [value(H1)]))
    table.commit(plan(table, []))
    expect(plan(table, [value(H1)]).entries[0].path).toBe('assets/ring.png')
  })

  it('forgets the path of a value that the last committed plan does not hold', () => {
    const table = createFileTable({ map: [entry(A1, C1, 'assets/ring.png')] })
    table.commit(plan(table, []))
    expect(plan(table, [value(H2)]).entries[0].path).toBe('assets/image-5f0e1d2c.png')
  })

  it('keeps the path of a value whose hash has no known media type', () => {
    const table = createFileTable({ files: new Map([['assets/a.png', H1]]), map: [entry()] })
    const result = table.plan({
      values: [value(H1)],
      existing: new Set(['assets/a.png']),
      mediaTypeOf: () => 'application/octet-stream',
    })
    expect(result.entries[0].path).toBe('assets/a.png')
    expect(result.removes).toEqual([])
  })

  it('gives the file that a value holds before a plan, for a start with a project on the disk', () => {
    const table = createFileTable({ held: [entry()] })
    expect(table.pathOf(A1, C1, FLD)).toBe('assets/a.png')
    expect(table.pathOf(A2, C1, FLD)).toBeUndefined()
  })
})

describe('groupPaths', () => {
  it('gives the paths of each asset in the order of the entries', () => {
    const entries = [entry(A1, C1, 'assets/b.png'), entry(A2, C2, 'assets/c.png'), entry(A1, C2, 'assets/a.png')]

    expect(groupPaths(entries)).toEqual({ [A1]: ['assets/b.png', 'assets/a.png'], [A2]: ['assets/c.png'] })
  })

  it('keeps a path one time in the list of an asset, and in the list of each asset that has it', () => {
    const entries = [entry(A1, C1), entry(A1, C2), entry(A2, C1)]

    expect(groupPaths(entries)).toEqual({ [A1]: ['assets/a.png'], [A2]: ['assets/a.png'] })
  })

  it('gives no key with no entry', () => {
    expect(groupPaths([])).toEqual({})
  })
})

describe('groupPaths with two paths of one asset', () => {
  it('gives both paths', () => {
    const entries = [entry(A1, C1, 'assets/a.png'), entry(A1, C2, 'assets/b.png')]

    expect(groupPaths(entries)).toEqual({ [A1]: ['assets/a.png', 'assets/b.png'] })
  })
})

describe('groupPaths with a path that a part refuses', () => {
  it.each(['assets/my\\ring.png', 'assets/\\ring.png', 'assets/.ring.png'])(
    'leaves out %s and keeps each other path',
    (refused) => {
      const entries = [entry(A1, C1, refused), entry(A1, C2, 'assets/a.png'), entry(A2, C2, refused)]

      expect(groupPaths(entries)).toEqual({ [A1]: ['assets/a.png'] })
    },
  )
})

describe('firstAssetPaths', () => {
  const imageModel = (assets: [string, string, string?][]): Model => ({
    definitions: [{ id: CT, label: 'Image', fields: [{ id: FLD, label: 'bytes', type: 'bytes' }] }],
    entities: [],
    assets: assets.map(([id, component, hash]) => ({
      id,
      enabled: true,
      components: [
        { id: component, type: CT, enabled: true, fields: Object.fromEntries(hash === undefined ? [] : [[FLD, hash]]) },
      ],
    })),
  })
  const modelBytes = (found: Partial<ModelBytes> = {}): ModelBytes => ({
    entries: { [H1]: { mediaType: 'image/png', size: 1 }, [H2]: { mediaType: 'image/jpeg', size: 1 } },
    files: new Map(),
    existing: new Set(),
    byteFiles: new Map(),
    map: [],
    held: [],
    edits: [],
    restores: [],
    problems: [],
    warnings: [],
    ...found,
  })

  it('gives the path of the map for a file that the start found', () => {
    const bytes = modelBytes({
      files: new Map([['assets/iron-ring.png', H1]]),
      map: [entry(A1, C1, 'assets/iron-ring.png')],
    })

    expect(firstAssetPaths(imageModel([[A1, C1, H1]]), bytes)).toEqual({ [A1]: ['assets/iron-ring.png'] })
  })

  it('gives the path of a file found by hash with no map', () => {
    const bytes = modelBytes({ files: new Map([['assets/found.png', H1]]) })

    expect(firstAssetPaths(imageModel([[A1, C1, H1]]), bytes)).toEqual({ [A1]: ['assets/found.png'] })
  })

  it('gives the path of a missing file that the storage writes again', () => {
    const restored = entry(A1, C1, 'assets/iron-ring.png')
    const bytes = modelBytes({ map: [restored], restores: [restored] })

    expect(firstAssetPaths(imageModel([[A1, C1, H1]]), bytes)).toEqual({ [A1]: ['assets/iron-ring.png'] })
  })

  it('gives the path of an edited file', () => {
    const bytes = modelBytes({
      files: new Map([['assets/iron-ring.png', H1]]),
      map: [entry(A1, C1, 'assets/iron-ring.png')],
      edits: [{ path: 'assets/iron-ring.png', hash: H3 }],
    })

    expect(firstAssetPaths(imageModel([[A1, C1, H1]]), bytes)).toEqual({ [A1]: ['assets/iron-ring.png'] })
  })

  it('makes the name of a value with no file from the media type of its entry', () => {
    expect(firstAssetPaths(imageModel([[A1, C1, H2]]), modelBytes())).toEqual({ [A1]: ['assets/image-5f0e1d2c.jpg'] })
  })

  it('does not give the path of a different file of assets/', () => {
    const bytes = modelBytes({ existing: new Set(['assets/image-5f0e1d2c.png']) })

    expect(firstAssetPaths(imageModel([[A1, C1, H1]]), bytes)).toEqual({ [A1]: ['assets/image-5f0e1d2c-2.png'] })
  })

  it('gives no key for an asset with no bytes value', () => {
    expect(firstAssetPaths(imageModel([[A1, C1]]), modelBytes())).toEqual({})
  })

  it('changes no map of the result of the read', () => {
    const files = new Map([['assets/a.png', H1]])

    firstAssetPaths(imageModel([[A1, C1, H2]]), modelBytes({ files }))

    expect([...files]).toEqual([['assets/a.png', H1]])
  })
})
