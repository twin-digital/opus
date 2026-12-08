import { describe, expect, it } from 'vitest'
import { malformedPatches, patchExamples } from './examples.js'
import { applyPatch, diffValue, PatchError } from './patch.js'

const freeze = <T>(value: T): T => {
  if (typeof value === 'object' && value !== null) {
    Object.values(value).forEach(freeze)
    Object.freeze(value)
  }
  return value
}

const parse = (text: string) => JSON.parse(text) as unknown

const isDeepFrozen = (value: unknown): boolean =>
  typeof value !== 'object' || value === null || (Object.isFrozen(value) && Object.values(value).every(isDeepFrozen))

const expectApply = (before: unknown, patch: unknown, after: unknown) => {
  const text = JSON.stringify(before)
  const result = applyPatch(freeze(before), patch)
  expect(JSON.stringify(result)).toBe(JSON.stringify(after))
  expect(JSON.stringify(before)).toBe(text)
}

const expectFault = (before: unknown, patch: unknown) => {
  const text = JSON.stringify(before)
  expect(() => applyPatch(freeze(before), patch)).toThrow(PatchError)
  expect(JSON.stringify(before)).toBe(text)
}

describe('the patch examples', () => {
  it.each(patchExamples)('$name', ({ before, patch, after }) => {
    expectApply(structuredClone(before), patch, after)
  })

  it.each(malformedPatches)('$name', ({ before, patch }) => {
    expectFault(structuredClone(before), patch)
  })
})

describe('A patch holds the changes of one part', () => {
  it('A field of a component', () => {
    expectApply(
      { entities: [{ id: 'e1', fields: { x: 1, y: 2 } }] },
      { p: { entities: { p: { '0': { p: { fields: { s: { x: 5 } } } } } } } },
      { entities: [{ id: 'e1', fields: { x: 5, y: 2 } }] },
    )
  })

  it('A key is removed and a key is added', () => {
    expectApply({ a: 1, b: 2 }, { d: ['a'], s: { c: 3 } }, { b: 2, c: 3 })
  })

  it('A list grows', () => {
    expectApply({ log: ['a', 'b'] }, { p: { log: { n: 3, s: { '2': 'c' } } } }, { log: ['a', 'b', 'c'] })
  })

  it('A list gets shorter', () => {
    expectApply({ log: ['a', 'b', 'c'] }, { p: { log: { n: 1 } } }, { log: ['a'] })
  })

  it('applies to an array', () => {
    expectApply([1, 2], { s: { '1': 3 } }, [1, 3])
  })
})

describe('The keys and the indexes of a patch', () => {
  it('Two new keys', () => {
    expectApply({ a: 1 }, { s: { c: 3, b: 2 } }, { a: 1, c: 3, b: 2 })
  })

  it('A value of an existing key', () => {
    expectApply({ a: 1, b: 2 }, { s: { a: 9 } }, { a: 9, b: 2 })
  })

  it('A list in a list', () => {
    const before = {
      grid: [
        [1, 2],
        [3, 4],
      ],
    }
    expectApply(before, parse('{"p":{"grid":{"p":{"1":{"s":{"0":7}}}}}}'), {
      grid: [
        [1, 2],
        [7, 4],
      ],
    })
  })

  it('A new key of decimal digits', () => {
    expect(diffValue({ a: 1 }, { a: 1, '1': 2 })).toBe('whole')
  })

  it('gets each new place of a longer array from `s`', () => {
    expectApply([], { n: 12, s: Object.fromEntries([...Array(12).keys()].map((i) => [String(i), i])) }, [
      ...Array(12).keys(),
    ])
  })

  it('reads an index of an object as a key', () => {
    expectApply({ '1': 'a', '2': 'b' }, { d: ['2'], s: { '1': 'c' } }, { '1': 'c' })
  })
})

