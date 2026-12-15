// @vitest-environment jsdom
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { parseSidecar, stubViewTools, type InputOutcome } from '@thrashplay/wishem-renderer-react'
import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import Asset from '../stages/views/Asset.js'
import File from '../stages/views/File.js'
import { builtInDefinitions } from './definitions.js'
import { ASSET_FIELDS, ASSET_TYPE, FILE_FIELDS, FILE_TYPE } from './ids.js'

const HASH = `sha256-${'4'.repeat(64)}`
const OTHER = `sha256-${'5'.repeat(64)}`
const bytesUrl = (hash: unknown) => (typeof hash === 'string' ? `/bytes/${hash}` : undefined)

describe('the view of File', () => {
  let container: HTMLDivElement
  let root: Root

  beforeEach(() => {
    ;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true
    container = document.createElement('div')
    document.body.append(container)
    root = createRoot(container)
  })

  afterEach(() => {
    act(() => {
      root.unmount()
    })
    container.remove()
    vi.unstubAllGlobals()
  })

  const draw = (file: string | undefined, outcome?: InputOutcome) => {
    const stub = stubViewTools<{ file: string }>(outcome, { bytesUrl })
    act(() => {
      root.render(<File file={file} wishem={stub.tools} />)
    })
    return stub
  }

  const answer = (status: number, body: unknown) => {
    const fetch = vi.fn((_url: string, _init: RequestInit) => Promise.resolve(Response.json(body, { status })))
    vi.stubGlobal('fetch', fetch)
    return fetch
  }

  const button = () => container.querySelector('button') as HTMLButtonElement
  const input = () => container.querySelector('input[type="file"]') as HTMLInputElement
  const alert = () => container.querySelector('[role="alert"]')?.textContent

  const choose = async (file: globalThis.File) => {
    Object.defineProperty(input(), 'files', { configurable: true, value: [file] })
    await act(async () => {
      input().dispatchEvent(new Event('change', { bubbles: true }))
      // The answer of the route and its body each take a turn.
      await new Promise((resolve) => setTimeout(resolve, 0))
    })
  }

  const ring = () => new globalThis.File(['ring'], 'Gold Ring.png', { type: 'image/png' })

  it('shows the picture of file', () => {
    draw(HASH)
    expect(container.querySelector('img')?.getAttribute('src')).toBe(`/bytes/${HASH}`)
    expect(container.textContent).not.toContain('No file.')
  })

  it('shows No file. with no file', () => {
    draw(undefined)
    expect(container.querySelector('img')).toBeNull()
    expect(container.textContent).toContain('No file.')
  })

  it('opens the file dialog for one file of the import types', () => {
    draw(undefined)
    const click = vi.spyOn(input(), 'click')
    expect(button().textContent).toBe('Choose a file...')
    act(() => {
      button().click()
    })
    expect(click).toHaveBeenCalledOnce()
    expect(input().accept).toBe('image/png,image/jpeg,image/webp')
    expect(input().multiple).toBe(false)
    expect(input().hidden).toBe(true)
  })

  it('sends the file to the import route for the workbench byte storage and sets file', async () => {
    const stub = draw(undefined)
    const fetch = answer(200, { hash: OTHER, entry: {} })
    const file = ring()
    await choose(file)
    expect(fetch).toHaveBeenCalledOnce()
    const [url, init] = fetch.mock.calls[0]
    expect(url).toBe('/import?store=workbench&name=Gold%20Ring.png')
    expect(init).toMatchObject({ method: 'POST', headers: { 'Content-Type': 'image/png' }, body: file })
    expect(stub.calls).toEqual([{ kind: 'setField', name: 'file', value: OTHER }])
    expect(alert()).toBeUndefined()
  })

  it('takes the same file a second time', async () => {
    const stub = draw(undefined)
    answer(200, { hash: OTHER })
    await choose(ring())
    expect(input().value).toBe('')
    await choose(ring())
    expect(stub.calls).toHaveLength(2)
  })

  it.each([
    [415, 'The file is not a PNG, JPEG, or WebP image, or the image is too large.'],
    [413, 'The file has more than 32 MiB.'],
    [400, 'The file name cannot be used.'],
    [408, 'The upload took too long. Try again.'],
    [429, 'The workbench imports other files. Try again.'],
    [503, 'The workbench does not run. Start it, and try again.'],
    [500, 'The workbench did not import the file.'],
  ])('shows the text of the answer %d and changes no field', async (status, text) => {
    const stub = draw(HASH)
    answer(status, { error: 'x' })
    await choose(ring())
    expect(alert()).toBe(text)
    expect(stub.calls).toEqual([])
  })

  it('changes no field for an answer with no hash', async () => {
    const stub = draw(HASH)
    answer(200, { hash: 'nothing' })
    await choose(ring())
    expect(alert()).toBe('The workbench did not import the file.')
    expect(stub.calls).toEqual([])
  })

  it('shows that the connection ended when the request fails', async () => {
    const stub = draw(HASH)
    vi.stubGlobal('fetch', () => Promise.reject(new TypeError('fetch failed')))
    await choose(ring())
    expect(alert()).toBe('The connection to the workbench ended. Try again.')
    expect(stub.calls).toEqual([])
  })

  it('shows that the field is not set when the hub refuses it', async () => {
    draw(HASH, { ok: false, reason: 'invalid', problems: [{ message: 'The hash is not known.' }] })
    answer(200, { hash: OTHER })
    await choose(ring())
    expect(alert()).toBe('The file is not set. The hash is not known.')
  })

  it('is busy while the file goes to the workbench, keeps the focus, and takes no second file', async () => {
    const stub = draw(undefined)
    const ends: ((response: Response) => void)[] = []
    vi.stubGlobal('fetch', () => new Promise<Response>((resolve) => ends.push(resolve)))
    button().focus()
    await choose(ring())
    expect(button().getAttribute('aria-busy')).toBe('true')
    expect(document.activeElement).toBe(button())
    const click = vi.spyOn(input(), 'click')
    act(() => {
      button().click()
    })
    expect(click).not.toHaveBeenCalled()
    await choose(ring())
    expect(ends).toHaveLength(1)
    await act(async () => {
      ends[0](Response.json({ hash: OTHER }))
      await new Promise((resolve) => setTimeout(resolve, 0))
    })
    expect(button().hasAttribute('aria-busy')).toBe(false)
    expect(stub.calls).toHaveLength(1)
  })

  it('has a sidecar that maps the prop file to the field of the stage type File', () => {
    const text = readFileSync(join(import.meta.dirname, '../stages/views/File.view.json'), 'utf8')
    expect(parseSidecar(JSON.parse(text))).toEqual({
      kind: 'react',
      componentType: FILE_TYPE,
      props: { file: FILE_FIELDS.file },
    })
    expect(builtInDefinitions.find(({ id }) => id === FILE_TYPE)?.fields.map(({ id }) => id)).toContain(
      FILE_FIELDS.file,
    )
  })
})

