import { createHub, hubInputs, InputRefusedError } from '@thrashplay/wishem-hub'
import type { RecordedInput } from '@thrashplay/wishem-hub'
import { describe, expect, it } from 'vitest'
import {
  ASSET_FILES_ID,
  PRODUCT_ASSET_FILES_ID,
  assetFilesInputs,
  assetFilesProblems,
  createAssetFilesPart,
  isAssetFilePath,
  readAssetFilesPart,
  setAssetFilesType,
} from './asset-files-part.js'
import type { AssetFilesPart } from './asset-files-part.js'
import { ModelError } from './errors.js'

const RING: AssetFilesPart = { a_ring: ['assets/ring.png'] }
const TWO: AssetFilesPart = { a_ring: ['assets/ring.png', 'assets/ring-2.png'], a_coin: ['assets/coin.png'] }

const REFUSED: [string, unknown, (string | number)[]][] = [
  ['a value that is not an object', 'assets/ring.png', ['paths']],
  ['a list in place of the record', [['assets/ring.png']], ['paths']],
  ['null', null, ['paths']],
  ['no value', undefined, ['paths']],
  ['an empty key', { '': ['assets/ring.png'] }, ['paths', '']],
  ['a value that is not a list', { a: 'assets/ring.png' }, ['paths', 'a']],
  ['an empty list', { a: [] }, ['paths', 'a']],
  ['the path ../state.json', { a: ['../state.json'] }, ['paths', 'a', 0]],
  ['the path assets/.hidden', { a: ['assets/.hidden'] }, ['paths', 'a', 0]],
  ['the path assets/a/b.png', { a: ['assets/a/b.png'] }, ['paths', 'a', 0]],
  ['a path with a backslash', { a: ['assets/a\\b.png'] }, ['paths', 'a', 0]],
  ['the path assets/', { a: ['assets/'] }, ['paths', 'a', 0]],
  ['a path with no folder assets', { a: ['ring.png'] }, ['paths', 'a', 0]],
  ['a number', { a: [7] }, ['paths', 'a', 0]],
  ['a hole in a list', { a: new Array<string>(1) }, ['paths', 'a', 0]],
  ['a path two times', { a: ['assets/ring.png', 'assets/ring.png'] }, ['paths', 'a', 1]],
]

const start = (paths?: AssetFilesPart, id = ASSET_FILES_ID) => {
  const hub = createHub({
    subsystems: [createAssetFilesPart({ id, paths })],
    checkpointInterval: 50,
    recordLimit: 100,
  })
  const form = hub.attach({ id: 'form', kind: 'input' })
  hub.start()
  return { hub, form, inputs: assetFilesInputs(id), part: () => hub.read()[id] as AssetFilesPart }
}

describe('the IDs and the input', () => {
  it('gives the two IDs of the part', () => {
    expect(ASSET_FILES_ID).toBe('asset-files')
    expect(PRODUCT_ASSET_FILES_ID).toBe('product-asset-files')
  })

  it('makes the input <id>/set with the paths', () => {
    expect(setAssetFilesType('product-asset-files')).toBe('product-asset-files/set')
    expect(assetFilesInputs('asset-files').set(RING)).toEqual({ type: 'asset-files/set', payload: { paths: RING } })
  })
})

describe('the first part', () => {
  it('is empty with no paths', () => {
    expect(start().part()).toEqual({})
  })

  it('holds a frozen copy of the paths', () => {
    const paths = { a_ring: ['assets/ring.png'] }
    const { part } = start(paths)
    expect(part()).toEqual(RING)
    expect(Object.isFrozen(part())).toBe(true)
    expect(Object.isFrozen(part().a_ring)).toBe(true)
    expect(Object.isFrozen(paths.a_ring)).toBe(false)
  })

  it('throws a ModelError for paths that are not correct', () => {
    let error: unknown
    try {
      createAssetFilesPart({ id: 'asset-files', paths: { a: ['../state.json'] } })
    } catch (thrown) {
      error = thrown
    }
    expect(error).toBeInstanceOf(ModelError)
    expect((error as ModelError).problems).toMatchObject([{ severity: 'error', path: ['paths', 'a', 0] }])
  })
})