describe('A remote port closes the connection for a patch that it cannot apply', () => {
  it.each<[string, unknown, unknown]>([
    ['a part that the client does not have', undefined, { s: { x: 1 } }],
    ['a target that is a number', 1, { s: { x: 1 } }],
    ['a target that is null', null, { s: { x: 1 } }],
    ['a patch that is a number', {}, 1],
    ['a patch that is null', {}, null],
    ['a patch that is a list', [], []],
    ['an empty patch', { a: 1 }, {}],
    ['an unknown key of a patch', { a: 1 }, { x: 1 }],
    ['an unknown key beside a known key', { a: 1 }, { s: { a: 2 }, x: 1 }],
    ['`n` on an object', { a: 1 }, { n: 1 }],
    ['`n` that is negative', [1], { n: -1 }],
    ['`n` that is not an integer', [1], { n: 0.5 }],
    ['`n` that is 2^53', [1], { n: 2 ** 53 }],
    ['`n` that is a text', [1], { n: '0' }],
    ['`n` that is null', [1], { n: null }],
    ['`d` on an array', [1], { d: ['0'] }],
    ['an empty `d` on an array', [1], { d: [] }],
    ['`d` that is not a list', { a: 1 }, { d: 'a' }],
    ['`d` with a number', { '1': 1 }, { d: [1] }],
    ['a repeated key in `d`', { a: 1 }, { d: ['a', 'a'] }],
    ['`p` that is not an object', [[1]], { p: [{ n: 0 }] }],
    ['`s` that is not an object', [1], { s: [2] }],
    ['a key in `d` and `s`', { a: 1 }, { d: ['a'], s: { a: 2 } }],
    ['a key in `d` and `p`', { a: [1] }, { d: ['a'], p: { a: { n: 0 } } }],
    ['a key in `p` and `s`', { a: [1] }, { p: { a: { n: 0 } }, s: { a: 2 } }],
    ['a key of `d` that the target does not have', { a: 1 }, { d: ['b'] }],
    ['A patch for a key that does not exist', { a: { x: 1 } }, { p: { b: { s: { x: 2 } } } }],
    ['a key of `p` that only the prototype has', {}, parse('{"p":{"__proto__":{"s":{"x":1}}}}')],
    ['a `p` child that is a number', { a: 1 }, { p: { a: { s: { x: 1 } } } }],
    ['a `p` child that is null', { a: null }, { p: { a: { s: { x: 1 } } } }],
    ['an index with a leading zero', [1, 2], { s: { '01': 3 } }],
    ['an index with a sign', [1, 2], { s: { '+1': 3 } }],
    ['a negative index', [1, 2], { s: { '-1': 3 } }],
    ['an index that is not a number', [1, 2], { s: { length: 0 } }],
    ['An index past the end', { list: [1, 2] }, { p: { list: { s: { '2': 3 } } } }],
    ['an index of `s` that `n` removes', [1, 2], { n: 1, s: { '1': 3 } }],
    ['an index of `p` past the end', [[1]], { p: { '1': { n: 0 } } }],
    ['an index of `p` that `n` removes', [[1]], { n: 0, p: { '0': { n: 0 } } }],
    ['an index of `p` that `n` adds', [], { n: 1, p: { '0': { n: 0 } } }],
    ['A longer list with a hole', { list: [1] }, { p: { list: { n: 3, s: { '2': 3 } } } }],
    ['a longer list with no `s`', [], { n: 1 }],
    ['the largest `n` with a hole', [], { n: Number.MAX_SAFE_INTEGER, s: { '0': 1 } }],
    ['A bad patch after a good change', { a: [1], b: 1 }, { p: { a: { n: 0 } }, d: ['c'] }],
  ])('%s', (_name, before, patch) => {
    expectFault(before, patch)
  })
})

describe('A remote port keeps each object that a message did not change', () => {
  const state = () =>
    freeze({
      entities: [
        { id: 'e1', fields: { x: 1 }, tags: ['a'] },
        { id: 'e2', fields: { x: 2 }, tags: ['b'] },
      ],
      names: { e1: 'one' },
    })
  const patch = { p: { entities: { p: { '0': { p: { fields: { s: { x: 5 } } } } } } } }

  it('Two entities and one change', () => {
    const before = state()
    const after = applyPatch(before, patch) as ReturnType<typeof state>

    expect(after).not.toBe(before)
    expect(after.entities).not.toBe(before.entities)
    expect(after.entities[0]).not.toBe(before.entities[0])
    expect(after.entities[0].fields).not.toBe(before.entities[0].fields)
    expect(after.entities[0].tags).toBe(before.entities[0].tags)
    expect(after.entities[1]).toBe(before.entities[1])
    expect(after.names).toBe(before.names)
    expect(isDeepFrozen(after)).toBe(true)
  })

  it('A reader keeps an old state', () => {
    const held = state()
    applyPatch(held, patch)
    expect(held).toEqual(state())
  })

  it('freezes each value of `s` at each depth', () => {
    const after = applyPatch(freeze({ a: 1, list: freeze([]) }), {
      s: { a: { deep: [{}] }, b: [[1]] },
      p: { list: { n: 1, s: { '0': { c: {} } } } },
    })
    expect(after).toEqual({ a: { deep: [{}] }, list: [{ c: {} }], b: [[1]] })
    expect(isDeepFrozen(after)).toBe(true)
  })
})

