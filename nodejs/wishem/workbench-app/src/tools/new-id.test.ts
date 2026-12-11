import { describe, expect, it } from 'vitest'
import { validateModel } from '@thrashplay/wishem-core'
import { newId } from './new-id.js'

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/

describe('newId', () => {
  it.each(['ct', 'fld', 'e', 'c'] as const)('gives %s_ and a lowercase UUID', (prefix) => {
    const id = newId(prefix)
    expect(id.startsWith(`${prefix}_`)).toBe(true)
    expect(id.slice(prefix.length + 1)).toMatch(UUID)
  })

  it('gives a different ID on each call', () => {
    expect(newId('ct')).not.toBe(newId('ct'))
  })

  it('gives IDs that the validation of core accepts', () => {
    const model = {
      definitions: [{ id: newId('ct'), label: 'T', fields: [{ id: newId('fld'), label: 'x', type: 'number' }] }],
      entities: [],
      assets: [],
    }
    expect(validateModel(model).ok).toBe(true)
  })
})
