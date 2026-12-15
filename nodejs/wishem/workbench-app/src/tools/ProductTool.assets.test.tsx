import type { ByteEntry, Model } from '@thrashplay/wishem-core'
import { byteIndexInputs, createByteIndex, createStore, storeInputs } from '@thrashplay/wishem-core'
import { createHub, type Hub, type Port } from '@thrashplay/wishem-hub'
import { builtInDefinitions, PIPELINE_TYPE } from '@thrashplay/wishem-image-pipeline'
import type { InputPort } from '@thrashplay/wishem-renderer-react'
import {
  IMAGE_BYTES_FIELD,
  IMAGE_TYPE,
  SAMPLE_ENTITY,
  SPRITE_IMAGE_FIELD,
  SPRITE_TYPE,
} from '@thrashplay/wishem-sample-product'
import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { ProductTool } from './ProductTool.js'
import type { PagePort } from './page-port.js'
import { pressElement } from '../test/press.js'
import { useRender } from '../test/render.js'
import { comp } from '../test/components.js'
import { stubShowModal } from '../test/dialog.js'
import { pressAndSettle, typeInto } from '../test/drive.js'
import { imagePage, stubStorage } from '../test/image-drive.js'
import { Page } from '../Page.js'
import { collectAppViews } from '../views.js'
import { STAGE_OFF } from '../test/stage.js'

const H1 = `sha256-${'1'.repeat(64)}`
const H2 = `sha256-${'2'.repeat(64)}`
const ASSET_1 = 'a_5f0e1d2c-3b4a-4c5d-9e8f-7a6b5c4d3e2f'
const ASSET_2 = 'a_77aa12bc-3b4a-4c5d-9e8f-7a6b5c4d3e2f'
const STORE_ASSET = 'a_99aa12bc-3b4a-4c5d-9e8f-7a6b5c4d3e2f'
const SPRITE_ENTITY = 'e_5f0c1d2e-aaaa-4bbb-8ccc-0123456789ab'

const definitions: Model['definitions'] = [
  {
    id: IMAGE_TYPE,
    label: 'Image',
    fields: [{ id: IMAGE_BYTES_FIELD, label: 'bytes', type: 'bytes', accept: ['image/*'] }],
  },
  {
    id: SPRITE_TYPE,
    label: 'Sprite',
    fields: [{ id: SPRITE_IMAGE_FIELD, label: 'image', type: 'asset' }],
  },
]
const imageAsset = (id: string, hash: string): Model['assets'][number] => ({
  id,
  enabled: true,
  components: [{ id: `c_${id.slice(2)}`, type: IMAGE_TYPE, enabled: true, fields: { [IMAGE_BYTES_FIELD]: hash } }],
})
const spriteComponent = comp(SPRITE_ENTITY, SPRITE_TYPE, { [SPRITE_IMAGE_FIELD]: ASSET_1 })
const productModel: Model = {
  definitions,
  assets: [imageAsset(ASSET_1, H1)],
  entities: [
    { id: SPRITE_ENTITY, enabled: true, components: [spriteComponent] },
    { id: SAMPLE_ENTITY, enabled: true, components: [] },
  ],
}
const EMPTY: Model = { definitions: [], entities: [], assets: [] }
const WAIT = { timeout: 2000 }
const WIDTH_FIELD = 'fld_11111111-1111-4111-8111-111111111111'
const HEIGHT_FIELD = 'fld_22222222-2222-4222-8222-222222222222'

const urlOf = (hash: string) => `/bytes-of-test-1/${hash}`
const otherUrlOf = (hash: string) => `/bytes-of-test-2/${hash}`

/**
 * A port that throws when the page reads a byte index.
 */
const portOf = (output: Port, bytesUrl: (hash: string) => string): PagePort => ({
  read: () =>
    new Proxy(output.read(), {
      get: (target, key) => {
        if (key === 'bytes' || key === 'product-bytes') {
          throw new Error(`The page read the part ${key}.`)
        }
        return Reflect.get(target, key) as unknown
      },
    }),
  subscribe: (listener) => output.subscribe(listener),
  bytesUrl,
})

