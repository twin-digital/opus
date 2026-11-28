import { validateModel } from '@thrashplay/wishem-core'
import { describe, expect, it } from 'vitest'
import color from '../model/definitions/ct_d85ac719-7dd0-45d8-bf98-0da9e6ab0512.json' with { type: 'json' }
import counter from '../model/definitions/ct_6af38bd9-a91d-49d9-9370-fa4e6c04769d.json' with { type: 'json' }
import state from '../model/state.json' with { type: 'json' }
import {
  COLOR_COMPONENT,
  COLOR_FIELD,
  COLOR_TYPE,
  COUNTER_COMPONENT,
  COUNTER_TYPE,
  COUNT_FIELD,
  SAMPLE_ENTITY,
} from './ids.js'

const result = validateModel({ definitions: [color, counter], entities: state.entities })

describe('the model folder', () => {
  it('is correct and has no warning', () => {
    expect(result).toMatchObject({ ok: true, warnings: [] })
  })

  it('has the labels Color and Counter', () => {
    expect([color.label, counter.label]).toEqual(['Color', 'Counter'])
  })

  it('has one entity with the first color and count', () => {
    expect(state.entities).toHaveLength(1)
    expect(state.entities[0]?.enabled).toBe(true)
    expect(state.entities[0]?.components).toEqual([
      { id: COUNTER_COMPONENT, type: COUNTER_TYPE, enabled: true, fields: { [COUNT_FIELD]: 0 } },
      { id: COLOR_COMPONENT, type: COLOR_TYPE, enabled: true, fields: { [COLOR_FIELD]: '#1d4ed8' } },
    ])
  })
})

describe('the count', () => {
  it('has the type number', () => {
    expect(counter.fields[0]?.type).toBe('number')
  })

  it('is not correct as a string', () => {
    const components = [{ id: COUNTER_COMPONENT, type: COUNTER_TYPE, fields: { [COUNT_FIELD]: '8' } }]
    const entities = [{ id: SAMPLE_ENTITY, components }]
    const bad = validateModel({ definitions: [color, counter], entities })
    expect(bad.ok).toBe(false)
    const messages = bad.ok ? '' : bad.problems.map((problem) => problem.message).join('\n')
    expect(messages).toContain('count')
    expect(messages).toContain('Counter')
    expect(messages).toContain('number')
  })
})

describe('the order of the components', () => {
  it('is the order of the definitions: Counter, then Color', () => {
    expect(state.entities[0]?.components.map((component) => component.type)).toEqual([COUNTER_TYPE, COLOR_TYPE])
  })

  it('has the component IDs with the prefix c_ that are not the IDs of a type or of an entity', () => {
    expect(COUNTER_COMPONENT).toBe('c_3b9f1d2e-6a4c-4e7b-8d05-2f1a9c6e4b73')
    expect(COLOR_COMPONENT).toBe('c_8e2a5c71-4f0d-4b96-a3e8-7c1d0b5f2a94')
  })
})

describe('the IDs', () => {
  it('equal the IDs in the files', () => {
    expect(color.id).toBe(COLOR_TYPE)
    expect(color.fields.map((field) => field.id)).toEqual([COLOR_FIELD])
    expect(counter.id).toBe(COUNTER_TYPE)
    expect(counter.fields.map((field) => field.id)).toEqual([COUNT_FIELD])
    expect(state.entities[0]?.id).toBe(SAMPLE_ENTITY)
    expect(state.entities[0]?.components.map((component) => component.id)).toEqual([COUNTER_COMPONENT, COLOR_COMPONENT])
  })
})
