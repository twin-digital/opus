import { describe, expect, it } from 'vitest'
import { describeComponentCycle, findComponentCycles } from './component-cycles.js'

const node = (id: string, ...refs: string[]) => ({ id, refs })

describe('describeComponentCycle', () => {
  it('joins 2 IDs', () => {
    expect(describeComponentCycle(['A', 'A'])).toBe('A -> A')
  })

  it('joins 6 IDs in full', () => {
    expect(describeComponentCycle(['a', 'b', 'c', 'd', 'e', 'a'])).toBe('a -> b -> c -> d -> e -> a')
  })

  it('cuts 7 IDs and counts the distinct components', () => {
    expect(describeComponentCycle(['a', 'b', 'c', 'd', 'e', 'f', 'a'])).toBe(
      'a -> b -> c -> d -> e -> ... (6 components) -> a',
    )
  })

  it('cuts a cycle of 20000 components', () => {
    const ids = Array.from({ length: 20000 }, (_, index) => `c${index + 1}`)
    expect(describeComponentCycle([...ids, 'c1'])).toBe('c1 -> c2 -> c3 -> c4 -> c5 -> ... (20000 components) -> c1')
  })
})

describe('findComponentCycles', () => {
  it('finds no cycle in a chain', () => {
    expect(findComponentCycles([node('A', 'B'), node('B', 'C'), node('C')])).toEqual([])
  })

  it('finds a cycle of two', () => {
    expect(findComponentCycles([node('A', 'B'), node('B', 'A')])).toEqual([
      { start: 'A', via: 'B', ids: ['A', 'B', 'A'] },
    ])
  })

  it('finds a self reference', () => {
    expect(findComponentCycles([node('A', 'A')])).toEqual([{ start: 'A', via: 'A', ids: ['A', 'A'] }])
  })

  it('finds two cycles in the model order of their first components', () => {
    const cycles = findComponentCycles([node('C', 'D'), node('A', 'B'), node('D', 'C'), node('B', 'A')])
    expect(cycles.map((cycle) => cycle.ids)).toEqual([
      ['C', 'D', 'C'],
      ['A', 'B', 'A'],
    ])
  })

  it('gives the shortest cycle for a group of three with a shortcut', () => {
    const cycles = findComponentCycles([node('A', 'B'), node('B', 'C', 'A'), node('C', 'A')])
    expect(cycles).toEqual([{ start: 'A', via: 'B', ids: ['A', 'B', 'A'] }])
  })

  it('gives the cycle through the first reference of the start whose target is in the group', () => {
    const cycles = findComponentCycles([node('A', 'X', 'C', 'B'), node('B', 'A'), node('C', 'A'), node('X')])
    expect(cycles).toEqual([{ start: 'A', via: 'C', ids: ['A', 'C', 'A'] }])
  })

  it('makes no edge for a target that is not a node', () => {
    expect(findComponentCycles([node('A', 'OTHER'), node('B', 'A')])).toEqual([])
  })

  it('does not recurse on a chain of 20000', () => {
    const nodes = Array.from({ length: 20000 }, (_, index) => node(`c${index}`, `c${index + 1}`))
    expect(findComponentCycles(nodes)).toEqual([])
  })

  it('finds a ring of 20000', () => {
    const nodes = Array.from({ length: 20000 }, (_, index) => node(`c${index}`, `c${(index + 1) % 20000}`))
    const cycles = findComponentCycles(nodes)
    expect(cycles).toHaveLength(1)
    expect(cycles[0]?.ids).toHaveLength(20001)
  })
})
