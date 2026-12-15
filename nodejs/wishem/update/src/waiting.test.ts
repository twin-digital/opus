import type { ComponentTypeDefinition, Model } from '@thrashplay/wishem-core'
import type { LoadedScript } from '@thrashplay/wishem-scripts'
import { describe, expect, it } from 'vitest'
import { waitingScripts } from './waiting.js'

const COLORED = 'ct_11111111-1111-4111-8111-111111111111'
const COUNTER = 'ct_22222222-2222-4222-8222-222222222222'
const ABSENT = 'ct_33333333-3333-4333-8333-333333333333'
const COLOR = 'fld_11111111-1111-4111-8111-111111111111'
const PHASE = 'fld_22222222-2222-4222-8222-222222222222'
const SPEED = 'fld_33333333-3333-4333-8333-333333333333'
const COUNT = 'fld_44444444-4444-4444-8444-444444444444'

const definition = (id: string, ...fields: string[]): ComponentTypeDefinition => ({
  id,
  label: id,
  fields: fields.map((field) => ({ id: field, label: field, type: 'string' })),
})

const model = (...definitions: ComponentTypeDefinition[]): Model => ({ assets: [], definitions, entities: [] })

const script = (name: string, componentType: string, props: Record<string, string>): LoadedScript => ({
  name,
  code: '',
  componentType,
  props,
  handlers: {},
})

const color = script('Color', COLORED, { color: COLOR, phase: PHASE })

describe('waitingScripts', () => {
  it('gives one item for a prop map that names one missing field', () => {
    expect(waitingScripts(model(definition(COLORED, COLOR)), [color])).toEqual([
      { script: 'Color', componentType: COLORED, missing: [{ prop: 'phase', field: PHASE }] },
    ])
  })

  it('gives the missing fields in the order of the prop map', () => {
    const two = script('Color', COLORED, { speed: SPEED, color: COLOR, phase: PHASE })
    expect(waitingScripts(model(definition(COLORED, COLOR)), [two])[0]?.missing).toEqual([
      { prop: 'speed', field: SPEED },
      { prop: 'phase', field: PHASE },
    ])
  })

  it('gives the items in the order of the script names', () => {
    const count = script('Count', COUNTER, { count: COUNT })
    const items = waitingScripts(model(definition(COUNTER), definition(COLORED)), [count, color])
    expect(items.map((item) => item.script)).toEqual(['Color', 'Count'])
  })

  it('gives no item for a component type that the model does not define', () => {
    expect(waitingScripts(model(definition(COUNTER, COUNT)), [script('Gone', ABSENT, { phase: PHASE })])).toEqual([])
  })

  it('gives no item when the definition has each field of the prop map', () => {
    expect(waitingScripts(model(definition(COLORED, COLOR, PHASE)), [color])).toEqual([])
  })
})
