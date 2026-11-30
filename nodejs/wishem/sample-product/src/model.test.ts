import { validateModel } from '@thrashplay/wishem-core'
import { describe, expect, it } from 'vitest'
import color from '../model/definitions/ct_d85ac719-7dd0-45d8-bf98-0da9e6ab0512.json' with { type: 'json' }
import counter from '../model/definitions/ct_6af38bd9-a91d-49d9-9370-fa4e6c04769d.json' with { type: 'json' }
import image from '../model/definitions/ct_2835dcbe-2648-4881-90d5-75a8893d41c2.json' with { type: 'json' }
import sprite from '../model/definitions/ct_c3a7dd89-41cb-4497-bd4f-d1ccb03bdc93.json' with { type: 'json' }
import state from '../model/state.json' with { type: 'json' }
import {
  COLOR_COMPONENT,
  COLOR_FIELD,
  COLOR_TYPE,
  COUNTER_COMPONENT,
  COUNTER_TYPE,
  COUNT_FIELD,
  IMAGE_BYTES_FIELD,
  IMAGE_TYPE,
  SAMPLE_ENTITY,
  SPRITE_IMAGE_FIELD,
  SPRITE_TYPE,
} from './ids.js'

const definitions = [color, counter, image, sprite]
const result = validateModel({ definitions, entities: state.entities })

describe('the model folder', () => {
  it('is correct and has no warning', () => {
    expect(result).toMatchObject({ ok: true, warnings: [] })
  })

  it('has the labels Color, Counter, Image, and Sprite', () => {
    expect([color.label, counter.label, image.label, sprite.label]).toEqual(['Color', 'Counter', 'Image', 'Sprite'])
  })

  it('has no asset', () => {
    expect('assets' in state).toBe(false)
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
    const bad = validateModel({ definitions, entities })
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

describe('the types of an image', () => {
  const asset = (components: unknown[]) => ({ id: 'a_5f0e1d2c-3b4a-4c5d-9e8f-7a6b5c4d3e2f', enabled: true, components })
  const imageComponent = {
    id: 'c_9d8c7b6a-5f4e-4d3c-8b2a-1f0e9d8c7b6a',
    type: IMAGE_TYPE,
    enabled: true,
    fields: { [IMAGE_BYTES_FIELD]: 'sha256-e10544b438d900eec0fafef3aac64a68857cd189e4ba24d0a84985931bcdd228' },
  }
  const spriteComponent = {
    id: 'c_4e5f6a7b-8c9d-4e0f-9a1b-2c3d4e5f6a7b',
    type: SPRITE_TYPE,
    enabled: true,
    fields: { [SPRITE_IMAGE_FIELD]: 'a_5f0e1d2c-3b4a-4c5d-9e8f-7a6b5c4d3e2f' },
  }
  const entities = [{ ...state.entities[0], components: [...(state.entities[0]?.components ?? []), spriteComponent] }]

  it('has the field bytes of Image with the accept image/*', () => {
    expect(image.fields).toEqual([{ id: IMAGE_BYTES_FIELD, label: 'bytes', type: 'bytes', accept: ['image/*'] }])
  })

  it('has the field image of Sprite that needs Image', () => {
    expect(sprite.fields).toEqual([{ id: SPRITE_IMAGE_FIELD, label: 'image', type: 'asset', requires: IMAGE_TYPE }])
  })

  it('is correct for a copy with an asset and a Sprite', () => {
    const copy = validateModel({ definitions, entities, assets: [asset([imageComponent])] })
    expect(copy).toMatchObject({ ok: true, warnings: [] })
  })

  it('gives a problem or a warning for an asset with no Image component', () => {
    const copy = validateModel({ definitions, entities, assets: [asset([])] })
    const messages = copy.ok ? copy.warnings.map((warning) => warning.message) : copy.problems.map((p) => p.message)
    expect(messages.join('\n')).toContain('Image')
  })
})
