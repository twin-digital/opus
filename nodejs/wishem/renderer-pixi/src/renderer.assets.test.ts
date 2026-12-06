import { Container, Sprite, Texture } from 'pixi.js'
import { describe, expect, it, onTestFinished, vi } from 'vitest'
import { createStore, storeInputs } from '@thrashplay/wishem-core'
import type { Asset, Component, Entity, Model } from '@thrashplay/wishem-core'
import { createHub } from '@thrashplay/wishem-hub'
import type { ImageLoader } from './image-loader.js'
import { startRendererWith } from './renderer.js'
import type { PixiView, PixiViewTools, PortReader, TextureState, ViewProps, Viewport } from './types.js'

const PIC = 'ct_bbbbbbbb-0000-4000-8000-000000000001'
const IMAGE = 'ct_bbbbbbbb-0000-4000-8000-000000000002'
const F_HASH = 'fld_bbbbbbbb-0000-4000-8000-000000000011'
const F_LABEL = 'fld_bbbbbbbb-0000-4000-8000-000000000012'
const F_BYTES = 'fld_bbbbbbbb-0000-4000-8000-000000000013'
const F_IMAGE = 'fld_bbbbbbbb-0000-4000-8000-000000000014'
const A1 = 'a_bbbbbbbb-0000-4000-8000-000000000031'
const A2 = 'a_bbbbbbbb-0000-4000-8000-000000000032'
const A3 = 'a_bbbbbbbb-0000-4000-8000-000000000033'

const VIEWPORT: Viewport = { width: 100, height: 50 }

/**
 * Each wait has this limit. A wait takes a few milliseconds.
 */
const WAIT_MS = 3000
/**
 * The limit of the loop of one wait for each of up to 256 loads. The expected time is less than 1 second.
 */
const LOOP_MS = 10_000
/**
 * The most waits of one test is 8 (a loop of loads is one wait), so this is above the sum of their limits.
 */
const TEST_MS = 40_000

const hashOf = (n: number): string => `sha256-${n.toString(16).padStart(64, '0')}`
const [H1, H2, H3, H4] = [hashOf(1), hashOf(2), hashOf(3), hashOf(4)]

const eid = (n: number): string => `e_bbbbbbbb-0000-4000-8000-${String(n).padStart(12, '0')}`
const cid = (n: number): string => `c_bbbbbbbb-0000-4000-8000-${String(n).padStart(12, '0')}`

/**
 * The entity n has one component of PIC; its ID is `cid(n)`.
 */
const pic = (n: number, hash?: string): Entity => ({
  id: eid(n),
  enabled: true,
  components: [
    {
      id: cid(n),
      type: PIC,
      enabled: true,
      fields: hash === undefined ? { [F_LABEL]: 'start' } : { [F_HASH]: hash, [F_LABEL]: 'start' },
    },
  ],
})

const imageAsset = (id: string, hash: string, extra: Partial<Asset> = {}): Asset => ({
  id,
  enabled: true,
  components: [
    { id: `c_cccccccc-0000-4000-8000-${id.slice(-12)}`, type: IMAGE, enabled: true, fields: { [F_BYTES]: hash } },
  ],
  ...extra,
})

const modelOf = (entities: Entity[], assets: Asset[] = []): Model => ({
  assets,
  definitions: [
    {
      id: PIC,
      label: 'Pic',
      fields: [
        { id: F_HASH, label: 'hash', type: 'string' },
        { id: F_LABEL, label: 'label', type: 'string' },
        { id: F_IMAGE, label: 'image', type: 'string' },
      ],
    },
    { id: IMAGE, label: 'Image', fields: [{ id: F_BYTES, label: 'bytes', type: 'string' }] },
  ],
  entities,
})

interface Load {
  url: string
  signal: AbortSignal
  resolve: (bitmap: ImageBitmap) => void
  reject: (reason: unknown) => void
}

interface FakeBitmap {
  width: number
  height: number
  close: ReturnType<typeof vi.fn>
}

type Body = (sprite: Sprite, props: ViewProps, viewport: Viewport, tools: PixiViewTools) => void

/**
 * Draws the state of the texture of `props.hash`, and keeps the picture while it loads.
 */
