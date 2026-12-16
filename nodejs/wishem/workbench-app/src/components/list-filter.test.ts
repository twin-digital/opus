import { describe, expect, it } from 'vitest'
import type { Asset, ComponentTypeDefinition, Entity } from '@thrashplay/wishem-core'
import { COLOR_FIELD, COLOR_TYPE, COUNT_FIELD, COUNTER_TYPE } from '@thrashplay/wishem-sample-product'
import { assetTerms } from './assets.js'
import { entityTerms, matchesFilter } from './list-filter.js'
import { comp } from '../test/components.js'

const definitions: ComponentTypeDefinition[] = [
  { id: COLOR_TYPE, label: 'Color', fields: [{ id: COLOR_FIELD, label: 'color', type: 'string' }] },
  { id: COUNTER_TYPE, label: 'Counter', fields: [{ id: COUNT_FIELD, label: 'count', type: 'number' }] },
]

const entity: Entity = {
  id: 'e_5f0e1d2c3b',
  enabled: true,
  components: [
    comp('e_5f0e1d2c3b', COLOR_TYPE, { [COLOR_FIELD]: '#1d4ed8' }),
    comp('e_5f0e1d2c3b', COUNTER_TYPE, { [COUNT_FIELD]: 0 }),
  ],
}

const asset: Asset = {
  id: 'a_9c8b7a6f5e',
  enabled: true,
  components: [comp('a_9c8b7a6f5e', COLOR_TYPE, { [COLOR_FIELD]: 'x' })],
}

describe('matchesFilter', () => {
  it('matches with empty text', () => {
    expect(matchesFilter('', ['Coin'])).toBe(true)
    expect(matchesFilter('', [])).toBe(true)
  })

  it('matches with space-only text', () => {
    expect(matchesFilter('   ', ['Coin'])).toBe(true)
  })

  it('ignores case in the text and in the term', () => {
    expect(matchesFilter('COIN', ['Gold Coin'])).toBe(true)
    expect(matchesFilter('gold coin', ['GOLD COIN'])).toBe(true)
  })

  it('matches a term in the middle', () => {
    expect(matchesFilter('ol', ['Gold Coin'])).toBe(true)
  })

  it('trims the text and keeps a space inside it as part of the substring', () => {
    expect(matchesFilter('  coin ', ['Gold Coin'])).toBe(true)
    expect(matchesFilter('gold coin', ['Gold  Coin'])).toBe(false)
    expect(matchesFilter('coin gold', ['Gold Coin', 'coin', 'gold'])).toBe(false)
  })

  it('matches one term of many', () => {
    expect(matchesFilter('e_5f0', ['Name', 'e_5f0e1d2c3b'])).toBe(true)
  })

  it('does not match when no term holds the text', () => {
    expect(matchesFilter('zzz', ['Coin', 'e_1'])).toBe(false)
    expect(matchesFilter('zzz', [])).toBe(false)
  })
})

describe('entityTerms', () => {
  it('holds the name, each type label, and the ID', () => {
    expect(entityTerms(entity, 'Color, Counter', definitions)).toEqual([
      'Color, Counter',
      'Color',
      'Counter',
      'e_5f0e1d2c3b',
    ])
  })

  it('matches a type label and the ID', () => {
    expect(matchesFilter('counter', entityTerms(entity, 'Color, Counter', definitions))).toBe(true)
    expect(matchesFilter('e_5f0e1d', entityTerms(entity, 'Color, Counter', definitions))).toBe(true)
  })

  it('has no type label for an unknown type', () => {
    const bare: Entity = { id: 'e_1', enabled: true, components: [] }
    expect(entityTerms(bare, 'No components', definitions)).toEqual(['No components', 'e_1'])
  })
})

describe('assetTerms', () => {
  const paths = ['assets/iron-ring.png', 'sounds/hit.wav']

  it('holds the label, each type label, the ID, and each file name', () => {
    expect(assetTerms(asset, definitions, paths)).toEqual([
      'iron-ring',
      'Color',
      'a_9c8b7a6f5e',
      'iron-ring.png',
      'hit.wav',
    ])
  })

  it('matches the file name with its extension', () => {
    expect(matchesFilter('iron-ring.PNG', assetTerms(asset, definitions, paths))).toBe(true)
  })

  it('does not match a folder', () => {
    expect(matchesFilter('assets/', assetTerms(asset, definitions, paths))).toBe(false)
  })

  it('works with no paths', () => {
    expect(assetTerms(asset, definitions)).toEqual(['Color', 'Color', 'a_9c8b7a6f5e'])
  })

  it('matches nothing for a text that no term holds', () => {
    expect(matchesFilter('zzz', assetTerms(asset, definitions, paths))).toBe(false)
  })
})
