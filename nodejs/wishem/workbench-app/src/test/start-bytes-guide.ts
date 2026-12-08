// Test support: the bytes guide steps with a real `startWorkbench`. A `connectLink` client is the page: it stays open
// and waits for the events of its port.
import { randomUUID } from 'node:crypto'
import { cpSync, mkdtempSync, readdirSync, renameSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach } from 'vitest'
import type { ConstructList } from '@thrashplay/wishem-construct-manager'
import { constructInputs } from '@thrashplay/wishem-construct-manager'
import { storeInputs } from '@thrashplay/wishem-core'
import { connectLink, type RemotePort } from '@thrashplay/wishem-hub'
import { IMAGE_BYTES_FIELD, IMAGE_TYPE } from '@thrashplay/wishem-sample-product'
import { startWorkbench, type Workbench } from '../../scripts/start.js'

const baseModel = join(import.meta.dirname, '..', '..', '..', 'workbench', 'model')
const sampleModel = join(import.meta.dirname, '..', '..', '..', 'sample-product', 'model')
const fixture = join(import.meta.dirname, '..', '..', 'tests', 'fixtures', 'bytes', 'product')

export const RING =
  'iVBORw0KGgoAAAANSUhEUgAAAAIAAAACCAIAAAD91JpzAAAAEklEQVR42mM4sUDjxAINBggFAC5OBkHZQ0R9AAAAAElFTkSuQmCC'
export const RING2 = 'iVBORw0KGgoAAAANSUhEUgAAAAMAAAABCAIAAACUgoPjAAAADUlEQVR42mPQCDgBQQAQ6gPBPg3YTwAAAABJRU5ErkJggg=='
export const H1 = 'sha256-e10544b438d900eec0fafef3aac64a68857cd189e4ba24d0a84985931bcdd228'
export const H2 = 'sha256-41ac191451363711c1db22216e91eed834d33e80357885581766ab2ffc2007d0'
export const CACHE = 'public, max-age=31536000, immutable'

/**
 * The limit of each wait: the expected time is less than 1 second.
 */
export const WAIT_MS = 5000
export const FETCH_MS = 3000
export const START_MS = 6000
export const STOP_MS = 5000
/**
 * More than the stop and the removal of the folder.
 */
export const HOOK_MS = 10000

export const bytesOf = (base64: string) => Uint8Array.from(Buffer.from(base64, 'base64'))

export interface Page {
  port: RemotePort
  /**
   * Resolves at the next link after the first one.
   */
  nextLink: () => Promise<void>
}

/**
 * Rejects after `ms`. The limit of one wait.
 */
export const within = <T>(promise: Promise<T>, what: string, ms = WAIT_MS) =>
  new Promise<T>((resolve, reject) => {
    const timer = setTimeout(() => {
      reject(new Error(`timeout: ${what}`))
    }, ms)
    promise.then(resolve, reject).finally(() => {
      clearTimeout(timer)
    })
  })

/**
 * The sequence number of the `welcome` message of a link.
 */
