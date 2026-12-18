import { describe, expect, it } from 'vitest'
import { ModelCommandError, criteriaMarkOf, pictureFileName } from './model.js'

describe('criteriaMarkOf', () => {
  it('gives the first 12 hexadecimal digits of the FNV-1a hash of 64 bits', () => {
    // Known FNV-1a 64 values: '' = cbf29ce484222325, 'a' = af63dc4c8601ec8c, 'foobar' = 85944171f73967e8
    expect(criteriaMarkOf('')).toBe('cbf29ce48422')
    expect(criteriaMarkOf('a')).toBe('af63dc4c8601')
    expect(criteriaMarkOf('foobar')).toBe('85944171f739')
  })

  it('hashes the UTF-8 bytes of the text', () => {
    expect(criteriaMarkOf('é')).toBe(criteriaMarkOf('é'))
    expect(criteriaMarkOf('é')).not.toBe(criteriaMarkOf('e'))
    expect(criteriaMarkOf('é')).toMatch(/^[0-9a-f]{12}$/)
  })

  it('hashes a character of 3 and of 4 bytes, and a lone surrogate as U+FFFD', () => {
    expect(criteriaMarkOf('\u20ac')).toMatch(/^[0-9a-f]{12}$/)
    expect(criteriaMarkOf('\u{1F600}')).not.toBe(criteriaMarkOf('\u20ac'))
    expect(criteriaMarkOf('\ud800')).toBe(criteriaMarkOf('\ufffd'))
    expect(criteriaMarkOf('\u20ac')).toBe('5646581b8855')
  })

  it('keeps leading zeros', () => {
    const marks = Array.from({ length: 400 }, (_, i) => criteriaMarkOf(`criteria ${i}`))
    expect(marks.every((mark) => mark.length === 12)).toBe(true)
  })

  it('gives another mark for other criteria', () => {
    expect(criteriaMarkOf('fake criteria: a red square scores high')).not.toBe(criteriaMarkOf('other criteria'))
  })
})

describe('ModelCommandError', () => {
  it('is an Error with its message and its own name', () => {
    const error = new ModelCommandError('The command failed.')
    expect(error).toBeInstanceOf(Error)
    expect(error.message).toBe('The command failed.')
    expect(error.name).toBe('ModelCommandError')
  })
})

describe('pictureFileName', () => {
  it('gives a.png to z.png for the first 26 and p27.png on', () => {
    expect([0, 1, 25, 26, 27, 34, 98].map(pictureFileName)).toEqual([
      'a.png',
      'b.png',
      'z.png',
      'p27.png',
      'p28.png',
      'p35.png',
      'p99.png',
    ])
  })
})
