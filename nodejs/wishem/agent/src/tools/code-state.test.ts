import type { RecordedInput } from '@thrashplay/wishem-hub'
import { describe, expect, it } from 'vitest'
import { argumentSidecar, codeTexts, lastCodeChange, readCodeSidecars } from './code-state.js'

const WISH = 'wish-3f2a9c1e-8b47-4d0a-9e51-6c2f7a1b0d34'

const setFiles = (seq: number, source: string, part: string, ...paths: string[]): RecordedInput => ({
  seq,
  source,
  type: `${part}/set-files`,
  payload: { files: Object.fromEntries(paths.map((path) => [path, 'x'])) },
})

const rewind = (seq: number, to: number): RecordedInput => ({
  seq,
  source: 'form',
  type: 'hub/rewind',
  payload: { seq: to },
})

const PATHS = ['scripts/Count.ts', 'scripts/Count.script.json']

describe('lastCodeChange', () => {
  it('gives start for a record with no input', () => {
    expect(lastCodeChange([], 'product-code', PATHS)).toEqual({ changedBy: 'start' })
  })

  it('gives wish and the seq for a write of a wish', () => {
    const record = [setFiles(1, WISH, 'product-code', 'scripts/Count.ts')]
    expect(lastCodeChange(record, 'product-code', PATHS)).toEqual({ changedBy: 'wish', seq: 1 })
  })

  it('gives person and the seq for a hand edit after a write of a wish', () => {
    const record = [
      setFiles(1, WISH, 'product-code', 'scripts/Count.ts'),
      setFiles(2, 'code-storage', 'product-code', 'scripts/Count.script.json'),
    ]
    expect(lastCodeChange(record, 'product-code', PATHS)).toEqual({ changedBy: 'person', seq: 2 })
  })

  it('gives wish again after a rewind past the hand edit', () => {
    const record = [
      setFiles(1, WISH, 'product-code', 'scripts/Count.ts'),
      setFiles(2, 'code-storage', 'product-code', 'scripts/Count.ts'),
      rewind(3, 1),
    ]
    expect(lastCodeChange(record, 'product-code', PATHS)).toEqual({ changedBy: 'wish', seq: 1 })
  })

  it('gives start after a rewind to before each input', () => {
    const record = [
      setFiles(1, WISH, 'product-code', 'scripts/Count.ts'),
      setFiles(2, 'code-storage', 'product-code', 'scripts/Count.ts'),
      rewind(3, 0),
    ]
    expect(lastCodeChange(record, 'product-code', PATHS)).toEqual({ changedBy: 'start' })
  })

  it('gives start for a rewind to a target that the record lost', () => {
    const record = [setFiles(5, WISH, 'product-code', 'scripts/Count.ts'), rewind(6, 2)]
    expect(lastCodeChange(record, 'product-code', PATHS)).toEqual({ changedBy: 'start' })
  })

  it('follows a rewind to a rewind', () => {
    const record = [
      setFiles(1, WISH, 'product-code', 'scripts/Count.ts'),
      setFiles(2, 'code-storage', 'product-code', 'scripts/Count.ts'),
      rewind(3, 1),
      rewind(4, 2),
    ]
    expect(lastCodeChange(record, 'product-code', PATHS)).toEqual({ changedBy: 'person', seq: 2 })
  })

  it('ignores an input of a different part or of different paths', () => {
    const record = [
      setFiles(1, WISH, 'product-code', 'scripts/Count.ts'),
      setFiles(2, 'code-storage', 'code', 'scripts/Count.ts'),
      setFiles(3, 'code-storage', 'product-code', 'scripts/Other.ts'),
    ]
    expect(lastCodeChange(record, 'product-code', PATHS)).toEqual({ changedBy: 'wish', seq: 1 })
  })
})

describe('the readers of a code part with an entry of tests/', () => {
  const TEST_PATH = 'tests/count-adds-one.playtest.json'

  it('codeTexts gives only the files of its own role', () => {
    const part = { 'scripts/Count.ts': 'a', 'views/Count.tsx': 'b', [TEST_PATH]: '{}' }
    expect(codeTexts(part, 'scripts')).toEqual({ 'Count.ts': 'a' })
    expect(codeTexts(part, 'views')).toEqual({ 'Count.tsx': 'b' })
    expect(codeTexts(part, 'tests')).toEqual({ 'count-adds-one.playtest.json': '{}' })
  })

  it('readCodeSidecars gives the same scripts, views, and warnings with an entry of tests/', () => {
    const part = {
      'scripts/Count.script.json': JSON.stringify({ componentType: 'ct_a', props: {} }),
      'views/Count.view.json': JSON.stringify({ kind: 'react', componentType: 'ct_a' }),
    }
    const expected = readCodeSidecars(part)
    expect(expected.scripts).toHaveLength(1)
    expect(readCodeSidecars({ ...part, [TEST_PATH]: '{"componentType":"ct_a"}' })).toEqual(expected)
    expect(readCodeSidecars({ ...part, [TEST_PATH]: 'not JSON' }).warnings).toEqual([])
  })
})

describe('readCodeSidecars', () => {
  it('gives the scripts and the views of the sidecars, and a warning for each sidecar that does not parse', () => {
    const result = readCodeSidecars({
      'scripts/B.script.json': JSON.stringify({ componentType: 'ct_a', props: { x: 'fld_1' } }),
      'scripts/A.script.json': '{',
      'scripts/B.ts': 'export default {}',
      'views/V.view.json': JSON.stringify({ kind: 'react', componentType: 'ct_a' }),
      'views/Bad.view.json': JSON.stringify({ kind: 'react' }),
    })
    expect(result.scripts).toEqual([{ name: 'B', componentType: 'ct_a', props: { x: 'fld_1' } }])
    expect(result.views).toEqual([{ name: 'V', kind: 'react', componentType: 'ct_a', props: {} }])
    expect(result.warnings).toHaveLength(2)
    expect(result.warnings[0]).toMatch(/^The sidecar A\.script\.json is skipped: /)
    expect(result.warnings[1]).toMatch(/^The sidecar Bad\.view\.json is skipped: /)
  })
})

describe('argumentSidecar secrets', () => {
  const state = JSON.stringify({ componentType: 'ct_a', props: { a: 'f' }, secrets: ['fake-key-5f2c', 'other-key'] })

  it('keeps the secrets of the state with no secrets in the argument', () => {
    expect(argumentSidecar('script', state, { componentType: 'ct_a' }).secrets).toEqual(['fake-key-5f2c', 'other-key'])
  })

  it('drops the key for an empty list', () => {
    expect(argumentSidecar('script', state, { componentType: 'ct_a', secrets: [] })).not.toHaveProperty('secrets')
  })

  it('sets a copy of the names of the argument', () => {
    const secrets = ['b-key', 'a-key']
    const object = argumentSidecar('script', state, { componentType: 'ct_a', secrets })
    expect(object.secrets).toEqual(['b-key', 'a-key'])
    expect(object.secrets).not.toBe(secrets)
  })

  it('sets the names for a state with no sidecar', () => {
    expect(argumentSidecar('script', undefined, { componentType: 'ct_a', secrets: ['fake-key-5f2c'] })).toEqual({
      componentType: 'ct_a',
      secrets: ['fake-key-5f2c'],
    })
  })
})