const drawTexture =
  (seen: { hash: unknown; status: string }[]): Body =>
  (sprite, props, _viewport, tools) => {
    const state = tools.texture(props.hash)
    seen.push({ hash: props.hash, status: state.status })
    if (state.status === 'loading') {
      sprite.visible = sprite.texture !== Texture.EMPTY
      return
    }
    sprite.visible = state.status === 'ready'
    sprite.texture = state.status === 'ready' ? state.texture : Texture.EMPTY
  }

interface SetupOptions {
  entities: Entity[]
  assets?: Asset[]
  /**
   * Replaces the default body of the view. Gets the list of the seen states.
   */
  body?: (seen: { hash: unknown; status: string }[]) => Body
  bytesUrl?: ((hash: string) => string) | 'none'
  /**
   * The byte index that `read()` gives.
   */
  bytes?: Record<string, unknown>
  /**
   * Gives true for the calls of `create` (counted from 0) that throw.
   */
  failCreate?: (call: number) => boolean
}

/**
 * A real hub with the store, a real renderer, the held fake loader, and real PixiJS objects.
 */
const setup = (options: SetupOptions) => {
  const hub = createHub({ subsystems: [createStore({ model: modelOf(options.entities, options.assets) })] })
  const editor = hub.attach({ id: 'editor', kind: 'input' })
  const screen = hub.attach({ id: 'screen', kind: 'output' })
  hub.start()
  const applied: number[] = []
  screen.subscribe((event) => {
    if (event.type === 'applied') {
      applied.push(event.input.seq)
    }
  })
  const port: PortReader = {
    read: () => ({ ...screen.read(), ...(options.bytes ? { bytes: options.bytes } : {}) }),
    subscribe: (listener) => screen.subscribe(listener),
    ...(options.bytesUrl === 'none' ? {} : { bytesUrl: options.bytesUrl ?? ((hash: string) => `u/${hash}`) }),
  }

  const loads: Load[] = []
  const load: ImageLoader = (url, signal) =>
    new Promise<ImageBitmap>((resolve, reject) => {
      loads.push({ url, signal, resolve, reject })
    })

  const seen: { hash: unknown; status: string }[] = []
  const errors: unknown[] = []
  let wake: () => void = () => undefined
  const body = (options.body ?? drawTexture)(seen)
  let creates = 0
  const view: PixiView<ViewProps, Sprite> & { create: ReturnType<typeof vi.fn<() => Sprite>> } = {
    create: vi.fn(() => {
      if (options.failCreate?.(creates++)) {
        throw new Error('create fails')
      }
      const sprite = new Sprite(Texture.EMPTY)
      sprite.visible = false
      return sprite
    }),
    update: vi.fn((sprite: Sprite, props: ViewProps, viewport: Viewport, tools: PixiViewTools) => {
      try {
        body(sprite, props, viewport, tools)
      } finally {
        wake()
      }
    }),
  }
  const update = view.update as unknown as ReturnType<typeof vi.fn>

  const stage = new Container()
  const renderer = startRendererWith(
    {
      port,
      views: new Map([
        [
          PIC,
          {
            sidecar: 'Pic.view.json',
            componentType: PIC,
            props: { hash: F_HASH, label: F_LABEL, image: F_IMAGE },
            view,
          },
        ],
      ]),
      stage,
      viewport: VIEWPORT,
      onError: (error) => errors.push(error),
    },
    { load },
  )
  onTestFinished(() => {
    renderer.stop()
    screen.close()
    editor.close()
  })

  /**
   * Ends when the view ended its next update.
   */
  const nextUpdate = (): Promise<void> =>
    new Promise<void>((resolve) => {
      wake = resolve
    })

  const within = async <T>(promise: Promise<T>, what: string, ms = WAIT_MS): Promise<T> => {
    let timer: ReturnType<typeof setTimeout> | undefined
    const limit = new Promise<never>((_resolve, reject) => {
      timer = setTimeout(() => {
        reject(new Error(`${what} did not happen in ${String(ms)} ms`))
      }, ms)
    })
    try {
      return await Promise.race([promise, limit])
    } finally {
      clearTimeout(timer)
    }
  }

  const loadOf = (hash: string, nth = 0): Load => {
    const found = loads.filter((entry) => entry.url === `u/${hash}`)[nth] as Load | undefined
    if (!found) {
      throw new Error(`no load ${String(nth)} for ${hash}`)
    }
    return found
  }
  const bitmapOf = (width: number, height: number): FakeBitmap => ({ width, height, close: vi.fn() })

  /**
   * Ends the load with a bitmap, and waits for the forced update.
   */
  const finish = async (hash: string, nth = 0, side = 2): Promise<FakeBitmap> => {
    const bitmap = bitmapOf(side, side)
    const updated = nextUpdate()
    loadOf(hash, nth).resolve(bitmap as unknown as ImageBitmap)
    await within(updated, `the update after the load of ${hash}`)
    return bitmap
  }
  /**
   * Ends the first load of each hash `hashOf(1)` to `hashOf(last)` in order, with one wait for all of them.
   */
  const finishAll = (last: number, side = 2): Promise<void> =>
    within(
      (async () => {
        for (let n = 1; n <= last; n += 1) {
          const updated = nextUpdate()
          loadOf(hashOf(n)).resolve(bitmapOf(side, side) as unknown as ImageBitmap)
          await updated
        }
      })(),
      `the updates after the loads of ${String(last)} hashes`,
      LOOP_MS,
    )
  const fail = async (hash: string, reason: Error, nth = 0): Promise<void> => {
    const updated = nextUpdate()
    loadOf(hash, nth).reject(reason)
    await within(updated, `the update after the failure of ${hash}`)
  }

  const set = (n: number, value: string, field = F_HASH) =>
    editor.submit(storeInputs().setField({ component: cid(n), field, value }))

  const sprites = (): Sprite[] => [...stage.children[0].children] as Sprite[]
  /**
   * Counts the unload events of the source of a texture.
   */
  const unloads = (texture: Texture): (() => number) => {
    let count = 0
    texture.source.on('unload', () => {
      count += 1
    })
    return () => count
  }

  return {
    hub,
    editor,
    screen,
    stage,
    renderer,
    loads,
    seen,
    errors,
    applied,
    view,
    update,
    nextUpdate,
    within,
    loadOf,
    bitmapOf,
    finish,
    finishAll,
    fail,
    set,
    sprites,
    unloads,
  }
}

