import { findNodeAtLocation, parseTree } from 'jsonc-parser'
import { describe, expect, it } from 'vitest'
import { locateJsonPaths } from './locate-json.js'
import type { JsonPath, JsonPosition } from './locate-json.js'

/**
 * The position that `parseTree` and `findNodeAtLocation` give: the deepest value on the path.
 */
const reference = (text: string, path: JsonPath): JsonPosition | undefined => {
  const tree = parseTree(text)
  for (let length = path.length; length >= 0; length -= 1) {
    const node = tree === undefined ? undefined : findNodeAtLocation(tree, path.slice(0, length))
    if (node !== undefined) {
      const before = text.slice(0, node.offset)
      return { line: before.split('\n').length, column: node.offset - before.lastIndexOf('\n') }
    }
  }
  return undefined
}

const expectSame = (text: string, paths: JsonPath[]) => {
  expect(locateJsonPaths(text, paths)).toStrictEqual(paths.map((path) => reference(text, path)))
}

describe('locateJsonPaths', () => {
  it('gives the line and the column of a value, from 1', () => {
    const text = '{\n  "a": {\n    "b": 7\n  }\n}'
    expect(locateJsonPaths(text, [['a', 'b']])).toStrictEqual([{ line: 3, column: 10 }])
  })

  it('gives the position of the root for the empty path', () => {
    expect(locateJsonPaths('\n  {"a": 1}', [[]])).toStrictEqual([{ line: 2, column: 3 }])
  })

  it('gives undefined when the text has no value', () => {
    expect(locateJsonPaths('  \n ', [[], ['a']])).toStrictEqual([undefined, undefined])
  })

  it('finds keys with escapes', () => {
    const text = '{\n  "a\\"b": { "c\\\\d": 1, "\\u0061\\n": 2 },\n  "\\u0061": 3\n}'
    expectSame(text, [['a"b', 'c\\d'], ['a"b', 'a\n'], ['a'], ['a"b']])
    expect(locateJsonPaths(text, [['a']])[0]?.line).toBe(3)
  })

  it('skips strings that hold braces, brackets, quotes, and colons', () => {
    const text = '{"x": "}]\\"{[", "y": "\\\\", "z": {"w": ["a\\\\\\"", 5]}, "t": 1}'
    expectSame(text, [['t'], ['z', 'w', 1], ['y']])
  })

  it('counts the values of nested arrays', () => {
    const text = '[\n  [1, 2],\n  [3, [4, 5, {"k": [6]}]],\n  []\n]'
    expectSame(text, [[1, 1, 2, 'k', 0], [0, 1], [1, 1, 1], [2], [1, 1, 2, 'k', 0]])
  })

  it('gives the nearest value for a missing path', () => {
    const text = '{"a": {"b": 1, "c": [10, 20]}}'
    expectSame(text, [['a', 'x', 'y'], ['z'], ['a', 'c', 5], [0], ['a', 0], ['a', 'c', 'q']])
  })

  it('gives the primitive for a path that goes below it', () => {
    const text = '{"a": {"b": 1, "s": "text", "n": null}}'
    expectSame(text, [
      ['a', 'b', 'c'],
      ['a', 's', 0],
      ['a', 'n', 'x', 'y'],
    ])
  })

  it('answers several paths of one text in the order of the paths', () => {
    const text = JSON.stringify({ a: [{ id: 1, v: 'x' }, { id: 2 }], b: { c: [true, false] }, d: 4 }, null, 2)
    expectSame(text, [['d'], ['a', 1, 'id'], ['b', 'c', 1], ['a', 0, 'v'], ['d'], [], ['a', 1, 'id', 'z']])
  })

  it('uses the first of two equal keys, as findNodeAtLocation does', () => {
    const text = '{"a": 1, "a": {"b": 2}}'
    expectSame(text, [['a'], ['a', 'b']])
  })

  it('does not match a number to a key or a name to an index', () => {
    expectSame('{"0": 1, "k": [7]}', [[0], ['k', '0'], ['0']])
  })

  it('gives the same positions as parseTree for each path of a larger text', () => {
    const entities = Array.from({ length: 40 }, (_, n) => ({
      id: `e_${n}`,
      components: [{ id: `c_${n}`, fields: { 'k\\"': n % 3 === 0 ? 'ten' : n, list: [n, [n]] } }],
    }))
    const text = JSON.stringify({ entities, assets: [] }, null, 2)
    const paths: JsonPath[] = []
    for (let n = 0; n < 40; n += 3) {
      paths.push(
        ['entities', n, 'components', 0, 'fields', 'k\\"'],
        ['entities', n, 'components', 0, 'fields', 'list', 1, 0],
      )
      paths.push(['entities', n, 'nothing', 'here'])
    }
    paths.push(['assets', 0], ['entities', 99, 'id'])
    expectSame(text, paths)
  })
})
