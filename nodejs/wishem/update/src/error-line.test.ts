import { describe, expect, it } from 'vitest'
import { errorLine } from './error-line.js'

const withStack = (stack: unknown) => ({ stack })

describe('errorLine', () => {
  it('gives the line of a frame of the code file', () => {
    const stack = 'Error: boom\n    at boom (file:///a/b/Bomb.ts?load=3:4:11)'
    expect(errorLine(withStack(stack), 'Bomb.ts')).toBe(4)
  })

  it('gives the line of the first frame of the code file, after a frame of a helper file', () => {
    const stack = [
      'Error: boom',
      '    at fail (file:///a/b/helper.ts?load=3:2:9)',
      '    at help (file:///a/b/Bomb.ts?load=3:7:5)',
      '    at other (file:///a/b/Bomb.ts?load=3:20:5)',
    ].join('\n')
    expect(errorLine(withStack(stack), 'Bomb.ts')).toBe(7)
  })

  it('ignores a position in the message before the first frame', () => {
    const stack = 'Error: x /Bomb.ts?load=1:55:1\n    at f (file:///a/Bomb.ts?load=1:7:3)'
    expect(errorLine(withStack(stack), 'Bomb.ts')).toBe(7)
  })

  it('gives the line of a frame with no function name', () => {
    expect(errorLine(withStack('Error\n    at file:///a/b/Bomb.ts?load=12:3:1'), 'Bomb.ts')).toBe(3)
  })

  it.each([
    ['a frame with no query load', 'Error\n    at boom (file:///a/b/Bomb.ts:4:11)'],
    ['a frame of a file with a longer name', 'Error\n    at boom (file:///a/b/XBomb.ts?load=3:4:11)'],
    ['a text with no frame', 'boom'],
    ['an empty text', ''],
  ])('gives no line for %s', (_what, stack) => {
    expect(errorLine(withStack(stack), 'Bomb.ts')).toBeUndefined()
  })

  it.each([
    ['null', null],
    ['undefined', undefined],
    ['a text', 'Error\n    at boom (file:///a/b/Bomb.ts?load=3:4:11)'],
    ['a number', 5],
    ['an object with no stack', {}],
    ['a stack that is not text', { stack: 42 }],
  ])('gives no line for an error that is %s', (_what, error) => {
    expect(errorLine(error, 'Bomb.ts')).toBeUndefined()
  })

  it('gives no line when the getter of stack throws', () => {
    const error = {
      get stack(): string {
        throw new Error('no stack')
      },
    }
    expect(errorLine(error, 'Bomb.ts')).toBeUndefined()
  })

  it('gives no line for a line that is 0', () => {
    expect(errorLine(withStack('Error\n    at file:///a/Bomb.ts?load=3:0:1'), 'Bomb.ts')).toBeUndefined()
  })
})