describe('a PixiJS view gets tools for assets', { timeout: TEST_MS }, () => {
  it('gives loading, then ready with the texture after the load, with no event of the port', async () => {
    const t = setup({ entities: [pic(1, H1)] })

    expect(t.seen.map((item) => item.status)).toEqual(['loading'])
    expect(t.loads.map((load) => load.url)).toEqual([`u/${H1}`])
    expect(t.sprites()[0].visible).toBe(false)
    const appliedBefore = t.applied.length

    await t.finish(H1)

    expect(t.seen.map((item) => item.status)).toEqual(['loading', 'ready'])
    expect(t.sprites()[0].texture).not.toBe(Texture.EMPTY)
    expect(t.sprites()[0].visible).toBe(true)
    expect(t.applied).toHaveLength(appliedBefore)
    expect(t.errors).toEqual([])
  })

  it('gives failed, sends no request, and gives no error for a value that is not a hash', () => {
    const values = [undefined, 5, true, '', '../state.json', `sha256-${'A'.repeat(64)}`, `sha256-${'a'.repeat(63)}`]
    const states: TextureState[] = []
    const t = setup({
      entities: [pic(1)],
      body: () => (_sprite, _props, _viewport, tools) => {
        values.forEach((value) => states.push(tools.texture(value)))
      },
    })

    expect(states).toHaveLength(values.length)
    expect(states.every((state) => state.status === 'failed')).toBe(true)
    expect(t.loads).toEqual([])
    expect(t.errors).toEqual([])
  })

  it('throws for a call after the update, and starts no load', () => {
    let kept: PixiViewTools | undefined
    const t = setup({
      entities: [pic(1)],
      body: () => (_sprite, _props, _viewport, tools) => {
        kept = tools
      },
    })

    expect(() => kept?.texture(H1)).toThrow()
    expect(t.loads).toEqual([])
  })

  it('calls bytesUrl with the port as this', () => {
    const t = setup({
      entities: [pic(1, H1)],
      bytesUrl: function (this: unknown, hash: string) {
        if (typeof (this as Partial<PortReader> | undefined)?.read !== 'function') {
          throw new Error('bytesUrl lost the port')
        }
        return `u/${hash}`
      },
    })

    expect(t.errors).toEqual([])
    expect(t.loads.map((load) => load.url)).toEqual([`u/${H1}`])
  })

  it('gives failed and sends no request for a hash that the byte index of the port shows as too large', () => {
    const t = setup({ entities: [pic(1, H1)], bytes: { [H1]: { size: 33_554_433 } } })

    expect(t.seen.map((item) => item.status)).toEqual(['failed'])
    expect(t.loads).toEqual([])
  })

  it('gives failed and one error, and sends no request, for a port with no bytesUrl', () => {
    const t = setup({ entities: [pic(1, H1)], bytesUrl: 'none' })

    expect(t.seen.map((item) => item.status)).toEqual(['failed'])
    expect(t.errors).toHaveLength(1)
    expect(String(t.errors[0])).toContain(H1)
    expect(t.loads).toEqual([])
  })

  it('gives failed and one error, and sends no request, for a bytesUrl that throws', async () => {
    const t = setup({
      entities: [pic(1, H1)],
      bytesUrl: () => {
        throw new Error('no address')
      },
    })

    await t.set(1, 'next', F_LABEL)
    await t.set(1, 'next2', F_LABEL)

    expect(t.seen.map((item) => item.status)).toEqual(['failed', 'failed', 'failed'])
    expect(t.errors).toHaveLength(1)
    expect(String(t.errors[0])).toContain('no address')
    expect(t.loads).toEqual([])
  })

  it('gives the component of an enabled asset from assetComponent, and no value for any other call', () => {
    const results: unknown[] = []
    const assets = [
      imageAsset(A1, H1),
      imageAsset(A2, H2, { enabled: false }),
      { id: A3, enabled: true, components: [] } satisfies Asset,
    ]
    setup({
      entities: [pic(1)],
      assets,
      body: () => (_sprite, _props, _viewport, tools) => {
        results.push(
          tools.assetComponent(A1, IMAGE),
          tools.assetComponent(A2, IMAGE),
          tools.assetComponent(A3, IMAGE),
          tools.assetComponent(A1, PIC),
          tools.assetComponent('a_bbbbbbbb-0000-4000-8000-0000000000ff', IMAGE),
          tools.assetComponent(undefined, IMAGE),
          tools.assetComponent(5, IMAGE),
        )
      },
    })

    const first = results[0] as Component
    expect(first.type).toBe(IMAGE)
    expect(first.fields[F_BYTES]).toBe(H1)
    expect(results.slice(1)).toEqual([undefined, undefined, undefined, undefined, undefined, undefined])
  })
})