describe('diffValue', () => {
  const shared = { a: [1] }

  it.each<[string, unknown, unknown]>([
    ['the same object', shared, shared],
    ['two equal texts', 'a', 'a'],
    ['two equal numbers', 1, 1],
    ['two null values', null, null],
    ['two numbers that are not a number', Number.NaN, Number.NaN],
    ['two numbers that are not finite', Number.POSITIVE_INFINITY, Number.NaN],
  ])('rule 1: gives undefined for %s', (_name, before, after) => {
    expect(diffValue(before, after)).toBeUndefined()
  })

  it('rule 2: gives `n` and the new indexes for a longer array', () => {
    expect(diffValue([1], [1, 2, 3])).toEqual({ n: 3, s: { '1': 2, '2': 3 } })
  })

  it('rule 2: gives only `n` for a shorter array', () => {
    expect(diffValue([1, 2, 3], [1])).toEqual({ n: 1 })
  })

  it('rule 2: gives `p` for a child with a patch and `s` for a whole child', () => {
    expect(diffValue([{ x: 1 }, 2, [3]], [{ x: 5 }, 4, {}])).toEqual({
      p: { '0': { s: { x: 5 } } },
      s: { '1': 4, '2': {} },
    })
  })

  it('rule 3: gives `d`, `p`, and `s` for an object', () => {
    const patch = diffValue({ a: 1, b: { x: 1 }, c: 2, e: 0 }, { b: { x: 2 }, c: 3, e: 0, z: 1, y: 2 })
    expect(patch).toEqual({ d: ['a'], p: { b: { s: { x: 2 } } }, s: { c: 3, z: 1, y: 2 } })
    expect(Object.keys((patch as { s: object }).s)).toEqual(['c', 'z', 'y'])
  })

  it('rule 3: reads a key with the value undefined as no key', () => {
    expect(diffValue({ a: 1, b: undefined }, { b: undefined, a: 1 })).toBeUndefined()
    expect(diffValue({ a: 1, b: 2 }, { a: 1, b: undefined })).toEqual({ d: ['b'] })
    expect(diffValue({ a: undefined, b: 2 }, { a: 1, b: 2 })).toBe('whole')
  })

  it('rule 3: A key in the middle', () => {
    expect(diffValue({ a: 1, c: 3 }, { a: 1, b: 2, c: 3 })).toBe('whole')
  })

  it('rule 3: gives `whole` for kept keys in a new order', () => {
    expect(diffValue({ a: 1, b: 2 }, { b: 2, a: 1 })).toBe('whole')
  })

  it('rule 3: gives `whole` for a nested object with a new order as a value of `s`', () => {
    expect(diffValue({ o: { a: 1, b: 2 } }, { o: { b: 2, a: 1 } })).toEqual({ s: { o: { b: 2, a: 1 } } })
  })

  it('rule 3: gives a patch for a changed or removed key of decimal digits', () => {
    expect(diffValue({ '1': 1, '2': 2 }, { '1': 3 })).toEqual({ d: ['2'], s: { '1': 3 } })
  })

  it.each<[string, unknown, unknown]>([
    ['the first key of an object', {}, { '1': 1 }],
    ['a key after a smaller key of decimal digits', { '1': 1 }, { '1': 1, '2': 2 }],
  ])('rule 3: gives `whole` for a new key of decimal digits: %s', (_name, before, after) => {
    expect(diffValue(before, after)).toBe('whole')
  })

  it('rule 3: gives a patch for a new key that has digits and other characters', () => {
    expect(diffValue({}, { a1: 1, '1a': 2 })).toEqual({ s: { a1: 1, '1a': 2 } })
  })

  it('rule 3: reads only the own keys', () => {
    expect(diffValue(Object.create({ x: 1 }), {})).toBeUndefined()
  })

  it.each<[string, unknown, unknown]>([
    ['two different texts', 'a', 'b'],
    ['an array and an object', [], {}],
    ['an object and null', {}, null],
    ['a number and a text', 1, '1'],
    ['a number that is not finite and null', Number.NaN, null],
    ['no value and an object', undefined, {}],
  ])('rule 4: gives `whole` for %s', (_name, before, after) => {
    expect(diffValue(before, after)).toBe('whole')
  })

  it.each<[string, unknown, unknown]>([
    ['equal arrays', [1, [2]], [1, [2]]],
    ['equal objects', { a: { b: 1 } }, { a: { b: 1 } }],
    ['empty arrays', [], []],
    ['empty objects', {}, {}],
  ])('rule 5: gives undefined for %s', (_name, before, after) => {
    expect(diffValue(before, after)).toBeUndefined()
  })
})

