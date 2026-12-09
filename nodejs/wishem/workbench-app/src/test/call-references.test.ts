import { describe, expect, it } from 'vitest'
import { resolveArguments, UnresolvedReference } from './call-references.js'

const results = new Map<number, unknown>([
  [1, { hash: 'sha256-aa', nested: { list: ['x', 'y'] } }],
  [2, { asset: 'a_1' }],
])

describe('resolveArguments', () => {
  it('resolves a reference to an earlier result', () => {
    expect(resolveArguments({ value: '$1.hash' }, 3, results)).toEqual({ value: 'sha256-aa' })
  })

  it('resolves a nested path, in an array and in an object', () => {
    expect(resolveArguments({ a: ['$1.nested.list.1'], b: { c: '$2.asset' } }, 3, results)).toEqual({
      a: ['y'],
      b: { c: 'a_1' },
    })
  })

  it('gives an escaped $$ as a text that starts with one $', () => {
    expect(resolveArguments({ value: '$$1.hash' }, 3, results)).toEqual({ value: '$1.hash' })
  })

  it('keeps a text that is not a reference', () => {
    expect(resolveArguments({ value: 'cost $5', n: 4 }, 3, results)).toEqual({ value: 'cost $5', n: 4 })
  })

  it('refuses a reference to a later call or to the same call', () => {
    expect(() => resolveArguments({ value: '$3.hash' }, 3, results)).toThrow(UnresolvedReference)
    expect(() => resolveArguments({ value: '$4.hash' }, 3, results)).toThrow(UnresolvedReference)
  })

  it('refuses a reference to a result that is missing', () => {
    expect(() => resolveArguments({ value: '$5.hash' }, 6, results)).toThrow(/call 5 has no result/)
  })

  it('refuses a path that the result does not hold', () => {
    expect(() => resolveArguments({ value: '$1.nope' }, 3, results)).toThrow(/has no field "nope"/)
  })
})

describe('resolveArguments with a part inside a text', () => {
  const values = new Map<number, unknown>([[1, { id: 'ct_1', seq: 4, list: ['x'] }]])

  it('gives a string value as it is', () => {
    expect(resolveArguments({ code: "const IMAGE = '{{$1.id}}'" }, 2, values)).toEqual({
      code: "const IMAGE = 'ct_1'",
    })
  })

  it('gives each other value as JSON', () => {
    expect(resolveArguments({ a: 'seq {{$1.seq}}', b: 'list {{$1.list}}' }, 2, values)).toEqual({
      a: 'seq 4',
      b: 'list ["x"]',
    })
  })

  it('replaces each of two parts in one text of more than one line', () => {
    expect(resolveArguments({ code: "a = '{{$1.id}}'\nb = '{{$1.list.0}}'\n" }, 2, values)).toEqual({
      code: "a = 'ct_1'\nb = 'x'\n",
    })
  })

  it('refuses a part that does not resolve, and names the call and the field', () => {
    const run = () => resolveArguments({ code: "x = '{{$1.missing}}'" }, 2, values)
    expect(run).toThrow(UnresolvedReference)
    expect(run).toThrow('The reference "$1.missing" does not resolve: call 1 has no field "missing".')
  })

  it('keeps a part in a text that starts with $$', () => {
    expect(resolveArguments({ value: '$$ {{$1.id}}' }, 2, values)).toEqual({ value: '$ {{$1.id}}' })
  })
})