describe('the renderer keeps one texture for each hash in use', { timeout: TEST_MS }, () => {
  it('sends one request for two components with one hash, and gives both the same texture', async () => {
    const t = setup({ entities: [pic(1, H1), pic(2, H1)] })

    expect(t.loads).toHaveLength(1)
    await t.finish(H1)

    const [first, second] = t.sprites()
    expect(first.texture).not.toBe(Texture.EMPTY)
    expect(second.texture).toBe(first.texture)
    expect(t.loads).toHaveLength(1)
  })

  it('keeps the texture of H1 until H2 is ready, and then releases H1 one time', async () => {
    const t = setup({ entities: [pic(1, H1)] })
    await t.finish(H1)
    const [sprite] = t.sprites()
    const texture1 = sprite.texture
    const unloads1 = t.unloads(texture1)

    await t.set(1, H2)

    expect(sprite.texture).toBe(texture1)
    expect(sprite.visible).toBe(true)
    expect(unloads1()).toBe(0)
    expect(t.loads.map((load) => load.url)).toEqual([`u/${H1}`, `u/${H2}`])

    await t.finish(H2)

    expect(sprite.texture).not.toBe(texture1)
    expect(sprite.texture).not.toBe(Texture.EMPTY)
    expect(unloads1()).toBe(1)
    expect(texture1.destroyed).toBe(false)
  })

  it('keeps a ready hash that is no longer asked while another hash of the same update loads', async () => {
    const t = setup({
      entities: [pic(1, H3), pic(2, H1)],
      body: () => (sprite, props, _viewport, tools) => {
        const first = tools.texture(props.hash)
        if (props.image !== undefined) {
          tools.texture(props.image)
        }
        if (first.status === 'ready') {
          sprite.texture = first.texture
        }
      },
    })
    await t.finish(H3)
    await t.finish(H1)
    const texture3 = t.sprites()[0].texture
    const unloads3 = t.unloads(texture3)
    await t.set(1, H1, F_IMAGE)

    await t.set(1, H2)

    expect(t.loadOf(H2).url).toBe(`u/${H2}`)
    expect(unloads3()).toBe(0)
  })

  it('aborts the load of H2 and sends no new request when the hash changes back to H1', async () => {
    const t = setup({ entities: [pic(1, H1)] })
    await t.finish(H1)
    const [sprite] = t.sprites()
    const texture1 = sprite.texture
    const unloads1 = t.unloads(texture1)

    await t.set(1, H2)
    const loadOfH2 = t.loadOf(H2)
    expect(loadOfH2.signal.aborted).toBe(false)
    await t.set(1, H1)

    expect(loadOfH2.signal.aborted).toBe(true)
    expect(sprite.texture).toBe(texture1)
    expect(unloads1()).toBe(0)
    expect(t.loads).toHaveLength(2)
    expect(t.errors).toEqual([])
  })
})

