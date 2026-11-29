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

  it('gives the text of a thrown text', () => {
    expect(errorText('oops')).toBe('oops')
  })

  it('gives String(value) for a value that is not an error', () => {
    expect(errorText(7)).toBe('7')
    expect(errorText({ code: 'E_X', message: 'm' })).toBe('[object Object]')
  })
})
