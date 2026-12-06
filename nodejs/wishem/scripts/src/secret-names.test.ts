import { describe, expect, it } from 'vitest'
import { MAX_SECRETS, parseSecretNames } from './secret-names.js'

const FILE = 'Generator.script.json'
const RULE = 'Use 1 to 64 characters: a to z, 0 to 9, and "-", with no "-" first.'
const NOT_LIST = `${FILE}: the entry "secrets" is not a list of 1 to 16 secret names`

describe('parseSecretNames', () => {
  it('gives the names in the order of the list', () => {
    expect(parseSecretNames(FILE, { secrets: ['retro-diffusion', 'fake-image'] })).toEqual({
      names: ['retro-diffusion', 'fake-image'],
    })
  })

  it('gives no name and no problem when the key is not there', () => {
    expect(parseSecretNames(FILE, { componentType: 'x' })).toEqual({ names: [] })
    expect(parseSecretNames(FILE, 'text')).toEqual({ names: [] })
  })

  it.each(['retro-diffusion', 7, null, {}, []])('gives the list problem for %j', (secrets) => {
    expect(parseSecretNames(FILE, { secrets })).toEqual({ names: [], problem: NOT_LIST })
  })

  it('has the limit 16', () => {
    expect(MAX_SECRETS).toBe(16)
  })

  it('accepts 16 names', () => {
    const names = Array.from({ length: 16 }, (_, index) => `s${index}`)
    expect(parseSecretNames(FILE, { secrets: names })).toEqual({ names })
  })

  it('gives the list problem for 17 names', () => {
    const secrets = Array.from({ length: 17 }, (_, index) => `s${index}`)
    expect(parseSecretNames(FILE, { secrets })).toEqual({ names: [], problem: NOT_LIST })
  })

  it('gives the problem of a name that is not correct, with a lowercase first letter', () => {
    expect(parseSecretNames(FILE, { secrets: ['Retro_Diffusion'] })).toEqual({
      names: [],
      problem: `${FILE}: the secret name "Retro_Diffusion" is not correct. ${RULE}`,
    })
  })

  it('gives the problem of a name that is not text, with no entry', () => {
    expect(parseSecretNames(FILE, { secrets: [7] })).toEqual({
      names: [],
      problem: `${FILE}: a secret name is text. ${RULE}`,
    })
  })

  it('checks each name before the double name', () => {
    expect(parseSecretNames(FILE, { secrets: ['a', 'a', 'B'] }).problem).toBe(
      `${FILE}: the secret name "B" is not correct. ${RULE}`,
    )
  })

  it('gives the problem of a name two times', () => {
    expect(parseSecretNames(FILE, { secrets: ['retro-diffusion', 'retro-diffusion'] })).toEqual({
      names: [],
      problem: `${FILE}: the secret "retro-diffusion" is in the list two times`,
    })
  })
})
