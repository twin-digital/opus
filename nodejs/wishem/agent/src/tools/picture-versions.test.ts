import { byteIndexInputs, createByteIndex, createStore, storeInputs } from '@thrashplay/wishem-core'
import type { ByteEntry, ByteIndexPart, Model } from '@thrashplay/wishem-core'
import { createHub } from '@thrashplay/wishem-hub'
import type { Hub } from '@thrashplay/wishem-hub'
import { afterEach, describe, expect, it } from 'vitest'
import { createScriptedAdapter } from '../adapters/scripted.js'
import { sampleProductModel, startAgentFixture, toolContext, waitFor } from '../test-support.js'
import type { AgentFixture } from '../test-support.js'
import { agentInputs } from '../wishes/wish-list.js'
import { listPictureVersions, restorePictureVersion } from './picture-versions.js'
import type { ByteWriter, ToolContext, ToolResult } from './types.js'

const IMAGE = 'ct_aaaaaaaa-1111-4111-8111-aaaaaaaaaaaa'
const BYTES = 'fld_aaaaaaaa-2222-4222-8222-aaaaaaaaaaaa'
const SOUND = 'ct_bbbbbbbb-1111-4111-8111-bbbbbbbbbbbb'
const CLIP = 'fld_bbbbbbbb-2222-4222-8222-bbbbbbbbbbbb'
const H1 = `sha256-${'1'.repeat(64)}`
const H2 = `sha256-${'2'.repeat(64)}`
const H3 = `sha256-${'3'.repeat(64)}`
const OTHER = `sha256-${'f'.repeat(64)}`
const HERO = 'a_dddddddd-1111-4111-8111-dddddddddddd'
const SILENT = 'a_dddddddd-9999-4999-8999-dddddddddddd'
const SOUND_COMPONENT = 'c_dddddddd-2222-4222-8222-dddddddddddd'
const HERO_COMPONENT = 'c_dddddddd-3333-4333-8333-dddddddddddd'
const BACK_COMPONENT = 'c_dddddddd-4444-4444-8444-dddddddddddd'
const SILENT_COMPONENT = 'c_dddddddd-5555-4555-8555-dddddddddddd'
const WISH = 'wish-test'
const AT = ['2026-12-13T14:02:11.000Z', '2026-12-13T13:47:55.000Z', '2026-12-12T18:20:03.000Z']

const PNG: ByteEntry = { mediaType: 'image/png', size: 812, width: 32, height: 32 }
const SVG: ByteEntry = { mediaType: 'image/svg+xml', size: 90 }
const WAV: ByteEntry = { mediaType: 'audio/wav', size: 44 }

const component = (id: string, type: string, fields: Record<string, string>) => ({ id, type, enabled: true, fields })

// The first `bytes` value of the hero is a sound, so its picture is in the second component.
const model = (): Model => ({
  assets: [
    {
      id: HERO,
      enabled: true,
      components: [
        component(SOUND_COMPONENT, SOUND, { [CLIP]: OTHER }),
        component(HERO_COMPONENT, IMAGE, { [BYTES]: H2 }),
        component(BACK_COMPONENT, IMAGE, { [BYTES]: H1 }),
      ],
    },
    { id: SILENT, enabled: true, components: [component(SILENT_COMPONENT, SOUND, { [CLIP]: OTHER })] },
  ],
  definitions: [
    { id: IMAGE, label: 'Image', fields: [{ id: BYTES, label: 'bytes', type: 'bytes', accept: ['image/*'] }] },
    { id: SOUND, label: 'Sound', fields: [{ id: CLIP, label: 'clip', type: 'bytes', accept: ['audio/*'] }] },
  ],
  entities: [],
})

const keyOf = (asset: string, part: string, field: string) => `${asset}/${part}/${field}`

/**
 * A byte writer with the history of `StoredBytes`: a version with bytes gets its byte index entry, through a port of
 * the hub. `bytes` holds the entry of each hash whose bytes the storage has.
 */
