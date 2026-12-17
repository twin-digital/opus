import { describe, expect, it } from 'vitest'
import { codeName, nameInUse } from './new-code.js'

describe('codeName', () => {
  it.each([
    ['Health bar', 'HealthBar'],
    ['x', 'X'],
    ['hp-max 2', 'HpMax2'],
    ['  Player  ', 'Player'],
    ['a1', 'A1'],
  ])('makes %s into %s', (label, name) => {
    expect(codeName(label)).toBe(name)
  })

  it.each(['123', '!!', '', '1st place'])('gives no name for %s', (label) => {
    expect(codeName(label)).toBeUndefined()
  })
})

describe('nameInUse', () => {
  const code = {
    'scripts/HealthBar.ts': '',
    'scripts/Other.script.json': '{}',
    'scripts/sub/Deep.ts': '',
    'views/Player.tsx': '',
  }

  it('is true for a file with the name in any case', () => {
    expect(nameInUse(code, 'scripts', 'healthbar')).toBe(true)
    expect(nameInUse(code, 'scripts', 'HEALTHBAR')).toBe(true)
  })

  it('is true for any suffix', () => {
    expect(nameInUse(code, 'scripts', 'Other')).toBe(true)
  })

  it('looks only at files directly in the folder', () => {
    expect(nameInUse(code, 'scripts', 'Deep')).toBe(false)
    expect(nameInUse(code, 'scripts', 'Player')).toBe(false)
    expect(nameInUse(code, 'views', 'Player')).toBe(true)
  })

  it('is false for a name of no file and for a name that is the start of one', () => {
    expect(nameInUse(code, 'scripts', 'Health')).toBe(false)
    expect(nameInUse({}, 'views', 'Player')).toBe(false)
  })
})
