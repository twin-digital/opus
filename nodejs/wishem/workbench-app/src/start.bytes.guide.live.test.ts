// @vitest-environment node
// Runs the bytes guide steps 9a and 9b (a new asset file, a rewind) with a real `startWorkbench`.
// Limits: the waits of the support (5 s, fetch 3 s, start 6 s). The timeout of each test exceeds the sum of its waits.
// The file stays below 150 s: 46 + 66 s of tests and 2 hooks of 10 s.
import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { hubInputs } from '@thrashplay/wishem-hub'
import {
  H1,
  H2,
  RING,
  RING2,
  bytesOf,
  get,
  hasEntry,
  partWhen,
  portOf,
  setupBytesGuide,
  welcomeSeq,
  within,
} from './test/start-bytes-guide.js'

describe('the test guide: new bytes at the address of the workbench page', () => {
  const guide = setupBytesGuide()

  // Sum: start 6, link 5, play 10, wait 5, 5 fetches 15.
  it('9a: gives the new bytes at both routes while the page stays open', { timeout: 46000 }, async () => {
    const workbench = await guide.start()
    const base = workbench.pageUrl
    const hub = await guide.open(portOf(base), '/link')
    await guide.startPlay(hub)
    expect(hasEntry('product-bytes', H2)(hub.port.read())).toBe(false)
    const applied = partWhen(hub, hasEntry('product-bytes', H2), 'H2 in product-bytes')
    guide.save(RING2)
    await applied
    for (const route of ['bytes', 'constructs/play/bytes']) {
      for (const hash of [H2, H1]) {
        expect((await get(`${base}${route}/${hash}`)).status).toBe(200)
      }
    }
    const second = await get(`${base}bytes/${H2}`)
    expect(new Uint8Array(await second.arrayBuffer())).toEqual(bytesOf(RING2))
  })

  // Sum: start 6, 2 links 10, play 10, welcome 5, 2 waits 10, rewind 5, write 5, 3 fetches 9.
  it('9b: a rewind of the workbench keeps the bytes at the route of play', { timeout: 66000 }, async () => {
    const workbench = await guide.start()
    const base = workbench.pageUrl
    const hub = await guide.open(portOf(base), '/link')
    await guide.startPlay(hub)
    const stage = await guide.open(portOf(base), '/constructs/play/link')
    const seq = await welcomeSeq(workbench.linkUrl)
    guide.save(RING2)
    await partWhen(hub, hasEntry('product-bytes', H2), 'H2 in product-bytes')
    await partWhen(stage, hasEntry('bytes', H2), 'H2 in play')
    const wrote = guide.nextWrite()
    expect(await within(hub.port.submit(hubInputs.rewind(seq)), 'the rewind')).toMatchObject({ ok: true })
    await wrote
    expect(hasEntry('product-bytes', H2)(hub.port.read())).toBe(false)
    expect((await get(`${base}bytes/${H2}`)).status).toBe(404)
    const play = await get(`${base}constructs/play/bytes/${H2}`)
    expect(play.status).toBe(200)
    expect(new Uint8Array(await play.arrayBuffer())).toEqual(bytesOf(RING2))
    expect((await get(`${base}bytes/${H1}`)).status).toBe(200)
    expect(new Uint8Array(readFileSync(guide.ringFile()))).toEqual(bytesOf(RING))
  })
})
