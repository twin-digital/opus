// @vitest-environment node
import { createHash } from 'node:crypto'
import { cp, mkdir, mkdtemp, readdir, readFile, rename, rm, writeFile } from 'node:fs/promises'
import { connect, createServer } from 'node:net'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { openLink, webSocketChannel } from '@thrashplay/wishem-hub'
import type { RemoteLink } from '@thrashplay/wishem-hub'
import { IMAGE_BYTES_FIELD, IMAGE_TYPE } from '@thrashplay/wishem-sample-product'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { startReactPage } from '../scripts/react-page.js'
import type { ReactPageStart } from '../scripts/react-page.js'
import { startSampleConstruct } from './sample-construct.js'
import type { SampleConstruct } from './sample-construct.js'

const SAMPLE_MODEL = fileURLToPath(new URL('../../sample-product/model', import.meta.url))

const bytesOf = (base64: string) => new Uint8Array(Buffer.from(base64, 'base64'))
const hashOf = (data: Uint8Array) => `sha256-${createHash('sha256').update(data).digest('hex')}`
/**
 * PNG files of 2 by 2 and of 3 by 1 pixels.
 */
const RING = bytesOf(
  'iVBORw0KGgoAAAANSUhEUgAAAAIAAAACCAIAAAD91JpzAAAAEklEQVR42mM4sUDjxAINBggFAC5OBkHZQ0R9AAAAAElFTkSuQmCC',
)
const RING2 = bytesOf(
  'iVBORw0KGgoAAAANSUhEUgAAAAMAAAABCAIAAACUgoPjAAAADUlEQVR42mPQCDgBQQAQ6gPBPg3YTwAAAABJRU5ErkJggg==',
)
const H1 = hashOf(RING)
const H2 = hashOf(RING2)
const ZEROS = `sha256-${'0'.repeat(64)}`

const UNKNOWN_TYPE = 'ct_0b6c1f4e-2d3a-4e5f-8a9b-1c2d3e4f5a6b'
const ASSET = 'a_5f0e1d2c-3b4a-4c5d-9e8f-7a6b5c4d3e2f'
const ASSET_COMPONENT = 'c_9d8c7b6a-5f4e-4d3c-8b2a-1f0e9d8c7b6a'
const ENTITY = 'e_c0d5e6f1-7a82-4b93-a104-5d6e7f8091a2'
const ENTITY_COMPONENT = 'c_4e5f6a7b-8c9d-4e0f-9a1b-2c3d4e5f6a7b'

const WAIT_MS = 10000
/**
 * Above the sum of the waits of the longest test (3 fetches, 30 s, and the start).
 */
const TEST_MS = 60000
vi.setConfig({ testTimeout: TEST_MS })
const LONG_CACHE = 'public, max-age=31536000, immutable'

const refuses = (port: number) =>
  new Promise<boolean>((resolve) => {
    const socket = connect(port, '127.0.0.1')
    socket.once('connect', () => {
      socket.destroy()
      resolve(false)
    })
    socket.once('error', () => {
      resolve(true)
    })
  })

const freePort = () =>
  new Promise<number>((resolve, reject) => {
    const probe = createServer()
    probe.listen(0, '127.0.0.1', () => {
      const address = probe.address()
      probe.close(() => {
        if (address !== null && typeof address === 'object') {
          resolve(address.port)
        } else {
          reject(new Error('no port'))
        }
      })
    })
  })

/**
 * Each file of a folder, with its content, for a compare before and after.
 */
const snapshot = async (folder: string) => {
  const files: Record<string, string> = {}
  for (const name of await readdir(folder, { recursive: true, withFileTypes: true })) {
    if (name.isFile()) {
      const file = path.join(name.parentPath, name.name)
      files[path.relative(folder, file)] = (await readFile(file)).toString('base64')
    }
  }
  return files
}

