import { describe, expect, it } from 'vitest'
import { checkScripts } from './check.js'
import { stage } from './stage.js'
import { task } from './task.js'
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
  const stageSidecar = { componentType: TYPE_A, props: {}, stage: {} }

  it.each([
    ['no handler', {}],
    ['a handler run that is not a task', { run: handler }],
    ['a task of a different name', { generate: task(() => Promise.resolve(undefined)) }],
  ])('fails for a stage sidecar with %s', (_label, handlers) => {
    expect(message([source('Flip', { sidecar: stageSidecar, code: { default: handlers } })])).toBe(
      'Flip: the script of a stage type is made with stage()',
    )
  })

  it('accepts a stage sidecar with a script of stage()', () => {
    const code = { default: stage(() => ({ pictures: [] })) }
    expect(message([source('Flip', { sidecar: stageSidecar, code })])).toBe('no error')
  })

  it('gives the stage of the sidecar in the loaded script, and no member for none', () => {
    const scripts = checkScripts([
      source('Flip', {
        sidecar: { componentType: TYPE_B, props: {}, stage: {} },
        code: { default: { run: task(() => Promise.resolve(undefined)) } },
      }),
      source('Count'),
    ])
    expect(scripts[0].stage).toEqual({})
    expect(scripts.map(({ code }) => code)).toEqual(['', ''])
    expect('stage' in scripts[1]).toBe(false)
  })

  it('gives the checked scripts in the order of the sources', () => {
    const scripts = checkScripts([
      source('Count', { sidecar: { componentType: TYPE_B, props: { count: 'fld_2' } } }),
      source('Color'),
    ])

    expect(scripts.map((script) => script.name)).toEqual(['Count', 'Color'])
    expect(scripts[0]).toMatchObject({ componentType: TYPE_B, props: { count: 'fld_2' } })
    expect(scripts[1].handlers).toEqual({ 'time/advance': handler })
  })

  it('gives model true for a sidecar with model true, and no member for none', () => {
    const scripts = checkScripts([
      source('Judge', { sidecar: { componentType: TYPE_B, props: {}, model: true } }),
      source('Count'),
    ])
    expect(scripts[0].model).toBe(true)
    expect('model' in scripts[1]).toBe(false)
  })

  it('gives the declared secrets in the order of the sidecar, and no member for none', () => {
    const scripts = checkScripts([
      source('Generator', {
        sidecar: { componentType: TYPE_B, props: {}, secrets: ['retro-diffusion', 'fake-image'] },
      }),
      source('Count'),
    ])
    expect(scripts[0].secrets).toEqual(['retro-diffusion', 'fake-image'])
    expect('secrets' in scripts[1]).toBe(false)
  })

  it('fails with the error of the sidecar for a bad secret list', () => {
    expect(
      message([source('Generator', { sidecar: { componentType: TYPE_A, props: {}, secrets: ['Bad_Name'] } })]),
    ).toContain('Generator.script.json: the secret name "Bad_Name" is not correct.')
  })

  it('freezes the handlers of a script', () => {
    expect(Object.isFrozen(checkScripts([source('Count')])[0].handlers)).toBe(true)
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

  it('accepts a custom name with digits and hyphens', () => {
    const scripts = checkScripts([
      source('Count', { code: { default: { 'reset-title': handler, 'step-2': handler } } }),
    ])
    expect(Object.keys(scripts[0].handlers)).toEqual(['reset-title', 'step-2'])
  })

  it.each(['Reset_Title', 'reset_title', 'Reset', '-reset', 'reset-', '2fast', 'time/step', ''])(
    'fails for the handler name %j that is not correct',
    (key) => {
      expect(message([source('Count', { code: { default: { [key]: handler } } })])).toBe(
        `Count.ts: the handler name "${key}" is not correct. A custom name has lowercase letters, digits, and hyphens.`,
      )
    },
  )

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

  it('fails when the code is null', () => {
    expect(message([source('Count', { code: null })])).toBe('Count.ts: the default export is not an object of handlers')
  })

  it('fails for a value that is not a function before it checks the name', () => {
    expect(message([source('Count', { code: { default: { Reset_Title: 3 } } })])).toBe(
      'Count.ts: the handler "Reset_Title" is not a function',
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

  it('reads the default export and the text of a thrown value in the option inScript', () => {
    let inside = false
    let readInside = false
    const code = {
      default: {
        get 'time/advance'() {
          readInside = inside
          return handler
        },
      },
    }
    checkScripts([source('Count', { code })], {
      inScript: (_source, body) => {
        inside = true
        try {
          return body()
        } finally {
          inside = false
        }
      },
    })
    expect(readInside).toBe(true)
  })

  it('reads the text of a thrown value in the option inScript', () => {
    let inside = false
    let textInside = false
    const thrown = {
      toString: () => {
        textInside = inside
        return 'bad text'
      },
    }
    const code = {
      default: {
        get 'time/advance'(): never {
          // eslint-disable-next-line @typescript-eslint/only-throw-error
          throw thrown
        },
      },
    }
    expect(() =>
      checkScripts([source('Count', { code })], {
        inScript: (_source, body) => {
          inside = true
          try {
            return body()
          } finally {
            inside = false
          }
        },
      }),
    ).toThrow('Count.ts: the default export cannot be read: bad text')
    expect(textInside).toBe(true)
  })

  it('fails when a read of the default export throws', () => {
    const code = {
      default: new Proxy(
        {},
        {
          ownKeys: () => {
            throw new Error('keys')
          },
        },
      ),
    }
    expect(message([source('Count', { code })])).toBe('Count.ts: the default export cannot be read: keys')
  })

  it('fails with a fixed text when a getter throws a value that throws at instanceof and at its text', () => {
    const hostile = new Proxy(
      {},
      {
        getPrototypeOf: () => {
          // eslint-disable-next-line @typescript-eslint/only-throw-error
          throw { toString: () => 'x' }
        },
      },
    )
    const code = {
      default: {
        get 'time/advance'(): never {
          // eslint-disable-next-line @typescript-eslint/only-throw-error
          throw hostile
        },
      },
    }
    expect(message([source('Count', { code })])).toBe(
      'Count.ts: the default export cannot be read: The error has no text.',
    )
  })

  it('keeps the scope of the source on the loaded script', () => {
    const scope = { name: 'Count' }
    expect(checkScripts([source('Count', { scope })])[0]?.scope).toBe(scope)
    expect(checkScripts([source('Count')])[0]).not.toHaveProperty('scope')
  })

  it('gives an empty list for no source', () => {
    expect(checkScripts([])).toEqual([])
  })
})