describe('the input set', () => {
  it('replaces the part with a frozen copy', async () => {
    const { form, inputs, part } = start(RING)
    expect(await form.submit(inputs.set(TWO))).toMatchObject({ ok: true })
    expect(part()).toEqual(TWO)
    expect(Object.isFrozen(part())).toBe(true)
    expect(Object.isFrozen(part().a_coin)).toBe(true)
  })

  it('keeps the same object for equal paths in a different key order', async () => {
    const { form, inputs, part } = start(TWO)
    const before = part()
    const equal = { a_coin: ['assets/coin.png'], a_ring: ['assets/ring.png', 'assets/ring-2.png'] }
    expect(await form.submit(inputs.set(equal))).toMatchObject({ ok: true })
    expect(part()).toBe(before)
  })

  it('changes the part for a different order of a list', async () => {
    const { form, inputs, part } = start(TWO)
    await form.submit(inputs.set({ ...TWO, a_ring: ['assets/ring-2.png', 'assets/ring.png'] }))
    expect(part().a_ring).toEqual(['assets/ring-2.png', 'assets/ring.png'])
  })

  it('accepts the same path for two assets', async () => {
    const { form, inputs } = start()
    const shared = { a: ['assets/ring.png'], b: ['assets/ring.png'] }
    expect(await form.submit(inputs.set(shared))).toMatchObject({ ok: true })
  })

  it.each(REFUSED)('refuses %s', async (_name, paths, path) => {
    const { form, inputs, part } = start(RING)
    const before = part()
    expect(await form.submit(inputs.set(paths as AssetFilesPart))).toMatchObject({
      ok: false,
      reason: 'invalid',
      problems: [{ path: ['payload', ...path] }],
    })
    expect(part()).toBe(before)
  })

  it('refuses a payload that is not an object', async () => {
    const { form, part } = start(RING)
    expect(await form.submit({ type: 'asset-files/set', payload: 7 })).toMatchObject({
      ok: false,
      reason: 'invalid',
      problems: [{ path: ['payload'] }],
    })
    expect(part()).toEqual(RING)
  })

  it('refuses a wrong input type', () => {
    const subsystem = createAssetFilesPart({ id: 'asset-files' })
    expect(subsystem.inputs).toEqual(['asset-files/set'])
    const input = { type: 'asset-files/add', payload: { paths: RING } } as unknown as RecordedInput
    expect(() => subsystem.apply(subsystem.initial, input, {} as never)).toThrow(InputRefusedError)
  })

  it('returns to the part before a set with a rewind', async () => {
    const { form, inputs, part } = start()
    await form.submit(inputs.set(RING))
    await form.submit(inputs.set(TWO))
    expect(part()).toEqual(TWO)
    expect(await form.submit(hubInputs.rewind(1))).toMatchObject({ ok: true })
    expect(part()).toEqual(RING)
  })
})

describe('isAssetFilePath', () => {
  it.each(['assets/a.png', 'assets/ring-2.png'])('accepts %s', (path) => {
    expect(isAssetFilePath(path)).toBe(true)
  })

  it.each([
    'assets/a\\b.png',
    'assets/\\a.png',
    'assets/.a.png',
    'assets/sub/a.png',
    '../state.json',
    'x/assets/a.png',
    'assets/',
  ])('refuses %s', (path) => {
    expect(isAssetFilePath(path)).toBe(false)
  })
})

describe('assetFilesProblems', () => {
  it('gives no problem for correct paths', () => {
    expect(assetFilesProblems(TWO)).toEqual([])
    expect(assetFilesProblems({})).toEqual([])
    expect(assetFilesProblems(Object.assign(Object.create(null) as object, RING))).toEqual([])
  })

  it('gives one problem for an object that is not plain', () => {
    expect(assetFilesProblems(new Map())).toMatchObject([{ path: ['paths'] }])
    expect(readAssetFilesPart(new Map())).toEqual({})
  })

  it.each(REFUSED)('gives one problem for %s', (_name, paths, path) => {
    expect(assetFilesProblems(paths)).toMatchObject([{ path }])
  })
})

describe('readAssetFilesPart', () => {
  it('gives the value when it has no problem', () => {
    expect(readAssetFilesPart(TWO)).toBe(TWO)
  })

  it.each(REFUSED)('gives no paths for %s', (_name, paths) => {
    expect(readAssetFilesPart(paths)).toEqual({})
  })
})
