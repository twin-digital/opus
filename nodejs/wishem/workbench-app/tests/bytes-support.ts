import { createHash } from 'node:crypto'
import { renameSync, writeFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { constructInputs, type ConstructEntry, type ConstructList } from '@thrashplay/wishem-construct-manager'
import type { Model } from '@thrashplay/wishem-core'
import { webSocketChannel, type Port } from '@thrashplay/wishem-hub'
import { IMAGE_BYTES_FIELD } from '@thrashplay/wishem-sample-product'
import { e2eLink, e2eUrl } from './e2e-urls.js'
import { openTestLink } from './test-link.js'

// The helpers of the specs that share the server `--bytes`: the server, its asset file, and the end state.
export const BASE = e2eUrl('bytes')
export const LINK = e2eLink('bytes')
/**
 * The limit of each wait that has no limit of its own. The expected time of each wait is less than 1 second.
 */
export const WAIT_MS = 10_000
export const FETCH_MS = 5_000

/**
 * The limits of the waits of `openWorkbench`, `startPlay`, and `endState`. The slowest of each wait takes 0.12 seconds
 * locally, and the expected time on a loaded machine is 1 second. Each limit is 10 times that time.
 * `startPlay` has 3 waits (30 seconds). `endState` has 4 waits (40 seconds).
 */
export const OPEN_MS = 10_000
export const START_PLAY_MS = 10_000
export const PLAY_RUNS_MS = 10_000
export const RESTORE_MS = 10_000
export const STOP_PLAY_MS = 10_000
export const PLAY_STOPPED_MS = 10_000

export const ASSETS = resolve(import.meta.dirname, '..', '.e2e-bytes-product', 'assets')
/**
 * The asset of the file `ring.png` in the fixture product.
 */
const ASSET = 'a_5f0e1d2c-3b4a-4c5d-9e8f-7a6b5c4d3e2f'

/**
 * `RING` is 2 by 2 pixels, `#c8a028`. `RING2` is 3 by 1 pixels, `#2850c8`.
 */
export const RING = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAIAAAACCAIAAAD91JpzAAAAEklEQVR42mM4sUDjxAINBggFAC5OBkHZQ0R9AAAAAElFTkSuQmCC',
  'base64',
)
export const RING2 = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAMAAAABCAIAAACUgoPjAAAADUlEQVR42mPQCDgBQQAQ6gPBPg3YTwAAAABJRU5ErkJggg==',
  'base64',
)
export const hashOf = (data: Buffer) => `sha256-${createHash('sha256').update(data).digest('hex')}`
export const H1 = hashOf(RING)
export const H2 = hashOf(RING2)

/**
 * Waits for a state of a link: `check` holds after the next event, or now.
 */
export const until = (port: Port, name: string, check: () => boolean, ms = WAIT_MS): Promise<void> =>
  new Promise((resolvePromise, reject) => {
    const timer = setTimeout(() => {
      unsubscribe()
      reject(new Error(`Timeout of ${String(ms)} ms while waiting for: ${name}`))
    }, ms)
    const done = () => {
      if (check()) {
        clearTimeout(timer)
        unsubscribe()
        resolvePromise()
      }
    }
    const unsubscribe = port.subscribe(done)
    done()
  })

/**
 * The hash of the `Image` component of the asset of `ring.png`, in the part `product`.
 */
export const assetHash = (port: Port) =>
  (port.read().product as Model | undefined)?.assets.find((asset) => asset.id === ASSET)?.components[0].fields[
    IMAGE_BYTES_FIELD
  ]

/**
 * Writes the asset file `ring.png` in one step: a temporary file with a name that starts with `.`, and a rename.
 */
export const putRing = (bytes: Buffer) => {
  const partial = resolve(ASSETS, '.save-ring.png')
  writeFileSync(partial, bytes)
  renameSync(partial, resolve(ASSETS, 'ring.png'))
}

/**
 * Rejects when the promise does not settle in `ms`.
 */
export const within = <T>(name: string, promise: Promise<T>, ms = WAIT_MS): Promise<T> => {
  let timer: NodeJS.Timeout | undefined
  const limit = new Promise<never>((_resolve, reject) => {
    timer = setTimeout(() => {
      reject(new Error(`Timeout of ${String(ms)} ms while waiting for: ${name}`))
    }, ms)
  })
  return Promise.race([promise, limit]).finally(() => {
    clearTimeout(timer)
  })
}

/**
 * A link to the workbench with an input port. A link that opens after the limit is closed.
 */
export const openWorkbench = async () => {
  const socket = new WebSocket(LINK)
  const opening = webSocketChannel(socket).then((channel) => openTestLink(channel, [{ id: 'guide', kind: 'input' }]))
  let link
  try {
    link = await within('open of the workbench', opening, OPEN_MS)
  } catch (error) {
    socket.close()
    void opening.then(
      (late) => {
        late.close()
      },
      () => undefined,
    )
    throw error
  }
  const port: Port = link.ports.guide
  const entry = () => (port.read().constructs as ConstructList).constructs.play as ConstructEntry | undefined
  return { link, port, entry }
}

/**
 * A link to the workbench with `play` running, paused at the tick 0.
 */
export const startPlay = async () => {
  const { link, port, entry } = await openWorkbench()
  try {
    await within('start of play', port.submit(constructInputs.start('play', { running: false })), START_PLAY_MS)
    await until(port, 'play runs', () => entry()?.status === 'running', PLAY_RUNS_MS)
  } catch (error) {
    link.close()
    throw error
  }
  return { link, port }
}

/**
 * Puts the file of the asset to `RING` (the wait is for the value in the part `product`), and stops `play`.
 */
export const endState = async () => {
  const { link, port, entry } = await openWorkbench()
  try {
    if (assetHash(port) !== H1) {
      const applied = until(port, 'H1 in the asset', () => assetHash(port) === H1, RESTORE_MS)
      putRing(RING)
      await applied
    }
    if (entry() !== undefined && entry()?.status !== 'stopped') {
      await within('stop of play', port.submit(constructInputs.stop('play')), STOP_PLAY_MS)
      await until(port, 'play stopped', () => entry()?.status === 'stopped', PLAY_STOPPED_MS)
    }
  } finally {
    link.close()
  }
}
