import { describe, expect, it } from 'vitest'
import type { UpdatePart } from './part.js'
import { scriptWrites } from './script-writes.js'

const C1 = 'c_11111111-1111-4111-8111-111111111111'
const RENAMES = 'fld_11111111-1111-4111-8111-111111111111'
const TITLE = 'fld_22222222-2222-4222-8222-222222222222'

const part = (writes: UpdatePart['writes']): UpdatePart => ({
  begun: true,
  started: [],
  fault: null,
  missed: null,
  writes,
  version: 1,
  digest: '',
  reloadError: null,
  marks: [],
  taskResult: null,
  waiting: [],
})

describe('scriptWrites', () => {
  it('gives the script, the component, the field, and the value of a write', () => {
    const result = scriptWrites(
      part([{ type: 'set-field', payload: { component: C1, field: RENAMES, value: 1 }, script: 'AppBar' }]),
    )
    expect(result).toEqual([{ script: 'AppBar', component: C1, field: RENAMES, value: 1, store: 'store' }])
  })

  it('gives the value undefined for a clear-field write', () => {
    const result = scriptWrites(
      part([{ type: 'clear-field', payload: { component: C1, field: TITLE }, script: 'AppBar' }]),
    )
    expect(result).toHaveLength(1)
    expect(result[0]).toMatchObject({ script: 'AppBar', component: C1, field: TITLE })
    expect(result[0]?.value).toBeUndefined()
  })

  it('keeps the order of the writes', () => {
    const result = scriptWrites(
      part([
        { type: 'set-field', payload: { component: C1, field: RENAMES, value: 1 }, script: 'A' },
        { type: 'set-field', payload: { component: C1, field: TITLE, value: 'x' }, script: 'B' },
      ]),
    )
    expect(result.map((item) => item.script)).toEqual(['A', 'B'])
  })

  it('gives the store of a write into the product', () => {
    const result = scriptWrites(
      part([
        {
          type: 'set-field',
          payload: { component: C1, field: RENAMES, value: 1 },
          script: 'Generator',
          store: 'product',
        },
      ]),
    )
    expect(result).toEqual([{ script: 'Generator', component: C1, field: RENAMES, value: 1, store: 'product' }])
  })

  it('gives the argument store for a write with no store, and store by default', () => {
    const writes = part([{ type: 'set-field', payload: { component: C1, field: RENAMES, value: 1 }, script: 'A' }])
    expect(scriptWrites(writes)[0]?.store).toBe('store')
    expect(scriptWrites(writes, 'workbench')[0]?.store).toBe('workbench')
  })

  it('gives no item for an add-asset write', () => {
    const result = scriptWrites(
      part([
        { type: 'add-asset', payload: { asset: { id: 'a_1', components: [] } }, script: 'A' },
        { type: 'set-field', payload: { component: C1, field: RENAMES, value: 1 }, script: 'A' },
      ]),
    )
    expect(result).toEqual([{ script: 'A', component: C1, field: RENAMES, value: 1, store: 'store' }])
  })

  it('gives an empty list for a part with no write', () => {
    expect(scriptWrites(part([]))).toEqual([])
  })
})
