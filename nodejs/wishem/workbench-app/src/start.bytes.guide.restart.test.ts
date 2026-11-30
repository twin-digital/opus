// @vitest-environment node
// Runs the bytes guide step 9c (a restart of the workbench) with a real `startWorkbench`.
// Limits: the waits of the support (5 s, fetch 3 s, start 6 s, stop 5 s). The timeout exceeds the sum of the waits.
import { describe, expect, it } from 'vitest'
import {
  H1,
  H2,
  RING,
  RING2,
  STOP_MS,
  get,
  hasEntry,
  partWhen,
  portOf,
  setupBytesGuide,
  within,
} from './test/start-bytes-guide.js'

describe('the test guide: the bytes after a restart of the workbench', () => {
  const guide = setupBytesGuide()

  // Sum: start 6, link 5, play 10, 3 waits 15, stop 5, start 6, 3 fetches 9, play 10.
  it(
    '9c: after a restart of the workbench the page connects again, and an old hash gives 404',
    { timeout: 72000 },
    async () => {
      let workbench = await guide.start()
      const pagePort = portOf(workbench.pageUrl)
      const hubPort = portOf(workbench.linkUrl)
      const hub = await guide.open(pagePort, '/link')
      await guide.startPlay(hub)
      const applied2 = partWhen(
        hub,
        (state) => hasEntry('product-bytes', H2)(state) && JSON.stringify(state.product).includes(H2),
        'H2 as the value',
      )
      guide.save(RING2)
      await applied2
      const applied1 = partWhen(hub, (state) => JSON.stringify(state.product).includes(H1), 'H1 as the value')
      guide.save(RING)
      await applied1
      const again = hub.nextLink()
      await within(workbench.close(), 'the stop of the workbench', STOP_MS)
      workbench = await guide.start({ page: pagePort, hub: hubPort })
      await within(again, 'the link again')
      const base = workbench.pageUrl
      expect((await get(`${base}bytes/${H1}`)).status).toBe(200)
      expect((await get(`${base}bytes/${H2}`)).status).toBe(404)
      await guide.startPlay(hub)
      expect((await get(`${base}constructs/play/bytes/${H1}`)).status).toBe(200)
    },
  )
})