describe('the key __proto__', () => {
  const before = '{"__proto__":{"x":1},"a":1}'

  it.each([
    ['changes the value in the key', '{"__proto__":{"x":2},"a":1}'],
    ['replaces the value of the key', '{"__proto__":7,"a":1}'],
    ['removes the key', '{"a":1}'],
  ])('%s', (_name, after) => {
    const patch = diffValue(parse(before), parse(after))
    const result = applyPatch(parse(before), parse(JSON.stringify(patch)))
    expect(JSON.stringify(result)).toBe(after)
    expect(Object.getPrototypeOf(result)).toBe(Object.prototype)
  })

  it('adds the key', () => {
    const patch = diffValue({ a: 1 }, parse('{"a":1,"__proto__":{"x":1}}'))
    const result = applyPatch({ a: 1 }, parse(JSON.stringify(patch)))
    expect(JSON.stringify(result)).toBe('{"a":1,"__proto__":{"x":1}}')
    expect(Object.getPrototypeOf(result)).toBe(Object.prototype)
  })
})

const SEED = 1447

const generator = (seed: number) => {
  let state = seed
  const random = () => {
    state = (state + 0x6d2b79f5) | 0
    let mixed = Math.imul(state ^ (state >>> 15), 1 | state)
    mixed = (mixed + Math.imul(mixed ^ (mixed >>> 7), 61 | mixed)) ^ mixed
    return ((mixed ^ (mixed >>> 14)) >>> 0) / 4294967296
  }
  const below = (limit: number) => Math.floor(random() * limit)
  const KEYS = ['a', 'b', 'c', 'd', 'e', '1', '10', '__proto__']
  const key = () => KEYS[below(KEYS.length)]

  const value = (depth: number): unknown => {
    // The root is always an array or an object.
    switch (depth === 0 ? 4 + below(2) : below(depth > 2 ? 4 : 6)) {
      case 0:
        return below(5)
      case 1:
        return key()
      case 2:
        return random() < 0.5
      case 3:
        return null
      case 4:
        return Array.from({ length: below(4) }, () => value(depth + 1))
      default:
        return Object.fromEntries(Array.from({ length: below(5) }, () => [key(), value(depth + 1)]))
    }
  }

  // Shares each part of `source` that does not change.
  const change = (source: unknown, depth: number): unknown => {
    if (random() < (depth === 0 ? 0 : 0.15)) {
      return value(depth)
    }
    if (Array.isArray(source)) {
      const next = source.map((item) => (random() < 0.4 ? change(item, depth + 1) : (item as unknown)))
      if (random() < 0.3) {
        next.length = below(next.length + 1)
      }
      while (random() < 0.3) {
        next.push(value(depth + 1))
      }
      return next
    }
    if (typeof source !== 'object' || source === null) {
      return random() < 0.5 ? source : value(depth)
    }
    const entries = Object.entries(source)
      .filter(() => random() > 0.1)
      .map(([name, item]): [string, unknown] => [name, random() < 0.4 ? change(item, depth + 1) : item])
    while (random() < 0.3) {
      entries.splice(random() < 0.8 ? entries.length : below(entries.length + 1), 0, [key(), value(depth + 1)])
    }
    return Object.fromEntries(entries)
  }

  return { value, change, random }
}

describe('the round trip', () => {
  it(`gives the state after for 2,000 random pairs of the seed ${String(SEED)}`, () => {
    const { value, change, random } = generator(SEED)
    let patches = 0
    for (let i = 0; i < 2000; i += 1) {
      const before = freeze(value(0))
      const after = random() < 0.1 ? value(0) : change(before, 0)
      const text = JSON.stringify(before)
      const patch = diffValue(before, after)
      let result = before
      if (patch === 'whole') {
        result = after
      } else if (patch !== undefined) {
        patches += 1
        result = applyPatch(before, parse(JSON.stringify(patch)))
      }
      expect(JSON.stringify(result), `pair ${String(i)}`).toBe(JSON.stringify(after))
      expect(JSON.stringify(before), `pair ${String(i)}`).toBe(text)
    }
    expect(patches).toBeGreaterThan(500)
  })
})
