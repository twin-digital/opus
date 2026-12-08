// @vitest-environment jsdom
import { existsSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const mocks = vi.hoisted(() => ({
  views: { marker: 'views' },
  inputMap: { marker: 'input map' },
  props: [] as { url: string; createSocket: (url: string) => unknown; views: unknown; inputMaps: unknown }[],
}))

vi.mock('./virtual-views.stub.js', () => ({ default: mocks.views }))
vi.mock('./virtual-input-maps.stub.js', () => ({
  default: { maps: [{ name: 'Runner', map: mocks.inputMap }], problems: [] },
}))
vi.mock('./ProductPage.js', () => ({
  ProductPage: (props: (typeof mocks.props)[number]) => {
    mocks.props.push(props)
    return null
  },
}))

const load = async () => {
  vi.resetModules()
  await import('./main.js')
}

describe('main of the page', () => {
  beforeEach(() => {
    ;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = false
    mocks.props.length = 0
    document.body.innerHTML = '<div id="root"></div>'
  })

  afterEach(() => {
    vi.unstubAllGlobals()
  })

  const drawn = async () => {
    await load()
    await vi.waitFor(() => {
      expect(mocks.props).toHaveLength(1)
    })
    return mocks.props[0]
  }

  it.each([
    ['http:', 'ws:'],
    ['https:', 'wss:'],
  ])(
    'gives the page at %s the link address with %s, the host with its port, and the path /link',
    async (protocol, scheme) => {
      vi.stubGlobal('location', { protocol, host: 'product.test:4770', hostname: 'product.test' })

      const props = await drawn()

      expect(props.url).toBe(`${scheme}//product.test:4770/link`)
    },
  )

  it('gives the views of the product, and a function that opens a WebSocket at an address', async () => {
    const sockets: string[] = []
    class FakeSocket {
      readonly address: string
      constructor(address: string) {
        this.address = address
        sockets.push(address)
      }
    }
    vi.stubGlobal('WebSocket', FakeSocket)

    const props = await drawn()
    const socket = props.createSocket('ws://x.test/link')

    expect(props.views).toBe(mocks.views)
    expect(socket).toBeInstanceOf(FakeSocket)
    expect(sockets).toEqual(['ws://x.test/link'])
  })

  it('gives the page the maps of the input map table', async () => {
    const props = await drawn()

    expect(props.inputMaps).toEqual([mocks.inputMap])
  })

  it('draws nothing when the page has no element root', async () => {
    document.body.innerHTML = ''

    await load()
    // eslint-disable-next-line wishem/no-fixed-wait -- a quiet window: the test proves that nothing happens
    await new Promise((resolve) => setTimeout(resolve, 20))

    expect(mocks.props).toEqual([])
  })
})

describe('index.html of the page', () => {
  const html = readFileSync(join(import.meta.dirname, 'index.html'), 'utf8')
  const parsed = new DOMParser().parseFromString(html, 'text/html')

  it('has the element root, the title Wishem, and the script main.tsx', () => {
    expect(parsed.getElementById('root')).not.toBeNull()
    expect(parsed.title).toBe('Wishem')
    const script = parsed.querySelector('script[type="module"]')
    expect(script?.getAttribute('src')).toBe('./main.tsx')
    expect(existsSync(join(import.meta.dirname, 'main.tsx'))).toBe(true)
    expect(parsed.documentElement.lang).toBe('en')
    expect(parsed.querySelector('meta[name="viewport"]')?.getAttribute('content')).toContain('width=device-width')
  })

  it('styles the views as a wrapping row and hides an empty status', () => {
    const css = parsed.querySelector('style')?.textContent ?? ''

    expect(css).toMatch(/#root-views\s*\{[^}]*display:\s*flex;[^}]*flex-wrap:\s*wrap;/)
    expect(css).toMatch(/#status:empty\s*\{[^}]*display:\s*none;/)
  })
})
