import { describe, expect, it } from 'vitest'
import { nodeVersionProblem } from './node-version.js'

describe('nodeVersionProblem', () => {
  it('refuses Node.js 25 and earlier with the message of run.mjs', () => {
    expect(nodeVersionProblem('22.11.0')).toBe('wishem: this product needs Node.js 26 or later')
    expect(nodeVersionProblem('24.16.0')).toBe('wishem: this product needs Node.js 26 or later')
    expect(nodeVersionProblem('25.9.9')).toBe('wishem: this product needs Node.js 26 or later')
  })

  it('accepts Node.js 26 and later', () => {
    expect(nodeVersionProblem('26.0.0')).toBeUndefined()
    expect(nodeVersionProblem('26.13.1')).toBeUndefined()
    expect(nodeVersionProblem('100.0.0')).toBeUndefined()
  })
})