export const welcomeSeq = (address: string) => {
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

export const portOf = (url: string) => Number(new URL(url).port)

export const constructsOf = (page: Page) =>
  (page.port.read().constructs as ConstructList).constructs as Partial<
    Record<string, ConstructList['constructs'][string]>
  >

export const hasEntry = (part: string, hash: string) => (state: Record<string, unknown>) =>
  Object.hasOwn(state[part] as object, hash)

/**
 * Posts the bytes to `POST /import` with the origin of the page.
 */
export const postImport = (
  base: string,
  name: string,
  bytes: Uint8Array<ArrayBuffer>,
  headers: Record<string, string> = {},
) =>
  get(`${base}import?name=${encodeURIComponent(name)}`, {
    method: 'POST',
    headers: { Origin: base.replace(/\/$/, ''), 'Content-Type': 'image/png', ...headers },
    body: bytes,
  })

/**
 * Sends `product/add-asset` with an `Image` component that has the hash. Gives the outcome of the submit.
 */
export const addImageAsset = (page: Page, hash: string, assetId = `a_${randomUUID()}`) =>
  within(
    page.port.submit(
      storeInputs('product').addAsset({
        id: assetId,
        enabled: true,
        components: [
          { id: `c_${randomUUID()}`, type: IMAGE_TYPE, enabled: true, fields: { [IMAGE_BYTES_FIELD]: hash } },
        ],
      }),
    ),
    'add-asset',
  ) as Promise<{ ok: boolean }>

export const get = (url: string, init: RequestInit = {}) =>
  fetch(url, { ...init, signal: AbortSignal.timeout(FETCH_MS) })

/**
 * Resolves when `check` holds for the state of the port: now, and after each event.
 */
export const partWhen = (page: Page, check: (state: Record<string, unknown>) => boolean, what: string) => {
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

/**
 * Makes a folder of a model and a product for each test, and stops what the test starts. Call it in a `describe`.
 */
export const setupBytesGuide = () => {
  let folder = ''
  let model = ''
  let product = ''
  let starting: Promise<Workbench> | undefined
  const clients: { close: () => void }[] = []
  const writes: { file: string; resolve: () => void }[] = []

  const ringFile = () => join(product, 'assets', 'ring.png')

  /**
   * One step: a temporary file with a name that starts with `.`, and a rename.
   */
  const save = (base64: string) => {
    const part = join(product, 'assets', '.save-ring.png')
    writeFileSync(part, Buffer.from(base64, 'base64'))
    renameSync(part, ringFile())
  }

  /**
   * Opens a link at `path` of the address of the page. Resolves at the first `welcome`.
   */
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

  const start = (
    ports?: { page: number; hub: number },
    startOptions: { noProduct?: boolean; log?: (line: string) => void } = {},
  ) => {
    starting = startWorkbench({
      model,
      ...(startOptions.noProduct === true ? {} : { product }),
      viewTypes: false,
      port: ports?.page ?? 0,
      hubPort: ports?.hub ?? 0,
      log: startOptions.log ?? (() => undefined),
      onAssetWrite: (store, write) => {
        if (store === 'product') {
          writes
            .filter((waiting) => write.written.includes(waiting.file))
            .forEach((waiting) => {
              writes.splice(writes.indexOf(waiting), 1)
              waiting.resolve()
            })
        }
      },
    })
    return within(starting, 'the start of the workbench', START_MS)
  }

  /**
   * Resolves at the next write of an asset file of the product (default `assets/ring.png`). Call it before the action.
   */
  const nextWrite = (file = 'assets/ring.png') =>
    within(new Promise<void>((resolve) => writes.push({ file, resolve })), `a write of ${file}`)

  /**
   * The names in `assets/` of the product, sorted.
   */
  const assetFiles = () => readdirSync(join(product, 'assets')).sort()

  const startPlay = async (page: Page) => {
    const result = await within(page.port.submit(constructInputs.start('play', { running: false })), 'play start')
    if (!(result as { ok?: boolean }).ok) {
      throw new Error(`play start refused: ${JSON.stringify(result)}`)
    }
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

  // A start that failed is reported by its test. A stop that fails or times out fails the hook.
  afterEach(async () => {
    clients.splice(0).forEach((client) => {
      client.close()
    })
    writes.length = 0
    const running = starting
    starting = undefined
    try {
      await within(
        running?.then(
          (started) => started.close(),
          () => undefined,
        ) ?? Promise.resolve(),
        'the stop',
        STOP_MS,
      )
    } finally {
      rmSync(folder, { recursive: true, force: true })
    }
  }, HOOK_MS)

  return {
    start,
    open,
    nextWrite,
    startPlay,
    save,
    ringFile,
    assetFiles,
    paths: () => ({ folder, model, product }),
  }
}
