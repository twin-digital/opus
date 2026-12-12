// The waits: none. Each upload and each `add-asset` is held at a promise of the test. Each test ends in less than 200 ms.
import { byteIndexInputs, createByteIndex, createStore, type Model } from '@thrashplay/wishem-core'
import { createHub, hubInputs, LinkClosedError, type Hub, type Port } from '@thrashplay/wishem-hub'
import type { InputPort } from '@thrashplay/wishem-renderer-react'
import {
  COLOR_FIELD,
  COLOR_TYPE,
  IMAGE_BYTES_FIELD,
  IMAGE_TYPE,
  SAMPLE_ENTITY,
} from '@thrashplay/wishem-sample-product'
import { act } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { comp } from '../test/components.js'
import { pressElement } from '../test/press.js'
import { useRender } from '../test/render.js'
import { STAGE_OFF } from '../test/stage.js'
import { ProductTool } from './ProductTool.js'

const H1 = `sha256-${'1'.repeat(64)}`
const NO_TYPE =
  'The product has no component type for images or sounds. Make the wish "Add an image type for PNG, JPEG, and WebP files" or the wish "Add a sound type for OGG, MP3, and WAV files", and then import the file again.'
const NO_SOUND =
  'The product has no component type for sounds. Make the wish "Add a sound type for OGG, MP3, and WAV files", and then import the file again.'
const ONLY_IMAGES = 'The product imports only image/png, image/jpeg, and image/webp files.'
const ALL_TYPES = 'image/png, image/jpeg, image/webp, audio/ogg, audio/mpeg, and audio/wav'
const SOUND_TYPE = 'ct_00000000-0000-4000-8000-0000000000c1'
const SOUND_FIELD = 'fld_00000000-0000-4000-8000-0000000000c2'
const NOT_RUNNING = 'The workbench does not run. Start it, and try again.'

const definitions: Model['definitions'] = [
  { id: COLOR_TYPE, label: 'Color', fields: [{ id: COLOR_FIELD, label: 'color', type: 'string' }] },
  {
    id: IMAGE_TYPE,
    label: 'Image',
    fields: [{ id: IMAGE_BYTES_FIELD, label: 'bytes', type: 'bytes', accept: ['image/*'] }],
  },
]
const productModel = (withType: boolean | Model['definitions'] = true): Model => ({
  assets: [],
  definitions:
    Array.isArray(withType) ? withType
    : withType ? definitions
    : definitions.slice(0, 1),
  entities: [
    { id: SAMPLE_ENTITY, enabled: true, components: [comp(SAMPLE_ENTITY, COLOR_TYPE, { [COLOR_FIELD]: '#1d4ed8' })] },
  ],
})

const soundDefinition: Model['definitions'][number] = {
  id: SOUND_TYPE,
  label: 'Sound',
  fields: [{ id: SOUND_FIELD, label: 'bytes', type: 'bytes', accept: ['audio/*'] }],
}

const withAccept = (accept: string[]): Model['definitions'] => [
  definitions[0],
  {
    id: IMAGE_TYPE,
    label: 'Image',
    fields: [{ id: IMAGE_BYTES_FIELD, label: 'bytes', type: 'bytes', accept }],
  },
]
interface Deferred<T> {
  promise: Promise<T>
  resolve: (value: T) => void
}
const deferred = <T,>(): Deferred<T> => {
  let resolve!: (value: T) => void
  const promise = new Promise<T>((done) => {
    resolve = done
  })
  return { promise, resolve }
}
const PNG_HEAD = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 1, 2, 3]
const JPEG_HEAD = [0xff, 0xd8, 0xff, 0xe0, 1, 2, 3]
const WEBP_HEAD = [0x52, 0x49, 0x46, 0x46, 1, 2, 3, 4, 0x57, 0x45, 0x42, 0x50]
const GIF_HEAD = [0x47, 0x49, 0x46, 0x38, 0x39, 0x61, 1, 2]
const file = (bytes: number[], name: string, type: string) => new File([new Uint8Array(bytes)], name, { type })
const OGG_HEAD = [0x4f, 0x67, 0x67, 0x53, 0, 2, 0, 0, 0, 0, 0, 0]
const ogg = (name = 'theme.ogg') => file(OGG_HEAD, name, 'audio/ogg')
const png = (name = 'ring.png') => file(PNG_HEAD, name, 'image/png')
const jpeg = (name = 'gold.jpg') => file(JPEG_HEAD, name, 'image/jpeg')