describe('the end of a load sets the display objects again', { timeout: TEST_MS }, () => {
  it('runs one forced update for each drawn component at the end of each load, and makes no object', async () => {
    const t = setup({ entities: [pic(1, H1), pic(2, H2)] })
    const before = t.sprites()
    expect(t.view.create).toHaveBeenCalledTimes(2)
    expect(t.update).toHaveBeenCalledTimes(2)

    await t.finish(H1)
    expect(t.update).toHaveBeenCalledTimes(4)

    await t.finish(H2)
    expect(t.update).toHaveBeenCalledTimes(6)
    expect(t.view.create).toHaveBeenCalledTimes(2)
    expect(t.sprites()).toEqual(before)
    expect(t.sprites().every((sprite, index) => sprite === before[index])).toBe(true)
  })

  it('makes no object at the end of a load for a view whose create threw', async () => {
    const t = setup({ entities: [pic(1, H1), pic(2, H2)], failCreate: (call) => call === 1 })
    expect(t.sprites()).toHaveLength(1)
    expect(t.errors).toHaveLength(1)

    await t.finish(H1)

    expect(t.view.create).toHaveBeenCalledTimes(2)
    expect(t.sprites()).toHaveLength(1)
    expect(t.errors).toHaveLength(1)
  })

  it('keeps the order of the objects at the end of a load', async () => {
    const t = setup({ entities: [pic(1, H1), pic(2, H2), pic(3, H3)] })
    const before = t.sprites()

    await t.finish(H3)
    await t.finish(H1)

    expect(t.sprites().map((sprite, index) => sprite === before[index])).toEqual([true, true, true])
  })

  it('changes nothing, and gives no error, for a load that ends after the stop', async () => {
    const t = setup({ entities: [pic(1, H1)] })
    const bitmap = t.bitmapOf(2, 2)
    const closed = new Promise<void>((resolve) => {
      bitmap.close.mockImplementation(resolve)
    })
    const updates = t.update.mock.calls.length

    t.renderer.stop()
    t.loadOf(H1).resolve(bitmap as unknown as ImageBitmap)
    await t.within(closed, 'the close of the late bitmap')

    expect(t.update).toHaveBeenCalledTimes(updates)
    expect(t.errors).toEqual([])
    expect(t.stage.children).toHaveLength(0)
  })

  it('changes nothing, and gives no error, for a load that ends after its component is gone', async () => {
    const t = setup({ entities: [pic(1, H1), pic(2, H2)] })
    const bitmap = t.bitmapOf(2, 2)
    const closed = new Promise<void>((resolve) => {
      bitmap.close.mockImplementation(resolve)
    })
    const first = t.loadOf(H1)

    await t.editor.submit(storeInputs().removeEntity(eid(1)))
    expect(first.signal.aborted).toBe(true)
    const updates = t.update.mock.calls.length
    first.resolve(bitmap as unknown as ImageBitmap)
    await t.within(closed, 'the close of the late bitmap')

    expect(t.update).toHaveBeenCalledTimes(updates)
    expect(t.sprites()).toHaveLength(1)
    expect(t.errors).toEqual([])
  })
})

