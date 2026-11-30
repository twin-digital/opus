// @vitest-environment node
// Runs the steps 9, 9a, 9b, 9c, and 10 of the test guide of the change 897-serve-bytes with a real `startWorkbench`.
// A `connectLink` client is the page: it stays open and waits for the events of its port.
import { cpSync, mkdtempSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { constructInputs, type ConstructList } from '@thrashplay/wishem-construct-manager'
import { connectLink, hubInputs, type RemotePort } from '@thrashplay/wishem-hub'
import { startWorkbench, type Workbench } from '../scripts/start.js'

const baseModel = join(import.meta.dirname, '..', '..', 'workbench', 'model')
const sampleModel = join(import.meta.dirname, '..', '..', 'sample-product', 'model')
const fixture = join(import.meta.dirname, '..', 'tests', 'fixtures', 'bytes', 'product')

const RING = 'iVBORw0KGgoAAAANSUhEUgAAAAIAAAACCAIAAAD91JpzAAAAEklEQVR42mM4sUDjxAINBggFAC5OBkHZQ0R9AAAAAElFTkSuQmCC'
const RING2 = 'iVBORw0KGgoAAAANSUhEUgAAAAMAAAABCAIAAACUgoPjAAAADUlEQVR42mPQCDgBQQAQ6gPBPg3YTwAAAABJRU5ErkJggg=='
const H1 = 'sha256-e10544b438d900eec0fafef3aac64a68857cd189e4ba24d0a84985931bcdd228'
const H2 = 'sha256-41ac191451363711c1db22216e91eed834d33e80357885581766ab2ffc2007d0'
const CACHE = 'public, max-age=31536000, immutable'

/** The limit of each wait: the expected time is less than 2 seconds. */
const WAIT_MS = 10000
const FETCH_MS = 5000
const START_MS = 20000
const STOP_MS = 15000

const bytesOf = (base64: string) => new Uint8Array(Buffer.from(base64, 'base64'))

interface Page {
  port: RemotePort
  /** Resolves at the next link after the first one. */
  nextLink: () => Promise<void>
}

/** Rejects after `ms`. The limit of one wait. */
const within = <T>(promise: Promise<T>, what: string, ms = WAIT_MS) =>
  new Promise<T>((resolve, reject) => {
    const timer = setTimeout(() => {
      reject(new Error(`timeout: ${what}`))
    }, ms)
    promise.then(resolve, reject).finally(() => {
      clearTimeout(timer)
    })
  })

/** The sequence number of the `welcome` message of a link. */
const welcomeSeq = (address: string) => {
  const socket = new WebSocket(address)
  return within(
    new Promise<number>((resolve, reject) => {
      socket.addEventListener('open', () => {
        socket.send(
          JSON.stringify({ t: 'hello', protocol: 1, subsystems: [{ id: `raw-${String(Date.now())}`, kind: 'input' }] }),
        )
      })
      socket.addEventListener('message', ({ data }) => {
        const message = JSON.parse(String(data)) as { t: string; seq?: number }
        if (message.t === 'welcome') {
          resolve(message.seq ?? NaN)
        }
      })
      socket.addEventListener('error', () => {
        reject(new Error('the link failed'))
      })
    }),
    'the welcome',
  ).finally(() => {
    socket.close()
  })
}

describe('the test guide: the bytes at the address of the workbench page', () => {
  let folder = ''
  let model = ''
  let product = ''
  let workbench: Workbench | undefined
  const clients: { close: () => void }[] = []
  let starting: Promise<Workbench> | undefined
  const writes: (() => void)[] = []

  const ringFile = () => join(product, 'assets', 'ring.png')

  /** One step: a temporary file with a name that starts with `.`, and a rename. */
  const save = (file: string, base64: string) => {
    const part = join(product, 'assets', '.save-ring.png')
    writeFileSync(part, Buffer.from(base64, 'base64'))
    renameSync(part, file)
  }

  /** Opens a link at `path` of the address of the page. Resolves at the first `welcome`. */
  const open = (pagePort: number, path: string) =>
    within(
      new Promise<Page>((resolve) => {
        let waiting: (() => void)[] = []
        let page: Page | undefined
        const client = connectLink({
          url: `ws://127.0.0.1:${String(pagePort)}${path}`,
          createSocket: (url) => new WebSocket(url),
          subsystems: [{ prefix: 'guide-page', kind: 'input' }],
          firstDelayMs: 50,
          maxDelayMs: 200,
          onLink: ([port]) => {
            if (page === undefined) {
              page = {
                port,
                nextLink: () => new Promise<void>((done) => waiting.push(done)),
              }
              resolve(page)
              return
            }
            page.port = port
            const done = waiting
            waiting = []
            done.forEach((callback) => {
              callback()
            })
          },
        })
        clients.push(client)
      }),
      `link ${path}`,
    )

  /** Resolves when `check` holds for the state of the port: now, and after each event. */
  const partWhen = (page: Page, check: (state: Record<string, unknown>) => boolean, what: string) => {
    let off: () => void = () => undefined
    return within(
      new Promise<void>((resolve) => {
        if (check(page.port.read())) {
          resolve()
          return
        }
        off = page.port.subscribe(() => {
          if (check(page.port.read())) {
            resolve()
          }
        })
      }),
      what,
    ).finally(() => {
      off()
    })
  }

  const hasEntry = (part: string, hash: string) => (state: Record<string, unknown>) =>
    Object.hasOwn(state[part] as object, hash)

  const start = (ports?: { page: number; hub: number }) => {
    starting = startWorkbench({
      model,
      product,
      viewTypes: false,
      port: ports?.page ?? 0,
      hubPort: ports?.hub ?? 0,
      log: () => undefined,
      onAssetWrite: (store) => {
        if (store === 'product') {
          writes.shift()?.()
        }
      },
    })
    return within(starting, 'the start of the workbench', START_MS)
  }

  const portOf = (url: string) => Number(new URL(url).port)

  /** Resolves at the next write of an asset file of the product. Call it before the action that writes. */
  const nextWrite = () => within(new Promise<void>((resolve) => writes.push(resolve)), 'an asset write')

  const get = (url: string, init: RequestInit = {}) => fetch(url, { ...init, signal: AbortSignal.timeout(FETCH_MS) })

  const constructsOf = (page: Page) =>
    (page.port.read().constructs as ConstructList).constructs as Partial<
      Record<string, ConstructList['constructs'][string]>
    >

  const startPlay = async (page: Page) => {
    const result = await within(page.port.submit(constructInputs.start('play', { running: false })), 'play start')
    expect(result).toMatchObject({ ok: true })
    await partWhen(page, () => constructsOf(page).play?.status === 'running', 'play runs')
  }

  beforeEach(() => {
    folder = mkdtempSync(join(tmpdir(), 'workbench-bytes-guide-'))
    model = join(folder, 'model')
    product = join(folder, 'product')
    cpSync(baseModel, model, { recursive: true })
    cpSync(sampleModel, product, { recursive: true })
    cpSync(fixture, product, { recursive: true })
  })

  afterEach(async () => {
    clients.splice(0).forEach((client) => {
      client.close()
    })
    writes.length = 0
    await within(starting?.then((started) => started.close()) ?? Promise.resolve(), 'the stop', STOP_MS).catch(
      () => undefined,
    )
    workbench = undefined
    starting = undefined
    rmSync(folder, { recursive: true, force: true })
  }, 40000)

  it(
    'answers both routes with the headers of the bytes handler, and refuses POST and a foreign origin',
    { timeout: 90000 },
    async () => {
      workbench = await start()
      const base = workbench.pageUrl
      const hub = await open(portOf(base), '/link')
      await startPlay(hub)
      const stage = await open(portOf(base), '/constructs/play/link')
      const urls = [hub.port.bytesUrl(H1), stage.port.bytesUrl(H1)]
      expect(urls).toEqual([`${base}bytes/${H1}`, `${base}constructs/play/bytes/${H1}`])

      for (const url of urls) {
        const response = await get(url)
        expect(response.status).toBe(200)
        expect(response.headers.get('content-type')).toBe('image/png')
        expect(response.headers.get('cache-control')).toBe(CACHE)
        expect(response.headers.get('vary')).toBe('Origin')
        expect(new Uint8Array(await response.arrayBuffer())).toEqual(bytesOf(RING))
        expect((await get(url, { method: 'POST' })).status).toBe(405)
        const refused = await get(url, { headers: { Origin: 'https://example.com' } })
        expect(refused.status).toBe(403)
        expect(refused.headers.get('vary')).toBe('Origin')
      }

      // The page file and the list of the product views are served as before.
      const page = await get(base)
      expect(page.status).toBe(200)
      expect(page.headers.get('content-type')).toContain('text/html')
      const list = await get(`${base}@wishem/product-views.json`)
      expect(await list.json()).toEqual({ views: [] })

      // A path that only starts with /bytes goes to the page server, not to the construct.
      const other = await get(`${base}bytesx`)
      expect(other.headers.get('content-type')).toContain('text/html')
      expect((await get(`${base}bytes/${'0'.repeat(64)}`)).status).toBe(404)

      // The port of play gives the bytes itself.
      const playBase = (constructsOf(hub).play?.link ?? '').replace(/^ws:/, 'http:').replace(/\/link$/, '')
      const direct = await get(`${playBase}/bytes/${H1}`)
      expect(direct.status).toBe(200)
      expect(new Uint8Array(await direct.arrayBuffer())).toEqual(bytesOf(RING))
    },
  )

  it('step 10: gives 404 for play after a stop, and 200 after a new start', { timeout: 90000 }, async () => {
    workbench = await start()
    const base = workbench.pageUrl
    const hub = await open(portOf(base), '/link')
    await startPlay(hub)
    const url = `${base}constructs/play/bytes/${H1}`
    expect((await get(url)).status).toBe(200)
    expect(await within(hub.port.submit(constructInputs.stop('play')), 'play stop')).toMatchObject({ ok: true })
    await partWhen(hub, () => constructsOf(hub).play?.status === 'stopped', 'play stopped')
    const stopped = await get(url)
    expect(stopped.status).toBe(404)
    expect(stopped.headers.get('cache-control')).toBe('no-store')
    await startPlay(hub)
    expect((await get(url)).status).toBe(200)
    expect((await get(`${base}constructs/other/bytes/${H1}`)).status).toBe(404)
  })

  it('9a: gives the new bytes at both routes while the page stays open', { timeout: 90000 }, async () => {
    workbench = await start()
    const base = workbench.pageUrl
    const hub = await open(portOf(base), '/link')
    await startPlay(hub)
    expect(hasEntry('product-bytes', H2)(hub.port.read())).toBe(false)
    const applied = partWhen(hub, hasEntry('product-bytes', H2), 'H2 in product-bytes')
    save(ringFile(), RING2)
    await applied
    for (const route of ['bytes', 'constructs/play/bytes']) {
      for (const hash of [H2, H1]) {
        expect((await get(`${base}${route}/${hash}`)).status).toBe(200)
      }
    }
    const second = await get(`${base}bytes/${H2}`)
    expect(new Uint8Array(await second.arrayBuffer())).toEqual(bytesOf(RING2))
  })

  it('9b: a rewind of the workbench keeps the bytes at the route of play', { timeout: 90000 }, async () => {
    workbench = await start()
    const base = workbench.pageUrl
    const hub = await open(portOf(base), '/link')
    await startPlay(hub)
    const stage = await open(portOf(base), '/constructs/play/link')
    const seq = await welcomeSeq(workbench.linkUrl)
    save(ringFile(), RING2)
    await partWhen(hub, hasEntry('product-bytes', H2), 'H2 in product-bytes')
    await partWhen(stage, hasEntry('bytes', H2), 'H2 in play')
    const wrote = nextWrite()
    expect(await within(hub.port.submit(hubInputs.rewind(seq)), 'the rewind')).toMatchObject({ ok: true })
    await wrote
    expect(hasEntry('product-bytes', H2)(hub.port.read())).toBe(false)
    expect((await get(`${base}bytes/${H2}`)).status).toBe(404)
    const play = await get(`${base}constructs/play/bytes/${H2}`)
    expect(play.status).toBe(200)
    expect(new Uint8Array(await play.arrayBuffer())).toEqual(bytesOf(RING2))
    expect((await get(`${base}bytes/${H1}`)).status).toBe(200)
    expect(new Uint8Array(readFileSync(ringFile()))).toEqual(bytesOf(RING))
  })

  it(
    '9c: after a restart of the workbench the page connects again, and an old hash gives 404',
    { timeout: 120000 },
    async () => {
      workbench = await start()
      const pagePort = portOf(workbench.pageUrl)
      const hubPort = portOf(workbench.linkUrl)
      const hub = await open(pagePort, '/link')
      await startPlay(hub)
      const applied2 = partWhen(
        hub,
        (state) => hasEntry('product-bytes', H2)(state) && JSON.stringify(state.product).includes(H2),
        'H2 as the value',
      )
      save(ringFile(), RING2)
      await applied2
      const applied1 = partWhen(hub, (state) => JSON.stringify(state.product).includes(H1), 'H1 as the value')
      save(ringFile(), RING)
      await applied1
      const again = hub.nextLink()
      await within(workbench.close(), 'the stop of the workbench', STOP_MS)
      workbench = await start({ page: pagePort, hub: hubPort })
      await again
      const base = workbench.pageUrl
      expect((await get(`${base}bytes/${H1}`)).status).toBe(200)
      expect((await get(`${base}bytes/${H2}`)).status).toBe(404)
      await startPlay(hub)
      expect((await get(`${base}constructs/play/bytes/${H1}`)).status).toBe(200)
    },
  )
})
