import type { Model } from '@thrashplay/wishem-core'
import { createStore, storeInputs } from '@thrashplay/wishem-core'
import { createHub, type Hub, type Port } from '@thrashplay/wishem-hub'
import {
  IMAGE_BYTES_FIELD,
  IMAGE_TYPE,
  SAMPLE_ENTITY,
  SPRITE_IMAGE_FIELD,
  SPRITE_TYPE,
} from '@thrashplay/wishem-sample-product'
import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { ProductTool } from './ProductTool.js'
import type { PagePort } from './page-port.js'
import { pressElement } from '../test/press.js'
import { comp } from '../test/components.js'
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

const urlOf = (hash: string) => `/bytes-of-test-1/${hash}`
const otherUrlOf = (hash: string) => `/bytes-of-test-2/${hash}`

/**
 * A port that throws when the page reads a byte index.
 */
const portOf = (output: Port, bytesUrl: (hash: string) => string): PagePort => ({
  read: () =>
    new Proxy(output.read(), {
      get: (target, key) => {
        if (key === 'bytes' || key === 'product-bytes' || key === 'constructs') {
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
