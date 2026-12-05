import type { RecordedInput } from '@thrashplay/wishem-hub'
import { afterEach, describe, expect, it } from 'vitest'
import { sampleProductModel, startFixture, toolContext, wishemPath } from '../test-support.js'
import type { Fixture } from '../test-support.js'
import type { WishPlace } from '../wishes/wish-list.js'
import { storedWishOf, storeDesignerWish } from './stored-wish.js'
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
    expect(storedWishOf(context({ kind: 'wish-box' }), sidecar(), 'product', undefined, false)).toEqual({ ok: true })
  })

  it('gives the agent wish for a type that a live input of the wish added', () => {
    const inputs = [added(WISH, TYPE)]
    expect(storedWishOf(context(undefined, inputs), sidecar(), 'product', 'Burn.', true)).toEqual({
      ok: true,
      wish: { text: 'Burn.', by: 'agent' },
    })
  })

  it('gives the agent wish for a type with no stored wish or with a stored wish of the agent', () => {
    const wish = { ok: true, wish: { text: 'Burn.', by: 'agent' } }
    expect(storedWishOf(context(undefined), sidecar(), 'product', 'Burn.', true)).toEqual(wish)
    expect(storedWishOf(context(undefined), sidecar({ text: 'Old.', by: 'agent' }), 'product', 'Burn.', true)).toEqual(
      wish,
    )
  })

  it('needs the argument when the code changes for a type that the wish added', () => {
    const inputs = [added(WISH, TYPE)]
    expect(storedWishOf(context(undefined, inputs), sidecar(), 'product', undefined, true)).toMatchObject({ ok: false })
    expect(storedWishOf(context(undefined, inputs), sidecar(), 'product', undefined, false)).toEqual({ ok: true })
    const other = [added('wish-other', TYPE)]
    expect(storedWishOf(context(undefined, other), sidecar(), 'product', undefined, true)).toEqual({ ok: true })
  })

  it('needs the argument when the code changes for a type with a stored wish of the agent', () => {
    const old = { text: 'Old.', by: 'agent' }
    expect(storedWishOf(context(undefined), sidecar(old), 'product', undefined, true)).toEqual({
      ok: false,
      text: 'The code of the script Flame changes, so the stored wish of its component type must describe the new code. Give the argument wish, and the script Flame was not written.',
    })
    expect(storedWishOf(context(undefined), sidecar(old), 'product', undefined, false)).toEqual({ ok: true })
  })

  it('keeps the state when the code changes for a type with no stored wish or with one of the designer', () => {
    expect(storedWishOf(context(undefined), sidecar(), 'product', undefined, true)).toEqual({ ok: true })
    expect(
      storedWishOf(context(undefined), sidecar({ text: 'Mine.', by: 'designer' }), 'product', undefined, true),
    ).toEqual({ ok: true })
  })

  it('needs the argument for the first script of a type', () => {
    const first = { ...sidecar(), isNewScript: true }
    expect(storedWishOf(context(undefined), first, 'product', undefined, true)).toMatchObject({ ok: false })
    expect(storedWishOf(context(undefined), first, 'product', 'Burn.', true)).toEqual({
      ok: true,
      wish: { text: 'Burn.', by: 'agent' },
    })
  })

  it('refuses a stored wish of the designer', () => {
    const result = storedWishOf(
      context(undefined, [added(WISH, TYPE)]),
      sidecar({ text: 'Mine.', by: 'designer' }),
      'product',
      'Burn.',
      true,
    )
    expect(result).toEqual({
      ok: false,
      text: 'The stored wish of the script Flame was written by the designer, so the script Flame was not written. Leave out the argument wish.',
    })
  })

  it('gives the designer text for the type of the place and keeps the state for another type', () => {
    const place: WishPlace = { kind: 'component-type', target: 'product', componentType: TYPE }
    expect(storedWishOf(context(place), sidecar(), 'product', undefined, false)).toEqual({
      ok: true,
      wish: { text: 'Hold still.', by: 'designer' },
    })
    expect(storedWishOf(context(place), sidecar(undefined, 'ct_2'), 'product', undefined, false)).toEqual({ ok: true })
    expect(storedWishOf(context(place), sidecar(), 'workbench', undefined, false)).toEqual({ ok: true })
  })

  it('refuses the argument in a wish of a component type', () => {
    const place: WishPlace = { kind: 'component-type', target: 'product', componentType: TYPE }
    expect(storedWishOf(context(place), sidecar(), 'product', 'x', false)).toMatchObject({ ok: false })
  })
})

