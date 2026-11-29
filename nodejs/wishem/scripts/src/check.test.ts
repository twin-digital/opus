import { describe, expect, it } from 'vitest'
import { checkScripts } from './check.js'
import { SCRIPT_EVENTS, ScriptError, type ScriptSource } from './types.js'

const TYPE_A = 'ct_d85ac719-7dd0-45d8-bf98-0da9e6ab0512'
const TYPE_B = 'ct_6af38bd9-a91d-49d9-9370-fa4e6c04769d'
const handler = () => undefined

const source = (name: string, overrides: Partial<ScriptSource> = {}): ScriptSource => ({
  name,
  sidecar: { componentType: TYPE_A, props: { value: 'fld_1' } },
  code: { default: { 'time/advance': handler } },
  ...overrides,
})

const message = (sources: ScriptSource[]): string => {
  try {
    checkScripts(sources)
  } catch (error) {
    expect(error).toBeInstanceOf(ScriptError)
    return (error as Error).message
  }
  return 'no error'
}

describe('checkScripts', () => {
  it('gives the checked scripts in the order of the sources', () => {
    const scripts = checkScripts([
      source('Count', { sidecar: { componentType: TYPE_B, props: { count: 'fld_2' } } }),
      source('Color'),
    ])

    expect(scripts.map((script) => script.name)).toEqual(['Count', 'Color'])
    expect(scripts[0]).toMatchObject({ componentType: TYPE_B, props: { count: 'fld_2' } })
    expect(scripts[1].handlers).toEqual({ 'time/advance': handler })
  })

  it('accepts a script with one handler', () => {
    expect(Object.keys(checkScripts([source('Count')])[0].handlers)).toEqual(['time/advance'])
  })

  it('accepts a default export with no handler', () => {
    expect(checkScripts([source('Count', { code: { default: {} } })])[0].handlers).toEqual({})
  })

  it('keeps a custom name', () => {
    const scripts = checkScripts([source('Count', { code: { default: { generate: handler } } })])
    expect(scripts[0].handlers).toEqual({ generate: handler })
  })

  it('accepts a handler of reload', () => {
    const scripts = checkScripts([source('Count', { code: { default: { reload: handler } } })])
    expect(Object.keys(scripts[0].handlers)).toEqual(['reload'])
    expect(SCRIPT_EVENTS).toContain('reload')
  })

  it('fails when there is no default export', () => {
    expect(message([source('Count', { code: {} })])).toBe('Count.ts: the default export is not an object of handlers')
  })

  it.each([
    ['a function', handler],
    ['a text', 'x'],
    ['null', null],
    ['a list', [handler]],
  ])('fails when the default export is %s', (_label, value) => {
    expect(message([source('Count', { code: { default: value } })])).toBe(
      'Count.ts: the default export is not an object of handlers',
    )
  })

  it('fails when a handler is not a function', () => {
    expect(message([source('Count', { code: { default: { start: 3 } } })])).toBe(
      'Count.ts: the handler "start" is not a function',
    )
  })

  it('fails when a code file is not a module', () => {
    expect(message([source('Count', { code: undefined })])).toBe(
      'Count.ts: the default export is not an object of handlers',
    )
  })

  it('fails with the error of the sidecar, named for the sidecar file', () => {
    expect(message([source('Color', { sidecar: { componentType: TYPE_A } })])).toBe(
      'Color.script.json: the sidecar has no prop map. Run the generator to write it.',
    )
  })

  it('fails for two scripts of one component type', () => {
    expect(message([source('A'), source('B')])).toBe(
      `A.script.json and B.script.json have the same component type ${TYPE_A}`,
    )
  })

  it('gives an empty list for no source', () => {
    expect(checkScripts([])).toEqual([])
  })
})
