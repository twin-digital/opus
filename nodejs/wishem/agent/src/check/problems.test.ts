import { describe, expect, it } from 'vitest'
import { cleanMessage, finishProblems, type CodeProblem } from './problems.js'

describe('cleanMessage', () => {
  it('removes the root with a separator', () => {
    expect(
      cleanMessage(
        'Cannot find module \'/work/proj/scripts/x.ts\' or import("/work/proj/scripts/y")',
        '/work/proj/scripts',
      ),
    ).toBe('Cannot find module \'x.ts\' or import("y")')
  })

  it('cuts another absolute path to the part after the last node_modules or to the base name', () => {
    const message =
      "Types of '/a/b/node_modules/.pnpm/x/node_modules/@types/react/index.d.ts' and '/etc/hostname' differ"
    expect(cleanMessage(message, '/work/proj')).toBe("Types of '@types/react/index.d.ts' and 'hostname' differ")
  })

  it('keeps a text that is not a path', () => {
    expect(cleanMessage("Type 'a/b' is not 'c'", '/work/proj')).toBe("Type 'a/b' is not 'c'")
  })
})

const problem = (message: string, extra: Partial<CodeProblem> = {}): CodeProblem => ({
  file: 'A.ts',
  message,
  ...extra,
})

describe('finishProblems', () => {
  it('keeps the order and removes a double problem', () => {
    const result = finishProblems([
      problem('a', { line: 1, column: 1 }),
      problem('b'),
      problem('a', { line: 1, column: 1 }),
      problem('a', { line: 2, column: 1 }),
    ])
    expect(result.problems.map((item) => item.message)).toEqual(['a', 'b', 'a'])
    expect(result.problems[2].line).toBe(2)
    expect(result.more).toBe(0)
  })

  it('holds the first 50 problems and counts the others', () => {
    const many = Array.from({ length: 60 }, (_, index) => problem(`m${String(index)}`))
    const result = finishProblems(many)
    expect(result.problems).toHaveLength(50)
    expect(result.problems[49].message).toBe('m49')
    expect(result.more).toBe(10)
  })

  it('cuts a message at 1000 characters', () => {
    const [first] = finishProblems([problem('x'.repeat(1500))]).problems
    expect(first.message).toHaveLength(1000)
  })

  it('does not count a double problem in more', () => {
    const same = Array.from({ length: 60 }, () => problem('same'))
    expect(finishProblems(same)).toEqual({ problems: [problem('same')], more: 0 })
  })
})
