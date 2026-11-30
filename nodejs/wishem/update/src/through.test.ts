import type { Component, ComponentTypeDefinition, Model, ReferenceScope } from '@thrashplay/wishem-core'
import type { LoadedScript } from '@thrashplay/wishem-scripts'
import { describe, expect, it } from 'vitest'
import { ReferenceWriteError, createRef, throughWrites } from './through.js'

const H1 = 'sha256-e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855'
const H2 = 'sha256-ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad'

const GENERATOR = 'ct_2b3c4d5e-6f7a-4b8c-9d0e-1f2a3b4c5d6e'
const SPRITE = 'ct_7c1e2d3f-4a5b-4c6d-8e7f-9a0b1c2d3e4f'
const TARGET = 'fld_3c4d5e6f-7a8b-4c9d-8e0f-2a3b4c5d6e7f'
const PROMPT = 'fld_6a7b8c9d-0e1f-4a2b-8c3d-4e5f6a7b8c9d'
const IMAGE = 'fld_8d2f3e4a-5b6c-4d7e-9f8a-0b1c2d3e4f5a'
const E_GENERATOR = 'e_4d5e6f7a-8b9c-4d0e-9f1a-3b4c5d6e7f8a'
const E_SPRITE = 'e_7f8a9b0c-1d2e-4f3a-9b4c-5d6e7f8a9b0c'
const C_GENERATOR = 'c_4d5e6f7a-8b9c-4d0e-9f1a-3b4c5d6e7f8a'
const C_SPRITE = 'c_8e9f0a1b-2c3d-4e4f-8a5b-6c7d8e9f0a1b'
const C_GONE = 'c_9d8c7b6a-5f4e-4d3c-8b2a-1f0e9d8c7b6a'

const generatorType: ComponentTypeDefinition = {
  id: GENERATOR,
  label: 'Generator',
  fields: [
    {
      id: TARGET,
      label: 'target',
      type: 'component',
      requires: [{ name: 'image', type: 'bytes', accept: 'image/*' }],
    },
    { id: PROMPT, label: 'prompt', type: 'string' },
  ],
}

const spriteType = (imageLabel = 'image'): ComponentTypeDefinition => ({
  id: SPRITE,
  label: 'Sprite',
  fields: [{ id: IMAGE, label: imageLabel, type: 'bytes', accept: ['image/*'] }],
})

const script: LoadedScript = {
  name: 'Generator',
  componentType: GENERATOR,
  props: { target: TARGET, prompt: PROMPT },
  handlers: {},
}

interface Options {
  target?: string | undefined
  image?: string | undefined
  label?: string
  spriteEnabled?: boolean
  entityEnabled?: boolean
}

const setup = (options: Options = {}) => {
  const target = 'target' in options ? options.target : C_SPRITE
  const generator: Component = {
    id: C_GENERATOR,
    type: GENERATOR,
    enabled: true,
    fields: target === undefined ? {} : { [TARGET]: target },
  }
  const sprite: Component = {
    id: C_SPRITE,
    type: SPRITE,
    enabled: options.spriteEnabled ?? true,
    fields: options.image === undefined ? {} : { [IMAGE]: options.image },
  }
  const model: Model = {
    assets: [],
    definitions: [generatorType, spriteType(options.label)],
    entities: [
      { id: E_GENERATOR, enabled: true, components: [generator] },
      { id: E_SPRITE, enabled: options.entityEnabled ?? true, components: [sprite] },
    ],
  }
  const scope: ReferenceScope = [{ store: 'store', model }]
  return { scope, generator, ref: createRef(scope, script, generatorType, generator) }
}

const through = (value: unknown, options: Options = {}) => {
  const { scope, generator } = setup(options)
  return throughWrites(scope, script, generatorType, generator, value)
}

