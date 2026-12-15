import { describe, expect, expectTypeOf, it } from 'vitest'
import {
  SCRIPT_EVENTS,
  ScriptError,
  type Handler,
  type LoadedScript,
  type HandlerResult,
  type PropValue,
  type Script,
  type ScriptContext,
  type ScriptRefs,
  type ScriptSelf,
} from './types.js'

describe('SCRIPT_EVENTS', () => {
  it('lists the names of the events in order', () => {
    expect([...SCRIPT_EVENTS]).toEqual(['time/advance', 'start', 'enable', 'disable', 'changed', 'reload'])
  })
})

describe('ScriptError', () => {
  it('is an Error with the name ScriptError', () => {
    const error = new ScriptError('text')
    expect(error).toBeInstanceOf(Error)
    expect(error.name).toBe('ScriptError')
    expect(error.message).toBe('text')
  })
})

describe('LoadedScript', () => {
  it('type-checks with no secrets and with secrets', () => {
    const base = { name: 'Count', code: '', componentType: 'ct_1', props: {}, handlers: {} } satisfies LoadedScript
    const declared = { ...base, secrets: ['fake-image'] } satisfies LoadedScript
    expectTypeOf(base).toExtend<LoadedScript>()
    expectTypeOf(declared.secrets).toEqualTypeOf<string[]>()
  })

  it('has an optional member secrets of a list of text', () => {
    expectTypeOf<LoadedScript['secrets']>().toEqualTypeOf<readonly string[] | undefined>()
  })
})

interface Props {
  readonly prompt: string | undefined
}

interface Refs {
  readonly target: { readonly image: string | undefined }
  readonly extra: { readonly note: string | undefined }
}

type Target = Readonly<Refs['target']> | undefined

describe('Script with references', () => {
  it('accepts a write through a prop that the type holds', () => {
    const script = {
      start: () => ({ prompt: 'a', through: { target: { image: 'H1' } } }),
    } satisfies Script<Props, never, Refs>
    expectTypeOf(script.start).toBeFunction()
  })

  it('accepts a write of a part of the members of a target', () => {
    const result: HandlerResult<Props, Refs> = { through: { target: {} } }
    expectTypeOf(result.through).not.toBeAny()
  })

  it('rejects a name that the type does not hold', () => {
    // @ts-expect-error -- `picture` is not a member of `target`
    const member = { start: () => ({ through: { target: { picture: 'H1' } } }) } satisfies Script<Props, never, Refs>
    // @ts-expect-error -- `other` is not a prop of the references
    const prop = { start: () => ({ through: { other: { image: 'H1' } } }) } satisfies Script<Props, never, Refs>
    expectTypeOf(member).toBeObject()
    expectTypeOf(prop).toBeObject()
  })

  it('rejects a value of the wrong type', () => {
    // @ts-expect-error -- `image` is a string
    const value = { start: () => ({ through: { target: { image: 3 } } }) } satisfies Script<Props, never, Refs>
    expectTypeOf(value).toBeObject()
  })

  it('types ref with the names of the references', () => {
    const script = {
      start: (_props, context) => {
        expectTypeOf(context.ref('target')).toEqualTypeOf<Readonly<Refs['target']> | undefined>()
        // @ts-expect-error -- `other` is not a prop of the references
        context.ref('other')
        return undefined
      },
    } satisfies Script<Props, never, Refs>
    expectTypeOf(script.start).toBeFunction()
  })

  it('types ref in the context of a custom event', () => {
    const script = {
      go: (_props, context) => {
        expectTypeOf(context.ref('target')).toEqualTypeOf<Readonly<Refs['target']> | undefined>()
        return { through: { target: { image: undefined } } }
      },
    } satisfies Script<Props, 'go', Refs>
    expectTypeOf(script.go).toBeFunction()
  })

  it('keeps the own props in the result', () => {
    // @ts-expect-error -- `prompt` is a string
    const own = { start: () => ({ prompt: 3 }) } satisfies Script<Props, never, Refs>
    expectTypeOf(own).toBeObject()
  })
})