const storageOf = (hub: Hub, lists: Record<string, string[]>, bytes: Record<string, ByteEntry>): ByteWriter => {
  const port = hub.attach({ id: 'product-storage', kind: 'input' })
  return {
    put: () => Promise.reject(new Error('not used')),
    fileOf: () => undefined,
    versions: async (asset, part, field) => {
      const assets = (hub.read().product as Model).assets
      const now = assets.find(({ id }) => id === asset)?.components.find(({ id }) => id === part)?.fields[field]
      const versions = []
      for (const [index, hash] of (lists[keyOf(asset, part, field)] ?? []).entries()) {
        const entry = bytes[hash] as ByteEntry | undefined
        if (entry !== undefined && !Object.hasOwn(hub.read()['product-bytes'] as ByteIndexPart, hash)) {
          await port.submit(byteIndexInputs('product-bytes').add({ hash, ...entry }))
        }
        versions.push({
          hash,
          at: AT[index] ?? '',
          current: hash === now,
          ...(entry === undefined ? { missing: true as const } : { entry }),
        })
      }
      return versions
    },
  }
}

let hubs: Hub[] = []

afterEach(() => {
  for (const hub of hubs) {
    hub.stop()
  }
  hubs = []
})

interface Setup {
  hub: Hub
  context: ToolContext
}

const LISTS: Record<string, string[]> = {
  [keyOf(HERO, HERO_COMPONENT, BYTES)]: [H2, H1, H3],
  [keyOf(HERO, BACK_COMPONENT, BYTES)]: [H1],
}

// H1 has no byte index entry, as after a restart. H3 has no bytes.
const start = (lists = LISTS, bytes: Record<string, ByteEntry> = { [H1]: SVG, [H2]: PNG }): Setup => {
  const hub = createHub({
    subsystems: [
      createStore({ id: 'product', model: model(), byteIndex: 'product-bytes' }),
      createByteIndex({ id: 'product-bytes', entries: { [H2]: PNG, [OTHER]: WAV } }),
    ],
  })
  hub.start()
  hubs.push(hub)
  const context: ToolContext = {
    ...toolContext(hub),
    port: hub.attach({ id: WISH, kind: 'input' }),
    wish: WISH,
    bytes: { product: storageOf(hub, lists, bytes) },
  }
  return { hub, context }
}

const values = (result: ToolResult): Record<string, unknown> => {
  if (!result.ok) {
    throw new Error(result.text)
  }
  return result.value
}

const refusal = (result: ToolResult): string => {
  if (result.ok) {
    throw new Error('expected an error result')
  }
  return result.text
}

const ofWish = (hub: Hub) => hub.record().filter((input) => input.source === WISH)

const fieldOf = (hub: Hub, part: string) =>
  (hub.read().product as Model).assets[0]?.components.find(({ id }) => id === part)?.fields[BYTES]

const hero = { target: 'product', asset: HERO } as const

describe('listPictureVersions', () => {
  it('gives the versions of the hero, newest first, and sends no input of the wish', async () => {
    const { hub, context } = start()

    const result = values(await listPictureVersions(context, hero))

    expect(result).toEqual({
      component: HERO_COMPONENT,
      field: BYTES,
      versions: [
        { hash: H2, at: AT[0], current: true, mediaType: 'image/png', width: 32, height: 32 },
        { hash: H1, at: AT[1], current: false, mediaType: 'image/svg+xml' },
        { hash: H3, at: AT[2], current: false, missing: true },
      ],
    })
    expect(ofWish(hub)).toEqual([])
  })

  it('gives the versions of the value that component and field name', async () => {
    const { context } = start()

    const result = values(await listPictureVersions(context, { ...hero, component: BACK_COMPONENT, field: BYTES }))

    expect(result.component).toBe(BACK_COMPONENT)
    expect(result.versions).toEqual([{ hash: H1, at: AT[0], current: true, mediaType: 'image/svg+xml' }])
  })

  it.each([SILENT, 'a_00000000-0000-4000-8000-000000000000'])(
    'refuses %s, which has no picture, and names the argument asset',
    async (asset) => {
      const { hub, context } = start()

      const text = refusal(await listPictureVersions(context, { target: 'product', asset }))

      expect(text).toBe('The argument "asset" is not correct: the asset has no picture.')
      expect(hub.record()).toEqual([])
    },
  )

  it.each([
    [{ component: HERO_COMPONENT }, 'field'],
    [{ field: BYTES }, 'component'],
  ])('refuses %o alone, and names the argument %s', async (one, missing) => {
    const { hub, context } = start()

    const text = refusal(await listPictureVersions(context, { ...hero, ...one }))

    expect(text).toBe(`The argument "${missing}" is missing: give both "component" and "field", or neither.`)
    expect(hub.record()).toEqual([])
  })

  it('refuses a target with no byte storage', async () => {
    const { context } = start()

    const text = refusal(await listPictureVersions({ ...context, bytes: {} }, hero))

    expect(text).toBe('The product has no byte storage.')
  })

  it('refuses a target with no model', async () => {
    const { context } = start()

    const text = refusal(await listPictureVersions(context, { target: 'workbench', asset: HERO }))

    expect(text).toBe('The workbench has no model.')
  })
})