describe('createRef', () => {
  it('gives a list value as a frozen copy', () => {
    const items: ComponentTypeDefinition = {
      id: SPRITE,
      label: 'Sprite',
      fields: [{ id: IMAGE, label: 'items', type: 'reference-list' }],
    }
    const holder: ComponentTypeDefinition = {
      ...generatorType,
      fields: [
        { id: TARGET, label: 'target', type: 'component', requires: [{ name: 'items', type: 'reference-list' }] },
      ],
    }
    const list = [E_GENERATOR]
    const model: Model = {
      assets: [],
      definitions: [holder, items],
      entities: [
        {
          id: E_GENERATOR,
          enabled: true,
          components: [{ id: C_GENERATOR, type: GENERATOR, enabled: true, fields: { [TARGET]: C_SPRITE } }],
        },
        {
          id: E_SPRITE,
          enabled: true,
          components: [{ id: C_SPRITE, type: SPRITE, enabled: true, fields: { [IMAGE]: list } }],
        },
      ],
    }
    const generator = model.entities[0]?.components[0]
    const result = createRef([{ store: 'store', model }], script, holder, generator)('target')
    expect(result).toEqual({ items: [E_GENERATOR] })
    expect(Object.isFrozen(result?.items)).toBe(true)
    expect(result?.items).not.toBe(list)
  })

  it('gives no value when the field value is not a string', () => {
    const { scope, generator } = setup()
    generator.fields[TARGET] = 5
    expect(createRef(scope, script, generatorType, generator)('target')).toBeUndefined()
  })

  it('gives the props of the target by the names of the requirement, frozen', () => {
    const result = setup({ image: H1 }).ref('target')
    expect(result).toEqual({ image: H1 })
    expect(Object.isFrozen(result)).toBe(true)
  })

  it('gives no value when no component has the ID', () => {
    expect(setup({ target: C_GONE }).ref('target')).toBeUndefined()
  })

  it('gives no value when the target does not meet the requirement', () => {
    expect(setup({ image: H1, label: 'picture' }).ref('target')).toBeUndefined()
  })

  it('gives no value when the field has no value', () => {
    expect(setup({ target: undefined }).ref('target')).toBeUndefined()
  })

  it('fails for a prop that is not a component field', () => {
    expect(() => setup().ref('prompt')).toThrow(
      new TypeError('The prop "prompt" is not a field of the type "component".'),
    )
  })

  it('fails for a name that the prop map does not hold', () => {
    expect(() => setup().ref('toString')).toThrow(
      new TypeError('The prop "toString" is not a field of the type "component".'),
    )
  })

  it('gives the props of a disabled target', () => {
    expect(setup({ image: H1, spriteEnabled: false }).ref('target')).toEqual({ image: H1 })
  })

  it('gives the props of a target of a disabled entity', () => {
    expect(setup({ image: H1, entityEnabled: false }).ref('target')).toEqual({ image: H1 })
  })

  it('gives the key of a name with no value as undefined', () => {
    const result = setup().ref('target')
    expect(result).toEqual({ image: undefined })
    expect(Object.keys(result ?? {})).toEqual(['image'])
  })
})