describe('the view of Asset', () => {
  let container: HTMLDivElement
  let root: Root

  beforeEach(() => {
    ;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true
    container = document.createElement('div')
    root = createRoot(container)
  })

  afterEach(() => {
    act(() => {
      root.unmount()
    })
  })

  const draw = (asset: Parameters<typeof Asset>[0]['asset']) => {
    const stub = stubViewTools<{ asset: NonNullable<Parameters<typeof Asset>[0]['asset']> }>(undefined, { bytesUrl })
    act(() => {
      root.render(<Asset asset={asset} wishem={stub.tools} />)
    })
  }

  it('shows the picture and the name of the reference', () => {
    draw([{ image: HASH, notes: { name: 'hero', follows: 'c_1' } }])

    expect(container.querySelector('img')?.getAttribute('src')).toBe(`/bytes/${HASH}`)
    expect(container.textContent).toBe('hero')
  })

  it.each([
    ['no value', undefined],
    ['no item', []],
  ])('shows No asset. with %s', (_, asset) => {
    draw(asset)

    expect(container.querySelector('img')).toBeNull()
    expect(container.textContent).toBe('No asset.')
  })

  it('has a sidecar that maps the prop asset to the field of the stage type Asset', () => {
    const text = readFileSync(join(import.meta.dirname, '..', 'stages', 'views', 'Asset.view.json'), 'utf8')
    const sidecar = parseSidecar(JSON.parse(text))

    expect(sidecar).toMatchObject({ componentType: ASSET_TYPE, props: { asset: ASSET_FIELDS.asset } })
    expect(builtInDefinitions.find(({ id }) => id === ASSET_TYPE)?.fields.map(({ id }) => id)).toContain(
      ASSET_FIELDS.asset,
    )
  })
})