describe('storeDesignerWish', () => {
  const COLOR = 'ct_d85ac719-7dd0-45d8-bf98-0da9e6ab0512'
  const PATH = 'scripts/Color.script.json'
  const SIDECAR = `${JSON.stringify(
    { componentType: COLOR, props: { color: 'fld_1' }, other: 1, wish: { text: 'Old.', by: 'agent' }, wishCode: 'm' },
    null,
    2,
  )}\n`
  const here = (componentType: string): Extract<WishPlace, { kind: 'component-type' }> => ({
    kind: 'component-type',
    target: 'product',
    componentType,
  })
  const fixtures: Fixture[] = []

  afterEach(async () => {
    for (const fixture of fixtures.splice(0)) {
      await fixture.stop()
    }
  })

  const rig = async (files: Record<string, string>, folders: ToolContext['folders'] = {}) => {
    const fixture = await startFixture({
      product: await sampleProductModel(),
      code: { 'product-code': files },
      folders,
    })
    fixtures.push(fixture)
    return { fixture, context: toolContext(fixture.hub, folders) }
  }

  it('writes one input with the sidecar only, and the keys wish and wishCode last', async () => {
    const { fixture, context } = await rig({ [PATH]: SIDECAR, 'scripts/Color.ts': 'x\n' })
    expect(await storeDesignerWish(context, here(COLOR), 'New.')).toEqual({ ok: true, written: true })
    const [input] = fixture.hub.record()
    expect(input).toMatchObject({ type: 'product-code/set-files', source: context.wish })
    expect(Object.keys((input.payload as { files: object }).files)).toEqual([PATH])
    const text = (fixture.hub.read()['product-code'] as Record<string, string>)[PATH]
    expect(Object.keys(JSON.parse(text) as object)).toEqual(['componentType', 'props', 'other', 'wish', 'wishCode'])
    expect(JSON.parse(text)).toMatchObject({ wish: { text: 'New.', by: 'designer' }, wishCode: 'm' })
  })

  it('writes nothing for the same stored wish of the designer', async () => {
    const same = SIDECAR.replace('"agent"', '"designer"').replace('Old.', 'New.')
    const { fixture, context } = await rig({ [PATH]: same })
    expect(await storeDesignerWish(context, here(COLOR), 'New.')).toEqual({ ok: true, written: false })
    expect(fixture.hub.record()).toEqual([])
  })

  it('writes nothing for a type with no script', async () => {
    const { fixture, context } = await rig({})
    const sprite = 'ct_c3a7dd89-41cb-4497-bd4f-d1ccb03bdc93'
    expect(await storeDesignerWish(context, here(sprite), 'x')).toEqual({ ok: true, written: false })
    expect(fixture.hub.record()).toEqual([])
  })

  it('skips a file that is not a JSON object, a file of another type, and a file that does not parse', async () => {
    const other = JSON.stringify({ componentType: 'ct_other' })
    const { fixture, context } = await rig({
      'scripts/A.script.json': '[1]',
      'scripts/B.script.json': 'nope',
      'scripts/C.script.json': other,
      [PATH]: SIDECAR,
    })
    expect(await storeDesignerWish(context, here(COLOR), 'New.')).toEqual({ ok: true, written: true })
    const files = (fixture.hub.record()[0].payload as { files: object }).files
    expect(Object.keys(files)).toEqual([PATH])
  })

  it('fails for a type that the model does not have', async () => {
    const { fixture, context } = await rig({})
    const id = 'ct_00000000-0000-4000-8000-000000000000'
    expect(await storeDesignerWish(context, here(id), 'x')).toEqual({
      ok: false,
      text: `The component type ${id} is not in the product.`,
    })
    expect(fixture.hub.record()).toEqual([])
  })

  it('fails when the scripts folder is only read', async () => {
    const folders = { product: { scripts: wishemPath('sample-product/scripts'), readOnly: ['scripts'] as const } }
    const { fixture, context } = await rig({ [PATH]: SIDECAR }, folders)
    expect(await storeDesignerWish(context, here(COLOR), 'New.')).toEqual({
      ok: false,
      text: 'The scripts folder of the product is only read, so the stored wish was not written.',
    })
    expect(fixture.hub.record()).toEqual([])
  })

  it('fails when the workbench has no product', async () => {
    const fixture = await startFixture({ code: { 'product-code': {} } })
    fixtures.push(fixture)
    expect(await storeDesignerWish(toolContext(fixture.hub), here(COLOR), 'x')).toEqual({
      ok: false,
      text: 'The workbench has no product.',
    })
  })
})