describe('Script with references, for each handler', () => {
  it('types ref and through in each handler', () => {
    const script = {
      'time/advance': (_props, context) => {
        expectTypeOf(context.ref('target')).toEqualTypeOf<Target>()
        return { through: { target: { image: 'H1' } } }
      },
      start: (_props, context) => {
        expectTypeOf(context.ref('target')).toEqualTypeOf<Target>()
        return { through: { target: { image: 'H1' } } }
      },
      enable: (_props, context) => {
        expectTypeOf(context.ref('target')).toEqualTypeOf<Target>()
        return { through: { target: { image: 'H1' } } }
      },
      disable: (_props, context) => {
        expectTypeOf(context.ref('target')).toEqualTypeOf<Target>()
        return { through: { target: { image: 'H1' } } }
      },
      changed: (_props, context) => {
        expectTypeOf(context.ref('target')).toEqualTypeOf<Target>()
        return { through: { target: { image: 'H1' } } }
      },
      reload: (_props, context) => {
        expectTypeOf(context.ref('target')).toEqualTypeOf<Target>()
        return { through: { target: { image: 'H1' } } }
      },
    } satisfies Script<Props, never, Refs>
    expectTypeOf(script).toBeObject()
  })

  it('rejects a write of a wrong value in each handler', () => {
    const script = {
      // @ts-expect-error -- `image` is a string
      'time/advance': () => ({ through: { target: { image: 3 } } }),
      // @ts-expect-error -- `image` is a string
      enable: () => ({ through: { target: { image: 3 } } }),
      // @ts-expect-error -- `image` is a string
      disable: () => ({ through: { target: { image: 3 } } }),
      // @ts-expect-error -- `image` is a string
      changed: () => ({ through: { target: { image: 3 } } }),
      // @ts-expect-error -- `image` is a string
      reload: () => ({ through: { target: { image: 3 } } }),
    } satisfies Script<Props, never, Refs>
    expectTypeOf(script).toBeObject()
  })

  it('accepts a write through a part of the targets', () => {
    const result: HandlerResult<Props, Refs> = { through: { extra: { note: 'n' } } }
    expectTypeOf(result.through).not.toBeAny()
  })
})

describe('the props and the references of a handler', () => {
  interface MutableProps {
    prompt: string | undefined
  }

  interface MutableRefs {
    target: { image: string | undefined }
  }

  it('gives the props as read-only', () => {
    const script = {
      start: (props) => {
        // @ts-expect-error -- the props are read-only
        props.prompt = 'x'
        return undefined
      },
    } satisfies Script<MutableProps, never, MutableRefs>
    expectTypeOf(script).toBeObject()
  })

  it('gives the props of a target as read-only', () => {
    const script = {
      start: (_props, context) => {
        const target = context.ref('target')
        if (target) {
          // @ts-expect-error -- the props of a target are read-only
          target.image = 'x'
        }
        return undefined
      },
    } satisfies Script<MutableProps, never, MutableRefs>
    expectTypeOf(script).toBeObject()
  })

  it('gives the props of the event changed as a list of names', () => {
    const script = {
      changed: (_props, { event }) => {
        expectTypeOf(event.props).toEqualTypeOf<readonly string[]>()
        return undefined
      },
    } satisfies Script<Props, never, Refs>
    expectTypeOf(script).toBeObject()
  })
})

describe('the defaults of the references', () => {
  it('gives through the default references in HandlerResult', () => {
    const result: HandlerResult<Props> = { through: { anything: { member: 'v' } } }
    // @ts-expect-error -- a member is a prop value
    const wrong: HandlerResult<Props> = { through: { anything: { member: { nested: 1 } } } }
    expectTypeOf(result.through).not.toBeAny()
    expectTypeOf(wrong).toBeObject()
  })

  it('gives ref the default references in Handler', () => {
    type Context = Parameters<Handler<Props>>[1]
    expectTypeOf<Context['ref']>().parameter(0).toEqualTypeOf<string>()
    expectTypeOf<ReturnType<Context['ref']>>().toEqualTypeOf<Readonly<Record<string, PropValue>> | undefined>()
  })

  it('types through of an untyped result as an object', () => {
    const result: HandlerResult<Record<string, PropValue>> = {}
    const through: object | undefined = result.through
    expectTypeOf(through).not.toBeAny()
  })
})

describe('the new assets of a task result', () => {
  it('gives HandlerResult no newAssets', () => {
    // @ts-expect-error -- only the result of a task has `newAssets`
    const result: HandlerResult<Props> = { newAssets: [] }
    expectTypeOf(result).toBeObject()
  })

  it('gives ScriptContext no newId', () => {
    expectTypeOf<ScriptContext>().not.toHaveProperty('newId')
  })
})

describe('an untyped Script', () => {
  it('returns through and calls ref with any name', () => {
    const script: Script = {
      start: (_props, context) => {
        const target = context.ref('anything')
        expectTypeOf(target).toEqualTypeOf<Readonly<Record<string, PropValue>> | undefined>()
        return { through: { whatever: { field: 'value', count: 2 } } }
      },
    }
    expectTypeOf(script.start!).toBeFunction()
  })

  it('gives the context the self of the component and a random function', () => {
    expectTypeOf<ScriptContext['self']>().toEqualTypeOf<ScriptSelf>()
    expectTypeOf<ScriptContext['random']>().toEqualTypeOf<() => number>()
  })

  it('has the default references of ScriptRefs', () => {
    expectTypeOf<ScriptContext['ref']>().parameter(0).toEqualTypeOf<string>()
    expectTypeOf<ReturnType<ScriptContext['ref']>>().toEqualTypeOf<Readonly<Record<string, PropValue>> | undefined>()
    expectTypeOf<ScriptRefs>().toEqualTypeOf<Readonly<Record<string, Readonly<Record<string, PropValue>>>>>()
  })
})
