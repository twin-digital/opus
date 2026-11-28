import { describe, expect, it } from 'vitest'
import { nodeVersionProblem } from './node-version.js'

describe('nodeVersionProblem', () => {
  it('refuses Node.js 22', () => {
    expect(nodeVersionProblem('22.11.0')).toBe('wishem: the workbench needs Node.js 24. This is Node.js 22.11.0.')
  })

  it('refuses Node.js 25', () => {
    expect(nodeVersionProblem('25.0.0')).toBe('wishem: the workbench needs Node.js 24. This is Node.js 25.0.0.')
  })

  it('accepts Node.js 24', () => {
    expect(nodeVersionProblem('24.1.0')).toBeUndefined()
  })
})
