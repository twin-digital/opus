// @vitest-environment node
// Step 7 of the test guide of the change 898: the stage link draws the image of an asset after a restart of the workbench.
// A `connectLink` client of the link of `play` is the page. The React renderer draws it with the view `Sprite`.
// The test proves that the renderer keeps its root element and `img`. jsdom has no Vite client, so a reload by Vite is not tested.
// Limits: the waits of the support (5 s, fetch 3 s, start 6 s, stop 5 s). The timeout exceeds the sum of the waits.
import { collectViews, Renderer } from '@thrashplay/wishem-renderer-react'
import { act, createElement } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest'
import {
  H1,
  H2,
  RING2,
  STOP_MS,
  get,
  partWhen,
  portOf,
  setupBytesGuide,
  within,
  type Page,
} from './test/start-bytes-guide.js'

;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true

const views = collectViews(
  import.meta.glob('../../sample-product/views/react/Sprite.view.json', { eager: true }),
  import.meta.glob('../../sample-product/views/react/Sprite.tsx', { eager: true }),
)

/**
 * The part of the jsdom `JSDOM` object that the test uses.
 */
interface Dom {
  window: { document: unknown; HTMLElement: unknown; close: () => void }
}

describe('the test guide: the stage draws the image after a restart of the workbench', () => {
  const guide = setupBytesGuide()
  let root: Root | undefined
  let dom: Dom | undefined

  // The environment is `node`, because the start of the workbench needs `file:` URLs. A jsdom window serves React.
  beforeAll(async () => {
    const module = 'jsdom' // a name in a variable: jsdom has no type declarations
    const { JSDOM } = (await import(module)) as unknown as { JSDOM: new (html: string, options: object) => Dom }
    dom = new JSDOM('<!doctype html><body></body>', { url: 'http://127.0.0.1/' })
    Object.assign(globalThis, {
      window: dom.window,
      document: dom.window.document,
      HTMLElement: dom.window.HTMLElement,
    })
  })

  afterAll(() => {
    for (const name of ['window', 'document', 'HTMLElement']) {
      Reflect.deleteProperty(globalThis, name)
    }
    dom?.window.close()
  })

  afterEach(() => {
    act(() => {
      root?.unmount()
    })
    root = undefined
  })

  const draw = (stage: Page) => {
    act(() => {
      root?.render(createElement(Renderer, { port: stage.port, views }))
    })
  }

  // Sum: start 6, link 5, play 10, link 5, 2 waits 10, stop 5, start 6, link 5, play 10, link 5, fetch 3.
  it(
    '7: the page keeps its root element, and the image of the new bytes has the address of the workbench',
    {
      timeout: 90000,
    },
    async () => {
      const workbench = await guide.start()
      const pagePort = portOf(workbench.pageUrl)
      const hubPort = portOf(workbench.linkUrl)
      const hub = await guide.open(pagePort, '/link')
      await guide.startPlay(hub)
      const stage = await guide.open(pagePort, '/constructs/play/link')
      const container = document.createElement('div')
      document.body.append(container)
      root = createRoot(container)
      draw(stage)
      const base = `http://127.0.0.1:${String(pagePort)}/constructs/play/bytes/`
      const image = container.querySelector('img')
      expect(image?.getAttribute('src')).toBe(`${base}${H1}`)

      // A new version while the stage is open.
      const applied = partWhen(stage, (state) => JSON.stringify(state.store).includes(H2), 'H2 in the stage')
      guide.save(RING2)
      await act(async () => {
        await applied
      })
      expect(container.querySelector('img')).toBe(image)
      expect(image?.getAttribute('src')).toBe(`${base}${H2}`)

      // The workbench restarts on the same ports: the file holds `RING2`.
      const hubAgain = hub.nextLink()
      const stageAgain = stage.nextLink()
      await within(workbench.close(), 'the stop of the workbench', STOP_MS)
      await guide.start({ page: pagePort, hub: hubPort })
      await within(hubAgain, 'the link of the hub again')
      await guide.startPlay(hub)
      await within(stageAgain, 'the link of the stage again')
      draw(stage)
      expect(container.querySelector('img')).toBe(image)
      expect(image?.getAttribute('src')).toBe(`${base}${H2}`)
      expect((await get(`${base}${H2}`)).status).toBe(200)
      expect(Buffer.from(await (await get(`${base}${H2}`)).arrayBuffer()).equals(Buffer.from(RING2, 'base64'))).toBe(
        true,
      )
    },
  )
})