describe('the renderer releases a hash that is not in use', { timeout: TEST_MS }, () => {
  it('keeps H1 usable until H3 is ready, and aborts H2', async () => {
    const t = setup({ entities: [pic(1, H1)] })
    await t.finish(H1)
    const [sprite] = t.sprites()
    const texture1 = sprite.texture
    const unloads1 = t.unloads(texture1)

    await t.set(1, H2)
    const loadOfH2 = t.loadOf(H2)
    await t.set(1, H3)

    expect(loadOfH2.signal.aborted).toBe(true)
    expect(sprite.texture).toBe(texture1)
    expect(sprite.visible).toBe(true)
    expect(unloads1()).toBe(0)

    await t.finish(H3)

    expect(sprite.texture).not.toBe(texture1)
    expect(unloads1()).toBe(1)
  })

  it('releases the texture of the last use one time, and sends a new request for a later use', async () => {
    const t = setup({ entities: [pic(1, H1)] })
    await t.finish(H1)
    const unloads1 = t.unloads(t.sprites()[0].texture)

    await t.set(1, 'sha256-nothex')
    expect(unloads1()).toBe(1)
    await t.set(1, H1)

    expect(t.loads.map((load) => load.url)).toEqual([`u/${H1}`, `u/${H1}`])
    expect(unloads1()).toBe(1)
  })

  it('draws the hash of the rewind, and releases the texture of H2', async () => {
    const t = setup({ entities: [pic(1, H1)] })
    await t.finish(H1)
    await t.set(1, H2)
    await t.finish(H2)
    const [sprite] = t.sprites()
    const texture2 = sprite.texture
    const unloads2 = t.unloads(texture2)

    await t.editor.submit({ type: 'hub/rewind', payload: { seq: 0 } })
    expect(sprite.texture).toBe(texture2)
    expect(t.loads.map((load) => load.url)).toEqual([`u/${H1}`, `u/${H2}`, `u/${H1}`])
    await t.finish(H1, 1)

    expect(sprite.texture).not.toBe(texture2)
    expect(sprite.texture).not.toBe(Texture.EMPTY)
    expect(unloads2()).toBe(1)
  })

  it('keeps the uses of the last good update when the view throws after it asked', async () => {
    const control = { throws: false }
    const t = setup({
      entities: [pic(1, H1)],
      body: (seen) => {
        const draw = drawTexture(seen)
        return (sprite, props, viewport, tools) => {
          draw(sprite, props, viewport, tools)
          if (control.throws) {
            throw new Error('the view fails')
          }
        }
      },
    })
    await t.finish(H1)
    const [sprite] = t.sprites()
    const unloads1 = t.unloads(sprite.texture)

    control.throws = true
    await t.set(1, H2)
    expect(sprite.visible).toBe(false)
    expect(unloads1()).toBe(0)
    expect(t.loadOf(H2).signal.aborted).toBe(false)

    control.throws = false
    await t.set(1, H1)

    expect(t.loadOf(H2).signal.aborted).toBe(true)
    expect(sprite.visible).toBe(true)
    expect(unloads1()).toBe(0)
  })

  it('counts only the asks of the last good update and of the last update for 10 throwing updates', async () => {
    const control = { throws: false }
    const t = setup({
      entities: [pic(1, H1)],
      body: (seen) => {
        const draw = drawTexture(seen)
        return (sprite, props, viewport, tools) => {
          draw(sprite, props, viewport, tools)
          if (control.throws) {
            throw new Error('the view fails')
          }
        }
      },
    })
    await t.finish(H1)
    const unloads1 = t.unloads(t.sprites()[0].texture)

    control.throws = true
    for (let n = 2; n <= 11; n += 1) {
      await t.set(1, hashOf(n))
    }

    for (let n = 2; n <= 10; n += 1) {
      expect(t.loadOf(hashOf(n)).signal.aborted).toBe(true)
    }
    expect(t.loadOf(hashOf(11)).signal.aborted).toBe(false)
    expect(unloads1()).toBe(0)

    control.throws = false
    await t.set(1, H1)

    expect(t.loadOf(hashOf(11)).signal.aborted).toBe(true)
    expect(unloads1()).toBe(0)
  })

  it.each([
    { name: 'the texture and its source', destroySource: true, unloaded: 0 },
    { name: 'the texture only', destroySource: false, unloaded: 1 },
  ])(
    'throws no error and draws the other views when a view destroyed $name and its component is removed',
    async ({ destroySource, unloaded }) => {
      const t = setup({ entities: [pic(1, H1), pic(2, H2)] })
      await t.finish(H1)
      await t.finish(H2)
      const [first, second] = t.sprites()
      const texture1 = first.texture
      const source1 = texture1.source
      const unloads1 = t.unloads(texture1)
      const texture2 = second.texture
      texture1.destroy(destroySource)
      const unloadedByDestroy = unloads1()

      await t.editor.submit(storeInputs().removeEntity(eid(1)))

      expect(t.errors).toEqual([])
      expect(t.sprites()).toEqual([second])
      expect(second.texture).toBe(texture2)
      expect(second.visible).toBe(true)
      expect(unloads1() - unloadedByDestroy).toBe(unloaded)
      expect(source1.destroyed).toBe(destroySource)
      expect(() => {
        t.renderer.stop()
      }).not.toThrow()
    },
  )

  it('gives failed with one error, and sends no request, for a view that asks for the texture that it destroyed', async () => {
    const t = setup({ entities: [pic(1, H1)] })
    await t.finish(H1)
    const [sprite] = t.sprites()
    sprite.texture.destroy(true)

    await t.set(1, 'a', F_LABEL)
    await t.set(1, 'b', F_LABEL)

    expect(t.seen.map((item) => item.status).slice(-2)).toEqual(['failed', 'failed'])
    expect(t.errors).toHaveLength(1)
    expect(t.loads).toHaveLength(1)
    expect(sprite.visible).toBe(false)
  })

  it('replaces an image at exactly the limit of pixels with no error, and releases the old texture', async () => {
    const side = 4096
    const entities = Array.from({ length: 8 }, (_unused, index) => pic(index + 1, hashOf(index + 1)))
    const t = setup({ entities })
    await t.finishAll(8, side)
    const [sprite] = t.sprites()
    const texture1 = sprite.texture
    const unloads1 = t.unloads(texture1)

    await t.set(1, hashOf(9))
    expect(sprite.texture).toBe(texture1)
    expect(sprite.visible).toBe(true)
    await t.finish(hashOf(9), 0, side)

    expect(sprite.texture).not.toBe(texture1)
    expect(sprite.visible).toBe(true)
    expect(unloads1()).toBe(1)
    expect(t.errors).toEqual([])
  })

  it('gives failed with one error at the limit of hashes, then loads the new hash and gives ready', async () => {
    const entities = Array.from({ length: 256 }, (_unused, index) => pic(index + 1, hashOf(index + 1)))
    const t = setup({ entities })
    await t.finishAll(256)
    const [sprite] = t.sprites()
    const unloads1 = t.unloads(sprite.texture)
    const hash257 = hashOf(257)

    await t.set(1, hash257)
    expect(t.errors).toHaveLength(1)
    expect(String(t.errors[0])).toContain(hash257)
    expect(t.seen.filter((item) => item.hash === hash257).map((item) => item.status)).toEqual(['failed'])
    expect(unloads1()).toBe(1)
    expect(t.loadOf(hash257).signal.aborted).toBe(false)

    await t.finish(hash257)

    expect(t.seen.filter((item) => item.hash === hash257).map((item) => item.status)).toEqual(['failed', 'ready'])
    expect(sprite.visible).toBe(true)
    expect(t.errors).toHaveLength(1)
  })

  it('sends one request and gives one error for a failed load, also after 10 more events', async () => {
    const t = setup({ entities: [pic(1, H1), pic(2, H2)] })

    await t.fail(H1, new Error('the status is 404'))
    for (let n = 0; n < 10; n += 1) {
      await t.set(2, `label ${String(n)}`, F_LABEL)
    }
    await t.finish(H2)

    const [first, second] = t.sprites()
    expect(t.loads.map((load) => load.url)).toEqual([`u/${H1}`, `u/${H2}`])
    expect(t.errors).toHaveLength(1)
    expect(String(t.errors[0])).toContain(H1)
    expect(String(t.errors[0])).toContain('404')
    expect(first.visible).toBe(false)
    expect(second.visible).toBe(true)
    expect(second.texture).not.toBe(Texture.EMPTY)
  })
})

