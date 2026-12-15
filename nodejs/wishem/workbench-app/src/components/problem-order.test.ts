import type { ProductProblem } from '@thrashplay/wishem-core'
import { describe, expect, it } from 'vitest'
import { countProblems, orderProblems } from './problem-order.js'

const row = (extra: Partial<ProductProblem> & { message: string }): ProductProblem => ({
  severity: 'error',
  source: 'model',
  ...extra,
})

const messages = (problems: readonly ProductProblem[]) => problems.map((problem) => problem.message)

describe('orderProblems', () => {
  it('puts errors, then warnings, then messages', () => {
    const ordered = orderProblems([
      row({ message: 'm', severity: 'message' }),
      row({ message: 'w', severity: 'warning' }),
      row({ message: 'e', severity: 'error' }),
    ])
    expect(messages(ordered)).toEqual(['e', 'w', 'm'])
  })

  it('orders the rows of the mixed example of the spec', () => {
    const ordered = orderProblems([
      row({ message: 'last', severity: 'message' }),
      row({ message: 'warning', severity: 'warning', file: 'state.json' }),
      row({ message: 'state', file: 'state.json', line: 9 }),
      row({ message: 'definition', file: 'definitions/a.json', line: 2 }),
    ])
    expect(messages(ordered)).toEqual(['definition', 'state', 'warning', 'last'])
  })

  it('orders by file in one severity, with the rows that have no file last', () => {
    const ordered = orderProblems([
      row({ message: 'none' }),
      row({ message: 'b', file: 'b.json' }),
      row({ message: 'a', file: 'a.json' }),
    ])
    expect(messages(ordered)).toEqual(['a', 'b', 'none'])
  })

  it('orders by line in one file, with the rows that have no line first', () => {
    const ordered = orderProblems([
      row({ message: 'line 10', file: 'a.json', line: 10 }),
      row({ message: 'line 2', file: 'a.json', line: 2 }),
      row({ message: 'no line', file: 'a.json' }),
    ])
    expect(messages(ordered)).toEqual(['no line', 'line 2', 'line 10'])
  })

  it('orders by message when the severity, the file, and the line are equal', () => {
    const ordered = orderProblems([
      row({ message: 'b', file: 'a.json', line: 1 }),
      row({ message: 'a', file: 'a.json', line: 1 }),
      row({ message: 'z' }),
      row({ message: 'y' }),
    ])
    expect(messages(ordered)).toEqual(['a', 'b', 'y', 'z'])
  })

  it('compares text by code point, not by UTF-16 unit', () => {
    const ordered = orderProblems([
      row({ message: 'x', file: '\u{1F600}.json' }),
      row({ message: 'y', file: '～.json' }),
      row({ message: '\u{1F600}' }),
      row({ message: '～' }),
    ])
    expect(messages(ordered)).toEqual(['y', 'x', '～', '\u{1F600}'])
  })

  it('keeps the order of equal rows, and changes no argument', () => {
    const input = [row({ message: 'same', source: 'run' }), row({ message: 'same', source: 'task' })]
    const copy = [...input]
    expect(orderProblems(input).map((problem) => problem.source)).toEqual(['run', 'task'])
    expect(input).toEqual(copy)
  })

  it('gives an empty list for an empty list', () => {
    expect(orderProblems([])).toEqual([])
  })
})

describe('countProblems', () => {
  it('counts the errors, the warnings, and the messages', () => {
    expect(
      countProblems([
        row({ message: 'a' }),
        row({ message: 'b' }),
        row({ message: 'c', severity: 'warning' }),
        row({ message: 'd', severity: 'message' }),
      ]),
    ).toEqual({ errors: 2, warnings: 1, messages: 1 })
  })

  it('gives zero for an empty list', () => {
    expect(countProblems([])).toEqual({ errors: 0, warnings: 0, messages: 0 })
  })
})
