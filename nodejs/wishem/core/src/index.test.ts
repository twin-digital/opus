import { describe, expect, it } from 'vitest'
import * as api from './index.js'

describe('the package exports', () => {
  it('gives ModelError, validateModel, createStore, storeInputs, and isEqual', () => {
    expect(api.ModelError).toBeTypeOf('function')
    expect(api.validateModel).toBeTypeOf('function')
    expect(api.createStore).toBeTypeOf('function')
    expect(api.storeInputs).toBeTypeOf('function')
    expect(api.isEqual).toBeTypeOf('function')
  })

  it('gives enabledComponents and assetComponent', () => {
    expect(api.enabledComponents).toBeTypeOf('function')
    expect(api.assetComponent).toBeTypeOf('function')
  })

  it('gives the helpers of the content hash and the media types', () => {
    expect(api.isBytesHash).toBeTypeOf('function')
    expect(api.isMediaTypePattern).toBeTypeOf('function')
    expect(api.acceptsMediaType).toBeTypeOf('function')
  })

  it('gives the byte index and its helpers', () => {
    expect(api.createByteIndex).toBeTypeOf('function')
    expect(api.byteIndexInputs).toBeTypeOf('function')
    expect(api.normalizeMediaType).toBeTypeOf('function')
    expect(api.bytesProblems).toBeTypeOf('function')
  })

  it('gives FIELD_TYPES with the eight field types', () => {
    expect(api.FIELD_TYPES).toEqual([
      'string',
      'number',
      'boolean',
      'reference',
      'reference-list',
      'bytes',
      'asset',
      'component',
    ])
  })

  it('gives the helpers of the prop names', () => {
    expect(api.fieldName).toBeTypeOf('function')
    expect(api.isPropName).toBeTypeOf('function')
    expect(api.propNames).toBeTypeOf('function')
    expect(api.newPropMap).toBeTypeOf('function')
    expect(api.mappedProps).toBeTypeOf('function')
  })

  it('gives isFieldRequirementList', () => {
    expect(api.isFieldRequirementList).toBeTypeOf('function')
  })

  it('gives the lookup of the target of a component reference', () => {
    expect(api.coversMediaType).toBeTypeOf('function')
    expect(api.meetsRequirement).toBeTypeOf('function')
    expect(api.findComponent).toBeTypeOf('function')
    expect(api.checkComponentReference).toBeTypeOf('function')
    expect(api.componentTargets).toBeTypeOf('function')
    expect(api.describeRequirementItem).toBeTypeOf('function')
  })

  it('does not give createCore', () => {
    expect('createCore' in api).toBe(false)
  })

  it('gives the ModelError class that createStore throws', () => {
    let error: unknown
    try {
      api.createStore({ model: 7 })
    } catch (thrown) {
      error = thrown
    }
    expect(error).toBeInstanceOf(api.ModelError)
  })
})

describe('isEqual', () => {
  it('compares any two values', () => {
    expect(api.isEqual(['a', 'b'], ['a', 'b'])).toBe(true)
    expect(api.isEqual(['a', 'b'], ['b', 'a'])).toBe(false)
    expect(api.isEqual([], [])).toBe(true)
    expect(api.isEqual(3, '3')).toBe(false)
    expect(api.isEqual('x', 'x')).toBe(true)
    expect(api.isEqual(false, false)).toBe(true)
    expect(api.isEqual(false, 0)).toBe(false)
  })

  it('compares by canonical JSON', () => {
    const a = { definitions: [], entities: [] }
    expect(api.isEqual(a, { entities: [], definitions: [] })).toBe(true)
    expect(api.isEqual(a, { definitions: [], entities: [{ id: 'e_1', enabled: true, components: [] }] })).toBe(false)
  })

  it('ignores the order of keys in nested records and not the order of lists', () => {
    const component = (id: string, fields: Record<string, string>) => ({ id, type: 'ct_1', enabled: true, fields })
    const entity = (components: unknown[]) => ({ id: 'e_1', enabled: true, components })
    const one = entity([component('c_1', { a: 'x', b: 'y' }), component('c_2', {})])
    const two = entity([component('c_1', { b: 'y', a: 'x' }), component('c_2', {})])
    const swapped = entity([component('c_2', {}), component('c_1', { a: 'x', b: 'y' })])
    expect(api.isEqual({ definitions: [], entities: [one] }, { definitions: [], entities: [two] })).toBe(true)
    expect(api.isEqual({ definitions: [], entities: [one] }, { definitions: [], entities: [swapped] })).toBe(false)
    expect(
      api.isEqual({ definitions: [], entities: [one, entity([])] }, { definitions: [], entities: [entity([]), one] }),
    ).toBe(false)
  })
})
