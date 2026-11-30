import type { Component, FieldValue } from '@thrashplay/wishem-core'
import { stubViewTools, type StubImages, type ViewTools } from '@thrashplay/wishem-renderer-react'
import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, describe, expect, it } from 'vitest'
import { IMAGE_BYTES_FIELD, IMAGE_TYPE, SPRITE_IMAGE_FIELD, SPRITE_TYPE } from '../../src/index.js'
import sidecar from './Sprite.view.json' with { type: 'json' }
import Sprite from './Sprite.js'
import source from './Sprite.tsx?raw'

;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true

const H1 = 'sha256-e10544b438d900eec0fafef3aac64a68857cd189e4ba24d0a84985931bcdd228'
const H2 = 'sha256-41ac191451363711c1db22216e91eed834d33e80357885581766ab2ffc2007d0'

/** The prop `image` is the hash: the stub gives an `Image` component with this hash. */
const imagesOf = (base: string): StubImages => ({
  assetComponent: (asset: FieldValue | undefined, type: string): Component | undefined =>
    typeof asset === 'string' && asset.startsWith('sha256-') && type === IMAGE_TYPE ?
      { id: 'c_x', type, enabled: true, fields: { [IMAGE_BYTES_FIELD]: asset } }
    : undefined,
  bytesUrl: (hash) => (typeof hash === 'string' ? `${base}/bytes/${hash}` : undefined),
})

const toolsOf = (base: string): ViewTools => stubViewTools(undefined, imagesOf(base)).tools

let root: Root | undefined
let host: HTMLElement

const render = (image: string | undefined, wishem: ViewTools) => {
  act(() => {
    root?.render(<Sprite image={image} wishem={wishem} />)
  })
}

const start = () => {
  host = document.createElement('div')
  document.body.append(host)
  root = createRoot(host)
}

const img = () => host.querySelector('img')
const fail = (element: HTMLImageElement) => {
  act(() => {
    element.dispatchEvent(new Event('error'))
  })
}

afterEach(() => {
  act(() => root?.unmount())
  root = undefined
  document.body.innerHTML = ''
})

describe('The React view Sprite draws the image of an asset', () => {
  it('The image', () => {
    start()
    render(H1, toolsOf('http://a'))
    expect(host.querySelectorAll('img')).toHaveLength(1)
    const element = img()
    expect(element?.getAttribute('src')).toBe(`http://a/bytes/${H1}`)
    expect(element?.getAttribute('alt')).toBe('')
    expect(element?.style.maxWidth).toBe('100%')
    expect(element?.style.position).toBe('relative')
    expect(element?.style.display).toBe('block')
  })

  it('A new version of the image keeps the same element', () => {
    start()
    const tools = toolsOf('http://a')
    render(H1, tools)
    const first = img()
    render(H2, tools)
    expect(img()).toBe(first)
    expect(first?.getAttribute('src')).toBe(`http://a/bytes/${H2}`)
  })

  it('An image that does not load', () => {
    start()
    const link1 = toolsOf('http://a')
    render(H1, link1)
    const first = img()
    render(H2, link1)
    expect(img()).toBe(first)
    fail(img()!)
    expect(img()).toBeNull()
    render(H1, link1)
    expect(img()?.getAttribute('src')).toBe(`http://a/bytes/${H1}`)
    render(H2, link1)
    expect(img()).toBeNull()
    render(H2, toolsOf('http://a'))
    expect(img()?.getAttribute('src')).toBe(`http://a/bytes/${H2}`)
  })

  it('An image of a new link that fails draws nothing again', () => {
    start()
    render(H2, toolsOf('http://a'))
    fail(img()!)
    render(H2, toolsOf('http://a'))
    fail(img()!)
    expect(img()).toBeNull()
  })

  it('A relative URL fails and stays hidden', () => {
    start()
    const tools = toolsOf('/constructs/play')
    render(H1, tools)
    fail(img()!)
    expect(img()).toBeNull()
    render(H1, tools)
    expect(img()).toBeNull()
  })

  it('An asset with no image', () => {
    start()
    render(undefined, toolsOf('http://a'))
    expect(host.innerHTML).toBe('')
    render('a_missing', toolsOf('http://a'))
    expect(host.innerHTML).toBe('')
    render(H1, stubViewTools().tools)
    expect(host.innerHTML).toBe('')
    const noHash = stubViewTools(undefined, {
      assetComponent: () => ({ id: 'c_x', type: IMAGE_TYPE, enabled: true, fields: {} }),
      bytesUrl: imagesOf('http://a').bytesUrl,
    }).tools
    render(H1, noHash)
    expect(host.innerHTML).toBe('')
  })
})

describe('the sidecar and the source', () => {
  it('has the IDs of ids.ts as literals', () => {
    expect(sidecar).toEqual({ kind: 'react', componentType: SPRITE_TYPE, props: { image: SPRITE_IMAGE_FIELD } })
    expect(source).toContain(`'${IMAGE_TYPE}'`)
    expect(source).toContain(`'${IMAGE_BYTES_FIELD}'`)
  })

  it('imports only React and types', () => {
    const specifiers = [...source.matchAll(/^import\s+(type\s+)?[^'"]*from\s+['"]([^'"]+)['"]/gm)]
    expect(specifiers.length).toBeGreaterThan(0)
    for (const [, isType, specifier] of specifiers) {
      if (isType === undefined) {
        expect(specifier).toBe('react')
      }
    }
  })
})
