import { readFileSync, readdirSync, renameSync, writeFileSync } from 'node:fs'
import { resolve } from 'node:path'
import type { Model } from '@thrashplay/wishem-core'
import { webSocketChannel } from '@thrashplay/wishem-hub'
import type { Page } from '@playwright/test'
import { RING2, WAIT_MS, within } from './bytes-support.js'
import { e2eLink, e2eUrl } from './e2e-urls.js'
import { openTestLink } from './test-link.js'

export { H1, H2, RING, RING2, WAIT_MS, until, within } from './bytes-support.js'

/**
 * A stamp of the run, for names and bytes that no earlier run uses.
 */
export const STAMP = String(Date.now())

/**
 * A PNG of 3 by 1 pixels with bytes that no other test and no earlier run uses: the file `RING2` and a tail after its
 * end. The workbench keeps the file name of a hash until the process ends, so a name test needs its own hash.
 */
export const ownPng = (tag: string) => Buffer.concat([RING2, Buffer.from(`${tag}-${STAMP}`)])

// The helpers of the specs that share the server `--import`.
export const IMPORT_BASE = e2eUrl('import')
export const IMPORT_LINK = e2eLink('import')
export const IMPORT_ASSETS = resolve(import.meta.dirname, '..', '.e2e-import-product', 'assets')

/**
 * The names in the asset folder of the product that start with `prefix`.
 */
export const assetFiles = (prefix: string) => readdirSync(IMPORT_ASSETS).filter((name) => name.startsWith(prefix))

/**
 * A link to the workbench of the server `--import` with an input port. A link that opens after the limit is closed.
 */
export const openImportWorkbench = async () => {
  const socket = new WebSocket(IMPORT_LINK)
  const opening = webSocketChannel(socket).then((channel) => openTestLink(channel, [{ id: 'guide', kind: 'input' }]))
  try {
    const link = await within('open of the workbench', opening)
    return { link, port: link.ports.guide }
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
}

/**
 * The number of assets in the header of the assets section, or 0 with no header.
 */
export const assetCount = async (page: Page): Promise<number> => {
  const spans = await page.locator('[data-assets] [data-assets-header] span').allTextContents()
  return Number(spans[1] ?? 0)
}

/**
 * Shows each asset of the assets section. Does nothing when the section has no button `Show all <count> assets`.
 */
export const showAllAssets = async (page: Page): Promise<void> => {
  const button = page.getByRole('button', { name: /^Show all \d+ assets$/ })
  if ((await button.count()) > 0) {
    await button.click({ timeout: WAIT_MS })
  }
}

export interface DropFile {
  name: string
  type: string
  /**
   * Default: `RING2`.
   */
  bytes?: Buffer
}

/**
 * Dispatches `dragenter`, `dragover`, and `drop` events with a `DataTransfer` of files, on the body of the page.
 * Gives `defaultPrevented` of each event.
 */
export const dropFiles = (page: Page, files: DropFile[]): Promise<boolean[]> =>
  page.evaluate(
    (given) => {
      const transfer = new DataTransfer()
      for (const file of given) {
        transfer.items.add(
          new File([Uint8Array.from(atob(file.base64), (c) => c.charCodeAt(0))], file.name, { type: file.type }),
        )
      }
      return ['dragenter', 'dragover', 'drop'].map((type) => {
        const event = new DragEvent(type, { bubbles: true, cancelable: true, dataTransfer: transfer })
        document.body.dispatchEvent(event)
        return event.defaultPrevented
      })
    },
    files.map((file) => ({ name: file.name, type: file.type, base64: (file.bytes ?? RING2).toString('base64') })),
  )

/**
 * Dispatches one made drag event on the body of the page. `files` makes a drag with `Files`, and `text` one with text.
 * Gives `defaultPrevented`.
 */
export const dragEventOf = (
  page: Page,
  type: 'dragenter' | 'dragover' | 'dragleave',
  kind: 'files' | 'text',
  relatedTargetIsNull = false,
): Promise<boolean> =>
  page.evaluate(
    ({ type: eventType, kind: dragKind, leave }) => {
      const transfer = new DataTransfer()
      if (dragKind === 'files') {
        transfer.items.add(new File([new Uint8Array([1])], 'a.png', { type: 'image/png' }))
      } else {
        transfer.setData('text/plain', 'a selected text')
      }
      const event = new DragEvent(eventType, {
        bubbles: true,
        cancelable: true,
        dataTransfer: transfer,
        relatedTarget: leave ? null : document.body,
      })
      document.body.dispatchEvent(event)
      return event.defaultPrevented
    },
    { type, kind, leave: relatedTargetIsNull },
  )

/**
 * The sequence number of the `welcome` message of a new link to the workbench.
 */
export const importSeq = async (): Promise<number> => {
  const socket = new WebSocket(IMPORT_LINK)
  const welcome = new Promise<number>((resolvePromise, reject) => {
    socket.addEventListener('open', () => {
      socket.send(
        JSON.stringify({ t: 'hello', protocol: 2, subsystems: [{ id: `seq-${String(Date.now())}`, kind: 'input' }] }),
      )
    })
    socket.addEventListener('message', ({ data }) => {
      const message = JSON.parse(String(data)) as { t: string; seq?: number }
      if (message.t === 'welcome') {
        resolvePromise(message.seq ?? NaN)
      }
    })
    socket.addEventListener('error', () => {
      reject(new Error('the link failed'))
    })
  })
  try {
    return await within('the welcome of the workbench', welcome)
  } finally {
    socket.close()
  }
}

/**
 * Writes an asset file in one step: a temporary file with a name that starts with `.`, and a rename.
 */
export const saveAssetFile = (file: string, bytes: Buffer) => {
  const partial = resolve(IMPORT_ASSETS, `.save-${file}`)
  writeFileSync(partial, bytes)
  renameSync(partial, resolve(IMPORT_ASSETS, file))
}

/**
 * The IDs of the assets in the part `product`.
 */
export const assetIds = (port: { read: () => Record<string, unknown> }) =>
  ((port.read().product as Model | undefined)?.assets ?? []).map((asset) => asset.id)

/**
 * The file name in the asset folder of the first `bytes` value of an asset, from the map `asset-files.json`.
 */
export const assetFileOf = (assetId: string): string => {
  const map = JSON.parse(readFileSync(resolve(IMPORT_ASSETS, '..', 'asset-files.json'), 'utf8')) as {
    files: { path: string; asset: string }[]
  }
  const found = map.files.find((entry) => entry.asset === assetId)
  if (!found) {
    throw new Error(`The map of the asset files has no entry for ${assetId}.`)
  }
  return found.path.replace(/^assets\//, '')
}