describe('restorePictureVersion', () => {
  it('sends one set-field input with the old hash and the source of the wish', async () => {
    const { hub, context } = start()

    const result = values(await restorePictureVersion(context, { ...hero, hash: H1 }))

    expect(result).toEqual({ ok: true, seq: expect.any(Number) as number })
    expect(ofWish(hub).map(({ type, payload }) => ({ type, payload }))).toEqual([
      { type: 'product/set-field', payload: { component: HERO_COMPONENT, field: BYTES, value: H1 } },
    ])
    expect(fieldOf(hub, HERO_COMPONENT)).toBe(H1)
    expect(fieldOf(hub, BACK_COMPONENT)).toBe(H1)
  })

  it.each([
    [
      'a hash that is not in the list',
      OTHER,
      'hash: This hash is not a version of the picture. Call listPictureVersions.',
    ],
    ['a version with missing bytes', H3, 'hash: The bytes of this version are missing.'],
    ['the current hash', H2, 'This version is the picture now.'],
  ])('refuses %s with no input of the wish', async (_name, hash, expected) => {
    const { hub, context } = start()

    const text = refusal(await restorePictureVersion(context, { ...hero, hash }))

    expect(text).toBe(expected)
    expect(ofWish(hub)).toEqual([])
    expect(fieldOf(hub, HERO_COMPONENT)).toBe(H2)
  })

  it('refuses a value with no version, and names the argument hash', async () => {
    const { hub, context } = start()

    const text = refusal(
      await restorePictureVersion(context, { ...hero, component: SOUND_COMPONENT, field: BYTES, hash: H1 }),
    )

    expect(text).toContain('hash:')
    expect(hub.record()).toEqual([])
  })

  it('chooses the value as listPictureVersions does', async () => {
    const { hub, context } = start()

    const text = refusal(await restorePictureVersion(context, { target: 'product', asset: SILENT, hash: H1 }))

    expect(text).toBe('The argument "asset" is not correct: the asset has no picture.')
    expect(hub.record()).toEqual([])
  })

  it('sends no input when the wish session is closed', async () => {
    const { hub, context } = start()

    const text = refusal(await restorePictureVersion({ ...context, isOpen: () => false }, { ...hero, hash: H1 }))

    expect(text).toBe('The wish session is closed.')
    expect(ofWish(hub)).toEqual([])
  })
})

describe('the undo of a wish', () => {
  let fixture: AgentFixture | undefined

  afterEach(async () => {
    await fixture?.stop()
    fixture = undefined
  })

  it('gives back the hash that the picture had before the wish', async () => {
    const image = (await sampleProductModel()).definitions.find(({ label }) => label === 'Image')
    const type = image?.id ?? ''
    const field = image?.fields.find((candidate) => candidate.type === 'bytes')?.id ?? ''
    const restore = { tool: 'restorePictureVersion', arguments: { target: 'product', asset: HERO, hash: H1 } }
    fixture = await startAgentFixture({
      adapter: createScriptedAdapter({ calls: [restore], reply: 'Restored.' }),
      bytes: (hub) => ({
        product: storageOf(hub, { [keyOf(HERO, HERO_COMPONENT, field)]: [H2, H1] }, { [H1]: PNG, [H2]: PNG }),
      }),
    })
    const f = fixture
    await f.person.submit(byteIndexInputs('product-bytes').add({ hash: H2, ...PNG }))
    const added = await f.person.submit(
      storeInputs('product').addAsset({ id: HERO, components: [component(HERO_COMPONENT, type, { [field]: H2 })] }),
    )
    expect(added.ok).toBe(true)
    const picture = () =>
      (f.hub.read().product as Model).assets.find(({ id }) => id === HERO)?.components[0]?.fields[field]

    const wish = await f.wish('use the old picture')
    await f.ended(wish)
    expect(picture()).toBe(H1)
    expect((await f.page.submit(agentInputs.undo({ wish }))).ok).toBe(true)
    await waitFor(f.page, () => (f.entry(wish)?.undone === undefined ? undefined : true))

    expect(picture()).toBe(H2)
  }, 90_000)
})