describe('ProductTool, the import', () => {
  const view = useRender()
  let fetches: { url: string; contentType: string | null; signal: AbortSignal; held: Deferred<Response> }[]

  beforeEach(() => {
    fetches = []
    vi.stubGlobal('fetch', (url: string, init: RequestInit) => {
      const held = deferred<Response>()
      fetches.push({
        url,
        contentType: new Headers(init.headers).get('Content-Type'),
        signal: init.signal as AbortSignal,
        held,
      })
      return held.promise
    })
  })
  afterEach(() => {
    vi.unstubAllGlobals()
  })

  const reply = (n = 0, hash = H1) => {
    fetches[n]?.held.resolve(new Response(JSON.stringify({ hash, entry: {} }), { status: 200 }))
  }

  const setup = (product: Model = productModel(), indexed = false) => {
    const hub: Hub = createHub({
      subsystems: [
        createStore({ model: { definitions: [], entities: [], assets: [] } }),
        ...(indexed ? [createByteIndex({ id: 'product-bytes' })] : []),
        createStore({ id: 'product', model: product, ...(indexed ? { byteIndex: 'product-bytes' } : {}) }),
      ],
    })
    hub.start()
    const output: Port = hub.attach({ id: 'screen', kind: 'output' })
    const input: Port = hub.attach({ id: 'screen-input', kind: 'input' })
    return { hub, output, input }
  }
  /**
   * An input port whose `submit` tells the test, and waits for the result of the real port.
   */
  const watched = (input: InputPort) => {
    const submitted = deferred<undefined>()
    const port: InputPort = {
      submit: async (message) => {
        const result = await input.submit(message)
        submitted.resolve(undefined)
        return result
      },
    }
    return { port, submitted: submitted.promise }
  }
  const draw = (output: Port, input: InputPort | undefined) => {
    view.draw(
      <ProductTool
        port={{ read: output.read, subscribe: output.subscribe, bytesUrl: (hash) => `/bytes/${hash}` }}
        input={input}
        stage={STAGE_OFF}
      />,
    )
  }
  const drop = (files: File[]) => {
    const events = ['dragenter', 'dragover', 'drop'].map((type) => {
      const event = new Event(type, { bubbles: true, cancelable: true })
      Object.defineProperty(event, 'dataTransfer', { value: { types: ['Files'], files, dropEffect: 'none' } })
      return event
    })
    act(() => {
      events.forEach((event) => window.dispatchEvent(event))
    })
    return events
  }
  const flush = async () => {
    await act(async () => {
      for (let n = 0; n < 5; n++) {
        await new Promise<void>((resolve) => setImmediate(resolve))
      }
    })
  }
  const lines = () => Array.from(view.container.querySelectorAll('[role="status"] li')).map((item) => item.textContent)
  const importButton = () =>
    Array.from(view.container.querySelectorAll('button')).find(
      (b) => b.textContent === 'Import files',
    ) as HTMLButtonElement
  const assetItems = () => view.container.querySelectorAll('[data-assets] [data-asset-uses]').length
  const assetsOf = (output: Port) => (output.read().product as Model).assets

  it('sends one product/add-asset with a new asset that has the hash, and shows Imported', async () => {
    const { hub, output, input } = setup()
    const { port, submitted } = watched(input)
    draw(output, port)
    drop([png()])
    await flush()
    expect(fetches).toHaveLength(1)
    expect(fetches[0]?.url).toBe('/import?name=ring.png')
    reply()
    await act(async () => {
      await submitted
    })
    await flush()
    expect(hub.record()).toHaveLength(1)
    const added = hub.record()[0]
    expect(added).toMatchObject({ type: 'product/add-asset', source: 'screen-input' })
    const asset = (added.payload as { asset: Model['assets'][number] }).asset
    expect(asset.id).toMatch(/^a_[0-9a-f-]{36}$/)
    expect(asset.components).toHaveLength(1)
    expect(asset.components[0]).toMatchObject({
      type: IMAGE_TYPE,
      fields: { [IMAGE_BYTES_FIELD]: H1 },
    })
    expect(asset.components[0]?.id).toMatch(/^c_[0-9a-f-]{36}$/)
    expect(lines()).toEqual(['ring.pngImported'])
    expect(view.container.querySelectorAll('[data-assets] li').length).toBeGreaterThanOrEqual(2)
  })

  it('removes the asset when the hub rewinds to before the drop', async () => {
    const { hub, output, input } = setup()
    const { port, submitted } = watched(input)
    draw(output, port)
    const before = hub.seq
    drop([png()])
    await flush()
    reply()
    await act(async () => {
      await submitted
    })
    expect(assetsOf(output)).toHaveLength(1)
    const shown = assetItems()
    expect(shown).toBeGreaterThanOrEqual(1)
    await act(async () => {
      await input.submit(hubInputs.rewind(before))
    })
    expect(assetsOf(output)).toHaveLength(0)
    expect(assetItems()).toBe(shown - 1)
  })

  it('imports to the product with the model Workbench, and shows the note', async () => {
    const { hub, output, input } = setup()
    const { port, submitted } = watched(input)
    draw(output, port)
    const label = Array.from(view.container.querySelectorAll('label')).find((l) => l.textContent === 'Model')
    pressElement(label?.control as HTMLButtonElement)
    pressElement(
      Array.from(document.querySelectorAll('[role="option"]')).find(
        (o) => o.textContent === 'Workbench (tools)',
      ) as Element,
    )
    expect(view.container.textContent).toContain('An import adds an asset to the product.')
    drop([png()])
    await flush()
    reply()
    await act(async () => {
      await submitted
    })
    expect(hub.record().map((r) => r.type)).toEqual(['product/add-asset'])
    expect(assetsOf(output)).toHaveLength(1)
  })

  it('posts a JPEG file named x.png with image/jpeg, to the type that accepts it', async () => {
    const photo = 'ct_00000000-0000-4000-8000-0000000000a1'
    const photoField = 'fld_00000000-0000-4000-8000-0000000000a2'
    const types: Model['definitions'] = [
      definitions[0],
      {
        id: 'ct_00000000-0000-4000-8000-0000000000b1',
        label: 'Icon',
        fields: [
          { id: 'fld_00000000-0000-4000-8000-0000000000b2', label: 'bytes', type: 'bytes', accept: ['image/png'] },
        ],
      },
      {
        id: photo,
        label: 'Photo',
        fields: [{ id: photoField, label: 'bytes', type: 'bytes', accept: ['image/jpeg'] }],
      },
    ]
    const { hub, output, input } = setup(productModel(types))
    const { port, submitted } = watched(input)
    draw(output, port)
    drop([file(JPEG_HEAD, 'x.png', 'image/png')])
    await flush()
    expect(fetches).toHaveLength(1)
    expect(fetches[0]?.url).toBe('/import?name=x.png')
    expect(fetches[0]?.contentType).toBe('image/jpeg')
    reply()
    await act(async () => {
      await submitted
    })
    const asset = (hub.record()[0]?.payload as { asset: Model['assets'][number] }).asset
    expect(asset.components[0]).toMatchObject({ type: photo, fields: { [photoField]: H1 } })
    expect(lines()).toEqual(['x.pngImported'])
  })

  it('refuses a GIF file and a text file with the list of types, and imports the PNG file after them', async () => {
    const { output, input } = setup()
    draw(output, input)
    drop([file(GIF_HEAD, 'ring.gif', 'image/gif'), file([0x68, 0x69], 'notes.txt', 'text/plain'), png()])
    await flush()
    expect(fetches).toHaveLength(1)
    expect(fetches[0]?.url).toBe('/import?name=ring.png')
    expect(lines()).toEqual([`ring.gif${ONLY_IMAGES}`, `notes.txt${ONLY_IMAGES}`, 'ring.pngImporting'])
  })

  it('posts a WebP file with image/webp, to the type that accepts it', async () => {
    const { output, input } = setup(productModel(withAccept(['image/webp'])))
    draw(output, input)
    drop([file(WEBP_HEAD, 'pic.webp', 'image/webp')])
    await flush()
    expect(fetches).toHaveLength(1)
    expect(fetches[0]?.url).toBe('/import?name=pic.webp')
    expect(fetches[0]?.contentType).toBe('image/webp')
  })

  it('shows The workbench did not import the file. when the read of the head throws, and imports the next file', async () => {
    const { output, input } = setup()
    draw(output, input)
    const broken = png('broken.png')
    vi.spyOn(broken, 'slice').mockImplementation(() => {
      throw new Error('unreadable')
    })
    drop([broken, png()])
    await flush()
    expect(fetches).toHaveLength(1)
    expect(fetches[0]?.url).toBe('/import?name=ring.png')
    expect(lines()).toEqual(['broken.pngThe workbench did not import the file.', 'ring.pngImporting'])
  })

  it('refuses a JPEG file with the list of one type when the product accepts only image/png', async () => {
    const { output, input } = setup(productModel(withAccept(['image/png'])))
    draw(output, input)
    drop([jpeg()])
    await flush()
    expect(fetches).toHaveLength(0)
    expect(lines()).toEqual(['gold.jpgThe product imports only image/png files.'])
  })

  it('posts an OGG file with audio/ogg, to the type Sound, and shows Imported', async () => {
    const { hub, output, input } = setup(productModel([...definitions, soundDefinition]))
    const { port, submitted } = watched(input)
    draw(output, port)
    drop([ogg()])
    await flush()
    expect(fetches).toHaveLength(1)
    expect(fetches[0]?.url).toBe('/import?name=theme.ogg')
    expect(fetches[0]?.contentType).toBe('audio/ogg')
    reply()
    await act(async () => {
      await submitted
    })
    const asset = (hub.record()[0]?.payload as { asset: Model['assets'][number] }).asset
    expect(asset.components[0]).toMatchObject({ type: SOUND_TYPE, fields: { [SOUND_FIELD]: H1 } })
    expect(lines()).toEqual(['theme.oggImported'])
  })

  it('refuses a dropped audio file of more than 32 MiB and sends no request', async () => {
    const { output, input } = setup(productModel([...definitions, soundDefinition]))
    draw(output, input)
    const big = new File([new Uint8Array(OGG_HEAD), new Uint8Array(33_554_432)], 'big.ogg', { type: 'audio/ogg' })
    drop([big])
    await flush()
    expect(fetches).toHaveLength(0)
    expect(lines()).toEqual(['big.oggThe file has more than 32 MiB.'])
  })

  it('refuses an OGG file with the text of no sound type in a product with only an image type', async () => {
    const { output, input } = setup()
    draw(output, input)
    drop([ogg()])
    await flush()
    expect(fetches).toHaveLength(0)
    expect(lines()).toEqual([`theme.ogg${NO_SOUND}`])
  })

  it('refuses a GIF file with the list of the six types in a new project', async () => {
    const { output, input } = setup(productModel([...definitions, soundDefinition]))
    draw(output, input)
    drop([file(GIF_HEAD, 'ring.gif', 'image/gif')])
    await flush()
    expect(fetches).toHaveLength(0)
    expect(lines()).toEqual([`ring.gifThe product imports only ${ALL_TYPES} files.`])
  })

  it('sends no request when no type accepts image/png', async () => {
    const { output, input } = setup(productModel(false))
    draw(output, input)
    const events = drop([png()])
    await flush()
    expect(fetches).toHaveLength(0)
    expect(events.map((e) => e.defaultPrevented)).toEqual([true, true, true])
    expect(lines()).toEqual([`ring.png${NO_TYPE}`])
  })

  it('tells the next step for each file of a product with no component type', async () => {
    const { output, input } = setup({ assets: [], definitions: [], entities: [] })
    draw(output, input)
    drop([png('red.png'), png('blue.png')])
    await flush()
    expect(fetches).toHaveLength(0)
    expect(lines()).toEqual([`red.png${NO_TYPE}`, `blue.png${NO_TYPE}`])
  })

  it('prevents the default, sends no request, and shows not-running with no input port', async () => {
    const { output } = setup()
    draw(output, undefined)
    expect(importButton().disabled).toBe(true)
    const events = drop([png()])
    await flush()
    expect(events.map((e) => e.defaultPrevented)).toEqual([true, true, true])
    expect(fetches).toHaveLength(0)
    expect(lines()).toEqual([`ring.png${NOT_RUNNING}`])
  })

  it('does not take a drop while the port reads no product', () => {
    const hub: Hub = createHub({
      subsystems: [createStore({ model: { definitions: [], entities: [], assets: [] } })],
    })
    hub.start()
    const output: Port = hub.attach({ id: 'screen', kind: 'output' })
    const input: Port = hub.attach({ id: 'screen-input', kind: 'input' })
    draw(output, input)
    const events = drop([png()])
    expect(events.map((e) => e.defaultPrevented)).toEqual([false, false, false])
    expect(fetches).toHaveLength(0)
  })

  it('uses the input port that exists after the upload', async () => {
    const { hub, output } = setup()
    const first = hub.attach({ id: 'first-input', kind: 'input' })
    const second = hub.attach({ id: 'second-input', kind: 'input' })
    const next = watched(second)
    draw(output, first)
    drop([png()])
    await flush()
    draw(output, next.port)
    reply()
    await act(async () => {
      await next.submitted
    })
    expect(hub.record()[0]?.source).toBe('second-input')
  })

  it('shows not-running when the input port is gone after the upload', async () => {
    const { hub, output, input } = setup()
    draw(output, input)
    drop([png()])
    await flush()
    draw(output, undefined)
    reply()
    await flush()
    expect(hub.record()).toHaveLength(0)
    expect(lines()).toEqual([`ring.png${NOT_RUNNING}`])
  })

  it('shows the reason of a refusal after The asset is not added.', async () => {
    const { output } = setup()
    const input: InputPort = {
      submit: () => Promise.resolve({ ok: false, reason: 'invalid', problems: [{ message: 'The store says no.' }] }),
    }
    draw(output, input)
    drop([png()])
    await flush()
    reply()
    await flush()
    expect(lines()).toEqual(['ring.pngThe asset is not added. The store says no.'])
  })

  it('refuses add-asset after a rewind removes the entry, and imports with a second try', async () => {
    const { hub, output, input } = setup(productModel(), true)
    const add = byteIndexInputs('product-bytes').add({ hash: H1, mediaType: 'image/png', size: 3 })
    const before = hub.seq
    await input.submit(add)
    draw(output, input)
    drop([png()])
    await flush()
    await act(async () => {
      await input.submit(hubInputs.rewind(before))
    })
    reply()
    await flush()
    expect(assetsOf(output)).toHaveLength(0)
    expect(lines()[0]).toMatch(/^ring\.pngThe asset is not added\. /)
    await input.submit(add)
    drop([png()])
    await flush()
    reply(1)
    await flush()
    expect(assetsOf(output)).toHaveLength(1)
    expect(lines()).toEqual(['ring.pngImported'])
  })

  it('shows the text of the outcome unknown when the link ends', async () => {
    const { output } = setup()
    const input: InputPort = { submit: () => Promise.reject(new LinkClosedError()) }
    draw(output, input)
    drop([png()])
    await flush()
    reply()
    await flush()
    expect(lines()).toEqual(['ring.pngThe connection ended before an answer. Look at the assets after it connects.'])
  })

  it('keeps the draft of a text field when files are dropped', async () => {
    const { output, input } = setup()
    draw(output, input)
    act(() => {
      view.container.querySelector<HTMLButtonElement>('nav li button')?.click()
    })
    const label = Array.from(view.container.querySelectorAll('label')).find((l) => l.textContent === 'color')
    const field = label?.control as HTMLTextAreaElement
    act(() => {
      Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value')?.set?.call(field, '#ff0000')
      field.dispatchEvent(new Event('input', { bubbles: true }))
    })
    drop([png()])
    await flush()
    const after = Array.from(view.container.querySelectorAll('label')).find((l) => l.textContent === 'color')
    expect(after?.control).toBe(field)
    expect(field.isConnected).toBe(true)
    expect(field.value).toBe('#ff0000')
  })

  it('aborts the upload at the unmount, and sends no add-asset after it', async () => {
    const { hub, output, input } = setup()
    draw(output, input)
    drop([png()])
    await flush()
    view.draw(null)
    expect(fetches[0]?.signal.aborted).toBe(true)
    reply()
    await flush()
    expect(hub.record()).toHaveLength(0)
  })
})