describe('ProductTool, the assets section', () => {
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

  const setup = (product: Model = productModel, workbench: Model = EMPTY) => {
    const hub: Hub = createHub({
      subsystems: [createStore({ model: workbench }), createStore({ id: 'product', model: product })],
    })
    hub.start()
    const output = hub.attach({ id: 'screen', kind: 'output' })
    const other = hub.attach({ id: 'other', kind: 'input' })
    return { hub, output, other }
  }
  const draw = (port: PagePort) => {
    act(() => {
      root.render(<ProductTool port={port} input={undefined} stage={STAGE_OFF} />)
    })
  }
  const section = () => container.querySelector<HTMLElement>('section[aria-label="Assets"]')
  const entries = () => Array.from(section()?.querySelectorAll('li') ?? [])
  const uses = () => entries().map((item) => item.querySelector('[data-asset-uses]')?.textContent)
  const send = async (port: Port, input: Parameters<Port['submit']>[0]) => {
    await act(async () => {
      expect(await port.submit(input)).toMatchObject({ ok: true })
    })
  }
  const choose = (name: string) => {
    const label = Array.from(container.querySelectorAll('label')).find((candidate) => candidate.textContent === 'Model')
    pressElement(label?.control as HTMLButtonElement)
    pressElement(
      Array.from(document.querySelectorAll('[role="option"]')).find((option) => option.textContent === name) as Element,
    )
  }
  const setImage = (asset: string) =>
    storeInputs('product').setField({ component: spriteComponent.id, field: SPRITE_IMAGE_FIELD, value: asset })

  it('shows the assets of the product below the entity list', () => {
    const { output } = setup()
    draw(portOf(output, urlOf))
    const found = section()
    expect(found).not.toBeNull()
    expect(container.querySelector('nav')?.compareDocumentPosition(found as Node)).toBe(
      Node.DOCUMENT_POSITION_FOLLOWING,
    )
    expect(found?.hasAttribute('data-assets')).toBe(true)
    expect(entries()).toHaveLength(1)
    expect(entries()[0]?.textContent).toContain('Image')
    expect(entries()[0]?.textContent).toContain('a_5f0e1d2c')
    expect(uses()).toEqual(['1 use'])
    expect(entries()[0]?.querySelector('img')?.getAttribute('src')).toBe(urlOf(H1))
  })

  it('shows the assets of the workbench with the model Workbench', () => {
    const { output } = setup(productModel, { definitions, assets: [imageAsset(STORE_ASSET, H2)], entities: [] })
    draw(portOf(output, urlOf))
    choose('Workbench (tools)')
    expect(entries()).toHaveLength(1)
    expect(entries()[0]?.textContent).toContain('a_99aa12bc')
    expect(entries()[0]?.querySelector('img')?.getAttribute('src')).toBe(urlOf(H2))
    choose('Game')
    expect(entries()[0]?.textContent).toContain('a_5f0e1d2c')
  })

  it('shows the zero state when the model has no asset', () => {
    const { output } = setup()
    draw(portOf(output, urlOf))
    choose('Workbench (tools)')
    expect(entries()).toHaveLength(0)
    expect(section()?.textContent).toContain('No assets yet.')
  })

  it('changes the uses after an input of a different client', async () => {
    const { output, other } = setup()
    draw(portOf(output, urlOf))
    expect(uses()).toEqual(['1 use'])
    await send(other, storeInputs('product').addAsset({ id: ASSET_2, enabled: true, components: [] }))
    expect(uses()).toEqual(['1 use', '0 uses'])
    await send(other, setImage(ASSET_2))
    expect(uses()).toEqual(['0 uses', '1 use'])
    await send(other, setImage(ASSET_1))
    await send(other, storeInputs('product').removeAsset(ASSET_2))
    expect(uses()).toEqual(['1 use'])
  })

  it('loads a failed image again for a new port', () => {
    const { output } = setup()
    draw(portOf(output, urlOf))
    act(() => {
      entries()[0]?.querySelector('img')?.dispatchEvent(new Event('error'))
    })
    expect(entries()[0]?.querySelector('img')).toBeNull()
    expect(entries()[0]?.textContent).toContain('not shown')
    draw(portOf(output, otherUrlOf))
    expect(entries()[0]?.querySelector('img')?.getAttribute('src')).toBe(otherUrlOf(H1))
  })

  it('keeps the focus in the section when the selected entity is removed', async () => {
    const { output, other } = setup()
    draw(portOf(output, urlOf))
    act(() => {
      container.querySelector<HTMLButtonElement>('nav li button')?.click()
    })
    expect(container.querySelector('nav [aria-current="true"]')).not.toBeNull()
    const item = entries()[0]
    item.tabIndex = -1
    act(() => {
      item.focus()
    })
    expect(document.activeElement).toBe(item)
    await send(other, storeInputs('product').removeEntity(SPRITE_ENTITY))
    expect(container.querySelector('nav [aria-current="true"]')).toBeNull()
    expect(document.activeElement).toBe(item)
  })
})

