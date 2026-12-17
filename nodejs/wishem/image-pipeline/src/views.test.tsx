// @vitest-environment jsdom
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { IDLE_TASK, parseSidecar, stubViewTools, type InputOutcome } from '@thrashplay/wishem-renderer-react'
import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import Asset from '../stages/views/Asset.js'
import File from '../stages/views/File.js'
import Generate from '../stages/views/Generate.js'
import { builtInDefinitions } from './definitions.js'
import { ASSET_FIELDS, ASSET_TYPE, FILE_FIELDS, FILE_TYPE, GENERATE_FIELDS, GENERATE_TYPE } from './ids.js'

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

describe('the view of Generate', () => {
  type Props = Parameters<typeof Generate>[0]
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
  })

  const picture = (run: number, number: number) => ({ image: HASH, notes: { run, number } })
  const two = [picture(1, 1), picture(1, 2)]

  const draw = (
    props: Partial<Omit<Props, 'wishem'>> = {},
    { outcome, task }: { outcome?: InputOutcome; task?: 'working' } = {},
  ) => {
    const stub = stubViewTools(outcome, { bytesUrl }, task && { task: { ...IDLE_TASK, status: task } })
    const element = (next: Partial<Omit<Props, 'wishem'>>) => (
      <Generate
        name='Generate'
        prompt='a red ship'
        width={undefined}
        height={undefined}
        count={undefined}
        transparent={undefined}
        references={undefined}
        output={undefined}
        runs={undefined}
        {...next}
        wishem={stub.tools as unknown as Props['wishem']}
      />
    )
    act(() => {
      root.render(element(props))
    })
    return {
      ...stub,
      redraw: (next: Partial<Omit<Props, 'wishem'>>) => {
        act(() => {
          root.render(element(next))
        })
      },
    }
  }

  const field = (label: string) =>
    Array.from(container.querySelectorAll('input')).find(
      (input) => input.labels?.[0]?.textContent === label,
    ) as HTMLInputElement
  const box = (name: string) => container.querySelector(`input[aria-label="${name}"]`) as HTMLInputElement
  const button = (name: string) =>
    Array.from(container.querySelectorAll('button')).find((each) => each.textContent === name) as HTMLButtonElement
  const statuses = () => Array.from(container.querySelectorAll('[role="status"]')).map((each) => each.textContent)
  const type = (input: HTMLInputElement, value: string) => {
    act(() => {
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')?.set?.call(input, value)
      input.dispatchEvent(new Event('input', { bubbles: true }))
    })
  }
  const leave = async (input: HTMLInputElement) => {
    await act(async () => {
      input.focus()
      input.blur()
      await Promise.resolve()
    })
  }
  const press = async (element: HTMLElement) => {
    await act(async () => {
      element.click()
      await Promise.resolve()
    })
  }

  it('has the fields of the settings, with the defaults of an empty one', () => {
    draw({ prompt: undefined })
    expect(field('Prompt').value).toBe('')
    expect(field('Width').value).toBe('')
    expect(field('Height').value).toBe('')
    expect(field('Number of pictures').value).toBe('')
    expect(box('Transparent background').checked).toBe(true)
  })

  it('shows the values of the settings', () => {
    draw({ width: 64, height: 32, count: 4, transparent: false })
    expect(field('Prompt').value).toBe('a red ship')
    expect(field('Width').value).toBe('64')
    expect(field('Height').value).toBe('32')
    expect(field('Number of pictures').value).toBe('4')
    expect(box('Transparent background').checked).toBe(false)
  })

  it('sets the prompt one time when the person leaves the field', async () => {
    const stub = draw({ prompt: undefined })
    type(field('Prompt'), 'a ship')
    await leave(field('Prompt'))
    await leave(field('Prompt'))
    expect(stub.calls).toEqual([{ kind: 'setField', name: 'prompt', value: 'a ship' }])
  })

  it('sets a field one time for Enter and then a leave', async () => {
    const stub = draw()
    type(field('Width'), '64')
    await act(async () => {
      field('Width').dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }))
      await Promise.resolve()
    })
    await leave(field('Width'))
    expect(stub.calls).toEqual([{ kind: 'setField', name: 'width', value: 64 }])
  })

  it.each([
    ['Height', 'height'],
    ['Number of pictures', 'count'],
  ])('sets the number of %s', async (label, name) => {
    const stub = draw()
    type(field(label), '8')
    await leave(field(label))
    expect(stub.calls).toEqual([{ kind: 'setField', name, value: 8 }])
  })

  it('sends nothing with no change, and goes back to the value for a text that is no number', async () => {
    const stub = draw({ width: 64 })
    await leave(field('Width'))
    type(field('Width'), 'wide')
    await leave(field('Width'))
    expect(field('Width').value).toBe('64')
    type(field('Width'), '')
    await leave(field('Width'))
    expect(field('Width').value).toBe('64')
    expect(stub.calls).toEqual([])
  })

  it('sets transparent', async () => {
    const stub = draw()
    await press(box('Transparent background'))
    expect(stub.calls).toEqual([{ kind: 'setField', name: 'transparent', value: false }])
  })

  it('shows that a field is not saved when the hub refuses it, and keeps the text', async () => {
    draw({}, { outcome: { ok: false, reason: 'invalid', problems: [{ message: 'The value is not valid.' }] } })
    type(field('Prompt'), 'a ship')
    await leave(field('Prompt'))
    expect(container.querySelector('[role="alert"]')?.textContent).toBe('Not saved. The value is not valid.')
    expect(field('Prompt').value).toBe('a ship')
  })

  it.each([
    ['four pictures of 64 by 64', { count: 4 }, 'About $0.03 for 4 pictures'],
    ['one picture, at least one cent', {}, 'About $0.01 for 1 picture'],
    ['a reference', { references: [{ image: HASH, notes: { name: 'hero' } }] }, 'About $0.08 for 1 picture'],
  ])('shows the price of a run: %s', (_, props, text) => {
    draw(props)
    expect(statuses()).toContain(text)
  })

  it('shows that the price is not known for a size with no row', () => {
    draw({ width: 96, height: 96 })
    expect(statuses()).toContain('The price is not known.')
  })

  it.each([
    ['no value', undefined],
    ['an empty text', ''],
    ['only spaces', '  '],
  ])('shows Write a prompt. in place of the price with %s as the prompt', (_, prompt) => {
    draw({ prompt, count: 4, runs: two })
    expect(statuses()).toEqual(['Write a prompt.', 'About $0.32 for 4 pictures'])
  })

  it('shows Write a prompt. with an empty prompt, also for a size with no price', () => {
    draw({ prompt: '', width: 96, height: 96 })
    expect(statuses()[0]).toBe('Write a prompt.')
  })

  it('shows the price of a refine next to Refine, for each picture of the count', () => {
    draw({ count: 4, runs: two })
    expect(button('Refine').parentElement?.textContent).toContain('About $0.32 for 4 pictures')
  })

  it('shows Generate more only with a picture in the output, and sends run with add', async () => {
    const stub = draw({ output: [] })
    expect(button('Generate more')).toBeUndefined()
    stub.redraw({ output: two, runs: two })
    await press(button('Generate more'))
    expect(stub.calls).toEqual([{ kind: 'send', name: 'run', values: { add: true } }])
  })

  it('shows each picture of runs with its check box of a refine', () => {
    draw({ name: 'Ship', runs: [picture(1, 1), picture(2, 1)] })
    expect(box('Refine from Ship 1.1').checked).toBe(false)
    expect(box('Refine from Ship 2.1').checked).toBe(false)
    expect(container.querySelectorAll('img')).toHaveLength(2)
  })

  it('sends run with refine and instructions', async () => {
    const stub = draw({ runs: two })
    await press(box('Refine from Generate 1.2'))
    type(field('Instructions'), 'longer wings')
    await press(button('Refine'))
    expect(stub.calls).toEqual([
      { kind: 'send', name: 'run', values: { refine: 'Generate 1.2', instructions: 'longer wings' } },
    ])
  })

  it('sends the labels of two pictures in the order of the runs', async () => {
    const stub = draw({ runs: two })
    await press(box('Refine from Generate 1.2'))
    await press(box('Refine from Generate 1.1'))
    type(field('Instructions'), 'red')
    await press(button('Refine'))
    expect(stub.calls).toEqual([
      { kind: 'send', name: 'run', values: { refine: 'Generate 1.1\nGenerate 1.2', instructions: 'red' } },
    ])
  })

  it('disables Refine with no selected picture or no instructions', async () => {
    draw({ runs: two })
    expect(button('Refine').disabled).toBe(true)
    type(field('Instructions'), 'red')
    expect(button('Refine').disabled).toBe(true)
    await press(box('Refine from Generate 1.1'))
    expect(button('Refine').disabled).toBe(false)
    type(field('Instructions'), '  ')
    expect(button('Refine').disabled).toBe(true)
    type(field('Instructions'), 'red')
    await press(box('Refine from Generate 1.1'))
    expect(button('Refine').disabled).toBe(true)
  })

  it('disables Refine and Generate more while the task works', async () => {
    draw({ runs: two, output: two }, { task: 'working' })
    await press(box('Refine from Generate 1.1'))
    type(field('Instructions'), 'red')
    expect(button('Refine').disabled).toBe(true)
    expect(button('Generate more').disabled).toBe(true)
  })

  it('shows the problem of a refused send', async () => {
    draw({ output: two }, { outcome: { ok: false, reason: 'not-permitted', problems: [{ message: 'No.' }] } })
    await press(button('Generate more'))
    expect(container.querySelector('[role="alert"]')?.textContent).toBe('Not started. No.')
  })

  it('has a sidecar that maps each prop to the field of the stage type Generate', () => {
    const text = readFileSync(join(import.meta.dirname, '..', 'stages', 'views', 'Generate.view.json'), 'utf8')
    const sidecar = parseSidecar(JSON.parse(text))

    const names = ['name', 'prompt', 'width', 'height', 'count', 'transparent', 'references', 'output', 'runs'] as const
    expect(sidecar).toEqual({
      kind: 'react',
      componentType: GENERATE_TYPE,
      props: Object.fromEntries(names.map((name) => [name, GENERATE_FIELDS[name]])),
    })
    const fields = builtInDefinitions.find(({ id }) => id === GENERATE_TYPE)?.fields.map(({ id }) => id)
    expect(fields).toEqual(expect.arrayContaining(names.map((name) => GENERATE_FIELDS[name])))
  })
})
