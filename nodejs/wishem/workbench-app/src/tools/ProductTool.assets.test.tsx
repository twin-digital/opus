import type { ByteEntry, Model } from '@thrashplay/wishem-core'
import { byteIndexInputs, createByteIndex, createStore, storeInputs } from '@thrashplay/wishem-core'
import { createHub, LinkClosedError, type Hub, type Port } from '@thrashplay/wishem-hub'
import {
  builtInDefinitions,
  FILE_FIELDS,
  FILE_TYPE,
  GENERATE_TYPE,
  PIPELINE_FIELDS,
  PIPELINE_TYPE,
} from '@thrashplay/wishem-image-pipeline'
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

  const setup = (bytes: Record<string, ByteEntry> = {}, product: Model = model, store: Model = workbench) => {
    const hub: Hub = createHub({
      subsystems: [
        createByteIndex({ id: 'bytes', entries: { [H3]: RING } }),
        createByteIndex({ id: 'product-bytes', entries: bytes }),
        createStore({ model: store }),
        createStore({ id: 'product', model: product }),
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

  describe('the removal of an asset', () => {
    const removeButton = () => container.querySelector<HTMLButtonElement>('[data-remove-asset]')
    const checkRemove = () =>
      container
        .querySelector('[data-remove-check-cancel]')
        ?.parentElement?.querySelector<HTMLButtonElement>('button:not([data-remove-check-cancel])')
    const press = async (target: Element | null | undefined) => {
      await act(async () => {
        pressElement(target as Element)
        await new Promise((done) => setTimeout(done, 0))
      })
    }
    const productPart = (output: Port) => (output.read() as Record<string, unknown>).product as Model

    it('sends one product/remove-asset with clear after the check, clears the use, and moves the focus to the assets', async () => {
      const { hub, output, input } = setup()
      draw(output, input)
      pressElement(options()[0])
      pressElement(removeButton() as Element)
      expect(hub.record()).toHaveLength(0)
      expect(container.textContent).toContain('It clears 1 use.')
      await press(checkRemove())
      expect(hub.record()).toHaveLength(1)
      expect(hub.record()[0]).toMatchObject({
        type: 'product/remove-asset',
        source: 'screen-input',
        payload: { asset: ASSET_1, clear: true },
      })
      expect(options()).toHaveLength(1)
      expect(options()[0]?.getAttribute('data-asset-option')).toBe(ASSET_2)
      const sprite = productPart(output).entities[0].components[0]
      expect(sprite.fields[SPRITE_IMAGE_FIELD]).toBeUndefined()
      expect(container.querySelector('[data-assets]')?.contains(document.activeElement)).toBe(true)
    })

    it('sends one store/remove-asset with clear for the model Workbench', async () => {
      const { hub, output, input } = setup()
      draw(output, input)
      choose('Workbench (tools)')
      pressElement(options()[0])
      pressElement(removeButton() as Element)
      await press(checkRemove())
      expect(hub.record()).toHaveLength(1)
      expect(hub.record()[0]).toMatchObject({
        type: 'store/remove-asset',
        payload: { asset: STORE_ASSET, clear: true },
      })
      expect(options()).toHaveLength(0)
    })

    it('names the panel in the text of a connection that ends during the removal', async () => {
      const { output } = setup()
      draw(output, { submit: () => Promise.reject(new LinkClosedError()) } as unknown as Port)
      pressElement(options()[1])
      pressElement(removeButton() as Element)
      await press(checkRemove())
      expect(container.querySelector('[role="alert"]')?.textContent).toBe(
        'The asset is not removed. The connection ended before an answer. Look at the panel after it connects.',
      )
    })

    it('sends nothing for Cancel, and keeps the asset', () => {
      const { hub, output, input } = setup()
      draw(output, input)
      pressElement(options()[1])
      pressElement(removeButton() as Element)
      pressElement(container.querySelector('[data-remove-check-cancel]') as Element)
      expect(hub.record()).toHaveLength(0)
      expect(options()).toHaveLength(2)
    })
  })
  describe('the rename of an asset', () => {
    const key = (element: Element | null | undefined, name: string) => {
      act(() => {
        element?.dispatchEvent(new KeyboardEvent('keydown', { key: name, bubbles: true, cancelable: true }))
      })
    }
    const nameInput = () => container.querySelector<HTMLInputElement>('[data-asset-name-form] input')
    const type = (text: string) => {
      act(() => {
        const input = nameInput()
        if (input) {
          Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')?.set?.call(input, text)
          input.dispatchEvent(new Event('input', { bubbles: true }))
        }
      })
    }
    const rename = async (text: string) => {
      pressElement(options()[0])
      act(() => {
        options()[0]?.focus()
      })
      key(options()[0], 'F2')
      type(text)
      await act(async () => {
        key(nameInput(), 'Enter')
        await new Promise((done) => setTimeout(done, 0))
      })
    }

    it('sends one product/set-asset-name input with the name and three new IDs', async () => {
      const { hub, output, input } = setup()
      draw(output, input)
      await rename('Hero')
      expect(hub.record()).toHaveLength(1)
      const record = hub.record()[0]
      expect(record).toMatchObject({
        type: 'product/set-asset-name',
        source: 'screen-input',
        payload: { asset: ASSET_1, name: 'Hero' },
      })
      const ids = (record.payload as { ids: Record<string, string> }).ids
      expect(Object.keys(ids).sort()).toEqual(['component', 'componentType', 'field'])
      expect(ids.componentType).toMatch(/^ct_/)
      expect(ids.field).toMatch(/^fld_/)
      expect(ids.component).toMatch(/^c_/)
      expect(nameInput()).toBeNull()
    })

    it('shows Hero in the row, the heading, and the closed select and the options of an asset field', async () => {
      const { output, input } = setup()
      draw(output, input)
      await rename('Hero')
      expect(options()[0]?.querySelector('[data-asset-label]')?.textContent).toBe('Hero')
      expect(container.querySelector('h2')?.textContent).toBe('Hero')
      pressElement(entityItems()[0])
      const select = container.querySelector('select')
      expect(select?.selectedOptions[0]?.textContent).toBe('Hero · a_5f0e1d2c')
      expect(Array.from(select?.options ?? []).map((option) => option.textContent)).toContain('Hero · a_5f0e1d2c')
    })

    it('opens the name form on a double click of an asset that is not an image asset', () => {
      const note: Model['assets'][number] = {
        id: 'a_88aa12bc-3b4a-4c5d-9e8f-7a6b5c4d3e2f',
        enabled: true,
        components: [],
      }
      const { output, input } = setup({}, { definitions, entities: [], assets: [note] })
      draw(output, input)
      act(() => {
        options()[0]?.dispatchEvent(new MouseEvent('dblclick', { bubbles: true }))
      })
      expect(nameInput()?.labels?.[0]?.textContent).toBe('Asset name')
    })

    it('shows the refusal of the store in the form', async () => {
      const { output } = setup()
      draw(output, { submit: () => Promise.reject(new LinkClosedError()) } as unknown as Port)
      await rename('Hero')
      expect(nameInput()?.value).toBe('Hero')
      expect(container.querySelector('[role="alert"]')?.textContent).toBe(
        'The name is not saved. The connection ended before an answer. Look at the name after it connects.',
      )
    })
  })

  describe('Replace image', () => {
    const PNG_BYTES = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 0]
    const GIF_BYTES = [0x47, 0x49, 0x46, 0x38, 0x39, 0x61, 0, 0, 0, 0, 0, 0]
    const fetchMock = vi.fn<typeof fetch>()
    const replaceButton = () =>
      Array.from(container.querySelectorAll<HTMLButtonElement>('button')).find(
        (button) => button.textContent === 'Replace image',
      )
    const pick = async (bytes: number[], name: string) => {
      const picker = container.querySelector<HTMLInputElement>('input[data-replace-picker]')
      Object.defineProperty(picker, 'files', { value: [new File([new Uint8Array(bytes)], name)], configurable: true })
      await act(async () => {
        picker?.dispatchEvent(new Event('change', { bubbles: true }))
        await new Promise((done) => setTimeout(done, 0))
      })
    }

    beforeEach(() => {
      fetchMock.mockReset()
      fetchMock.mockImplementation(() =>
        Promise.resolve(
          new Response(JSON.stringify({ hash: H3 }), { status: 200, headers: { 'Content-Type': 'application/json' } }),
        ),
      )
      vi.stubGlobal('fetch', fetchMock)
    })

    afterEach(() => {
      vi.unstubAllGlobals()
    })

    it('uploads the file and sends one product/set-field with the hash on the image field', async () => {
      const { hub, output, input } = setup({ [H3]: RING })
      draw(output, input)
      pressElement(options()[1])
      expect(replaceButton()?.disabled).toBe(false)
      await pick(PNG_BYTES, 'gold.png')
      expect(fetchMock).toHaveBeenCalledTimes(1)
      expect(hub.record()).toHaveLength(1)
      expect(hub.record()[0]).toMatchObject({
        type: 'product/set-field',
        source: 'screen-input',
        payload: { component: `c_${ASSET_2.slice(2)}`, field: IMAGE_BYTES_FIELD, value: H3 },
      })
      expect(container.querySelector('[role="alert"]')).toBeNull()
    })

    const pipelineSetup = (stageType: string, workbenchDefinitions: Model['definitions'] = [...builtInDefinitions]) => {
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
        definitions[1],
      ]
      const target = `c_${ASSET_2.slice(2)}`
      const stage = 'c_77777777-7777-4777-8777-777777777777'
      const stages: Model = {
        definitions: workbenchDefinitions,
        assets: [],
        entities: [
          {
            id: 'e_55555555-5555-4555-8555-555555555555',
            enabled: true,
            components: [
              {
                id: stage,
                type: stageType,
                enabled: true,
                fields: stageType === FILE_TYPE ? { [FILE_FIELDS.name]: 'File', [FILE_FIELDS.file]: H1 } : {},
              },
              {
                id: 'c_88888888-8888-4888-8888-888888888888',
                type: PIPELINE_TYPE,
                enabled: true,
                fields: {
                  [PIPELINE_FIELDS.name]: 'Result',
                  [PIPELINE_FIELDS.target]: target,
                  [PIPELINE_FIELDS.stages]: [stage],
                },
              },
            ],
          },
        ],
      }
      return { stage, target, ...setup({ [H3]: RING }, { ...model, definitions: sized }, stages) }
    }

    it('sets file of the File stage, the first stage of the pipeline, and not the picture', async () => {
      const { hub, output, input, stage } = pipelineSetup(FILE_TYPE)
      draw(output, input)
      pressElement(options()[1])
      await pick(PNG_BYTES, 'gold.png')
      expect(hub.record()).toHaveLength(1)
      expect(hub.record()[0]).toMatchObject({
        type: 'store/set-field',
        payload: { component: stage, field: FILE_FIELDS.file, value: H3 },
      })
    })

    it('sets the image field of the asset when the first stage of the pipeline is not a File stage', async () => {
      const { hub, output, input, target } = pipelineSetup(GENERATE_TYPE)
      draw(output, input)
      pressElement(options()[1])
      await pick(PNG_BYTES, 'gold.png')
      expect(hub.record()).toHaveLength(1)
      expect(hub.record()[0]).toMatchObject({
        type: 'product/set-field',
        payload: { component: target, field: IMAGE_BYTES_FIELD, value: H3 },
      })
    })

    it('sends no input when the File stage has no file field', async () => {
      const [file, ...others] = builtInDefinitions.filter((definition) => definition.id === FILE_TYPE)
      expect(others).toHaveLength(0)
      const withoutBytes: Model['definitions'] = [
        ...builtInDefinitions.filter((definition) => definition.id !== FILE_TYPE),
        {
          ...file,
          fields: file.fields.map((field) =>
            field.id === FILE_FIELDS.file ? { id: field.id, label: field.label, type: 'string' as const } : field,
          ),
        },
      ]
      const { hub, output, input } = pipelineSetup(FILE_TYPE, withoutBytes)
      draw(output, input)
      pressElement(options()[1])
      await pick(PNG_BYTES, 'gold.png')
      expect(hub.record()).toHaveLength(0)
      expect(container.querySelector('[role="alert"]')?.textContent).toBe(
        'The image is not replaced. The File stage has no file field.',
      )
    })

    it('shows the alert of a file that is not an image, and sends nothing', async () => {
      const { hub, output, input } = setup()
      draw(output, input)
      pressElement(options()[1])
      await pick(GIF_BYTES, 'gold.gif')
      expect(fetchMock).not.toHaveBeenCalled()
      expect(hub.record()).toHaveLength(0)
      expect(container.querySelector('[role="alert"]')?.textContent).toBe(
        'The image is not replaced. The file is not a PNG, JPEG, or WebP image.',
      )
    })

    it('shows the alert of a refused set-field', async () => {
      const { output } = setup()
      const submit = vi.fn(() => Promise.resolve({ ok: false, reason: 'unknown-type' }))
      draw(output, { submit } as unknown as Port)
      pressElement(options()[1])
      await pick(PNG_BYTES, 'gold.png')
      expect(fetchMock).toHaveBeenCalledTimes(1)
      expect(submit).toHaveBeenCalledTimes(1)
      expect(container.querySelector('[role="alert"]')?.textContent).toMatch(/^The image is not replaced\. \S/)
    })

    it('is disabled for the model Workbench (tools)', () => {
      const { output, input } = setup()
      draw(output, input)
      choose('Workbench (tools)')
      pressElement(options()[0])
      expect(replaceButton()?.disabled).toBe(true)
    })

    it('is disabled with no input port', () => {
      const { output } = setup()
      draw(output, undefined)
      pressElement(options()[1])
      expect(replaceButton()?.disabled).toBe(true)
    })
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
    expect(sent.map(({ type }) => type)).toEqual([
      'changes/group',
      'store/add-entity',
      'product/add-asset',
      'changes/group',
    ])
    expect(onEditImage).not.toHaveBeenCalled()
    await act(async () => {
      await input.submit(sent[2])
    })
    const added = (sent[2].payload as { asset: { id: string } }).asset.id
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