describe('ProductTool, the selection of an asset', () => {
  let container: HTMLDivElement
  let root: Root

  const RING: ByteEntry = { mediaType: 'image/png', size: 75, width: 2, height: 2 }
  const WIDE: ByteEntry = { mediaType: 'image/png', size: 70, width: 3, height: 1 }
  const H3 = `sha256-${'3'.repeat(64)}`
  const model: Model = {
    definitions,
    assets: [imageAsset(ASSET_1, H1), imageAsset(ASSET_2, H2)],
    entities: [{ id: SPRITE_ENTITY, enabled: true, components: [spriteComponent] }],
  }
  const workbench: Model = { definitions, assets: [imageAsset(STORE_ASSET, H3)], entities: [] }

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

  const setup = (bytes: Record<string, ByteEntry> = {}) => {
    const hub: Hub = createHub({
      subsystems: [
        createByteIndex({ id: 'bytes', entries: { [H3]: RING } }),
        createByteIndex({ id: 'product-bytes', entries: bytes }),
        createStore({ model: workbench }),
        createStore({ id: 'product', model }),
      ],
    })
    hub.start()
    const output = hub.attach({ id: 'screen', kind: 'output' })
    const input = hub.attach({ id: 'screen-input', kind: 'input' })
    const other = hub.attach({ id: 'other', kind: 'input' })
    return { hub, output, input, other }
  }
  const draw = (output: Port, input: Port | undefined, onSelection?: (selection: readonly string[]) => void) => {
    act(() => {
      root.render(
        <ProductTool
          port={{ read: output.read, subscribe: output.subscribe, bytesUrl: urlOf }}
          input={input}
          stage={STAGE_OFF}
          onSelection={onSelection}
        />,
      )
    })
  }
  const options = () => Array.from(container.querySelectorAll<HTMLElement>('[data-assets] [role="option"]'))
  const entityItems = () => Array.from(container.querySelectorAll<HTMLButtonElement>('nav li button'))
  const facts = () => container.querySelector('dl')?.textContent
  const checkbox = (name: string) => container.querySelector<HTMLInputElement>(`input[aria-label="${name}"]`)
  const choose = (name: string) => {
    const label = Array.from(container.querySelectorAll('label')).find((candidate) => candidate.textContent === 'Model')
    pressElement(label?.control as HTMLButtonElement)
    pressElement(
      Array.from(document.querySelectorAll('[role="option"]')).find((option) => option.textContent === name) as Element,
    )
  }
  const submit = async (port: Port, change: Parameters<Port['submit']>[0]) => {
    await act(async () => {
      expect(await port.submit(change)).toMatchObject({ ok: true })
    })
  }

  it('holds one selection: an asset replaces an entity, and an entity replaces an asset', () => {
    const { output, input } = setup()
    draw(output, input)
    act(() => {
      entityItems()[0]?.click()
    })
    expect(entityItems()[0]?.getAttribute('aria-current')).toBe('true')
    pressElement(options()[1])
    expect(entityItems()[0]?.getAttribute('aria-current')).toBeNull()
    expect(options().map((option) => option.getAttribute('aria-selected'))).toEqual(['false', 'true'])
    expect(container.querySelector('input[aria-label="Asset enabled"]')).not.toBeNull()
    act(() => {
      entityItems()[0]?.click()
    })
    expect(options().map((option) => option.getAttribute('aria-selected'))).toEqual(['false', 'false'])
    expect(entityItems()[0]?.getAttribute('aria-current')).toBe('true')
    expect(container.querySelector('input[aria-label="Entity enabled"]')).not.toBeNull()
  })

  it('reports the selection of an entity, and an empty selection for an asset', () => {
    const { output, input } = setup()
    const onSelection = vi.fn<(selection: readonly string[]) => void>()
    draw(output, input, onSelection)
    act(() => {
      entityItems()[0]?.click()
    })
    expect(onSelection.mock.calls.at(-1)?.[0]).toEqual([`product:${SPRITE_ENTITY}`])
    pressElement(options()[0])
    expect(onSelection.mock.calls.at(-1)?.[0]).toEqual([])
  })

  it('clears the selection of an asset with a change of the select Model', () => {
    const { output, input } = setup()
    draw(output, input)
    pressElement(options()[0])
    expect(checkbox('Asset enabled')).not.toBeNull()
    choose('Workbench (tools)')
    expect(checkbox('Asset enabled')).toBeNull()
    expect(container.textContent).toContain('Select an entity or an asset to change it.')
    expect(options().map((option) => option.getAttribute('aria-selected'))).toEqual(['false'])
  })

  it('clears the selection of a removed asset and moves the focus to the asset list', async () => {
    const { output, input, other } = setup()
    draw(output, input)
    pressElement(options()[1])
    const field = Array.from(container.querySelectorAll<HTMLInputElement>('input[type="text"]')).find(
      (element) => element.labels?.[0]?.textContent === 'bytes',
    )
    act(() => {
      field?.focus()
    })
    expect(document.activeElement).toBe(field)
    await submit(other, storeInputs('product').removeAsset(ASSET_2))
    expect(container.textContent).toContain('Select an entity or an asset to change it.')
    expect(options()).toHaveLength(1)
    expect(document.activeElement).toBe(options()[0])
  })

  it('does not move the focus when the focus is not in the inspector', async () => {
    const { output, input, other } = setup()
    draw(output, input)
    pressElement(options()[1])
    act(() => {
      entityItems()[0]?.focus()
    })
    await submit(other, storeInputs('product').removeAsset(ASSET_2))
    expect(document.activeElement).toBe(entityItems()[0])
  })

  it('shows unknown, then the facts of a late entry of product-bytes with no reload', async () => {
    const { output, input, other } = setup()
    draw(output, input)
    pressElement(options()[0])
    expect(facts()).toContain('unknown')
    await submit(other, byteIndexInputs('product-bytes').add({ hash: H1, ...RING }))
    expect(facts()).toContain('image/png')
    expect(facts()).toContain('2 \u00d7 2 px')
    expect(facts()).toContain('1 use')
  })

  it('keeps the facts when an entry of a different hash is added', async () => {
    const { output, input, other } = setup({ [H1]: RING })
    draw(output, input)
    pressElement(options()[0])
    const before = facts()
    expect(before).toContain('2 \u00d7 2 px')
    await submit(other, byteIndexInputs('product-bytes').add({ hash: H2, ...WIDE }))
    expect(facts()).toBe(before)
  })

  it('reads the entry of the part bytes for the model Workbench', () => {
    const { output, input } = setup({ [H3]: WIDE })
    draw(output, input)
    choose('Workbench (tools)')
    pressElement(options()[0])
    expect(facts()).toContain('2 \u00d7 2 px')
    expect(facts()).toContain('0 uses')
  })

  it('sends one product/set-asset-enabled for the check box Asset enabled', async () => {
    const { hub, output, input } = setup()
    draw(output, input)
    pressElement(options()[1])
    await act(async () => {
      checkbox('Asset enabled')?.click()
      await new Promise((done) => setTimeout(done, 0))
    })
    expect(hub.record()).toHaveLength(1)
    expect(hub.record()[0]).toMatchObject({
      type: 'product/set-asset-enabled',
      source: 'screen-input',
      payload: { asset: ASSET_2, enabled: false },
    })
    expect(options()[1]?.textContent).toContain('Disabled')
  })

  it('sends one store/set-asset-enabled for the model Workbench', async () => {
    const { hub, output, input } = setup()
    draw(output, input)
    choose('Workbench (tools)')
    pressElement(options()[0])
    await act(async () => {
      checkbox('Asset enabled')?.click()
      await new Promise((done) => setTimeout(done, 0))
    })
    expect(hub.record()).toHaveLength(1)
    expect(hub.record()[0]).toMatchObject({
      type: 'store/set-asset-enabled',
      payload: { asset: STORE_ASSET, enabled: false },
    })
  })

  it('disables the check box Asset enabled with no input port', () => {
    const { output } = setup()
    draw(output, undefined)
    pressElement(options()[0])
    expect(checkbox('Asset enabled')?.disabled).toBe(true)
  })
})