describe('throughWrites', () => {
  it('gives a set-field write for the field of the target that meets the name', () => {
    expect(through({ target: { image: H1 } })).toEqual([
      { type: 'set-field', payload: { component: C_SPRITE, field: IMAGE, value: H1 }, script: 'Generator' },
    ])
  })

  it('gives a clear-field write for undefined', () => {
    expect(through({ target: { image: undefined } }, { image: H1 })).toEqual([
      { type: 'clear-field', payload: { component: C_SPRITE, field: IMAGE }, script: 'Generator' },
    ])
  })

  it('gives no write for the current value', () => {
    expect(through({ target: { image: H1 } }, { image: H1 })).toEqual([])
    expect(through({ target: { image: undefined } })).toEqual([])
  })

  it('gives no write for an empty write', () => {
    expect(through({})).toEqual([])
    expect(through({ target: {} })).toEqual([])
  })

  it('gives no store key', () => {
    expect(through({ target: { image: H1 } })[0]).not.toHaveProperty('store')
  })

  it('fails for a key that is not a component field', () => {
    expect(() => through({ prompt: { image: H1 } })).toThrow(
      new TypeError('The prop "prompt" is not a field of the type "component".'),
    )
  })

  it('fails for a key that the prop map does not hold', () => {
    expect(() => through({ other: { image: H1 } })).toThrow(
      new TypeError('The prop "other" is not a field of the type "component".'),
    )
  })

  it('fails for a name that the requirement does not hold', () => {
    expect(() => through({ target: { picture: H1 } })).toThrow(
      new TypeError('The reference "target" has no name "picture" in its requirement.'),
    )
  })

  it.each([['H1'], [undefined], [null], [['target']], [3]])('fails for the value %j of through', (value) => {
    expect(() => through(value)).toThrow(new TypeError('The value of "through" is not an object.'))
  })

  it.each([['H1'], [undefined], [null], [[H1]]])('fails for the value %j of through.target', (value) => {
    expect(() => through({ target: value })).toThrow(new TypeError('The value of "through.target" is not an object.'))
  })

  it('fails for a name when the field has no requirement', () => {
    const { scope, generator } = setup()
    const bare: ComponentTypeDefinition = {
      ...generatorType,
      fields: [{ id: TARGET, label: 'target', type: 'component' }],
    }
    expect(() => throughWrites(scope, script, bare, generator, { target: { image: H1 } })).toThrow(
      new TypeError('The reference "target" has no name "image" in its requirement.'),
    )
  })

  it('fails for a name that the requirement does not hold after a name that it holds', () => {
    expect(() => through({ target: { image: H1, picture: H2 } })).toThrow(
      new TypeError('The reference "target" has no name "picture" in its requirement.'),
    )
  })

  it('gives no write for a list that has the items of the current list', () => {
    const holder: ComponentTypeDefinition = {
      ...generatorType,
      fields: [
        { id: TARGET, label: 'target', type: 'component', requires: [{ name: 'items', type: 'reference-list' }] },
      ],
    }
    const items: ComponentTypeDefinition = {
      id: SPRITE,
      label: 'Sprite',
      fields: [{ id: IMAGE, label: 'items', type: 'reference-list' }],
    }
    const generator: Component = {
      id: C_GENERATOR,
      type: GENERATOR,
      enabled: true,
      fields: { [TARGET]: C_SPRITE },
    }
    const model: Model = {
      assets: [],
      definitions: [holder, items],
      entities: [
        { id: E_GENERATOR, enabled: true, components: [generator] },
        {
          id: E_SPRITE,
          enabled: true,
          components: [{ id: C_SPRITE, type: SPRITE, enabled: true, fields: { [IMAGE]: [E_GENERATOR] } }],
        },
      ],
    }
    const scope: ReferenceScope = [{ store: 'store', model }]
    expect(throughWrites(scope, script, holder, generator, { target: { items: [E_GENERATOR] } })).toEqual([])
    expect(throughWrites(scope, script, holder, generator, { target: { items: [E_SPRITE] } })).toHaveLength(1)
  })

  it('compares each write with the writes before it in the same call', () => {
    const { scope, generator } = setup({ image: H1 })
    const twice: LoadedScript = { ...script, props: { ...script.props, other: TARGET } }
    const writes = throughWrites(scope, twice, generatorType, generator, {
      target: { image: H2 },
      other: { image: H1 },
    })
    expect(writes.map((write) => (write.type === 'set-field' ? write.payload.value : undefined))).toEqual([H2, H1])
  })

  it('fails with the reason no-value for a field value that is not a string', () => {
    const { scope, generator } = setup()
    generator.fields[TARGET] = 5
    expect(() => throughWrites(scope, script, generatorType, generator, { target: { image: H1 } })).toThrow(
      expect.objectContaining({ reason: 'no-value' }) as Error,
    )
  })

  describe('the writes of two names in one call', () => {
    const NAME = 'fld_1a2b3c4d-5e6f-4a7b-8c9d-0e1f2a3b4c5d'
    const OTHER = 'fld_2b3c4d5e-6f7a-4b8c-9d0e-1f2a3b4c5d6e'
    const C_SECOND = 'c_aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa'
    const twoNames: ComponentTypeDefinition = {
      id: SPRITE,
      label: 'Sprite',
      fields: [
        { id: IMAGE, label: 'image', type: 'bytes', accept: ['image/*'] },
        { id: NAME, label: 'name', type: 'string' },
      ],
    }
    const holder: ComponentTypeDefinition = {
      id: GENERATOR,
      label: 'Generator',
      fields: [
        {
          id: TARGET,
          label: 'target',
          type: 'component',
          requires: [
            { name: 'image', type: 'bytes', accept: 'image/*' },
            { name: 'name', type: 'string' },
          ],
        },
        {
          id: OTHER,
          label: 'other',
          type: 'component',
          requires: [{ name: 'image', type: 'bytes', accept: 'image/*' }],
        },
      ],
    }
    const sprite = (id: string, fields: Record<string, string>): Component => ({
      id,
      type: SPRITE,
      enabled: true,
      fields,
    })
    const run = (through: unknown) => {
      const generator: Component = {
        id: C_GENERATOR,
        type: GENERATOR,
        enabled: true,
        fields: { [TARGET]: C_SPRITE, [OTHER]: C_SECOND },
      }
      const model: Model = {
        assets: [],
        definitions: [holder, twoNames],
        entities: [
          { id: E_GENERATOR, enabled: true, components: [generator] },
          {
            id: E_SPRITE,
            enabled: true,
            components: [
              sprite(C_SPRITE, { [IMAGE]: H1, [NAME]: 'a' }),
              sprite(C_SECOND, { [IMAGE]: H1, [NAME]: 'b' }),
            ],
          },
        ],
      }
      const two: LoadedScript = { ...script, props: { target: TARGET, other: OTHER } }
      return throughWrites([{ store: 'store', model }], two, holder, generator, through)
    }

    it('writes the same value to two components that both differ', () => {
      const writes = run({ target: { image: H2 }, other: { image: H2 } })
      expect(writes.map((write) => write.payload.component)).toEqual([C_SPRITE, C_SECOND])
    })

    it('writes the same value to two fields of one component that both differ', () => {
      const writes = run({ target: { image: 'b', name: 'b' } })
      expect(writes.map((write) => write.payload.field)).toEqual([IMAGE, NAME])
    })
  })

  describe('a reference that is not valid', () => {
    const fails = (options: Options, message: string, reason: ReferenceWriteError['reason']) => {
      let error: unknown
      try {
        through({ target: { image: H1 } }, options)
      } catch (caught) {
        error = caught
      }
      expect(error).toBeInstanceOf(ReferenceWriteError)
      expect(error).toMatchObject({ name: 'ReferenceWriteError', prop: 'target', message, reason })
    }

    it('fails when no component has the ID', () => {
      fails({ target: C_GONE }, `The reference "target" is not valid: no component has the ID ${C_GONE}.`, 'no-target')
    })

    it('fails when the field of the target has another label', () => {
      fails(
        { label: 'picture' },
        `The reference "target" is not valid: the component ${C_SPRITE} of the type "Sprite" has no field "image" of the type "bytes" that accepts "image/*".`,
        'requirement',
      )
    })

    it('fails when the field has no value', () => {
      fails({ target: undefined }, 'The reference "target" is not valid: the field has no value.', 'no-value')
    })
  })
})
