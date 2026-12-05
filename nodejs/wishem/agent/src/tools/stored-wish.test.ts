import type { RecordedInput } from '@thrashplay/wishem-hub'
import { describe, expect, it } from 'vitest'
import type { WishPlace } from '../wishes/wish-list.js'
import { storedWishOf } from './stored-wish.js'
import type { ToolContext } from './types.js'

const WISH = 'wish-0f3c2b1a-9d8e-4c7b-a6f5-e4d3c2b1a098'
const TYPE = 'ct_1'

const added = (source: string, id: string): RecordedInput => ({
  seq: 1,
  source,
  type: 'product/add-component-type',
  payload: { componentType: { id } },
})

const context = (place: WishPlace | undefined, inputs: RecordedInput[] = []): ToolContext =>
  ({
    wish: WISH,
    stores: { workbench: 'store', product: 'product' },
    port: {
      read: () => (place === undefined ? {} : { agent: { wishes: [{ wish: WISH, text: 'Hold still.', place }] } }),
    },
    record: () => inputs,
  }) as unknown as ToolContext

const sidecar = (stateWish?: unknown, componentType: string | undefined = TYPE) => ({
  name: 'Flame',
  componentType,
  stateWish,
})

describe('storedWishOf', () => {
  it('keeps the state with no argument in a wish from the wish box', () => {
    expect(storedWishOf(context({ kind: 'wish-box' }), sidecar(), 'product', undefined)).toEqual({ ok: true })
  })

  it('gives the agent wish for a type that a live input of the wish added', () => {
    const inputs = [added(WISH, TYPE)]
    expect(storedWishOf(context(undefined, inputs), sidecar(), 'product', 'Burn.')).toEqual({
      ok: true,
      wish: { text: 'Burn.', by: 'agent' },
    })
  })

  it('refuses a type that another wish added, and a store of another target', () => {
    const other = [added('wish-other', TYPE)]
    expect(storedWishOf(context(undefined, other), sidecar(), 'product', 'Burn.').ok).toBe(false)
    const own = [added(WISH, TYPE)]
    expect(storedWishOf(context(undefined, own), sidecar(), 'workbench', 'Burn.').ok).toBe(false)
  })

  it('refuses a stored wish of the designer', () => {
    const result = storedWishOf(
      context(undefined, [added(WISH, TYPE)]),
      sidecar({ text: 'Mine.', by: 'designer' }),
      'product',
      'Burn.',
    )
    expect(result).toEqual({
      ok: false,
      text: 'The stored wish of the script Flame was written by the designer, so the script Flame was not written. Leave out the argument wish.',
    })
  })

  it('gives the designer text for the type of the place and keeps the state for another type', () => {
    const place: WishPlace = { kind: 'component-type', target: 'product', componentType: TYPE }
    expect(storedWishOf(context(place), sidecar(), 'product', undefined)).toEqual({
      ok: true,
      wish: { text: 'Hold still.', by: 'designer' },
    })
    expect(storedWishOf(context(place), sidecar(undefined, 'ct_2'), 'product', undefined)).toEqual({ ok: true })
    expect(storedWishOf(context(place), sidecar(), 'workbench', undefined)).toEqual({ ok: true })
  })

  it('refuses the argument in a wish of a component type', () => {
    const place: WishPlace = { kind: 'component-type', target: 'product', componentType: TYPE }
    expect(storedWishOf(context(place), sidecar(), 'product', 'x')).toMatchObject({ ok: false })
  })
})
