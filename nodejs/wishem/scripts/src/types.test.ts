import { describe, expectTypeOf, it } from 'vitest'
import type { HandlerResult, PropValue, Script, ScriptContext, ScriptRefs } from './types.js'

interface Props {
  readonly prompt: string | undefined
}

interface Refs {
  readonly target: { readonly image: string | undefined }
}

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

  it('has the default references of ScriptRefs', () => {
    expectTypeOf<ScriptContext['ref']>().parameter(0).toEqualTypeOf<string>()
    expectTypeOf<ScriptRefs>().toEqualTypeOf<Readonly<Record<string, Readonly<Record<string, PropValue>>>>>()
  })
})
