// @vitest-environment node
// Runs the bytes guide steps 9 and 10 (the routes) with a real `startWorkbench`. The other steps are in
// `start.bytes.guide.live.test.ts` and `start.bytes.guide.restart.test.ts`.
// Limits: the waits of the support (5 s, fetch 3 s, start 6 s). The timeout of each test exceeds the sum of its waits.
// The file stays below 150 s: 65 + 58 s of tests and 2 hooks of 10 s.
import { describe, expect, it } from 'vitest'
import { constructInputs } from '@thrashplay/wishem-construct-manager'
import {
  CACHE,
  H1,
  RING,
  bytesOf,
  constructsOf,
  get,
  partWhen,
  portOf,
  setupBytesGuide,
  within,
} from './test/start-bytes-guide.js'

describe('the test guide: the bytes at the address of the workbench page', () => {
  const guide = setupBytesGuide()

  // Sum: start 6, 2 links 10, play 10, 11 fetches 33.
  it(
    'answers both routes with the headers of the bytes handler, and refuses POST and a foreign origin',
    { timeout: 65000 },
    async () => {
      const workbench = await guide.start()
      const base = workbench.pageUrl
      const hub = await guide.open(portOf(base), '/link')
      await guide.startPlay(hub)
      const stage = await guide.open(portOf(base), '/constructs/play/link')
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

  // Sum: start 6, link 5, play 10, submit 5, wait 5, play 10, 4 fetches 12.
  it('step 10: gives 404 for play after a stop, and 200 after a new start', { timeout: 58000 }, async () => {
    const workbench = await guide.start()
    const base = workbench.pageUrl
    const hub = await guide.open(portOf(base), '/link')
    await guide.startPlay(hub)
    const url = `${base}constructs/play/bytes/${H1}`
    expect((await get(url)).status).toBe(200)
    expect(await within(hub.port.submit(constructInputs.stop('play')), 'play stop')).toMatchObject({ ok: true })
    await partWhen(hub, () => constructsOf(hub).play?.status === 'stopped', 'play stopped')
    const stopped = await get(url)
    expect(stopped.status).toBe(404)
    expect(stopped.headers.get('cache-control')).toBe('no-store')
    await guide.startPlay(hub)
    expect((await get(url)).status).toBe(200)
    expect((await get(`${base}constructs/other/bytes/${H1}`)).status).toBe(404)
  })
})
