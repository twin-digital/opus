import { describe, expect, it } from 'vitest'
import { windowsNameProblem } from './windows-name.js'

const RESERVED = 'it is a reserved name of Windows'
const END = 'it ends with a dot or a space'

describe('windowsNameProblem', () => {
  it('gives the reason of an empty name', () => {
    expect(windowsNameProblem('')).toBe('it is empty')
  })

  it('accepts 100 characters and refuses 101', () => {
    expect(windowsNameProblem('a'.repeat(100))).toBeUndefined()
    expect(windowsNameProblem('a'.repeat(101))).toBe('it has more than 100 characters')
  })

  it.each(['<', '>', ':', '"', '/', '\\', '|', '?', '*'])('names the forbidden character %s', (character) => {
    expect(windowsNameProblem(`a${character}b`)).toBe(`it holds "${character}"`)
  })

  it.each([
    ['\u0000', '\\u{0}'],
    ['\t', '\\u{9}'],
    ['\u001f', '\\u{1f}'],
    ['\u007f', '\\u{7f}'],
  ])('shows the control character %j as its code', (character, shown) => {
    expect(windowsNameProblem(`a${character}b`)).toBe(`it holds "${shown}"`)
  })

  it('names the first forbidden character', () => {
    expect(windowsNameProblem('a?b:c')).toBe('it holds "?"')
  })

  it.each(['a.', 'a ', '.', '..'])('refuses the end of %j', (name) => {
    expect(windowsNameProblem(name)).toBe(END)
  })

  it.each(['CON', 'con', 'Con.txt', 'PRN', 'aux', 'nul.tar.gz', 'COM1', 'com9', 'LPT1', 'lpt9.log'])(
    'refuses the device name %s',
    (name) => {
      expect(windowsNameProblem(name)).toBe(RESERVED)
    },
  )

  it.each(['console', 'com0', 'com10', 'lpt', 'my.con', 'My Game 2', 'Über ゲーム', '.hidden'])(
    'accepts %s',
    (name) => {
      expect(windowsNameProblem(name)).toBeUndefined()
    },
  )
})
