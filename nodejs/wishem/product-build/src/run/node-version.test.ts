import { describe, expect, it } from 'vitest'
import { nodeVersionProblem } from './node-version.js'

describe('nodeVersionProblem', () => {
  it('refuses Node.js 22 and 23 with the message of run.mjs', () => {
    expect(nodeVersionProblem('22.11.0')).toBe('wishem: this product needs Node.js 24 or later')
    expect(nodeVersionProblem('23.9.9')).toBe('wishem: this product needs Node.js 24 or later')
  })

  it('accepts Node.js 24 and later', () => {
    expect(nodeVersionProblem('24.0.0')).toBeUndefined()
    expect(nodeVersionProblem('25.1.0')).toBeUndefined()
    expect(nodeVersionProblem('100.0.0')).toBeUndefined()
  })
})
