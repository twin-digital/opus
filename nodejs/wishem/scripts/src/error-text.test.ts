import { describe, expect, it } from 'vitest'
import { errorText } from './error-text.js'

describe('errorText', () => {
  it('gives the code and the message of an error with a code', () => {
    const error = Object.assign(
      new Error('Access to this API has been restricted. Use --allow-fs-read to manage permissions.'),
      { code: 'ERR_ACCESS_DENIED' },
    )

    expect(errorText(error)).toBe(
      'ERR_ACCESS_DENIED: Access to this API has been restricted. Use --allow-fs-read to manage permissions.',
    )
  })

  it('gives the message of an error with no code', () => {
    expect(errorText(new Error('boom'))).toBe('boom')
  })

  it('gives the message of an error whose code is a number', () => {
    expect(errorText(Object.assign(new Error('boom'), { code: 42 }))).toBe('boom')
  })

  it('gives the text of a Symbol that is thrown', () => {
    expect(errorText(Symbol('s'))).toBe('Symbol(s)')
  })

  it('gives the text of a thrown text', () => {
    expect(errorText('oops')).toBe('oops')
  })

  it('gives String(value) for a value that is not an error', () => {
    expect(errorText(7)).toBe('7')
    expect(errorText({ code: 'E_X', message: 'm' })).toBe('[object Object]')
  })
})

describe('errorText of a hostile value', () => {
  const withMessage = (message: unknown): Error => {
    const error = new Error('a')
    Object.defineProperty(error, 'message', { value: message })
    return error
  }
  const fail = (value: unknown): never => {
    throw value
  }
  const NO_TEXT = 'The error has no text.'

  it('gives a string for an error with a message that is not a string', () => {
    expect(errorText(withMessage({ toString: () => 'txt' }))).toBe('txt')
    expect(errorText(withMessage(Symbol('m')))).toBe('Symbol(m)')
    expect(errorText(withMessage(7n))).toBe('7')
    expect(errorText(withMessage({ toJSON: () => ({}) }))).toBe('[object Object]')
  })

  it('gives a string for an error with a code and a message that is not a string', () => {
    const error = Object.assign(withMessage(Symbol('m')), { code: 'E_X' })

    expect(errorText(error)).toBe('E_X: Symbol(m)')
  })

  it.each([
    ['a throwing toString', () => withMessage({ toString: () => fail(new Error('t')) })],
    ['a toString that gives an object', () => withMessage({ toString: () => ({}) })],
    ['a throwing getter of message', () => Object.defineProperty(new Error('a'), 'message', { get: () => fail(1) })],
    ['a throwing getter of code', () => Object.defineProperty(new Error('a'), 'code', { get: () => fail(1) })],
    ['a Proxy whose getPrototypeOf throws', () => new Proxy({}, { getPrototypeOf: () => fail(1) })],
    ['a value whose toString throws', () => ({ toString: () => fail(1) })],
    ['an object with no prototype', () => Object.create(null) as unknown],
    ['a value whose toString throws a hostile value', () => ({ toString: () => fail({ toString: () => fail(1) }) })],
    ['a Symbol', () => Symbol('s')],
  ])('gives a string and does not throw for %s', (_name, make) => {
    const value = make()
    let text: unknown
    expect(() => {
      text = errorText(value)
    }).not.toThrow()
    expect(typeof text).toBe('string')
  })

  it('gives a fixed text when the text cannot be read', () => {
    expect(errorText(Object.create(null))).toBe(NO_TEXT)
    expect(errorText(withMessage({ toString: () => ({}) }))).toBe(NO_TEXT)
  })
})
