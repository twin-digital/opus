import { describe, expect, it } from 'vitest'
import { SECRET_NAME_PATTERN, secretNameProblem } from './secret-name.js'

const RULE = 'Use 1 to 64 characters: a to z, 0 to 9, and "-", with no "-" first.'

describe('secretNameProblem', () => {
  it.each(['fake-image', 'a', 'a'.repeat(64), '7a', 'a-b-c'])('gives no problem for %s', (name) => {
    expect(secretNameProblem(name)).toBeUndefined()
  })

  it.each(['Retro_Diffusion', '-a', 'a'.repeat(65), '', 'a b', 'a\n'])('gives the problem text for %j', (name) => {
    expect(secretNameProblem(name)).toBe(`The secret name "${name}" is not correct. ${RULE}`)
  })

  it('gives the text for a name that is not text, with no entry', () => {
    expect(secretNameProblem(7)).toBe(`A secret name is text. ${RULE}`)
    expect(secretNameProblem(undefined)).toBe(`A secret name is text. ${RULE}`)
    expect(secretNameProblem({ a: 'fake-key-5f2c' })).toBe(`A secret name is text. ${RULE}`)
  })

  it('exports the pattern of the rule', () => {
    expect(SECRET_NAME_PATTERN.source).toBe('^[a-z0-9][a-z0-9-]{0,63}$')
  })
})
