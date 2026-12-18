import type { Model } from '@thrashplay/wishem-core'
import { describe, expect, it } from 'vitest'
import { viewTypeOf } from './stage-next-step.js'

const ID = (n: number) => `ct_0c01ce00-0000-4000-8000-00000000000${String(n)}`
const POSITION = ID(1)
const IMAGE = ID(2)
const PLAYER = ID(3)
const UNKNOWN = ID(8)

const model = (
  definitions: { id: string; label: string }[],
  entities: { id: string; types: string[] }[] = [],
): Model => ({
  definitions: definitions.map((definition) => ({ ...definition, fields: [] })),
  entities: entities.map((entity) => ({
    id: entity.id,
    enabled: true,
    components: entity.types.map((type, index) => ({
      id: `c_${entity.id}_${String(index)}`,
      type,
      enabled: true,
      fields: {},
    })),
  })),
  assets: [],
})

const types = [
  { id: POSITION, label: 'Position' },
  { id: PLAYER, label: 'Player' },
  { id: IMAGE, label: 'Image' },
]

describe('viewTypeOf', () => {
  it('gives the type of the first component with a type of the product', () => {
    const product = model(types, [{ id: 'e1', types: [PLAYER, POSITION] }])
    expect(viewTypeOf(product, 'e1')?.id).toBe(PLAYER)
  })

  it('skips a component of an unknown type', () => {
    const product = model(types, [{ id: 'e1', types: [UNKNOWN, POSITION] }])
    expect(viewTypeOf(product, 'e1')?.id).toBe(POSITION)
  })

  it('gives the first type of the list with no selected entity', () => {
    expect(viewTypeOf(model(types), undefined)?.id).toBe(IMAGE)
  })

  it('gives the first type of the list for a workbench entity or an unknown entity ID', () => {
    const product = model(types, [{ id: 'e1', types: [PLAYER] }])
    expect(viewTypeOf(product, 'workbench-entity')?.id).toBe(IMAGE)
  })

  it('gives the first type of the list for an entity with no component', () => {
    expect(viewTypeOf(model(types, [{ id: 'e1', types: [] }]), 'e1')?.id).toBe(IMAGE)
  })

  it('gives the first type of the list when all components have unknown types', () => {
    expect(viewTypeOf(model(types, [{ id: 'e1', types: [UNKNOWN] }]), 'e1')?.id).toBe(IMAGE)
  })

  it('ignores the case of the labels', () => {
    const product = model([
      { id: PLAYER, label: 'zeta' },
      { id: POSITION, label: 'Alpha' },
    ])
    expect(viewTypeOf(product, undefined)?.id).toBe(POSITION)
  })

  it('orders two equal labels by ID', () => {
    const product = model([
      { id: ID(9), label: 'Same' },
      { id: ID(4), label: 'same' },
    ])
    expect(viewTypeOf(product, undefined)?.id).toBe(ID(4))
  })

  it('gives undefined for a product with no type', () => {
    expect(viewTypeOf(model([], [{ id: 'e1', types: [UNKNOWN] }]), 'e1')).toBeUndefined()
  })
})
