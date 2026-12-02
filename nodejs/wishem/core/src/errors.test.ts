import { describe, expect, it } from 'vitest'
import { ModelError } from './errors.js'
import { createStore } from './store.js'

const ENT = 'e_c0d5e6f1-7a82-4b93-a104-5d6e7f8091a2'
const CT = 'ct_3f2a9c1e-8b47-4d0a-9e51-6c2f7a1b0d34'
const C1 = 'c_7a1e4b2d-9c3f-4e58-b6a0-1d2c3e4f5a6b'
const C2 = 'c_8b2f5c3e-0d4a-4f69-8c71-2e3d4f5a6b7c'

const thrownBy = (model: unknown): ModelError => {
  try {
    createStore({ model })
  } catch (error) {
    return error as ModelError
  }
  throw new Error('createStore did not throw')
}

describe('ModelError', () => {
  it('has the name, the problems, and a message that holds the problem', () => {
    const error = thrownBy({ definitions: [], entities: [{ id: ENT, components: [{ id: C1, type: CT, fields: {} }] }] })
    expect(error).toBeInstanceOf(ModelError)
    expect(error.name).toBe('ModelError')
    expect(error.problems).toHaveLength(1)
    expect(error.problems[0]?.severity).toBe('error')
    expect(error.message).toContain(error.problems[0]?.message)
  })

  it('gives every problem in the message', () => {
    const error = thrownBy({
      definitions: [],
      entities: [
        { id: ENT, components: [{ id: C1, type: CT, fields: {} }] },
        { id: 'e_aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee', components: [{ id: C2, type: CT, fields: {} }] },
      ],
    })
    expect(error.problems).toHaveLength(2)
    for (const problem of error.problems) {
      expect(error.message).toContain(problem.message)
    }
  })

  it('gives the problems in the message in the order of the list', () => {
    const error = thrownBy({
      definitions: [],
      entities: [
        { id: ENT, components: [{ id: C1, type: CT, fields: {} }] },
        { id: 'e_aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee', components: [{ id: C2, type: CT, fields: {} }] },
      ],
    })
    const [first, second] = error.problems.map((problem) => error.message.indexOf(problem.message))
    expect(first).toBeGreaterThanOrEqual(0)
    expect(second).toBeGreaterThan(first ?? 0)
  })
})
