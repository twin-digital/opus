import type { Component, Entity, Model } from '@thrashplay/wishem-core'
import { describe, expect, it } from 'vitest'
import { collectViews } from './collect-views.js'
import { drawnEntities } from './drawn-entities.js'

const CT_A = 'ct_aaaaaaaa-0000-4000-8000-000000000001'
const CT_LIST = 'ct_dddddddd-0000-4000-8000-000000000004'
const CT_NONE = 'ct_cccccccc-0000-4000-8000-000000000003'
const FLD_FIRST = 'fld_dddddddd-0000-4000-8000-000000000015'

const views = collectViews(
  {
    './views/A.view.json': { default: { kind: 'react', componentType: CT_A, props: {} } },
    './views/List.view.json': { default: { kind: 'react', componentType: CT_LIST, props: { first: FLD_FIRST } } },
  },
  { './views/A.tsx': { default: () => null }, './views/List.tsx': { default: () => null } },
)

let counter = 0
const part = (type: string, fields: Component['fields'] = {}, enabled = true): Component => {
  counter += 1
  return { id: `c_00000000-0000-4000-8000-${String(counter).padStart(12, '0')}`, type, enabled, fields }
}
const entity = (id: string, components: Component[], enabled = true): Entity => ({ id, enabled, components })

const modelOf = (entities: Entity[]): Model => ({
  assets: [],
  definitions: [
    { id: CT_A, label: 'A', fields: [] },
    { id: CT_LIST, label: 'List', fields: [{ id: FLD_FIRST, label: 'first', type: 'reference' }] },
    { id: CT_NONE, label: 'None', fields: [] },
  ],
  entities,
})

describe('drawnEntities', () => {
  it('gives the enabled entities with a view that are not held, in the order of the entities', () => {
    const model = modelOf([
      entity('a', [part(CT_A)]),
      entity('b', [part(CT_A)], false),
      entity('list', [part(CT_LIST, { [FLD_FIRST]: 'task' })]),
      entity('task', [part(CT_A)]),
      entity('c', [part(CT_NONE)]),
    ])
    expect(drawnEntities(views, model)).toEqual(['a', 'list'])
  })

  it('leaves out an entity whose only component with a view is disabled', () => {
    const model = modelOf([entity('a', [part(CT_A, {}, false), part(CT_NONE)])])
    expect(drawnEntities(views, model)).toEqual([])
  })

  it('leaves out an entity whose component type has a view and no definition', () => {
    const model = modelOf([entity('a', [part(CT_A)])])
    expect(drawnEntities(views, { ...model, definitions: [] })).toEqual([])
  })
})
