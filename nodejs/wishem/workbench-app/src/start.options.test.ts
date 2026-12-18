// @vitest-environment node
import { resolve } from 'node:path'
import { describe, expect, it } from 'vitest'
import { claudeAdapterOptions, optionsFromArgs } from '../scripts/start.js'

const withInitCwd = <T>(value: string, run: () => T): T => {
  const before = process.env.INIT_CWD
  process.env.INIT_CWD = value
  try {
    return run()
  } finally {
    if (before === undefined) {
      delete process.env.INIT_CWD
    } else {
      process.env.INIT_CWD = before
    }
  }
}

describe('optionsFromArgs', () => {
  const base = resolve('/some/person/folder')

  it('resolves a relative --model against INIT_CWD', () => {
    expect(withInitCwd(base, () => optionsFromArgs(['--model', './model'])).model).toBe(resolve(base, 'model'))
  })

  it('resolves a relative --product against INIT_CWD', () => {
    expect(withInitCwd(base, () => optionsFromArgs(['--product', './product'])).product).toBe(resolve(base, 'product'))
  })

  it('resolves a relative --product-scripts against INIT_CWD', () => {
    expect(withInitCwd(base, () => optionsFromArgs(['--product-scripts', './rel-scripts'])).productScripts).toBe(
      resolve(base, 'rel-scripts'),
    )
  })

  it('resolves a relative --product-views against INIT_CWD', () => {
    expect(withInitCwd(base, () => optionsFromArgs(['--product-views', './product-views'])).productViews).toBe(
      resolve(base, 'product-views'),
    )
  })

  it.each([['--product'], ['--product-scripts']])('throws that %s must be a folder for an empty value', (name) => {
    expect(() => optionsFromArgs([name, ''])).toThrow(new Error(`${name} must be a folder`))
  })

  it.each<[string, string[]]>([
    ['--port', ['--port', '65536']],
    ['--port', ['--port', '1.5']],
    ['--port', ['--port=-1']],
    ['--port', ['--port', 'abc']],
    ['--hub-port', ['--hub-port', '65536']],
  ])('throws that %s must be a port number', (name, args) => {
    expect(() => optionsFromArgs(args)).toThrow(new Error(`${name} must be a number from 0 to 65535`))
  })

  it('throws for the removed option --product-code', () => {
    expect(() => optionsFromArgs(['--product-code', 'x'])).toThrow(
      expect.objectContaining({ message: "Unknown option '--product-code'" }) as Error,
    )
  })

  it('gives viewTypes false for --no-view-types and true with no option', () => {
    expect(optionsFromArgs(['--no-view-types']).viewTypes).toBe(false)
    expect(optionsFromArgs([]).viewTypes).toBe(true)
  })
})

describe('claudeAdapterOptions', () => {
  it('lets agentModel win over WISHEM_AGENT_MODEL', () => {
    expect(claudeAdapterOptions({ agentModel: 'a' }, { WISHEM_AGENT_MODEL: 'b' })).toEqual({ model: 'a' })
  })

  it('uses WISHEM_AGENT_MODEL when agentModel is not set', () => {
    expect(claudeAdapterOptions({}, { WISHEM_AGENT_MODEL: 'b' })).toEqual({ model: 'b' })
  })

  it('gives no model for an empty WISHEM_AGENT_MODEL', () => {
    expect(claudeAdapterOptions({}, { WISHEM_AGENT_MODEL: '' })).toEqual({})
  })

  it('gives no model key when there is no value', () => {
    expect('model' in claudeAdapterOptions({}, {})).toBe(false)
  })

  it('gives claudeCommand as command', () => {
    expect(claudeAdapterOptions({ claudeCommand: ['/bin/claude', '-x'] }, {})).toEqual({
      command: ['/bin/claude', '-x'],
    })
  })
})