describe('ProductTool and Page, New image asset', () => {
  const screen = useRender()
  const page = imagePage(() => screen.container)
  const onEditImage = vi.fn()

  beforeEach(() => {
    stubShowModal()
    stubStorage()
    sessionStorage.clear()
    onEditImage.mockReset()
  })

  const sized: Model['definitions'] = [
    {
      id: IMAGE_TYPE,
      label: 'Image',
      fields: [
        { id: IMAGE_BYTES_FIELD, label: 'bytes', type: 'bytes', accept: ['image/*'] },
        { id: WIDTH_FIELD, label: 'width', type: 'number' },
        { id: HEIGHT_FIELD, label: 'height', type: 'number' },
      ],
    },
  ]
  const setup = (definitions: Model['definitions'] = sized) => {
    const hub: Hub = createHub({
      subsystems: [
        createStore({ model: { definitions: [...builtInDefinitions], entities: [], assets: [] } }),
        createStore({ id: 'product', model: { definitions, entities: [], assets: [] } }),
      ],
    })
    hub.start()
    const output = hub.attach({ id: 'screen', kind: 'output' })
    const input = hub.attach({ id: 'screen-input', kind: 'input' })
    return { hub, input, port: portOf(output, urlOf) }
  }
  const drawTool = (port: PagePort, input: InputPort) => {
    screen.draw(<ProductTool port={port} input={input} stage={STAGE_OFF} onEditImage={onEditImage} />)
  }
  const items = () => Array.from(document.querySelectorAll<HTMLElement>('[role="menuitem"]'))
  const addImage = () => page.button('Add image▾') as HTMLButtonElement
  const dialog = () => screen.container.querySelector('dialog')
  const openDialog = async () => {
    await pressAndSettle(addImage())
    await vi.waitFor(() => {
      expect(items().length).toBeGreaterThan(0)
    }, WAIT)
    await pressAndSettle(items().find((item) => item.textContent === 'New image asset...') as HTMLElement)
    await vi.waitFor(() => {
      expect(dialog()).not.toBeNull()
      expect(items()).toEqual([])
    }, WAIT)
  }
  const field = (label: string) =>
    Array.from(dialog()?.querySelectorAll('label') ?? []).find((candidate) => candidate.textContent === label)
      ?.control as HTMLInputElement
  const create = async () => {
    await act(async () => {
      page.button('Create')?.click()
      for (let n = 0; n < 10; n++) {
        await new Promise<void>((resolve) => setImmediate(resolve))
      }
    })
  }
  const product = (hub: Hub) => hub.attach({ id: 'reader', kind: 'output' }).read().product as Model
  const workbench = (hub: Hub) => hub.attach({ id: 'reader-2', kind: 'output' }).read().store as Model

  it('adds a blank image asset with the size, and opens its image tab', async () => {
    const { hub, input, port } = setup()
    drawTool(port, input)
    await openDialog()
    typeInto(field('Width'), '16')
    typeInto(field('Height'), '16')
    await create()
    const [asset] = product(hub).assets
    expect(onEditImage).toHaveBeenCalledExactlyOnceWith(asset.id)
    const [pipeline] = workbench(hub).entities[0].components
    expect(pipeline.type).toBe(PIPELINE_TYPE)
    expect(Object.values(pipeline.fields).filter((value) => value === 16)).toHaveLength(2)
    expect(dialog()).toBeNull()
  })

  it('opens the image tab only when the model holds the new asset', async () => {
    const { input, port } = setup()
    const sent: Parameters<InputPort['submit']>[0][] = []
    drawTool(port, {
      submit: (message) => {
        sent.push(message)
        return Promise.resolve({ ok: true, seq: sent.length })
      },
    })
    await openDialog()
    await create()
    expect(sent.map(({ type }) => type)).toEqual(['store/add-entity', 'product/add-asset'])
    expect(onEditImage).not.toHaveBeenCalled()
    await act(async () => {
      await input.submit(sent[1])
    })
    const added = (sent[1].payload as { asset: { id: string } }).asset.id
    expect(onEditImage).toHaveBeenCalledExactlyOnceWith(added)
  })

  it('shows the problem of a product with no image type, and records no input', async () => {
    const { hub, input, port } = setup([])
    drawTool(port, input)
    await openDialog()
    await create()
    expect(dialog()?.querySelector('[role="alert"]')?.textContent).toContain(
      'The product has no image type: a component type with the fields bytes, width, and height.',
    )
    expect(hub.record()).toEqual([])
    expect(onEditImage).not.toHaveBeenCalled()
  })

  const drawPage = (port: PagePort, input: InputPort) => {
    screen.draw(
      <Page
        port={port}
        input={input}
        views={collectAppViews()}
        builtInTypes={new Set(collectAppViews().keys())}
        productViews={{ views: new Map(), problems: [], loadFailed: new Set() }}
      />,
    )
  }

  it('makes the asset block with its image tab open, selected, and with the focus', async () => {
    const { input, port } = setup()
    drawPage(port, input)
    await openDialog()
    typeInto(field('Name'), 'block')
    await create()
    await vi.waitFor(() => {
      expect(page.selectedTab()).toBe('block')
      expect(document.activeElement).toBe(page.tab('block'))
    }, WAIT)
  })

  it('gives the focus back to Add image after Cancel', async () => {
    const { input, port } = setup()
    drawPage(port, input)
    await openDialog()
    act(() => {
      field('Name').focus()
    })
    await pressAndSettle(page.button('Cancel') as Element)
    expect(dialog()).toBeNull()
    expect(document.activeElement).toBe(addImage())
  })

  it('disables Add image with no input port', () => {
    const { port } = setup()
    screen.draw(<ProductTool port={port} input={undefined} stage={STAGE_OFF} />)
    expect(addImage().disabled).toBe(true)
  })
})
