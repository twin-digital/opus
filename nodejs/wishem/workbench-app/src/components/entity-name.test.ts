import { describe, expect, it } from 'vitest'
import { SAMPLE_ENTITY } from '@thrashplay/wishem-sample-product'
import { fileStem, shortId } from './entity-name.js'

describe('shortId', () => {
  it('is the first 10 characters of the ID', () => {
    expect(shortId(SAMPLE_ENTITY)).toBe('e_99969ed3')
  })

  it('keeps a short ID as it is', () => {
    expect(shortId('e_1')).toBe('e_1')
  })
})

describe('fileStem', () => {
  it.each([
    ['assets/iron-ring.png', 'iron-ring'],
    ['assets/my.ring.png', 'my.ring'],
    ['assets/ring', 'ring'],
    ['assets/.ring', '.ring'],
  ])('gives the stem of %s', (path, stem) => {
    expect(fileStem(path)).toBe(stem)
  })

  it('gives nothing for an empty stem', () => {
    expect(fileStem('assets/')).toBeUndefined()
    expect(fileStem('')).toBeUndefined()
  })
})
