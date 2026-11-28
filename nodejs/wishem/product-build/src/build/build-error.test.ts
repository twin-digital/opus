import { describe, expect, it } from 'vitest'
import { BuildError } from './build-error.js'

describe('BuildError', () => {
  it('holds the reason, the lines, and the name, and joins the lines with new lines in the message', () => {
    const error = new BuildError('views', 'wishem: one', 'wishem: two')

    expect(error).toBeInstanceOf(Error)
    expect(error.name).toBe('BuildError')
    expect(error.reason).toBe('views')
    expect(error.lines).toEqual(['wishem: one', 'wishem: two'])
    expect(error.message).toBe('wishem: one\nwishem: two')
  })
})
