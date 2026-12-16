import { describe, expect, it } from 'vitest'
import { parseScriptSidecar } from './sidecar.js'
import { ScriptError } from './types.js'

const TYPE = 'ct_d85ac719-7dd0-45d8-bf98-0da9e6ab0512'
const FIELD = 'fld_694d6cb2-97e8-444e-961e-aa76744837fb'

const failure = (value: unknown): unknown => {
  try {
    parseScriptSidecar('Color.script.json', value)
  } catch (error) {
    return error
  }
  return undefined
}

describe('parseScriptSidecar', () => {
  it('gives the component type and the prop map of a correct sidecar', () => {
    expect(parseScriptSidecar('Color.script.json', { componentType: TYPE, props: { color: FIELD } })).toEqual({
      componentType: TYPE,
      props: { color: FIELD },
    })
  })

  it('ignores other keys', () => {
    const sidecar = parseScriptSidecar('Color.script.json', { componentType: TYPE, props: {}, kind: 'react', x: 1 })
    expect(sidecar).toEqual({ componentType: TYPE, props: {} })
  })

  it('keeps the order of the map, and copies it', () => {
    const props = { b: 'fld_2', a: 'fld_1' }
    const sidecar = parseScriptSidecar('A.script.json', { componentType: TYPE, props })
    expect(Object.keys(sidecar.props)).toEqual(['b', 'a'])
    expect(sidecar.props).not.toBe(props)
  })

  it('fails with no prop map', () => {
    const error = failure({ componentType: TYPE })
    expect(error).toBeInstanceOf(ScriptError)
    expect((error as Error).message).toBe(
      'Color.script.json: the sidecar has no prop map. Run the generator to write it.',
    )
  })

  it('fails with the reserved name', () => {
    const error = failure({ componentType: TYPE, props: { through: FIELD } })
    expect(error).toBeInstanceOf(ScriptError)
    expect((error as Error).message).toBe('Color.script.json: the prop map has the reserved name "through"')
  })

  it('fails with the reserved name of the new assets', () => {
    const error = failure({ componentType: TYPE, props: { newAssets: FIELD } })
    expect(error).toBeInstanceOf(ScriptError)
    expect((error as Error).message).toBe('Color.script.json: the prop map has the reserved name "newAssets"')
  })

  it.each([
    ['a name that is not correct', { 'max-health': FIELD }],
    ['a name that starts with a digit', { '2nd': FIELD }],
    ['a value that is not a text', { color: 3 }],
    ['a list', [FIELD]],
    ['an empty list', []],
    ['null', null],
    ['a text', FIELD],
    ['an empty text', ''],
  ])('fails with %s in the prop map', (_label, props) => {
    const error = failure({ componentType: TYPE, props })
    expect(error).toBeInstanceOf(ScriptError)
    expect((error as Error).message).toBe('Color.script.json: the entry "props" is not a map from names to field IDs')
  })

  it.each([
    ['no component type', { props: {} }],
    ['a component type that is not a text', { componentType: 5, props: {} }],
    ['a value that is not an object', 'text'],
    ['null', null],
    ['a list', []],
  ])('fails with %s', (_label, value) => {
    const error = failure(value)
    expect(error).toBeInstanceOf(ScriptError)
    expect((error as Error).message).toBe('Color.script.json: the sidecar is not an object with a text "componentType"')
  })

  describe('the key model', () => {
    const FILE = 'Judge.script.json'

    it('gives model true for a sidecar with model true', () => {
      expect(parseScriptSidecar(FILE, { componentType: TYPE, props: {}, model: true }).model).toBe(true)
    })

    it('has no member model with no field and with model false', () => {
      expect('model' in parseScriptSidecar(FILE, { componentType: TYPE, props: {} })).toBe(false)
      expect('model' in parseScriptSidecar(FILE, { componentType: TYPE, props: {}, model: false })).toBe(false)
    })

    it('fails for a value that is not true or false', () => {
      expect(() => parseScriptSidecar(FILE, { componentType: TYPE, props: {}, model: 'yes' })).toThrow(
        `${FILE}: the entry "model" is not true or false`,
      )
    })
  })

  describe('the key secrets', () => {
    const FILE = 'Generator.script.json'
    const RULE = 'Use 1 to 64 characters: a to z, 0 to 9, and "-", with no "-" first.'
    const message = (secrets: unknown) => {
      try {
        parseScriptSidecar(FILE, { componentType: TYPE, props: {}, secrets })
      } catch (error) {
        expect(error).toBeInstanceOf(ScriptError)
        return (error as Error).message
      }
      return undefined
    }

    it('gives the declared names in the order of the sidecar', () => {
      const sidecar = parseScriptSidecar(FILE, {
        componentType: TYPE,
        props: {},
        secrets: ['retro-diffusion', 'fake-image'],
      })
      expect(sidecar.secrets).toEqual(['retro-diffusion', 'fake-image'])
    })

    it('has no member secrets when the sidecar declares none', () => {
      expect('secrets' in parseScriptSidecar(FILE, { componentType: TYPE, props: {} })).toBe(false)
    })

    it('fails for a value that is not a list', () => {
      expect(message('retro-diffusion')).toBe(`${FILE}: the entry "secrets" is not a list of 1 to 16 secret names`)
    })

    it('fails for an empty list', () => {
      expect(message([])).toBe(`${FILE}: the entry "secrets" is not a list of 1 to 16 secret names`)
    })

    it('fails for 17 names', () => {
      expect(message(Array.from({ length: 17 }, (_, index) => `s${index}`))).toBe(
        `${FILE}: the entry "secrets" is not a list of 1 to 16 secret names`,
      )
    })

    it('fails for a name that is not correct', () => {
      expect(message(['Retro_Diffusion'])).toBe(`${FILE}: the secret name "Retro_Diffusion" is not correct. ${RULE}`)
    })

    it('fails for a name that is not text', () => {
      expect(message([7])).toBe(`${FILE}: a secret name is text. ${RULE}`)
    })

    it('fails for a name two times', () => {
      expect(message(['retro-diffusion', 'retro-diffusion'])).toBe(
        `${FILE}: the secret "retro-diffusion" is in the list two times`,
      )
    })
  })

  describe('the key stage', () => {
    const FILE = 'Flip.script.json'
    const props = { pushed: 'fld_1', references: 'fld_2' }
    const parse = (stage: unknown) => parseScriptSidecar(FILE, { componentType: TYPE, props, stage })
    const message = (stage: unknown) => {
      try {
        parse(stage)
      } catch (error) {
        expect(error).toBeInstanceOf(ScriptError)
        return (error as Error).message
      }
      return undefined
    }

    it('gives a stage with no entry for an empty key', () => {
      expect(parse({}).stage).toEqual({})
    })

    it('has no member stage when the sidecar has no key stage', () => {
      expect('stage' in parseScriptSidecar(FILE, { componentType: TYPE, props })).toBe(false)
    })

    it('gives each key, and ignores other keys', () => {
      const stage = {
        cost: 0.02,
        each: true,
        state: ['pushed'],
        references: ['references'],
        from: 'Generate',
        action: 'x'.repeat(24),
      }
      expect(parse({ ...stage, other: 1 }).stage).toEqual(stage)
    })

    it.each(['automatic', 'manual', undefined])('fails for the entry run with the value %s', (run) => {
      expect(message({ run })).toBe(`${FILE}: the entry "stage.run" is not an entry of "stage"`)
    })

    it('accepts the price 0', () => {
      expect(parse({ cost: 0 }).stage).toEqual({ cost: 0 })
    })

    it.each([true, -1, '0.02', null, Number.NaN, Number.POSITIVE_INFINITY])('fails for the price %s', (cost) => {
      expect(message({ cost })).toBe(`${FILE}: the entry "stage.cost" is not a number from 0`)
    })

    it.each(['state', 'references'])('fails for a name of %s that is not a prop', (key) => {
      expect(message({ [key]: ['missing'] })).toBe(
        `${FILE}: the entry "stage.${key}" names "missing", which is not a prop`,
      )
    })

    it.each(['toString', 'constructor'])('fails for the name %s of the object prototype', (name) => {
      expect(message({ state: [name] })).toBe(`${FILE}: the entry "stage.state" names "${name}", which is not a prop`)
    })

    it.each([
      ['a stage that is not an object', 'manual', 'the entry "stage" is not an object'],
      ['a stage that is a list', [], 'the entry "stage" is not an object'],
      ['an each that is not a boolean', { each: 'yes' }, 'the entry "stage.each" is not true or false'],
      ['a state that is not a list', { state: 'pushed' }, 'the entry "stage.state" is not a list of prop names'],
      [
        'a name of references that is not a text',
        { references: [1] },
        'the entry "stage.references" is not a list of prop names',
      ],
      ['a from that is not a text', { from: 1 }, 'the entry "stage.from" is not a text'],
      [
        'an action that is not a text',
        { action: 1 },
        'the entry "stage.action" is not a text of at most 24 characters',
      ],
      [
        'an action that is too long',
        { action: 'x'.repeat(25) },
        'the entry "stage.action" is not a text of at most 24 characters',
      ],
    ])('fails for %s', (_label, stage, problem) => {
      expect(message(stage)).toBe(`${FILE}: ${problem}`)
    })
  })
})