describe('the renderer stops', { timeout: TEST_MS }, () => {
  it('aborts each load, unloads each texture one time, and destroys the objects but no texture', async () => {
    const t = setup({ entities: [pic(1, H1), pic(2, H2)] })
    await t.finish(H1)
    const [first] = t.sprites()
    const texture1 = first.texture
    const destroyedAtUnload: boolean[] = []
    texture1.source.on('unload', () => {
      destroyedAtUnload.push(first.destroyed)
    })
    const unloads1 = t.unloads(texture1)
    const loadOfH2 = t.loadOf(H2)

    t.renderer.stop()

    expect(loadOfH2.signal.aborted).toBe(true)
    expect(unloads1()).toBe(1)
    expect(destroyedAtUnload).toEqual([false])
    expect(first.destroyed).toBe(true)
    expect(texture1.destroyed).toBe(false)
    expect(t.errors).toEqual([])

    t.renderer.stop()
    expect(unloads1()).toBe(1)
  })

  it('throws no error for a texture that a view destroyed', async () => {
    const t = setup({ entities: [pic(1, H1), pic(2, H2)] })
    await t.finish(H1)
    await t.finish(H2)
    const [first, second] = t.sprites()
    const unloads2 = t.unloads(second.texture)
    first.texture.destroy(true)

    expect(() => {
      t.renderer.stop()
    }).not.toThrow()

    expect(unloads2()).toBe(1)
    expect(t.errors).toEqual([])
  })

  it('gives each of two renderers on one container its own cache and its own requests', async () => {
    const hub = createHub({ subsystems: [createStore({ model: modelOf([pic(1, H1)]) })] })
    const screen = hub.attach({ id: 'screen', kind: 'output' })
    hub.start()
    const loads: Load[] = []
    const load: ImageLoader = (url, signal) =>
      new Promise<ImageBitmap>((resolve, reject) => {
        loads.push({ url, signal, resolve, reject })
      })
    const port: PortReader = {
      read: () => screen.read(),
      subscribe: (listener) => screen.subscribe(listener),
      bytesUrl: (hash) => `u/${hash}`,
    }
    const wakes: (() => void)[] = []
    const view: PixiView<ViewProps, Sprite> = {
      create: () => new Sprite(Texture.EMPTY),
      update: (sprite, props, _viewport, tools) => {
        const state = tools.texture(props.hash)
        sprite.texture = state.status === 'ready' ? state.texture : Texture.EMPTY
        wakes.shift()?.()
      },
    }
    const options = {
      port,
      views: new Map([[PIC, { sidecar: 'Pic.view.json', componentType: PIC, props: { hash: F_HASH }, view }]]),
      stage: new Container(),
      viewport: VIEWPORT,
    }
    const one = startRendererWith(options, { load })
    const two = startRendererWith(options, { load })
    onTestFinished(() => {
      one.stop()
      two.stop()
      screen.close()
    })
    expect(loads.map((entry) => entry.url)).toEqual([`u/${H1}`, `u/${H1}`])

    const roots = options.stage.children as Container[]
    for (const entry of loads) {
      const updated = new Promise<void>((resolve) => wakes.push(resolve))
      const bitmap = { width: 2, height: 2, close: vi.fn() }
      entry.resolve(bitmap)
      await Promise.race([
        updated,
        new Promise((_resolve, reject) => {
          setTimeout(() => {
            reject(new Error('no update'))
          }, WAIT_MS).unref()
        }),
      ])
    }
    const spriteOne = roots[0].children[0] as Sprite
    const spriteTwo = roots[1].children[0] as Sprite
    expect(spriteOne.texture).not.toBe(Texture.EMPTY)
    expect(spriteTwo.texture).not.toBe(spriteOne.texture)
    let unloadsTwo = 0
    spriteTwo.texture.source.on('unload', () => {
      unloadsTwo += 1
    })

    one.stop()

    expect(unloadsTwo).toBe(0)
    expect(roots).toHaveLength(1)
    expect(spriteTwo.destroyed).toBe(false)
    expect(spriteTwo.texture).not.toBe(Texture.EMPTY)
  })
})

describe('the display objects follow the part store', { timeout: TEST_MS }, () => {
  it('draws the part store of the event that a rewind goes back to, with the same object', async () => {
    const labels: string[] = []
    const t = setup({
      entities: [pic(1)],
      body: () => (sprite, props) => {
        labels.push(props.label as string)
        sprite.label = props.label as string
      },
    })
    const [sprite] = t.sprites()
    await t.set(1, 'a', F_LABEL)
    await t.set(1, 'b', F_LABEL)
    expect(sprite.label).toBe('b')

    await t.editor.submit({ type: 'hub/rewind', payload: { seq: 1 } })

    expect(sprite.label).toBe('a')
    expect(t.sprites()).toEqual([sprite])
    expect(t.view.create).toHaveBeenCalledTimes(1)
  })

  it('sets each object again at the end of a load with the same part, and makes or removes none', async () => {
    const t = setup({ entities: [pic(1, H1), pic(2)] })
    const before = t.sprites()
    const appliedBefore = t.applied.length

    await t.finish(H1)

    expect(t.sprites()).toEqual(before)
    expect(t.view.create).toHaveBeenCalledTimes(2)
    expect(t.applied).toHaveLength(appliedBefore)
  })
})