describe('the bytes of the sample construct', () => {
  let folder: string
  let construct: SampleConstruct | undefined
  let link: RemoteLink | undefined
  let page: ReactPageStart | undefined

  beforeEach(async () => {
    folder = await mkdtemp(path.join(tmpdir(), 'wishem-sample-bytes-'))
    await cp(SAMPLE_MODEL, folder, { recursive: true })
  })

  afterEach(async () => {
    link?.close()
    link = undefined
    await page?.close()
    page = undefined
    await construct?.close()
    construct = undefined
    await rm(folder, { recursive: true, force: true })
  })

  const put = async (name: string, data: Uint8Array | string) => {
    await mkdir(path.dirname(path.join(folder, name)), { recursive: true })
    await writeFile(path.join(folder, name), data)
  }

  /**
   * Adds an asset with the value `assetHash`, and its map.
   */
  const addAsset = async (assetHash: string, withFile: Uint8Array | null = RING) => {
    const state = JSON.parse(await readFile(path.join(folder, 'state.json'), 'utf8')) as Record<string, unknown>
    state.assets = [
      {
        id: ASSET,
        enabled: true,
        components: [
          { id: ASSET_COMPONENT, type: IMAGE_TYPE, enabled: true, fields: { [IMAGE_BYTES_FIELD]: assetHash } },
        ],
      },
    ]
    await put('state.json', JSON.stringify(state))
    await put(
      'asset-files.json',
      JSON.stringify({
        files: [{ path: 'assets/ring.png', asset: ASSET, component: ASSET_COMPONENT, field: IMAGE_BYTES_FIELD }],
      }),
    )
    if (withFile !== null) {
      await put('assets/ring.png', withFile)
    }
  }

  /**
   * Adds an entity with a value of the type Image.
   */
  const addEntityValue = async (entityHash: string) => {
    const state = JSON.parse(await readFile(path.join(folder, 'state.json'), 'utf8')) as {
      entities: unknown[]
    }
    state.entities.push({
      id: ENTITY,
      enabled: true,
      components: [
        { id: ENTITY_COMPONENT, type: IMAGE_TYPE, enabled: true, fields: { [IMAGE_BYTES_FIELD]: entityHash } },
      ],
    })
    await put('state.json', JSON.stringify(state))
  }

  const start = async (modelFolder = folder) => {
    construct = await startSampleConstruct({ port: 0, paused: true, modelFolder })
    return construct.linkUrl.replace(/^ws:/, 'http:').replace(/\/link$/, '')
  }

  const get = (url: string, init: RequestInit = {}) => fetch(url, { ...init, signal: AbortSignal.timeout(WAIT_MS) })

  const welcome = async (running: SampleConstruct) => {
    const socket = new WebSocket(running.linkUrl)
    link = await openLink(await webSocketChannel(socket), [{ id: 'viewer', kind: 'output' }])
    return link.ports.viewer.read()
  }

  describe('a model folder with an asset', () => {
    it('serves the bytes of the asset at the address of its link', async () => {
      await addAsset(H1)

      const base = await start()
      const response = await get(`${base}/bytes/${H1}`)

      expect(response.status).toBe(200)
      expect(response.headers.get('content-type')).toBe('image/png')
      expect(response.headers.get('cache-control')).toBe(LONG_CACHE)
      expect(new Uint8Array(await response.arrayBuffer())).toEqual(RING)
    })

    it('gives the part bytes in the welcome of a client', async () => {
      await addAsset(H1)
      await start()

      const state = await welcome(construct as SampleConstruct)

      expect(state.bytes).toEqual({ [H1]: { mediaType: 'image/png', size: RING.length, width: 2, height: 2 } })
    })

    it('serves an entity hash that only the hidden store has', async () => {
      await addAsset(H1)
      await addEntityValue(H2)
      await put(`.wishem/blobs/${H2}`, RING2)

      const base = await start()
      const response = await get(`${base}/bytes/${H2}`)

      expect(response.status).toBe(200)
      expect(new Uint8Array(await response.arrayBuffer())).toEqual(RING2)
      expect(Object.keys((await welcome(construct as SampleConstruct)).bytes as object).sort()).toEqual([H1, H2].sort())
    })

    it('serves an entity hash that only a byte file has', async () => {
      await addAsset(H1)
      await addEntityValue(H2)
      await put(`bytes/${H2}.png`, RING2)

      const base = await start()
      const response = await get(`${base}/bytes/${H2}`)

      expect(response.status).toBe(200)
      expect(new Uint8Array(await response.arrayBuffer())).toEqual(RING2)
    })

    it('serves an asset file with a lost map and an empty hidden store', async () => {
      await addAsset(H1)
      await rm(path.join(folder, 'asset-files.json'))

      const response = await get(`${await start()}/bytes/${H1}`)

      expect(response.status).toBe(200)
      expect(new Uint8Array(await response.arrayBuffer())).toEqual(RING)
    })

    it('serves a renamed asset file with an empty hidden store', async () => {
      await addAsset(H1)
      await rename(path.join(folder, 'assets', 'ring.png'), path.join(folder, 'assets', 'renamed.png'))

      const response = await get(`${await start()}/bytes/${H1}`)

      expect(response.status).toBe(200)
      expect(new Uint8Array(await response.arrayBuffer())).toEqual(RING)
    })

    it('gives 404 with no-store for a hash that is not in the part bytes', async () => {
      await addAsset(H1)
      await put(`.wishem/blobs/${H2}`, RING2)

      const base = await start()
      const response = await get(`${base}/bytes/${H2}`)

      expect(response.status).toBe(404)
      expect(response.headers.get('cache-control')).toBe('no-store')
    })

    it('gives 404 when the asset file changes after the start', async () => {
      await addAsset(H1)
      const base = await start()
      expect((await get(`${base}/bytes/${H1}`)).status).toBe(200)

      await put('assets/ring.png', RING2)

      expect((await get(`${base}/bytes/${H1}`)).status).toBe(404)
    })
  })

  describe('the React page server', () => {
    const startPage = async () => {
      await addAsset(H1)
      await start()
      const hubPort = Number(new URL((construct as SampleConstruct).linkUrl).port)
      page = await startReactPage({ port: 0, hubPort, log: () => undefined })
      return page.pageUrl
    }

    it('passes the bytes of the construct, and 404 for an unknown hash', async () => {
      const base = await startPage()

      const found = await get(`${base}bytes/${H1}`)
      const unknown = await get(`${base}bytes/${H2}`)

      expect(found.status).toBe(200)
      expect(found.headers.get('cache-control')).toBe(LONG_CACHE)
      expect(new Uint8Array(await found.arrayBuffer())).toEqual(RING)
      expect(unknown.status).toBe(404)
      expect(unknown.headers.get('cache-control')).toBe('no-store')
    })

    it('gives 502 after the construct closes, and still gives the page', async () => {
      const base = await startPage()
      await construct?.close()

      expect((await get(`${base}bytes/${H1}`)).status).toBe(502)
      expect((await get(base)).status).toBe(200)
    })
  })

  describe('the sample product', () => {
    it('starts, gives an empty part bytes, and gives 404 for a hash', async () => {
      construct = await startSampleConstruct({ port: 0, paused: true })
      const base = construct.linkUrl.replace(/^ws:/, 'http:').replace(/\/link$/, '')

      const response = await get(`${base}/bytes/${H1}`)

      expect(response.status).toBe(404)
      expect(response.headers.get('cache-control')).toBe('no-store')
      expect((await welcome(construct)).bytes).toEqual({})
    })
  })

  describe('a model folder that the start rejects', () => {
    /**
     * Starts at a free port. Checks the message, that no file changed, and that the port is not open.
     */
    const rejects = async (message: RegExp) => {
      const before = await snapshot(folder)
      const port = await freePort()

      await expect(startSampleConstruct({ port, paused: true, modelFolder: folder })).rejects.toThrow(message)

      expect(await snapshot(folder)).toEqual(before)
      expect(await refuses(port)).toBe(true)
    }

    it('rejects a model that validateModel refuses', async () => {
      await put(
        'state.json',
        JSON.stringify({
          entities: [
            {
              id: ENTITY,
              enabled: true,
              components: [{ id: ENTITY_COMPONENT, type: UNKNOWN_TYPE, enabled: true, fields: {} }],
            },
          ],
        }),
      )

      await rejects(/model/)
    })

    it('rejects a hash with no bytes anywhere (a problem)', async () => {
      await addAsset(ZEROS, null)

      await rejects(new RegExp(ZEROS))
    })

    it('rejects an asset file that does not agree with the model (an edit), and writes no file', async () => {
      await addAsset(H1, RING2)

      await rejects(/assets\/ring\.png/)
    })

    it('rejects a missing asset file whose bytes are in the hidden store (a restore), and writes no file', async () => {
      await addAsset(H1, null)
      await put(`.wishem/blobs/${H1}`, RING)

      await rejects(/assets\/ring\.png/)
    })

    it('rejects an entity hash whose blob does not agree with its name', async () => {
      await addAsset(H1)
      await addEntityValue(H2)
      await put(`.wishem/blobs/${H2}`, RING)

      await rejects(new RegExp(H2))
    })
  })
})
