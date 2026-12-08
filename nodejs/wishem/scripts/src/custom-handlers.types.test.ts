import { describe, expect, expectTypeOf, it } from 'vitest'
import type { CustomEvent, Handler, Script, ScriptContext } from './types.js'

interface Props {
  readonly title: string | undefined
}

describe('Script with custom names', () => {
  it('gives a custom handler the props and the event of its name', () => {
    const script = {
      'reset-title': (props, context) => {
        expectTypeOf(props).toEqualTypeOf<Readonly<Props>>()
        expectTypeOf(context.event).toEqualTypeOf<CustomEvent<'reset-title'>>()
        expectTypeOf(context.event.type).toEqualTypeOf<'reset-title'>()
        return { title: 'Wishem' }
      },
    } satisfies Script<Props, 'reset-title'>
    expectTypeOf(script['reset-title']).toBeFunction()
  })

  it('keeps the handlers of the events', () => {
    const script = {
      start: () => undefined,
      'time/advance': (_props, { event }) => {
        expectTypeOf(event.ms).toBeNumber()
        return undefined
      },
    } satisfies Script<Props, 'reset-title'>
    expectTypeOf(script.start).toBeFunction()
  })

  it('rejects a custom name that the type does not list', () => {
    const handler: Handler<Props, CustomEvent<'reset-title'>> = () => undefined
    // @ts-expect-error -- the type lists no custom name
    const unlisted = { 'reset-title': handler } satisfies Script<Props>
    // @ts-expect-error -- `other` is not listed
    const other = { other: handler } satisfies Script<Props, 'reset-title'>
    expectTypeOf(unlisted).toBeObject()
    expectTypeOf(other).toBeObject()
  })

  it('types the context of a custom event', () => {
    expectTypeOf<ScriptContext<CustomEvent<'generate'>>['event']>().toEqualTypeOf<CustomEvent<'generate'>>()
  })

  it('gives the type of a value of a custom event, which a handler narrows', () => {
    const script = {
      move: (_props, context) => {
        expectTypeOf(context.event.values.x).toEqualTypeOf<string | number | boolean | undefined>()
        const { x } = context.event.values
        return typeof x === 'number' ? { moveX: x } : undefined
      },
    } satisfies Script<{ readonly moveX: number | undefined }, 'move'>
    const context = { event: { type: 'move', values: { x: 1, y: 0 } } } as unknown as ScriptContext<CustomEvent<'move'>>
    expect(script.move({ moveX: undefined }, context)).toEqual({ moveX: 1 })
  })

  it('has no custom member by default', () => {
    expectTypeOf<keyof Script<Props>>().toEqualTypeOf<
      'time/advance' | 'start' | 'enable' | 'disable' | 'changed' | 'reload'
    >()
  })
})
