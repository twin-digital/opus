// @vitest-environment node
/**
 * Runs the import guide step 8 (a restart keeps the imported asset) with a real `startWorkbench` on port 0.
 * Limits: the waits of the support (5 s, fetch 3 s, start 6 s, stop 5 s). The timeout exceeds the sum of the waits.
 */
import { randomUUID } from 'node:crypto'
import { readFileSync, renameSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import type { Model } from '@thrashplay/wishem-core'
import { IMAGE_BYTES_FIELD } from '@thrashplay/wishem-sample-product'
import {
  H1,
  H2,
  RING,
  RING2,
  STOP_MS,
  addImageAsset,
  bytesOf,
  get,
  hasEntry,
  partWhen,
  portOf,
  postImport,
  setupBytesGuide,
  welcomeSeq,
  within,
} from './test/start-bytes-guide.js'

const hashOf = (state: Record<string, unknown>, assetId: string) =>
  (state.product as Model).assets.find((asset) => asset.id === assetId)?.components[0]?.fields[IMAGE_BYTES_FIELD]

describe('the test guide: a restart keeps an imported asset', () => {
  const guide = setupBytesGuide()

  /**
   * Sum: start 6, link 5, post 3, wait 5, add 5, write 5, stop 5, start 6, link 5, fetch 3, 2 welcomes 10, post 3,
   * wait 5, 2 fetches 6.
   */
  it(
    '8: the asset, its bytes, and a hand edit after a restart, and the same post again adds no entry',
    { timeout: 90000 },
    async () => {
      const first = await guide.start()
      const hub = await guide.open(portOf(first.pageUrl), '/link')
      expect((await postImport(first.pageUrl, 'Gold Ring.png', bytesOf(RING2))).status).toBe(200)
      await partWhen(hub, hasEntry('product-bytes', H2), 'H2 in product-bytes')
      const assetId = `a_${randomUUID()}`
      const wrote = guide.nextWrite('assets/gold-ring.png')
      expect(await addImageAsset(hub, H2, assetId)).toMatchObject({ ok: true })
      await wrote
      await within(first.close(), 'the stop of the first start', STOP_MS)

      const second = await guide.start()
      const base = second.pageUrl
      const page = await guide.open(portOf(base), '/link')
      expect(hashOf(page.port.read(), assetId)).toBe(H2)
      const served = await get(`${base}bytes/${H2}`)
      expect(served.status).toBe(200)
      expect(new Uint8Array(await served.arrayBuffer())).toEqual(bytesOf(RING2))

      const seq = await welcomeSeq(second.linkUrl)
      const again = await postImport(base, 'Gold Ring.png', bytesOf(RING2))
      expect(again.status).toBe(200)
      expect(((await again.json()) as { hash: string }).hash).toBe(H2)
      expect(await welcomeSeq(second.linkUrl)).toBe(seq)

      // A hand edit: a temporary file with a name that starts with `.`, and a rename.
      const assets = join(guide.paths().product, 'assets')
      const edited = partWhen(page, (state) => hashOf(state, assetId) === H1, 'H1 in the asset')
      writeFileSync(join(assets, '.save-gold-ring.png'), Buffer.from(RING, 'base64'))
      renameSync(join(assets, '.save-gold-ring.png'), join(assets, 'gold-ring.png'))
      await edited
      expect(new Uint8Array(readFileSync(join(assets, 'gold-ring.png')))).toEqual(bytesOf(RING))
      expect((await get(`${base}bytes/${H1}`)).status).toBe(200)
    },
  )
})
