// @vitest-environment node
/**
 * Runs the import guide steps 3 (the route and its asset file) and 9 with a real `startWorkbench` on port 0.
 * Limits: the waits of the support (5 s, fetch 3 s, start 6 s). The timeout of each test exceeds the sum of its waits.
 */
import { existsSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { hubInputs } from '@thrashplay/wishem-hub'
import {
  CACHE,
  H1,
  H2,
  RING2,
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

describe('the test guide: the import route of the workbench', () => {
  const guide = setupBytesGuide()

  // Sum: start 6, link 5, wait 5, 2 welcomes 10, 6 fetches 18.
  it(
    '3: a post gives the entry, the part and the blob, and the same post again changes nothing',
    {
      timeout: 50000,
    },
    async () => {
      const workbench = await guide.start()
      const base = workbench.pageUrl
      const hub = await guide.open(portOf(base), '/link')
      const productBefore = JSON.stringify(hub.port.read().product)
      const response = await postImport(base, 'Gold Ring.png', bytesOf(RING2))
      expect(response.status).toBe(200)
      expect(response.headers.get('cache-control')).toBe('no-store')
      expect(await response.json()).toEqual({
        hash: H2,
        entry: { mediaType: 'image/png', size: 70, width: 3, height: 1 },
      })
      await partWhen(hub, hasEntry('product-bytes', H2), 'H2 in product-bytes')
      expect(JSON.stringify(hub.port.read().product)).toBe(productBefore)
      expect(existsSync(join(guide.paths().product, '.wishem', 'blobs', H2))).toBe(true)
      expect(guide.assetFiles()).not.toContain('gold-ring.png')

      const seq = await welcomeSeq(workbench.linkUrl)
      expect((await postImport(base, 'Gold Ring.png', bytesOf(RING2))).status).toBe(200)
      expect(await welcomeSeq(workbench.linkUrl)).toBe(seq)

      const served = await get(`${base}bytes/${H2}`)
      expect(served.status).toBe(200)
      expect(served.headers.get('cache-control')).toBe(CACHE)
      expect(new Uint8Array(await served.arrayBuffer())).toEqual(bytesOf(RING2))
    },
  )

  // Sum: start 6, link 5, post 3, 2 waits 10.
  it('a post with store=workbench keeps the bytes in each byte storage', { timeout: 40000 }, async () => {
    const workbench = await guide.start()
    const base = workbench.pageUrl
    const hub = await guide.open(portOf(base), '/link')
    const productBefore = JSON.stringify(hub.port.read().product)
    const before = guide.assetFiles()
    const response = await get(`${base}import?store=workbench&name=ring.png`, {
      method: 'POST',
      headers: { Origin: base.replace(/\/$/, ''), 'Content-Type': 'image/png' },
      body: bytesOf(RING2),
    })
    expect(response.status).toBe(200)
    expect(await response.json()).toEqual({
      hash: H2,
      entry: { mediaType: 'image/png', size: 70, width: 3, height: 1 },
    })
    await partWhen(hub, hasEntry('bytes', H2), 'H2 in bytes')
    await partWhen(hub, hasEntry('product-bytes', H2), 'H2 in product-bytes')
    expect(existsSync(join(guide.paths().model, '.wishem', 'blobs', H2))).toBe(true)
    expect(existsSync(join(guide.paths().product, '.wishem', 'blobs', H2))).toBe(true)
    expect(JSON.stringify(hub.port.read().product)).toBe(productBefore)
    expect(guide.assetFiles()).toEqual(before)
  })

  // Sum: start 6, link 5, post 3, wait 5, write 5, add 5.
  it('3: add-asset after a post writes exactly assets/gold-ring.png', { timeout: 40000 }, async () => {
    const workbench = await guide.start()
    const hub = await guide.open(portOf(workbench.pageUrl), '/link')
    const before = guide.assetFiles()
    expect((await postImport(workbench.pageUrl, 'Gold Ring.png', bytesOf(RING2))).status).toBe(200)
    await partWhen(hub, hasEntry('product-bytes', H2), 'H2 in product-bytes')
    const wrote = guide.nextWrite('assets/gold-ring.png')
    expect(await addImageAsset(hub, H2)).toMatchObject({ ok: true })
    await wrote
    expect(guide.assetFiles()).toEqual([...before, 'gold-ring.png'].sort())
    expect(new Uint8Array(readFileSync(join(guide.paths().product, 'assets', 'gold-ring.png')))).toEqual(bytesOf(RING2))
  })

  // Sum: start 6, link 5, post 3, wait 5, write 5, add 5.
  it('3: a name with folders gives the same asset file and writes no file outside', { timeout: 40000 }, async () => {
    const workbench = await guide.start()
    const hub = await guide.open(portOf(workbench.pageUrl), '/link')
    const before = guide.assetFiles()
    const folders = readdirSync(guide.paths().folder).sort()
    expect((await postImport(workbench.pageUrl, '../../x/../Gold Ring.png', bytesOf(RING2))).status).toBe(200)
    await partWhen(hub, hasEntry('product-bytes', H2), 'H2 in product-bytes')
    const wrote = guide.nextWrite('assets/gold-ring.png')
    expect(await addImageAsset(hub, H2)).toMatchObject({ ok: true })
    await wrote
    expect(guide.assetFiles()).toEqual([...before, 'gold-ring.png'].sort())
    expect(readdirSync(guide.paths().folder).sort()).toEqual(folders)
  })

  // Sum: start 6, 5 fetches 15.
  it('6: a workbench with no product answers 503', { timeout: 30000 }, async () => {
    const workbench = await guide.start(undefined, { noProduct: true })
    const response = await postImport(workbench.pageUrl, 'Gold Ring.png', bytesOf(RING2))
    expect(response.status).toBe(503)
    expect(await response.json()).toEqual({ error: 'The workbench has no product' })
  })

  // Sum: start 6, 1 fetch 3.
  it('writes the line of the process when put fails, and answers 500', { timeout: 30000 }, async () => {
    const lines: string[] = []
    const workbench = await guide.start(undefined, {
      log: (line) => {
        lines.push(line)
      },
    })
    // A file in the place of `.wishem` makes the write of the blob fail.
    rmSync(join(guide.paths().product, '.wishem'), { recursive: true, force: true })
    writeFileSync(join(guide.paths().product, '.wishem'), '')
    const response = await postImport(workbench.pageUrl, 'Gold Ring.png', bytesOf(RING2))
    expect(response.status).toBe(500)
    expect(lines.filter((line) => line.startsWith('wishem: error: the import failed ('))).toHaveLength(1)
  })

  // Sum: start 6, 5 fetches 15.
  it('9: refuses a missing and a foreign origin and a wrong type, and stores nothing', { timeout: 40000 }, async () => {
    const workbench = await guide.start()
    const base = workbench.pageUrl
    const body = bytesOf(RING2)
    const noOrigin = await get(`${base}import?name=x.png`, {
      method: 'POST',
      headers: { 'Content-Type': 'image/png' },
      body,
    })
    expect(noOrigin.status).toBe(403)
    expect((await postImport(base, 'x.png', body, { Origin: 'https://example.com' })).status).toBe(403)
    expect((await postImport(base, 'x.png', body, { 'Content-Type': 'text/plain' })).status).toBe(415)
    expect((await postImport(base, 'x.png', new TextEncoder().encode('notes'))).status).toBe(415)
    expect(existsSync(join(guide.paths().product, '.wishem', 'blobs', H2))).toBe(false)
  })

  // Sum: start 6, 3 fetches 9.
  it('the page, the list of the views, and the bytes are served as before', { timeout: 30000 }, async () => {
    const workbench = await guide.start()
    const base = workbench.pageUrl
    expect((await get(base)).status).toBe(200)
    expect((await get(`${base}@wishem/product-views.json`)).status).toBe(200)
    expect((await get(`${base}bytes/${H1}`)).status).toBe(200)
    expect((await get(`${base}import`)).status).toBe(405)
  })

  // Sum: start 6, link 5, post 3, wait 5, 2 adds 10, write 5.
  it('7: a refused add-asset leaves the bytes, and a second try adds the asset', { timeout: 50000 }, async () => {
    const workbench = await guide.start()
    const hub = await guide.open(portOf(workbench.pageUrl), '/link')
    const before = guide.assetFiles()
    expect((await postImport(workbench.pageUrl, 'Gold Ring.png', bytesOf(RING2))).status).toBe(200)
    await partWhen(hub, hasEntry('product-bytes', H2), 'H2 in product-bytes')
    const productBefore = JSON.stringify(hub.port.read().product)
    // A hash that has no entry in `product-bytes`: the store refuses.
    const unknown = `sha256-${'0'.repeat(64)}`
    expect(await addImageAsset(hub, unknown)).toMatchObject({ ok: false })
    expect(JSON.stringify(hub.port.read().product)).toBe(productBefore)
    expect(guide.assetFiles()).toEqual(before)
    expect(existsSync(join(guide.paths().product, '.wishem', 'blobs', H2))).toBe(true)
    expect(hasEntry('product-bytes', H2)(hub.port.read())).toBe(true)

    const wrote = guide.nextWrite('assets/gold-ring.png')
    expect(await addImageAsset(hub, H2)).toMatchObject({ ok: true })
    await wrote
    expect(guide.assetFiles()).toEqual([...before, 'gold-ring.png'].sort())
  })

  // Sum: start 6, link 5, welcome 5, post 3, wait 5, rewind 5, fetch 3, add 5, post 3, wait 5, add 5, write 5, fetch 3.
  it(
    '7: a rewind to before product-bytes/add refuses add-asset, and a new post and add-asset import',
    {
      timeout: 70000,
    },
    async () => {
      const workbench = await guide.start()
      const base = workbench.pageUrl
      const hub = await guide.open(portOf(base), '/link')
      const before = guide.assetFiles()
      const seq = await welcomeSeq(workbench.linkUrl)
      expect((await postImport(base, 'Gold Ring.png', bytesOf(RING2))).status).toBe(200)
      await partWhen(hub, hasEntry('product-bytes', H2), 'H2 in product-bytes')
      const rewound = await within(hub.port.submit(hubInputs.rewind(seq)), 'the rewind')
      expect(rewound).toMatchObject({ ok: true })
      expect(hasEntry('product-bytes', H2)(hub.port.read())).toBe(false)
      expect((await get(`${base}bytes/${H2}`)).status).toBe(404)
      const productBefore = JSON.stringify(hub.port.read().product)
      expect(await addImageAsset(hub, H2)).toMatchObject({ ok: false })
      expect(JSON.stringify(hub.port.read().product)).toBe(productBefore)
      expect(guide.assetFiles()).toEqual(before)

      expect((await postImport(base, 'Gold Ring.png', bytesOf(RING2))).status).toBe(200)
      await partWhen(hub, hasEntry('product-bytes', H2), 'H2 in product-bytes')
      const wrote = guide.nextWrite('assets/gold-ring.png')
      expect(await addImageAsset(hub, H2)).toMatchObject({ ok: true })
      await wrote
      expect(guide.assetFiles()).toEqual([...before, 'gold-ring.png'].sort())
      expect((await get(`${base}bytes/${H2}`)).status).toBe(200)
    },
  )
})
