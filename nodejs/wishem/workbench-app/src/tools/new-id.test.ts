import { describe, expect, it } from 'vitest'
import { newId, type IdPrefix } from './new-id.js'

const UUID = '[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}'

describe('newId', () => {
  it.each<IdPrefix>(['ct', 'fld', 'e', 'c'])('gives <prefix>_<lowercase UUID> for %s', (prefix) => {
    expect(newId(prefix)).toMatch(new RegExp(`^${prefix}_${UUID}$`))
  })

  it('gives a different ID at each call', () => {
    expect(newId('e')).not.toBe(newId('e'))
  })
})
