import type { Model, ProductProblem } from '@thrashplay/wishem-core'
import {
  ASSET_FILES_ID,
  assetFilesInputs,
  createAssetFilesPart,
  createStore,
  PRODUCT_ASSET_FILES_ID,
  PRODUCT_LOAD_ID,
  storeInputs,
} from '@thrashplay/wishem-core'
import { createHub, hubInputs, LinkClosedError, type Hub, type Port, type SubmitResult } from '@thrashplay/wishem-hub'
import type { InputPort } from '@thrashplay/wishem-renderer-react'
import { COLOR_FIELD, COLOR_TYPE, COUNT_FIELD, COUNTER_TYPE, SAMPLE_ENTITY } from '@thrashplay/wishem-sample-product'
import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import {
  PRODUCT_ADD_COMPONENT,
  PRODUCT_ADD_ENTITY,
  PRODUCT_ADD_REFERENCE,
  PRODUCT_CLEAR_FIELD,
  PRODUCT_REMOVE_REFERENCE,
  PRODUCT_SET_COMPONENT_ENABLED,
  PRODUCT_SET_ENTITY_ENABLED,
  PRODUCT_SET_FIELD,
  ProductTool,
  type ProductToolProps,
} from './ProductTool.js'
import type { Reveal } from '../components/reveal.js'
import { cid, comp } from '../test/components.js'
import { pressElement } from '../test/press.js'
import { colorFault, connected, fakeStagePort, STAGE_OFF, updatePart } from '../test/stage.js'
import type { StageState } from './use-stage-link.js'
import type { EntityListProps } from '../components/EntityList.js'

const listing: { props: unknown } = vi.hoisted(() => ({ props: undefined }))

vi.mock('../components/EntityList.js', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../components/EntityList.js')>()
  return {
    ...actual,
    EntityList: (props: EntityListProps) => {
      listing.props = props
      return actual.EntityList(props)
    },
  }
})

const SECOND_ENTITY = 'e_5f0c1d2e-aaaa-4bbb-8ccc-0123456789ab'

const productModel: Model = {
  assets: [],
  definitions: [
    { id: COLOR_TYPE, label: 'Color', fields: [{ id: COLOR_FIELD, label: 'color', type: 'string' }] },
    { id: COUNTER_TYPE, label: 'Counter', fields: [{ id: COUNT_FIELD, label: 'count', type: 'number' }] },
  ],
  entities: [
    {
      id: SAMPLE_ENTITY,
      enabled: true,
      components: [
        comp(SAMPLE_ENTITY, COLOR_TYPE, { [COLOR_FIELD]: '#1d4ed8' }),
        comp(SAMPLE_ENTITY, COUNTER_TYPE, { [COUNT_FIELD]: 0 }),
      ],
    },
    { id: SECOND_ENTITY, enabled: true, components: [comp(SECOND_ENTITY, COUNTER_TYPE, { [COUNT_FIELD]: 3 })] },
  ],
}

describe('ProductTool', () => {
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

  const setup = (withProduct = true) => {
    const hub: Hub = createHub({
      subsystems: [
        createStore({ model: { definitions: [], entities: [] } }),
        ...(withProduct ? [createStore({ id: 'product', model: productModel })] : []),
      ],
    })
    hub.start()
    const output: Port = hub.attach({ id: 'screen', kind: 'output' })
    const input: Port = hub.attach({ id: 'screen-input', kind: 'input' })
    return { hub, output, input }
  }

  const draw = (
    output: Pick<Port, 'read' | 'subscribe'>,
    input: InputPort | undefined,
    stage: StageState = STAGE_OFF,
    onSelection?: (selection: readonly string[]) => void,
  ) => {
    act(() => {
      root.render(
        <ProductTool
          port={{ read: output.read, subscribe: output.subscribe, bytesUrl: (hash) => `/bytes/${hash}` }}
          input={input}
          stage={stage}
          onSelection={onSelection}
        />,
      )
    })
  }
  const items = () => Array.from(container.querySelectorAll<HTMLButtonElement>('nav li button'))
  const select = (index: number) => {
    act(() => {
      items()[index]?.click()
    })
  }
  const textbox = (name: string) => {
    const label = Array.from(container.querySelectorAll('label')).find((candidate) => candidate.textContent === name)
    return label?.control as HTMLInputElement
  }
  const type = (input: HTMLInputElement, value: string) => {
    act(() => {
      Object.getOwnPropertyDescriptor(Object.getPrototypeOf(input), 'value')?.set?.call(input, value)
      input.dispatchEvent(new Event('input', { bubbles: true }))
    })
  }
  const enter = async (input: HTMLInputElement) => {
    await act(async () => {
      input.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true }))
      await new Promise((done) => setTimeout(done, 0))
    })
  }

  describe('the type button', () => {
    const typeButton = (name: string) =>
      Array.from(container.querySelectorAll<HTMLButtonElement>('legend button')).find((b) => b.textContent === name)
    const drawOpen = (output: Pick<Port, 'read' | 'subscribe'>, onOpenType?: ProductToolProps['onOpenType']) => {
      act(() => {
        root.render(
          <ProductTool
            port={{ read: output.read, subscribe: output.subscribe, bytesUrl: (hash) => `/bytes/${hash}` }}
            input={undefined}
            stage={STAGE_OFF}
            onOpenType={onOpenType}
          />,
        )
      })
    }

    it('gives no button with no onOpenType', () => {
      const { output } = setup()
      drawOpen(output)
      select(0)
      expect(container.querySelectorAll('legend button')).toHaveLength(0)
    })

    it('opens a type of the product with the target product, the type, and the component', () => {
      const { output } = setup()
      const onOpenType = vi.fn()
      drawOpen(output, onOpenType)
      select(0)
      const button = typeButton('Color') as HTMLButtonElement
      pressElement(button)
      expect(onOpenType).toHaveBeenCalledExactlyOnceWith({
        target: 'product',
        type: COLOR_TYPE,
        component: cid(SAMPLE_ENTITY, COLOR_TYPE),
        origin: 'component',
      })
    })
  })

  it('draws nothing when the port reads no part product', () => {
    const { output, input } = setup(false)
    draw(output, input)
    expect(container.innerHTML).toBe('')
  })

  it('shows one item for each entity and no selection at the start', () => {
    const { output, input } = setup()
    draw(output, input)
    expect(items().map((item) => item.getAttribute('aria-current'))).toEqual([null, null])
    expect(container.textContent).toContain('Select an entity or an asset to change it.')
  })

  it('selects an entity and shows its inspector', () => {
    const { output, input } = setup()
    draw(output, input)
    select(0)
    expect(items()[0]?.getAttribute('aria-current')).toBe('true')
    expect(textbox('count').value).toBe('0')
  })

  it('has the input type of the store `product`', () => {
    expect(PRODUCT_SET_FIELD).toBe(
      storeInputs('product').setField({ component: cid('e', 'c'), field: 'f', value: 1 }).type,
    )
  })

  it('has the clear input type of the store `product`', () => {
    expect(PRODUCT_CLEAR_FIELD).toBe(storeInputs('product').clearField({ component: cid('e', 'c'), field: 'f' }).type)
  })

  it('has the add-reference and remove-reference input types of the store `product`', () => {
    const payload = { component: cid('e', 'c'), field: 'f', reference: 'r' }
    expect(PRODUCT_ADD_REFERENCE).toBe(storeInputs('product').addReference(payload).type)
    expect(PRODUCT_REMOVE_REFERENCE).toBe(storeInputs('product').removeReference(payload).type)
  })

  it('has the structure input types of the store `product`', () => {
    expect(PRODUCT_ADD_ENTITY).toBe(storeInputs('product').addEntity({ id: 'e_a', components: [] }).type)
    expect(PRODUCT_ADD_COMPONENT).toBe(
      storeInputs('product').addComponent({
        entity: 'e_a',
        component: { id: 'c_a', type: 'ct_a', fields: {} },
      }).type,
    )
  })

  it('has the flag input types of the store `product`', () => {
    expect(PRODUCT_SET_ENTITY_ENABLED).toBe(
      storeInputs('product').setEntityEnabled({ entity: SAMPLE_ENTITY, enabled: false }).type,
    )
    expect(PRODUCT_SET_COMPONENT_ENABLED).toBe(
      storeInputs('product').setComponentEnabled({ component: cid('e', 'c'), enabled: false }).type,
    )
  })

  describe('the check boxes Enabled', () => {
    const colorId = cid(SAMPLE_ENTITY, COLOR_TYPE)
    const click = async (name: string) => {
      await act(async () => {
        container.querySelector<HTMLInputElement>(`input[aria-label="${name}"]`)?.click()
        await new Promise((done) => setTimeout(done, 0))
      })
    }
    const sample = (output: Port) => (output.read().product as Model).entities[0]

    it('sends one product/set-component-enabled with the ID of the component and the new value', async () => {
      const { hub, output, input } = setup()
      draw(output, input)
      select(0)
      await click(`Color ${colorId.slice(0, 10)} enabled`)
      const record = hub.record()
      expect(record).toHaveLength(1)
      expect(record[0]).toMatchObject({
        type: PRODUCT_SET_COMPONENT_ENABLED,
        source: 'screen-input',
        payload: { component: colorId, enabled: false },
      })
      expect(sample(output).components.map((component) => component.enabled)).toEqual([false, true])
      expect(
        container.querySelector<HTMLInputElement>(`input[aria-label="Color ${colorId.slice(0, 10)} enabled"]`)?.checked,
      ).toBe(false)
      expect(container.querySelector('[role="alert"]')).toBeNull()
    })

    it('sends one product/set-entity-enabled with the ID of the entity and the new value, and shows the badge', async () => {
      const { hub, output, input } = setup()
      draw(output, input)
      select(0)
      await click('Entity enabled')
      const record = hub.record()
      expect(record).toHaveLength(1)
      expect(record[0]).toMatchObject({
        type: PRODUCT_SET_ENTITY_ENABLED,
        source: 'screen-input',
        payload: { entity: SAMPLE_ENTITY, enabled: false },
      })
      expect(sample(output).enabled).toBe(false)
      expect(items()[0]?.textContent).toContain('Disabled')
    })

    it('shows the alert after a rejection, and the box shows the flag of the part', async () => {
      const { output } = setup()
      const input: InputPort = { submit: () => Promise.resolve({ ok: false, reason: 'not-running', problems: [] }) }
      draw(output, input)
      select(0)
      await click(`Color ${colorId.slice(0, 10)} enabled`)
      expect(container.querySelector('[role="alert"]')?.textContent).toBe(
        'The change is not saved. The workbench does not run. Start it, and try again.',
      )
      expect(
        container.querySelector<HTMLInputElement>(`input[aria-label="Color ${colorId.slice(0, 10)} enabled"]`)?.checked,
      ).toBe(true)
    })

    it('names the flag in the text for the outcome unknown', async () => {
      const { output } = setup()
      const input: InputPort = { submit: () => Promise.reject(new LinkClosedError()) }
      draw(output, input)
      select(0)
      await click('Entity enabled')
      expect(container.querySelector('[role="alert"]')?.textContent).toContain('Look at the flag after it connects.')
    })

    it('disables each box when there is no input port', () => {
      const { output } = setup()
      draw(output, undefined)
      select(0)
      expect(
        Array.from(container.querySelectorAll<HTMLInputElement>('input[type="checkbox"]')).every((box) => box.disabled),
      ).toBe(true)
    })
  })

  describe('a reference-list field', () => {
    const DECK_TYPE = 'ct_4a1b2c3d-5e6f-4a7b-8c9d-0e1f2a3b4c5d'
    const CARDS_FIELD = 'fld_5b2c3d4e-6f7a-4b8c-9d0e-1f2a3b4c5d6e'
    const DECK = 'e_1f2a3b4c-5d6e-4f7a-8b9c-0d1e2f3a4b5c'
    const listModel: Model = {
      assets: [],
      definitions: [
        { id: DECK_TYPE, label: 'Deck', fields: [{ id: CARDS_FIELD, label: 'Cards', type: 'reference-list' }] },
        ...productModel.definitions,
      ],
      entities: [
        { id: DECK, enabled: true, components: [comp(DECK, DECK_TYPE, { [CARDS_FIELD]: [SAMPLE_ENTITY] })] },
        ...productModel.entities,
      ],
    }
    const setupList = () => {
      const hub: Hub = createHub({
        subsystems: [
          createStore({ model: { definitions: [], entities: [] } }),
          createStore({ id: 'product', model: listModel }),
        ],
      })
      hub.start()
      const output: Port = hub.attach({ id: 'screen', kind: 'output' })
      const input: Port = hub.attach({ id: 'screen-input', kind: 'input' })
      return { hub, output, input }
    }
    const press = async (selector: string) => {
      await act(async () => {
        container.querySelector<HTMLButtonElement>(selector)?.click()
        await new Promise((done) => setTimeout(done, 0))
      })
    }
    const cards = (output: Port) =>
      (output.read().product as Model).entities[0]?.components.find((component) => component.type === DECK_TYPE)
        ?.fields[CARDS_FIELD]

    it('sends one product/add-reference with the four keys, and shows the new item', async () => {
      const { hub, output, input } = setupList()
      draw(output, input)
      select(0)
      await press('[role="group"] button:not([aria-label])')
      const record = hub.record()
      expect(record).toHaveLength(1)
      expect(record[0]).toMatchObject({
        type: PRODUCT_ADD_REFERENCE,
        source: 'screen-input',
        payload: { component: cid(DECK, DECK_TYPE), field: CARDS_FIELD, reference: DECK },
      })
      expect(cards(output)).toEqual([SAMPLE_ENTITY, DECK])
      expect(container.querySelectorAll('[role="group"] li')).toHaveLength(2)
      expect(container.querySelector('[role="alert"]')).toBeNull()
    })

    it('sends one product/remove-reference with the four keys, and shows no item', async () => {
      const { hub, output, input } = setupList()
      draw(output, input)
      select(0)
      await press('fieldset li button[aria-label^="Remove "]')
      const record = hub.record()
      expect(record).toHaveLength(1)
      expect(record[0]).toMatchObject({
        type: PRODUCT_REMOVE_REFERENCE,
        payload: { component: cid(DECK, DECK_TYPE), field: CARDS_FIELD, reference: SAMPLE_ENTITY },
      })
      expect(cards(output)).toEqual([])
      expect(container.textContent).toContain('empty list')
    })

    it('sends product/set-field for another row', async () => {
      const { hub, output, input } = setupList()
      draw(output, input)
      select(1)
      type(textbox('color'), 'red')
      await enter(textbox('color'))
      expect(hub.record().map((entry) => entry.type)).toEqual([PRODUCT_SET_FIELD])
    })

    it('shows the text of outcomeText after a refused list change', async () => {
      const { output } = setupList()
      const input: InputPort = { submit: () => Promise.resolve({ ok: false, reason: 'not-running', problems: [] }) }
      draw(output, input)
      select(0)
      await press('[role="group"] button:not([aria-label])')
      expect(container.querySelector('[role="alert"]')?.textContent).toBe(
        'The value is not saved. The workbench does not run. Start it, and try again.',
      )
    })

    it('disables the list control when there is no input port', () => {
      const { output } = setupList()
      draw(output, undefined)
      select(0)
      expect(container.querySelector('select')?.disabled).toBe(true)
    })
  })

  const clickClear = async (name: string) => {
    await act(async () => {
      container.querySelector<HTMLButtonElement>(`button[aria-label="${name}"]`)?.click()
      await new Promise((done) => setTimeout(done, 0))
    })
  }

  describe('a bytes field', () => {
    const MEDIA_TYPE = 'ct_5f0c1d2e-bbbb-4bbb-8ccc-0123456789ab'
    const BYTES_FIELD = 'fld_5f0c1d2e-bbbb-4bbb-8ccc-0123456789ad'
    const HASH = 'sha256-e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855'
    const mediaModel: Model = {
      assets: [],
      definitions: [
        {
          id: MEDIA_TYPE,
          label: 'Media',
          fields: [{ id: BYTES_FIELD, label: 'bytes', type: 'bytes', accept: ['image/*'] }],
        },
      ],
      entities: [{ id: SAMPLE_ENTITY, enabled: true, components: [comp(SAMPLE_ENTITY, MEDIA_TYPE)] }],
    }
    const setupMedia = () => {
      const hub: Hub = createHub({
        subsystems: [
          createStore({ model: { assets: [], definitions: [], entities: [] } }),
          createStore({ id: 'product', model: mediaModel }),
        ],
      })
      hub.start()
      return {
        hub,
        output: hub.attach({ id: 'screen', kind: 'output' }),
        input: hub.attach({ id: 'screen-input', kind: 'input' }),
      }
    }
    const alertText = () => container.querySelector('[role="alert"]')?.textContent

    it('shows a text field and sends one product/set-field with the string', async () => {
      const { hub, output, input } = setupMedia()
      draw(output, input)
      select(0)
      expect(textbox('bytes').type).toBe('text')
      type(textbox('bytes'), HASH)
      await enter(textbox('bytes'))
      expect(hub.record()).toHaveLength(1)
      expect(hub.record()[0]).toMatchObject({
        type: PRODUCT_SET_FIELD,
        payload: { component: cid(SAMPLE_ENTITY, MEDIA_TYPE), field: BYTES_FIELD, value: HASH },
      })
      expect(alertText()).toBeUndefined()
    })

    it('shows the problem of the store for a hash that is not correct', async () => {
      const { hub, output, input } = setupMedia()
      draw(output, input)
      select(0)
      type(textbox('bytes'), 'sha256-abc')
      await enter(textbox('bytes'))
      expect(hub.record()).toHaveLength(0)
      expect(alertText()).toMatch(/^The value is not saved\. .*sha256-abc/)
    })
  })

  describe('an asset field', () => {
    const IMAGE_TYPE = 'ct_5f0c1d2e-cccc-4bbb-8ccc-0123456789ab'
    const SOUND_TYPE = 'ct_5f0c1d2e-cccc-4bbb-8ccc-0123456789ac'
    const MEDIA_TYPE = 'ct_5f0c1d2e-cccc-4bbb-8ccc-0123456789ad'
    const PICTURE = 'fld_5f0c1d2e-cccc-4bbb-8ccc-0123456789ae'
    const ANY = 'fld_5f0c1d2e-cccc-4bbb-8ccc-0123456789af'
    const A1 = 'a_5f0e1d2c-3b4a-4c5d-9e8f-7a6b5c4d3e2f'
    const A2 = 'a_77aa12bc-3b4a-4c5d-9e8f-7a6b5c4d3e2f'
    const A3 = 'a_99bb34de-3b4a-4c5d-9e8f-7a6b5c4d3e2f'
    const SOUND = 'a_aa11cc22-3b4a-4c5d-9e8f-7a6b5c4d3e2f'
    const A1_TEXT = 'Image · a_5f0e1d2c'
    const A2_TEXT = 'Image · a_77aa12bc'
    const asset = (id: string, type: string) => ({
      id,
      enabled: true,
      components: [{ id: `c_${id.slice(2)}`, type, enabled: true, fields: {} }],
    })
    const mediaModel = (picture: string | undefined): Model => ({
      assets: [asset(A1, IMAGE_TYPE), asset(A2, IMAGE_TYPE), asset(A3, IMAGE_TYPE), asset(SOUND, SOUND_TYPE)],
      definitions: [
        { id: IMAGE_TYPE, label: 'Image', fields: [] },
        { id: SOUND_TYPE, label: 'Sound', fields: [] },
        {
          id: MEDIA_TYPE,
          label: 'Media',
          fields: [
            { id: PICTURE, label: 'picture', type: 'asset', requires: IMAGE_TYPE },
            { id: ANY, label: 'any', type: 'asset' },
          ],
        },
      ],
      entities: [
        {
          id: SAMPLE_ENTITY,
          enabled: true,
          components: [comp(SAMPLE_ENTITY, MEDIA_TYPE, picture === undefined ? {} : { [PICTURE]: picture })],
        },
      ],
    })
    const setupMedia = (model: Model, workbench?: Model) => {
      const hub: Hub = createHub({
        subsystems: [
          createStore({ model: workbench ?? { assets: [], definitions: [], entities: [] } }),
          createStore({ id: 'product', model }),
        ],
      })
      hub.start()
      return {
        hub,
        output: hub.attach({ id: 'screen', kind: 'output' }),
        input: hub.attach({ id: 'screen-input', kind: 'input' }),
        other: hub.attach({ id: 'other', kind: 'input' }),
      }
    }
    const pictureSelect = () => textbox('picture') as unknown as HTMLSelectElement
    const optionTexts = (control: HTMLSelectElement) => Array.from(control.options).map((option) => option.textContent)
    const choose = async (control: HTMLSelectElement, value: string) => {
      await act(async () => {
        Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, 'value')?.set?.call(control, value)
        control.dispatchEvent(new Event('change', { bubbles: true }))
        await new Promise((done) => setTimeout(done, 0))
      })
    }
    const alertText = () => container.querySelector('[role="alert"]')?.textContent
    const pictureOf = (output: Port) => (output.read().product as Model).entities[0]?.components[0]?.fields[PICTURE]

    it('shows a select with the assets that meet the requirement, and the asset of the value selected', () => {
      const { output, input } = setupMedia(mediaModel(A2))
      draw(output, input)
      select(0)
      expect(pictureSelect().tagName).toBe('SELECT')
      expect(optionTexts(pictureSelect())).toEqual([A1_TEXT, A2_TEXT, 'Image · a_99bb34de'])
      expect(pictureSelect().selectedOptions[0].textContent).toBe(A2_TEXT)
      expect(optionTexts(textbox('any') as unknown as HTMLSelectElement)).toContain('Sound · a_aa11cc22')
    })

    it('sends one product/set-field with the ID, and a rewind selects the first asset again', async () => {
      const { hub, output, input } = setupMedia(mediaModel(A1))
      draw(output, input)
      select(0)
      const before = hub.seq
      await choose(pictureSelect(), A2)
      expect(hub.record()).toHaveLength(1)
      expect(hub.record()[0]).toMatchObject({
        type: PRODUCT_SET_FIELD,
        payload: { component: cid(SAMPLE_ENTITY, MEDIA_TYPE), field: PICTURE, value: A2 },
      })
      expect(pictureSelect().value).toBe(A2)
      await act(async () => {
        await input.submit(hubInputs.rewind(before))
      })
      expect(pictureOf(output)).toBe(A1)
      expect(pictureSelect().value).toBe(A1)
    })

    it('shows the alert after a refusal, and the value stays', async () => {
      const { output } = setupMedia(mediaModel(A1))
      const input: InputPort = { submit: () => Promise.resolve({ ok: false, reason: 'not-running', problems: [] }) }
      draw(output, input)
      select(0)
      await choose(pictureSelect(), A2)
      expect(alertText()).toMatch(/^The value is not saved\. /)
      expect(pictureOf(output)).toBe(A1)
    })

    describe('a selection whose asset a different client removed', () => {
      const setupRemoval = (picture: string | undefined) => {
        const { hub, output, input, other } = setupMedia(mediaModel(picture))
        const removing: InputPort = {
          submit: async (change) => {
            await other.submit(storeInputs('product').removeAsset(A2))
            return input.submit(change)
          },
        }
        draw(output, removing)
        select(0)
        return { hub, output }
      }

      it('refuses it, keeps the value, and shows the stored asset', async () => {
        const { output } = setupRemoval(A3)
        await choose(pictureSelect(), A2)
        expect(alertText()).toMatch(/^The value is not saved\. /)
        expect(pictureOf(output)).toBe(A3)
        expect(pictureSelect().value).toBe(A3)
      })

      it('sends one input for a choice of the first asset', async () => {
        const { hub, output } = setupRemoval(A3)
        await choose(pictureSelect(), A2)
        const before = hub.record().length
        await choose(pictureSelect(), A1)
        expect(
          hub
            .record()
            .slice(before)
            .filter((entry) => entry.type === PRODUCT_SET_FIELD),
        ).toHaveLength(1)
        expect(pictureOf(output)).toBe(A1)
      })

      it('shows No value after a refusal with no stored value', async () => {
        const { output } = setupRemoval(undefined)
        await choose(pictureSelect(), A2)
        expect(alertText()).toMatch(/^The value is not saved\. /)
        expect(pictureOf(output)).toBeUndefined()
        expect(pictureSelect().selectedOptions[0].textContent).toBe('No value')
        expect(container.textContent).toContain('no value')
      })
    })

    describe('a stored value that no option has', () => {
      /**
       * A port whose part holds a value that the store refuses.
       */
      const fakePort = (model: Model): Pick<Port, 'read' | 'subscribe'> => {
        const parts = { product: model, store: { assets: [], definitions: [], entities: [] } }
        return { read: () => parts, subscribe: () => () => undefined }
      }

      it('shows a string with no asset as a disabled selected option with the short ID', () => {
        draw(fakePort(mediaModel('a_00000000-0000-4000-8000-000000000000')), undefined)
        select(0)
        expect(pictureSelect().selectedOptions[0].textContent).toBe('a_00000000')
        expect(pictureSelect().selectedOptions[0].disabled).toBe(true)
      })

      it('shows an asset that does not meet the requirement with its text', () => {
        draw(fakePort(mediaModel(SOUND)), undefined)
        select(0)
        expect(pictureSelect().selectedOptions[0].textContent).toBe('Sound · a_aa11cc22')
        expect(pictureSelect().selectedOptions[0].disabled).toBe(true)
      })
    })

    it('shows no option of a product asset for the model Workbench', () => {
      const workbench: Model = {
        assets: [],
        definitions: mediaModel(undefined).definitions,
        entities: mediaModel(undefined).entities,
      }
      const { output, input } = setupMedia(mediaModel(A1), workbench)
      draw(output, input)
      pressElement(
        Array.from(container.querySelectorAll('label')).find((label) => label.textContent === 'Model')
          ?.control as HTMLElement,
      )
      pressElement(
        Array.from(document.querySelectorAll('[role="option"]')).find(
          (option) => option.textContent === 'Workbench (tools)',
        ) as Element,
      )
      select(0)
      expect(optionTexts(pictureSelect())).toEqual(['No value'])
    })
  })

  it('sends one product/clear-field through the input port and shows no value', async () => {
    const { hub, output, input } = setup()
    draw(output, input)
    select(0)
    await clickClear('Clear count')
    const record = hub.record()
    expect(record).toHaveLength(1)
    expect(record[0]).toMatchObject({
      type: PRODUCT_CLEAR_FIELD,
      source: 'screen-input',
      payload: { component: cid(SAMPLE_ENTITY, COUNTER_TYPE), field: COUNT_FIELD },
    })
    expect(
      (output.read().product as Model).entities[0]?.components.find((component) => component.type === COUNTER_TYPE)
        ?.fields,
    ).toEqual({})
    expect(textbox('count').value).toBe('')
    expect(container.querySelector('[role="alert"]')).toBeNull()
  })

  it('shows the text of outcomeText for the outcome not-running after a clear', async () => {
    const { output } = setup()
    const input: InputPort = { submit: () => Promise.resolve({ ok: false, reason: 'not-running', problems: [] }) }
    draw(output, input)
    select(0)
    await clickClear('Clear count')
    expect(container.querySelector('[role="alert"]')?.textContent).toBe(
      'The value is not cleared. The workbench does not run. Start it, and try again.',
    )
  })

  it('disables Clear when there is no input port', () => {
    const { output } = setup()
    draw(output, undefined)
    select(0)
    expect(container.querySelector('button[aria-label="Clear count"]')?.getAttribute('aria-disabled')).toBe('true')
  })

  it('sends one input through the input port and the hub records the source of that port', async () => {
    const { hub, output, input } = setup()
    draw(output, input)
    select(0)
    type(textbox('count'), '7')
    await enter(textbox('count'))
    const record = hub.record()
    expect(record).toHaveLength(1)
    expect(record[0]).toMatchObject({
      type: PRODUCT_SET_FIELD,
      source: 'screen-input',
      payload: { component: cid(SAMPLE_ENTITY, COUNTER_TYPE), field: COUNT_FIELD, value: 7 },
    })
    expect(
      (output.read().product as Model).entities[0]?.components.find((component) => component.type === COUNTER_TYPE)
        ?.fields,
    ).toEqual({ [COUNT_FIELD]: 7 })
    expect(textbox('count').value).toBe('7')
    expect(container.querySelector('[role="alert"]')).toBeNull()
  })

  it('shows the text of the specification for the outcome not-running', async () => {
    const { output } = setup()
    const input: InputPort = { submit: () => Promise.resolve({ ok: false, reason: 'not-running', problems: [] }) }
    draw(output, input)
    select(0)
    type(textbox('count'), '7')
    await enter(textbox('count'))
    expect(container.querySelector('[role="alert"]')?.textContent).toBe(
      'The value is not saved. The workbench does not run. Start it, and try again.',
    )
    expect(textbox('count').value).toBe('7')
  })

  it('names the value in the text for the outcome unknown', async () => {
    const { output } = setup()
    const input: InputPort = { submit: () => Promise.reject(new LinkClosedError()) }
    draw(output, input)
    select(0)
    type(textbox('count'), '7')
    await enter(textbox('count'))
    expect(container.querySelector('[role="alert"]')?.textContent).toContain('Look at the value after it connects.')
  })

  it('disables each control when there is no input port', () => {
    const { output } = setup()
    draw(output, undefined)
    select(0)
    expect(textbox('count').disabled).toBe(true)
  })

  it('keeps the selection while the entity exists and follows a change of the part', async () => {
    const { output, input } = setup()
    draw(output, input)
    select(1)
    await act(async () => {
      await input.submit(
        storeInputs('product').setField({
          component: cid(SAMPLE_ENTITY, COUNTER_TYPE),
          field: COUNT_FIELD,
          value: 9,
        }),
      )
    })
    expect(items()[1]?.getAttribute('aria-current')).toBe('true')
    expect(textbox('count').value).toBe('3')
  })

  it('clears the selection and moves the focus to the list when the selected entity is removed', async () => {
    const { output, input } = setup()
    draw(output, input)
    select(1)
    act(() => {
      textbox('count').focus()
    })
    expect(document.activeElement).toBe(textbox('count'))
    await act(async () => {
      await input.submit(storeInputs('product').removeEntity(SECOND_ENTITY))
    })
    expect(items()).toHaveLength(1)
    expect(items()[0]?.getAttribute('aria-current')).toBeNull()
    expect(container.textContent).toContain('Select an entity or an asset to change it.')
    expect(document.activeElement).toBe(container.querySelector('nav'))
  })

  it('does not move the focus when the focus is not in the inspector', async () => {
    const { output, input } = setup()
    draw(output, input)
    select(1)
    act(() => {
      items()[0]?.focus()
    })
    await act(async () => {
      await input.submit(storeInputs('product').removeEntity(SECOND_ENTITY))
    })
    expect(document.activeElement).toBe(items()[0])
  })

  it('reads no part other than product, product-load, store, product-code, code, constructs, and the parts of the asset files', () => {
    const { output, input } = setup()
    const accessed: string[] = []
    const proxy = new Proxy(output.read(), {
      get: (target, key) => {
        accessed.push(String(key))
        return Reflect.get(target, key) as unknown
      },
    })
    draw({ read: () => proxy, subscribe: (listener) => output.subscribe(listener) }, input)
    select(0)
    expect(accessed.length).toBeGreaterThan(0)
    const allowed = [
      'product',
      PRODUCT_LOAD_ID,
      'product-code',
      'code',
      'store',
      'constructs',
      ASSET_FILES_ID,
      PRODUCT_ASSET_FILES_ID,
    ]
    expect([...new Set(accessed)].filter((key) => !allowed.includes(key))).toEqual([])
    expect(accessed).toContain('product')
    expect(accessed).toContain('code')
  })

  describe('a script fault of the stage link', () => {
    const COLOR_COMPONENT = cid(SAMPLE_ENTITY, COLOR_TYPE)
    const fault = colorFault({ entity: SAMPLE_ENTITY, component: COLOR_COMPONENT })
    const callouts = () => Array.from(container.querySelectorAll('[data-slot="title"]'))

    it('shows the badge on the item and the callout in the group of the component of the fault only', () => {
      const { output } = setup()
      const stage = fakeStagePort({ update: updatePart(fault) })
      draw(output, undefined, connected(stage))
      expect(items()[0].textContent).toContain('Script error')
      expect(items()[1].textContent).not.toContain('Script error')
      select(0)
      expect(callouts()).toHaveLength(1)
      expect(callouts()[0].parentElement?.textContent).toBe(
        'Script errorThe script Color failed at the event time/advance: boom',
      )
      expect(callouts()[0].closest('fieldset')?.querySelector('legend')?.textContent).toContain('Color')
    })

    it('shows the message of a fault of a write through a reference in the callout', () => {
      const { output } = setup()
      const message =
        'The reference "target" is not valid: no component has the ID c_9d8c7b6a-5f4e-4d3c-8b2a-1f0e9d8c7b6a.'
      const reference = colorFault({
        script: 'Painter',
        entity: SAMPLE_ENTITY,
        component: COLOR_COMPONENT,
        message,
        reference: 'target',
      })
      draw(output, undefined, connected(fakeStagePort({ update: updatePart(reference) })))
      select(0)
      expect(callouts()).toHaveLength(1)
      expect(callouts()[0].parentElement?.textContent).toBe(
        `Script errorThe script Painter failed at the event time/advance: ${message}`,
      )
      expect(callouts()[0].closest('fieldset')?.querySelector('legend')?.textContent).toContain('Color')
    })

    it('shows the fault again from the last part while the link is down', () => {
      const { output } = setup()
      const stage = fakeStagePort({ update: updatePart(fault) })
      draw(output, undefined, { state: 'down', port: stage })
      expect(items()[0].textContent).toContain('Script error')
    })

    it('removes the badge and the callout when the fault goes', () => {
      const { output } = setup()
      const stage = fakeStagePort({ update: updatePart(fault) })
      draw(output, undefined, connected(stage))
      select(0)
      act(() => {
        stage.set({ update: updatePart(null) })
      })
      expect(callouts()).toHaveLength(0)
      expect(container.textContent).not.toContain('Script error')
    })

    it('shows nothing with no stage link', () => {
      const { output } = setup()
      draw(output, undefined, STAGE_OFF)
      select(0)
      expect(container.textContent).not.toContain('Script error')
      draw(output, undefined, { state: 'connecting' })
      expect(container.textContent).not.toContain('Script error')
    })

    it('shows nothing when the stage port has no part update', () => {
      const { output } = setup()
      draw(output, undefined, connected(fakeStagePort({})))
      select(0)
      expect(container.textContent).not.toContain('Script error')
    })
  })

  describe('the select Model and the model Workbench', () => {
    const SPRITE_TYPE = 'ct_7c1e2d3f-4a5b-4c6d-8e7f-9a0b1c2d3e4f'
    const ICON_TYPE = 'ct_9e3a4b5c-6d7e-4f8a-9b0c-1d2e3f4a5b6c'
    const IMAGE_FIELD = 'fld_8d2f3e4a-5b6c-4d7e-9f8a-0b1c2d3e4f5a'
    const ICON_FIELD = 'fld_0f4b5c6d-7e8f-4a9b-8c0d-2e3f4a5b6c7d'
    const GENERATOR_TYPE = 'ct_2b3c4d5e-6f7a-4b8c-9d0e-1f2a3b4c5d6e'
    const TARGET = 'fld_3c4d5e6f-7a8b-4c9d-8e0f-2a3b4c5d6e7f'
    const NOTE = 'fld_4d5e6f7a-8b9c-4d0e-9f1a-3b4c5d6e7f80'
    const FRIENDS = 'fld_5e6f7a8b-9c0d-4e1f-8a2b-4c5d6e7f8a91'
    const GENERATOR_ENTITY = 'e_5e6f7a8b-9c0d-4e1f-8a2b-4c5d6e7f8a9b'
    const OTHER_ENTITY = 'e_6a7b8c9d-0e1f-4a2b-9c3d-5e6f7a8b9c0d'
    const ASSET = 'a_5f0e1d2c-3b4a-4c5d-9e8f-7a6b5c4d3e2f'
    const C1 = 'c_9d8c7b6a-5f4e-4d3c-8b2a-1f0e9d8c7b6a'
    const C2 = 'c_7e6d5c4b-3a29-4180-9f7e-6d5c4b3a2918'
    const GENERATOR_COMPONENT = cid(GENERATOR_ENTITY, GENERATOR_TYPE)
    const REASON_RENAMED =
      'The reference is not valid: Sprite · c_9d8c7b6a has no field "image" of the type "bytes" that accepts "image/*". Select a different component.'

    const workbenchModel: Model = {
      assets: [],
      definitions: [
        {
          id: GENERATOR_TYPE,
          label: 'Generator',
          fields: [
            {
              id: TARGET,
              label: 'target',
              type: 'component',
              requires: [{ name: 'image', type: 'bytes', accept: 'image/*' }],
            },
            { id: NOTE, label: 'note', type: 'string' },
            { id: FRIENDS, label: 'friends', type: 'reference-list' },
          ],
        },
      ],
      entities: [
        {
          id: GENERATOR_ENTITY,
          enabled: true,
          components: [
            comp(GENERATOR_ENTITY, GENERATOR_TYPE, { [TARGET]: C1, [NOTE]: 'a', [FRIENDS]: [OTHER_ENTITY] }),
          ],
        },
        { id: OTHER_ENTITY, enabled: true, components: [comp(OTHER_ENTITY, GENERATOR_TYPE)] },
      ],
    }
    const imageField = (id: string, label: string) => ({
      id,
      label,
      type: 'bytes' as const,
      accept: ['image/*'],
    })
    /**
     * The product: `Sprite` has the field `spriteLabel`, and `Icon` has the field `image`.
     */
    const productWith = (spriteLabel: string, withAsset = true): Model => ({
      ...productModel,
      assets:
        withAsset ?
          [
            {
              id: ASSET,
              enabled: true,
              components: [
                { id: C1, type: SPRITE_TYPE, enabled: true, fields: {} },
                { id: C2, type: ICON_TYPE, enabled: true, fields: {} },
              ],
            },
          ]
        : [],
      definitions: [
        ...productModel.definitions,
        { id: SPRITE_TYPE, label: 'Sprite', fields: [imageField(IMAGE_FIELD, spriteLabel)] },
        { id: ICON_TYPE, label: 'Icon', fields: [imageField(ICON_FIELD, 'image')] },
      ],
    })
    const setupWorkbench = () => {
      const hub: Hub = createHub({
        subsystems: [
          createStore({ model: workbenchModel }),
          createStore({ id: 'product', model: productWith('image') }),
        ],
      })
      hub.start()
      return {
        hub,
        output: hub.attach({ id: 'screen', kind: 'output' }),
        input: hub.attach({ id: 'screen-input', kind: 'input' }),
      }
    }
    const modelTrigger = () => {
      const label = Array.from(container.querySelectorAll('label')).find(
        (candidate) => candidate.textContent === 'Model',
      )
      return label?.control as HTMLButtonElement
    }
    const chooseModel = (name: string) => {
      pressElement(modelTrigger())
      pressElement(
        Array.from(document.querySelectorAll('[role="option"]')).find(
          (option) => option.textContent === name,
        ) as Element,
      )
    }
    const targetSelect = () => textbox('target') as unknown as HTMLSelectElement
    const choose = async (control: HTMLSelectElement, value: string) => {
      await act(async () => {
        Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, 'value')?.set?.call(control, value)
        control.dispatchEvent(new Event('change', { bubbles: true }))
        await new Promise((done) => setTimeout(done, 0))
      })
    }
    const submit = async (input: Port, change: Parameters<Port['submit']>[0]) => {
      await act(async () => {
        await input.submit(change)
      })
    }
    const press = async (selector: string) => {
      await act(async () => {
        container.querySelector<HTMLButtonElement>(selector)?.click()
        await new Promise((done) => setTimeout(done, 0))
      })
    }
    const workbenchPart = (output: Port) => output.read().store as Model
    const targetOf = (output: Port) => workbenchPart(output).entities[0]?.components[0]?.fields[TARGET]
    const spriteLabel = (output: Port) =>
      (output.read().product as Model).definitions.find((definition) => definition.id === SPRITE_TYPE)?.fields[0]?.label
    const openWorkbench = (output: Port, input: InputPort | undefined) => {
      draw(output, input)
      chooseModel('Workbench (tools)')
      select(0)
    }
    const alertText = () => container.querySelector('[role="alert"]')?.textContent
    const types = (hub: Hub) => hub.record().map((entry) => entry.type)

    it('opens a type of the workbench with the target workbench', () => {
      const { output } = setupWorkbench()
      const onOpenType = vi.fn()
      act(() => {
        root.render(
          <ProductTool
            port={{ read: output.read, subscribe: output.subscribe, bytesUrl: (hash) => `/bytes/${hash}` }}
            input={undefined}
            stage={STAGE_OFF}
            onOpenType={onOpenType}
          />,
        )
      })
      chooseModel('Workbench (tools)')
      select(0)
      const button = Array.from(container.querySelectorAll<HTMLButtonElement>('legend button')).find(
        (b) => b.textContent === 'Generator',
      )
      pressElement(button as HTMLButtonElement)
      expect(onOpenType).toHaveBeenCalledExactlyOnceWith({
        target: 'workbench',
        type: GENERATOR_TYPE,
        component: GENERATOR_COMPONENT,
        origin: 'component',
      })
    })

    it('shows the select Model at Product and the entities of the part product', () => {
      const { output, input } = setupWorkbench()
      draw(output, input)
      expect(modelTrigger().textContent).toBe('Game')
      expect(items().map((item) => item.textContent)).toEqual(['Color, Countere_99969ed3', 'Countere_5f0c1d2e'])
    })

    it('shows the entities of the part store with Workbench, and clears the selection', () => {
      const { output, input } = setupWorkbench()
      draw(output, input)
      select(0)
      chooseModel('Workbench (tools)')
      expect(modelTrigger().textContent).toBe('Workbench (tools)')
      expect(items().map((item) => item.textContent)).toEqual(['Generatore_5e6f7a8b', 'Generator 2e_6a7b8c9d'])
      expect(items().map((item) => item.getAttribute('aria-current'))).toEqual([null, null])
      expect(container.textContent).toContain('Select an entity or an asset to change it.')
    })

    describe('the selection that the tool reports', () => {
      const calls = () => {
        const onSelection = vi.fn<(selection: readonly string[]) => void>()
        return { onSelection, last: () => onSelection.mock.calls.at(-1)?.[0] }
      }

      it('reports an empty selection at the start', () => {
        const { output, input } = setupWorkbench()
        const { onSelection, last } = calls()
        draw(output, input, STAGE_OFF, onSelection)
        expect(last()).toEqual([])
      })

      it('reports the product entity after a select', () => {
        const { output, input } = setupWorkbench()
        const { onSelection, last } = calls()
        draw(output, input, STAGE_OFF, onSelection)
        select(1)
        expect(last()).toEqual([`product:${SECOND_ENTITY}`])
      })

      it('reports the workbench entity after a change of the model and a select', () => {
        const { output, input } = setupWorkbench()
        const { onSelection, last } = calls()
        draw(output, input, STAGE_OFF, onSelection)
        select(1)
        chooseModel('Workbench (tools)')
        expect(last()).toEqual([])
        select(0)
        expect(last()).toEqual([`workbench:${GENERATOR_ENTITY}`])
      })

      it('reports an empty selection after the removal of the selected entity', async () => {
        const { output, input } = setupWorkbench()
        const { onSelection, last } = calls()
        draw(output, input, STAGE_OFF, onSelection)
        select(1)
        expect(last()).toEqual([`product:${SECOND_ENTITY}`])
        await act(async () => {
          await input.submit(storeInputs('product').removeEntity(SECOND_ENTITY))
        })
        expect(last()).toEqual([])
      })

      it('reports an empty selection when the tool unmounts with an entity selected', () => {
        const { output, input } = setupWorkbench()
        const { onSelection, last } = calls()
        draw(output, input, STAGE_OFF, onSelection)
        select(0)
        expect(last()).toEqual([`product:${SAMPLE_ENTITY}`])
        act(() => {
          root.render(null)
        })
        expect(last()).toEqual([])
      })
    })

    it('shows the entities of the part product again and no selection after Product', () => {
      const { output, input } = setupWorkbench()
      draw(output, input)
      chooseModel('Workbench (tools)')
      select(0)
      chooseModel('Game')
      expect(items().map((item) => item.textContent)).toEqual(['Color, Countere_99969ed3', 'Countere_5f0c1d2e'])
      expect(items().map((item) => item.getAttribute('aria-current'))).toEqual([null, null])
      expect(container.textContent).toContain('Select an entity or an asset to change it.')
    })

    it('shows no script fault callout with Workbench', () => {
      const { output, input } = setupWorkbench()
      const fault = colorFault({ entity: SAMPLE_ENTITY, component: cid(SAMPLE_ENTITY, COLOR_TYPE) })
      draw(output, input, connected(fakeStagePort({ update: updatePart(fault) })))
      expect(items()[0]?.textContent).toContain('Script error')
      chooseModel('Workbench (tools)')
      expect(container.textContent).not.toContain('Script error')
    })

    it('shows no badge Script waits with Workbench', () => {
      const { output, input } = setupWorkbench()
      const waiting = [{ script: 'Color', componentType: COLOR_TYPE, missing: [{ prop: 'phase', field: 'fld_2' }] }]
      draw(output, input, connected(fakeStagePort({ update: updatePart(null, { waiting }) })))
      expect(items()[0]?.textContent).toContain('Script waits')
      chooseModel('Workbench (tools)')
      expect(container.textContent).not.toContain('Script waits')
    })

    it('shows the options of the field target and its value, with no error line', () => {
      const { output, input } = setupWorkbench()
      openWorkbench(output, input)
      const options = Array.from(targetSelect().querySelectorAll('option')).map((option) => option.textContent)
      expect(options).toEqual([
        'Sprite · c_9d8c7b6a in asset Sprite, Icon · a_5f0e1d2c',
        'Icon · c_7e6d5c4b in asset Sprite, Icon · a_5f0e1d2c',
      ])
      expect(targetSelect().value).toBe(C1)
      expect(container.textContent).not.toContain('The reference is not valid')
    })

    it('sends one store/set-field and no product/set-field for a commit, and shows the part store', async () => {
      const { hub, output, input } = setupWorkbench()
      openWorkbench(output, input)
      type(textbox('note'), 'b')
      await enter(textbox('note'))
      expect(types(hub)).toEqual(['store/set-field'])
      expect(hub.record()[0]).toMatchObject({
        source: 'screen-input',
        payload: { component: GENERATOR_COMPONENT, field: NOTE, value: 'b' },
      })
      expect(workbenchPart(output).entities[0]?.components[0]?.fields[NOTE]).toBe('b')
      expect(textbox('note').value).toBe('b')
    })

    it('sends one store/set-field for a selection of the field target', async () => {
      const { hub, output, input } = setupWorkbench()
      openWorkbench(output, input)
      await choose(targetSelect(), C2)
      expect(types(hub)).toEqual(['store/set-field'])
      expect(hub.record()[0]).toMatchObject({ payload: { component: GENERATOR_COMPONENT, field: TARGET, value: C2 } })
      expect(targetOf(output)).toBe(C2)
    })

    it('shows the state of a rejected change of the workbench model', async () => {
      const { output } = setupWorkbench()
      const input: InputPort = { submit: () => Promise.resolve({ ok: false, reason: 'not-running', problems: [] }) }
      openWorkbench(output, input)
      type(textbox('note'), 'b')
      await enter(textbox('note'))
      expect(alertText()).toBe('The value is not saved. The workbench does not run. Start it, and try again.')
      expect(textbox('note').value).toBe('b')
    })

    it('restores the value of the part store with Escape and sends no input', () => {
      const { hub, output, input } = setupWorkbench()
      openWorkbench(output, input)
      type(textbox('note'), '99')
      act(() => {
        textbox('note').dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true }))
      })
      expect(textbox('note').value).toBe('a')
      expect(hub.record()).toHaveLength(0)
    })

    it('sends one store/clear-field for the button Clear, and no product/clear-field', async () => {
      const { hub, output, input } = setupWorkbench()
      openWorkbench(output, input)
      await press('button[aria-label="Clear note"]')
      expect(types(hub)).toEqual(['store/clear-field'])
      expect(hub.record()[0]).toMatchObject({ payload: { component: GENERATOR_COMPONENT, field: NOTE } })
      expect(textbox('note').value).toBe('')
    })

    it('sends store/add-reference and store/remove-reference for the list control', async () => {
      const { hub, output, input } = setupWorkbench()
      openWorkbench(output, input)
      await press('[role="group"] button:not([aria-label])')
      await press('fieldset li button[aria-label^="Remove "]')
      expect(types(hub)).toEqual(['store/add-reference', 'store/remove-reference'])
      expect(hub.record()[0]).toMatchObject({
        payload: { component: GENERATOR_COMPONENT, field: FRIENDS, reference: GENERATOR_ENTITY },
      })
    })

    it('sends store/set-entity-enabled and store/set-component-enabled for the flags', async () => {
      const { hub, output, input } = setupWorkbench()
      openWorkbench(output, input)
      const click = async (name: string) => {
        await act(async () => {
          container.querySelector<HTMLInputElement>(`input[aria-label="${name}"]`)?.click()
          await new Promise((done) => setTimeout(done, 0))
        })
      }
      await click('Entity enabled')
      await click(`Generator ${GENERATOR_COMPONENT.slice(0, 10)} enabled`)
      expect(types(hub)).toEqual(['store/set-entity-enabled', 'store/set-component-enabled'])
      expect(hub.record()[0]).toMatchObject({ payload: { entity: GENERATOR_ENTITY, enabled: false } })
      expect(hub.record()[1]).toMatchObject({ payload: { component: GENERATOR_COMPONENT, enabled: false } })
    })

    it('restores C1 after a rewind of a change of the field target from C1 to C2', async () => {
      const { hub, output, input } = setupWorkbench()
      openWorkbench(output, input)
      const before = hub.seq
      await choose(targetSelect(), C2)
      expect(targetSelect().value).toBe(C2)
      await submit(input, hubInputs.rewind(before))
      expect(targetOf(output)).toBe(C1)
      expect(targetSelect().value).toBe(C1)
    })

    it('restores C1 after a rewind of a clear of the field target', async () => {
      const { hub, output, input } = setupWorkbench()
      openWorkbench(output, input)
      const before = hub.seq
      await press('button[aria-label="Clear target"]')
      expect(targetOf(output)).toBeUndefined()
      expect(targetSelect().selectedOptions[0].textContent).toBe('No value')
      await submit(input, hubInputs.rewind(before))
      expect(targetOf(output)).toBe(C1)
      expect(targetSelect().value).toBe(C1)
    })

    it('shows the error state after a rename of the field image, and leaves it after the rename back', async () => {
      const { output, input } = setupWorkbench()
      openWorkbench(output, input)
      await submit(input, storeInputs('product').replaceModel(productWith('picture')))
      expect(container.textContent).toContain(REASON_RENAMED)
      expect(targetSelect().getAttribute('aria-invalid')).toBe('true')
      expect(targetSelect().value).toBe(C1)
      await submit(input, storeInputs('product').replaceModel(productWith('image')))
      expect(container.textContent).not.toContain('The reference is not valid')
      expect(targetSelect().hasAttribute('aria-invalid')).toBe(false)
    })

    it('shows the error state when the asset of the target goes, and keeps the value', async () => {
      const { output, input } = setupWorkbench()
      openWorkbench(output, input)
      await submit(input, storeInputs('product').replaceModel(productWith('image', false)))
      expect(container.textContent).toContain(
        `The reference is not valid: no component has the ID ${C1}. Select a different component.`,
      )
      expect(targetSelect().getAttribute('aria-invalid')).toBe('true')
      expect(targetOf(output)).toBe(C1)
    })

    it('repairs the error state by a selection of a different component', async () => {
      const { hub, output, input } = setupWorkbench()
      openWorkbench(output, input)
      await submit(input, storeInputs('product').replaceModel(productWith('picture')))
      expect(targetSelect().getAttribute('aria-invalid')).toBe('true')
      await choose(targetSelect(), C2)
      expect(hub.record().at(-1)).toMatchObject({ type: 'store/set-field', payload: { value: C2 } })
      expect(container.textContent).not.toContain('The reference is not valid')
      expect(targetSelect().hasAttribute('aria-invalid')).toBe(false)
      expect(targetSelect().value).toBe(C2)
    })

    describe('a refused write through a reference', () => {
      const REFUSED = `The script Generator cannot write through the reference "target" of the component ${GENERATOR_COMPONENT}: no component has the ID ${C1}.`
      const NO_TARGET = `The reference is not valid: no component has the ID ${C1}. Select a different component.`

      /**
       * An input port that refuses `store/set-field` while the product has no asset, as the hub does for a handler that writes through `target`.
       */
      const refusing = (hub: Hub, input: Port): InputPort => ({
        submit: (change) =>
          change.type === 'store/set-field' && (hub.read().product as Model).assets.length === 0 ?
            Promise.resolve({
              ok: false,
              reason: 'invalid',
              problems: [{ message: REFUSED, path: ['through', GENERATOR_COMPONENT, 'target'] }],
            } as never)
          : input.submit(change),
      })
      const lines = () => Array.from(container.querySelectorAll('[role="alert"]')).map((line) => line.textContent)

      it('shows the problem in the row of the change, and the reason line of the target', async () => {
        const { hub, output, input } = setupWorkbench()
        openWorkbench(output, refusing(hub, input))
        await submit(input, storeInputs('product').replaceModel(productWith('image', false)))
        type(textbox('note'), 'c')
        await enter(textbox('note'))
        expect(lines()).toContain(`The value is not saved. ${REFUSED}`)
        expect(container.textContent).toContain(NO_TARGET)
        expect(targetSelect().getAttribute('aria-invalid')).toBe('true')
        expect(textbox('note').value).toBe('c')
      })

      it('shows no line after the next change when the target is back', async () => {
        const { hub, output, input } = setupWorkbench()
        const before = hub.seq
        openWorkbench(output, refusing(hub, input))
        await submit(input, storeInputs('product').replaceModel(productWith('image', false)))
        type(textbox('note'), 'c')
        await enter(textbox('note'))
        expect(lines()).toContain(`The value is not saved. ${REFUSED}`)
        await submit(input, hubInputs.rewind(before))
        type(textbox('note'), 'b')
        await enter(textbox('note'))
        expect(lines()).toEqual([])
        expect(container.textContent).not.toContain('The reference is not valid')
        expect(hub.record().at(-1)).toMatchObject({ type: 'store/set-field', payload: { value: 'b' } })
        expect(textbox('note').value).toBe('b')
      })
    })

    it('leaves the error state after a rewind of the rename, with the label image and the same value', async () => {
      const { hub, output, input } = setupWorkbench()
      openWorkbench(output, input)
      const before = hub.seq
      await submit(input, storeInputs('product').replaceModel(productWith('picture')))
      expect(container.textContent).toContain(REASON_RENAMED)
      expect(spriteLabel(output)).toBe('picture')
      await submit(input, hubInputs.rewind(before))
      expect(container.textContent).not.toContain('The reference is not valid')
      expect(targetSelect().hasAttribute('aria-invalid')).toBe(false)
      expect(targetSelect().value).toBe(C1)
      expect(targetOf(output)).toBe(C1)
      expect(spriteLabel(output)).toBe('image')
    })
  })

  describe('the names of the assets', () => {
    const ASSET = 'a_5f0e1d2c-3b4a-4c5d-9e8f-7a6b5c4d3e2f'
    const IMAGE = 'ct_0a1b2c3d-1111-4222-8333-444455556666'
    const imageModel: Model = {
      definitions: [{ id: IMAGE, label: 'Image', fields: [] }],
      assets: [{ id: ASSET, enabled: true, components: [comp(ASSET, IMAGE)] }],
      entities: [],
    }
    const withParts = () => {
      const hub: Hub = createHub({
        subsystems: [
          createStore({ model: imageModel }),
          createAssetFilesPart({ id: ASSET_FILES_ID }),
          createStore({ id: 'product', model: imageModel }),
          createAssetFilesPart({ id: PRODUCT_ASSET_FILES_ID }),
        ],
      })
      hub.start()
      const output = hub.attach({ id: 'screen', kind: 'output' })
      const other = hub.attach({ id: 'other', kind: 'input' })
      return { output, other }
    }
    const label = () => container.querySelector('[data-asset-label]')?.textContent
    const send = async (port: Port, input: Parameters<Port['submit']>[0]) => {
      await act(async () => {
        expect(await port.submit(input)).toMatchObject({ ok: true })
      })
    }
    const chooseModel = (name: string) => {
      pressElement(textbox('Model'))
      const options = Array.from(document.querySelectorAll('[role="option"]'))
      pressElement(options.find((option) => option.textContent === name) as Element)
    }

    it('follows a change of each part of the asset files', async () => {
      const { output, other } = withParts()
      draw(output, undefined)
      expect(label()).toBe('Image')
      await send(other, assetFilesInputs(PRODUCT_ASSET_FILES_ID).set({ [ASSET]: ['assets/gold-ring.png'] }))
      expect(label()).toBe('gold-ring')
      await send(other, assetFilesInputs(ASSET_FILES_ID).set({ [ASSET]: ['assets/moon.png'] }))
      expect(label()).toBe('gold-ring')
      chooseModel('Workbench (tools)')
      expect(label()).toBe('moon')
      await send(other, assetFilesInputs(ASSET_FILES_ID).set({}))
      expect(label()).toBe('Image')
      chooseModel('Game')
      expect(label()).toBe('gold-ring')
    })

    it('shows the labels of the types for a part that is not valid', () => {
      const { output } = withParts()
      const state = { ...output.read(), [PRODUCT_ASSET_FILES_ID]: { [ASSET]: ['../state.json'] } }
      draw({ read: () => state, subscribe: () => () => undefined }, undefined)
      expect(label()).toBe('Image')
    })
  })

  describe('a waiting script of the stage link', () => {
    const waiting = [{ script: 'Color', componentType: COLOR_TYPE, missing: [{ prop: 'phase', field: 'fld_2' }] }]
    const stageWith = () => fakeStagePort({ update: updatePart(null, { waiting }) })

    it('shows the badge and the callout with the label of the type, and removes them when the wait ends', () => {
      const { output } = setup()
      const stage = stageWith()
      draw(output, undefined, connected(stage))
      expect(items()[0].textContent).toContain('Script waits')
      select(0)
      const callouts = () => Array.from(container.querySelectorAll('[data-slot="title"]'))
      expect(callouts().map((title) => title.parentElement?.textContent)).toEqual([
        'Script waitsThe script Color waits for the field fld_2 of the prop "phase". The component type Color does not have it. The script runs again when the field comes back or when the script changes.',
      ])
      act(() => {
        stage.set({ update: updatePart(null) })
      })
      expect(callouts()).toHaveLength(0)
      expect(container.textContent).not.toContain('Script waits')
    })
  })

  describe('the structure controls', () => {
    const NEW_ENTITY = 'e_0a1b2c3d-4e5f-4a6b-8c7d-9e0f1a2b3c4d'
    const NEW_COMPONENT = 'c_1b2c3d4e-5f6a-4b7c-9d8e-0f1a2b3c4d5e'
    const WB_TYPE = 'ct_2c3d4e5f-6a7b-4c8d-8e9f-1a2b3c4d5e6f'
    const makeId = (prefix: string) => (prefix === 'e' ? NEW_ENTITY : NEW_COMPONENT)
    const workbenchModel: Model = {
      assets: [],
      definitions: [{ id: WB_TYPE, label: 'Generator', fields: [] }],
      entities: [],
    }

    const render = (output: Pick<Port, 'read' | 'subscribe'>, input: InputPort | undefined) => {
      act(() => {
        root.render(
          <ProductTool
            port={{ read: output.read, subscribe: output.subscribe, bytesUrl: (hash) => `/bytes/${hash}` }}
            input={input}
            stage={STAGE_OFF}
            makeId={makeId}
          />,
        )
      })
    }
    const create = () => container.querySelector<HTMLButtonElement>('[data-create-entity]')
    const typeTrigger = () => container.querySelector<HTMLButtonElement>('[data-add-component] [role="combobox"]')
    const addButton = () =>
      container.querySelector<HTMLButtonElement>('[data-add-component] button:not([role="combobox"])')
    const pressAsync = async (element: Element | null | undefined) => {
      pressElement(element as Element)
      await act(async () => {
        await new Promise((done) => setTimeout(done, 0))
      })
    }
    const chooseOption = (trigger: Element | null | undefined, label: string) => {
      pressElement(trigger as Element)
      pressElement(
        Array.from(document.querySelectorAll('[role="option"]')).find((o) => o.textContent === label) as Element,
      )
    }
    const chooseModel = (name: string) => {
      const label = Array.from(container.querySelectorAll('label')).find((l) => l.textContent === 'Model')
      chooseOption(label?.control, name)
    }
    const withEntity = (model: Model): Model => ({
      ...model,
      entities: [...model.entities, { id: NEW_ENTITY, enabled: true, components: [] }],
    })
    const alertText = () => container.querySelector('[role="alert"]')?.textContent
    const current = () => items().map((item) => item.getAttribute('aria-current'))

    it('sends product/add-entity with the ID of makeId, selects the new entity, and focuses Component type', async () => {
      const { hub, output, input } = setup()
      render(output, input)
      select(0)
      await pressAsync(create())
      expect(hub.record()).toHaveLength(1)
      expect(hub.record()[0]).toMatchObject({
        type: 'product/add-entity',
        payload: { entity: { id: NEW_ENTITY, components: [] } },
      })
      expect(items().map((item) => item.textContent)).toEqual([
        'Color, Countere_99969ed3',
        'Countere_5f0c1d2e',
        'No componentse_0a1b2c3d',
      ])
      expect(current()).toEqual([null, null, 'true'])
      expect(document.activeElement).toBe(typeTrigger())
      expect(container.querySelector('h2')?.textContent).toBe('No components')
    })

    it('sends store/add-entity with the model Workbench and does not change the part product', async () => {
      const { hub, output, input } = setup()
      render(output, input)
      chooseModel('Workbench (tools)')
      const before = output.read().product
      await pressAsync(create())
      expect(hub.record().map((entry) => entry.type)).toEqual(['store/add-entity'])
      expect(output.read().product).toBe(before)
      expect((output.read().store as Model).entities.map((entity) => entity.id)).toEqual([NEW_ENTITY])
      expect(current()).toEqual(['true'])
    })

    it('sends product/add-component with the entity, the type, and the ID of makeId', async () => {
      const { hub, output, input } = setup()
      render(output, input)
      select(1)
      chooseOption(typeTrigger(), 'Color')
      await pressAsync(addButton())
      expect(hub.record()[0]).toMatchObject({
        type: 'product/add-component',
        payload: { entity: SECOND_ENTITY, component: { id: NEW_COMPONENT, type: COLOR_TYPE, fields: {} } },
      })
      expect(Array.from(container.querySelectorAll('legend')).map((l) => l.textContent)).toEqual([
        `Counter ${cid(SECOND_ENTITY, COUNTER_TYPE).slice(0, 10)}`,
        `Color ${NEW_COMPONENT.slice(0, 10)}`,
      ])
      expect(typeTrigger()?.textContent).toBe('Color')
    })

    it('sends store/add-component and offers the types of the workbench model with the model Workbench', async () => {
      const hub: Hub = createHub({
        subsystems: [
          createStore({ model: { ...workbenchModel, entities: [{ id: NEW_ENTITY, enabled: true, components: [] }] } }),
          createStore({ id: 'product', model: productModel }),
        ],
      })
      hub.start()
      const output = hub.attach({ id: 'screen', kind: 'output' })
      const input = hub.attach({ id: 'screen-input', kind: 'input' })
      render(output, input)
      chooseModel('Workbench (tools)')
      select(0)
      pressElement(typeTrigger() as Element)
      expect(Array.from(document.querySelectorAll('[role="option"]')).map((o) => o.textContent)).toEqual(['Generator'])
      pressElement(document.querySelector('[role="option"]') as Element)
      await pressAsync(addButton())
      expect(hub.record().map((entry) => entry.type)).toEqual(['store/add-component'])
      expect((output.read().store as Model).entities[0]?.components.map((c) => c.type)).toEqual([WB_TYPE])
    })

    it('shows the alert and keeps the selection after a refusal of the store', async () => {
      const { output, input } = setup()
      render(output, input)
      select(1)
      const same = (prefix: string) => (prefix === 'e' ? SAMPLE_ENTITY : NEW_COMPONENT)
      act(() => {
        root.render(
          <ProductTool
            port={{ read: output.read, subscribe: output.subscribe, bytesUrl: (hash) => `/bytes/${hash}` }}
            input={input}
            stage={STAGE_OFF}
            makeId={same}
          />,
        )
      })
      await pressAsync(create())
      expect(alertText()).toMatch(/^The entity is not created\. /)
      expect(current()).toEqual([null, 'true'])
      expect(items()).toHaveLength(2)
    })

    it('names the panel in the text for the outcome unknown', async () => {
      const { output } = setup()
      render(output, { submit: () => Promise.reject(new LinkClosedError()) })
      await pressAsync(create())
      expect(alertText()).toBe(
        'The entity is not created. The connection ended before an answer. Look at the panel after it connects.',
      )
    })

    it('disables Create entity, Component type, and Add component with no input port', () => {
      const { output } = setup()
      render(output, undefined)
      select(0)
      expect(create()?.disabled).toBe(true)
      expect(typeTrigger()?.disabled).toBe(true)
      expect(addButton()?.disabled).toBe(true)
    })

    describe('the outcome and the change of the part, in each order', () => {
      const deferred = () => {
        let resolve: (outcome: SubmitResult) => void = () => undefined
        const promise = new Promise<SubmitResult>((done) => (resolve = done))
        return { promise, resolve }
      }
      const fake = () => {
        const port = fakeStagePort({ product: productModel, store: workbenchModel })
        const wait = deferred()
        const submit = vi.fn(() => wait.promise)
        return {
          port,
          wait,
          submit,
          input: { submit } satisfies InputPort,
        }
      }
      const resolveOk = async (wait: ReturnType<typeof deferred>) => {
        await act(async () => {
          wait.resolve({ ok: true, seq: 1 })
          await Promise.resolve()
        })
      }
      const addToPart = (port: ReturnType<typeof fakeStagePort>) => {
        act(() => {
          port.set({ product: withEntity(productModel), store: workbenchModel })
        })
      }

      it('the outcome first: selects the entity when the part holds it, and focuses Component type', async () => {
        const { port, wait, input, submit } = fake()
        render(port, input)
        select(0)
        pressElement(create() as Element)
        expect(submit).toHaveBeenCalledTimes(1)
        await resolveOk(wait)
        expect(current()).toEqual(['true', null])
        addToPart(port)
        expect(current()).toEqual([null, null, 'true'])
        expect(document.activeElement).toBe(typeTrigger())
      })

      it('the part first: keeps the selection until the outcome, then selects the entity and focuses Component type', async () => {
        const { port, wait, input } = fake()
        render(port, input)
        select(0)
        pressElement(create() as Element)
        addToPart(port)
        expect(current()).toEqual(['true', null, null])
        expect(document.activeElement).not.toBe(typeTrigger())
        await resolveOk(wait)
        expect(current()).toEqual([null, null, 'true'])
        expect(document.activeElement).toBe(typeTrigger())
      })

      it('the part first with no selection before: the entity is not selected until the outcome', async () => {
        const { port, wait, input } = fake()
        render(port, input)
        pressElement(create() as Element)
        addToPart(port)
        expect(current()).toEqual([null, null, null])
        await resolveOk(wait)
        expect(current()).toEqual([null, null, 'true'])
      })

      it('a refusal does not change the selection, also when the part holds the entity later', async () => {
        const { port, wait, input } = fake()
        render(port, input)
        select(1)
        pressElement(create() as Element)
        await act(async () => {
          wait.resolve({ ok: false, reason: 'invalid', problems: [{ message: 'The ID is in use.' }] })
          await Promise.resolve()
        })
        expect(alertText()).toBe('The entity is not created. The ID is in use.')
        addToPart(port)
        expect(current()).toEqual([null, 'true', null])
      })
    })

    describe('the copy of Duplicate, in each order of the outcome and the part', () => {
      const deferred = () => {
        let resolve: (outcome: SubmitResult) => void = () => undefined
        const promise = new Promise<SubmitResult>((done) => (resolve = done))
        return { promise, resolve }
      }
      const withCopy = (model: Model): Model => ({
        ...model,
        entities: [model.entities[0], { id: NEW_ENTITY, enabled: true, components: [] }, ...model.entities.slice(1)],
      })
      const rig = () => {
        const port = fakeStagePort({ product: productModel, store: workbenchModel })
        const wait = deferred()
        const submit = vi.fn(() => wait.promise)
        return { port, wait, input: { submit } satisfies InputPort, submit }
      }
      const duplicate = (id: string) => {
        act(() => {
          ;(listing.props as EntityListProps).actions?.duplicate(id)
        })
      }
      const resolveOk = async (wait: ReturnType<typeof deferred>) => {
        await act(async () => {
          wait.resolve({ ok: true, seq: 1 })
          await Promise.resolve()
        })
      }
      const addCopy = (port: ReturnType<typeof fakeStagePort>) => {
        act(() => {
          port.set({ product: withCopy(productModel), store: workbenchModel })
        })
      }
      const rowOf = (id: string) => container.querySelector(`[data-entity-row="${id}"]`)

      it('the outcome first: selects the copy when the part holds it, and focuses its row', async () => {
        const { port, wait, input, submit } = rig()
        render(port, input)
        select(0)
        duplicate(SAMPLE_ENTITY)
        expect(submit).toHaveBeenCalledTimes(1)
        await resolveOk(wait)
        expect(current()).toEqual(['true', null])
        addCopy(port)
        expect(current()).toEqual([null, 'true', null])
        expect(document.activeElement).toBe(rowOf(NEW_ENTITY))
        expect(document.activeElement).not.toBe(typeTrigger())
      })

      it('the part first: keeps the selection until the outcome, then selects the copy and focuses its row', async () => {
        const { port, wait, input } = rig()
        render(port, input)
        select(1)
        duplicate(SAMPLE_ENTITY)
        addCopy(port)
        expect(current()).toEqual([null, null, 'true'])
        expect(document.activeElement).not.toBe(rowOf(NEW_ENTITY))
        await resolveOk(wait)
        expect(current()).toEqual([null, 'true', null])
        expect(document.activeElement).toBe(rowOf(NEW_ENTITY))
      })

      it('a refusal does not change the selection or the focus', async () => {
        const { port, wait, input } = rig()
        render(port, input)
        select(1)
        duplicate(SAMPLE_ENTITY)
        await act(async () => {
          wait.resolve({ ok: false, reason: 'invalid', problems: [{ message: 'The ID is in use.' }] })
          await Promise.resolve()
        })
        expect(alertText()).toBe('The entity is not duplicated. The ID is in use.')
        addCopy(port)
        expect(current()).toEqual([null, null, 'true'])
        expect(document.activeElement).not.toBe(rowOf(NEW_ENTITY))
      })
    })

    describe('the removal of an entity and of a component', () => {
      const LINK = 'ct_00000000-0000-4000-8000-000000000011'
      const GEN = 'ct_00000000-0000-4000-8000-000000000012'
      const NAME = 'fld_00000000-0000-4000-8000-000000000001'
      const TO = 'fld_00000000-0000-4000-8000-000000000002'
      const TARGET = 'fld_00000000-0000-4000-8000-000000000004'
      const P1 = 'e_a1000000-0000-4000-8000-000000000101'
      const P2 = 'e_a2000000-0000-4000-8000-000000000102'
      const P3 = 'e_a3000000-0000-4000-8000-000000000103'
      const P4 = 'e_a4000000-0000-4000-8000-000000000104'
      const W1 = 'e_b1000000-0000-4000-8000-000000000201'
      const W2 = 'e_b2000000-0000-4000-8000-000000000202'
      const CK = 'c_f1000000-0000-4000-8000-000000000301'
      const CL = 'c_f2000000-0000-4000-8000-000000000302'
      const CV = 'c_f3000000-0000-4000-8000-000000000303'
      const CM = 'c_f4000000-0000-4000-8000-000000000304'
      const CP = 'c_f5000000-0000-4000-8000-000000000305'
      const CW = 'c_f6000000-0000-4000-8000-000000000306'
      const CWB = 'c_f7000000-0000-4000-8000-000000000307'
      const definitions = [
        {
          id: LINK,
          label: 'Link',
          fields: [
            { id: NAME, label: 'name', type: 'string' as const },
            { id: TO, label: 'to', type: 'reference' as const },
          ],
        },
        { id: GEN, label: 'Gen', fields: [{ id: TARGET, label: 'target', type: 'component' as const }] },
      ]
      const part = (id: string, type: string, fields: Record<string, string> = {}) => ({
        id,
        type,
        enabled: true,
        fields,
      })
      const product: Model = {
        assets: [],
        definitions,
        entities: [
          { id: P1, enabled: true, components: [part(CK, LINK), part(CL, LINK)] },
          { id: P2, enabled: true, components: [part(CV, LINK, { [TO]: P1 })] },
          { id: P3, enabled: true, components: [part(CM, LINK, { [NAME]: 'm' })] },
          { id: P4, enabled: true, components: [part(CP, GEN, { [TARGET]: CWB })] },
        ],
      }
      const workbench: Model = {
        assets: [],
        definitions,
        entities: [
          { id: W1, enabled: true, components: [part(CW, GEN, { [TARGET]: CK })] },
          { id: W2, enabled: true, components: [part(CWB, LINK)] },
        ],
      }
      const rm = (id: string) => container.querySelector<HTMLButtonElement>(`[data-remove-component="${id}"]`)
      const rmEntity = () => container.querySelector<HTMLButtonElement>('[data-remove-entity]')
      const cancel = () => container.querySelector<HTMLButtonElement>('[data-remove-check-cancel]')
      const checkRemove = () =>
        cancel()?.parentElement?.querySelector<HTMLButtonElement>('button:not([data-remove-check-cancel])')
      const checkText = () => cancel()?.parentElement?.parentElement?.textContent
      const hubOf = () => {
        const hub: Hub = createHub({
          subsystems: [createStore({ model: workbench }), createStore({ id: 'product', model: product })],
        })
        hub.start()
        return {
          hub,
          output: hub.attach({ id: 'screen', kind: 'output' }),
          input: hub.attach({ id: 'screen-input', kind: 'input' }),
        }
      }
      const types = (hub: Hub) => hub.record().map((entry) => entry.type)

      it('sends product/remove-component at once for a component with no value, and moves the focus to the last Remove', async () => {
        const { hub, output, input } = hubOf()
        render(output, input)
        select(0)
        await pressAsync(rm(CL))
        expect(types(hub)).toEqual(['product/remove-component'])
        expect(hub.record()[0]).toMatchObject({ payload: { component: CL } })
        expect(cancel()).toBeNull()
        expect(rm(CL)).toBeNull()
        expect(document.activeElement).toBe(rm(CK))
      })

      it('shows the check for a value of the workbench model that the removal breaks, and sends product/remove-component', async () => {
        const { hub, output, input } = hubOf()
        render(output, input)
        select(0)
        pressElement(rm(CK) as Element)
        expect(hub.record()).toHaveLength(0)
        expect(checkText()).toContain(`target of Gen · ${W1.slice(0, 10)} (Workbench)`)
        await pressAsync(checkRemove())
        expect(types(hub)).toEqual(['product/remove-component'])
        expect((output.read().product as Model).entities[0]?.components.map((c) => c.id)).toEqual([CL])
      })

      it('shows the check for a value of the product that the removal breaks with the model Workbench, and sends store/remove-component', async () => {
        const { hub, output, input } = hubOf()
        render(output, input)
        chooseModel('Workbench (tools)')
        select(1)
        pressElement(rm(CWB) as Element)
        expect(hub.record()).toHaveLength(0)
        expect(checkText()).toContain(`target of Gen · ${P4.slice(0, 10)} (Product)`)
        await pressAsync(checkRemove())
        expect(types(hub)).toEqual(['store/remove-component'])
      })

      it('sends store/remove-entity with the model Workbench and clears the selection', async () => {
        const { hub, output, input } = hubOf()
        render(output, input)
        chooseModel('Workbench (tools)')
        select(0)
        pressElement(rmEntity() as Element)
        expect(types(hub)).toEqual([])
        await pressAsync(checkRemove())
        expect(types(hub)).toEqual(['store/remove-entity'])
        expect(current()).toEqual([null])
        expect(items().map((item) => item.textContent)).toEqual([`Linke_b2000000`])
      })

      it('shows the field that blocks the removal, selects the owner with its button, and sends nothing', () => {
        const { hub, output, input } = hubOf()
        render(output, input)
        select(0)
        pressElement(rmEntity() as Element)
        expect(checkText()).toContain('These fields name the entity. Clear each one first:')
        expect(checkRemove()).toBeNull()
        pressElement(
          [...container.querySelectorAll('button')].find(
            (button) => button.textContent === `to of Link · ${P2.slice(0, 10)}`,
          ) as Element,
        )
        expect(cancel()).toBeNull()
        expect(current()).toEqual([null, 'true', null, null])
        expect(container.querySelector('h2')?.textContent).toBe('Link')
        expect(hub.record()).toHaveLength(0)
      })

      it('sends product/remove-entity from the check of an entity with a value, and selects nothing after it', async () => {
        const { hub, output, input } = hubOf()
        render(output, input)
        select(2)
        pressElement(rmEntity() as Element)
        expect(checkText()).toContain('It loses 1 value.')
        await pressAsync(checkRemove())
        expect(types(hub)).toEqual(['product/remove-entity'])
        expect(items()).toHaveLength(3)
        expect(current()).toEqual([null, null, null])
      })

      it('moves the focus to the list after the removal of the selected entity from the check', async () => {
        const { output, input } = hubOf()
        render(output, input)
        select(2)
        act(() => {
          rmEntity()?.focus()
        })
        pressElement(rmEntity() as Element)
        expect(document.activeElement).toBe(cancel())
        await pressAsync(checkRemove())
        expect(document.activeElement).toBe(container.querySelector('nav'))
      })

      it('disables each remove button with no input port', () => {
        const { output } = hubOf()
        render(output, undefined)
        select(0)
        expect(rmEntity()?.disabled).toBe(true)
        expect(rm(CK)?.disabled).toBe(true)
      })

      describe('a refusal and the outcome unknown', () => {
        const fake = (submit: InputPort['submit']) => {
          const port = fakeStagePort({ product, store: workbench })
          return { port, input: { submit } satisfies InputPort }
        }
        it('shows the alert of the store in the check, and keeps the check open', async () => {
          const { port, input } = fake(() =>
            Promise.resolve({ ok: false, reason: 'invalid', problems: [{ message: 'The entity is named.' }] }),
          )
          render(port, input)
          select(2)
          pressElement(rmEntity() as Element)
          await pressAsync(checkRemove())
          expect(cancel()).not.toBeNull()
          expect(alertText()).toBe('The entity is not removed. The entity is named.')
        })

        it('names the panel in the text for the outcome unknown', async () => {
          const { port, input } = fake(() => Promise.reject(new LinkClosedError()))
          render(port, input)
          select(0)
          await pressAsync(rm(CL))
          expect(alertText()).toBe(
            'The component is not removed. The connection ended before an answer. Look at the panel after it connects.',
          )
        })
      })

      describe('the outcome and the change of the part, in each order', () => {
        const deferred = () => {
          let resolve: (outcome: SubmitResult) => void = () => undefined
          const promise = new Promise<SubmitResult>((done) => (resolve = done))
          return { promise, resolve }
        }
        const without = (entity: string, component: string): Model => ({
          ...product,
          entities: product.entities.map((e) =>
            e.id === entity ? { ...e, components: e.components.filter((c) => c.id !== component) } : e,
          ),
        })
        const setup = () => {
          const port = fakeStagePort({ product, store: workbench })
          const wait = deferred()
          const submit = vi.fn(() => wait.promise)
          return { port, wait, submit, input: { submit } satisfies InputPort }
        }
        const resolveOk = async (wait: ReturnType<typeof deferred>) => {
          await act(async () => {
            wait.resolve({ ok: true, seq: 1 })
            await Promise.resolve()
          })
        }

        it('the outcome first: the focus goes to the Remove of the last group when the part changes', async () => {
          const { port, wait, input } = setup()
          render(port, input)
          select(0)
          pressElement(rm(CL) as Element)
          await resolveOk(wait)
          act(() => {
            ;(document.activeElement as HTMLElement | null)?.blur()
          })
          act(() => {
            port.set({ product: without(P1, CL), store: workbench })
          })
          expect(document.activeElement).toBe(rm(CK))
        })

        it('the part first: the focus goes to the Remove of the last group when the outcome arrives', async () => {
          const { port, wait, input } = setup()
          render(port, input)
          select(0)
          pressElement(rm(CL) as Element)
          act(() => {
            port.set({ product: without(P1, CL), store: workbench })
          })
          expect(document.activeElement).not.toBe(rm(CK))
          await resolveOk(wait)
          expect(document.activeElement).toBe(rm(CK))
        })

        it('the part first, for the entity: the selection clears and the focus goes to the list after the outcome', async () => {
          const { port, wait, input } = setup()
          render(port, input)
          select(3)
          act(() => {
            rmEntity()?.focus()
          })
          pressElement(rmEntity() as Element)
          act(() => {
            port.set({ product: { ...product, entities: product.entities.slice(0, 3) }, store: workbench })
          })
          await resolveOk(wait)
          expect(current()).toEqual([null, null, null])
          expect(container.querySelector('nav')?.contains(document.activeElement)).toBe(true)
        })
      })
    })
  })

  describe('a go-to of the page', () => {
    const IMAGE = 'ct_0a1b2c3d-1111-4222-8333-444455556666'
    const assetId = (index: number) => `a_${String(index).padStart(8, '0')}-0000-4000-8000-000000000000`
    const withAssets: Model = {
      ...productModel,
      definitions: [...productModel.definitions, { id: IMAGE, label: 'Image', fields: [] }],
      assets: Array.from({ length: 10 }, (_, index) => ({
        id: assetId(index),
        enabled: true,
        components: [comp(assetId(index), IMAGE)],
      })),
    }
    const COLOR_COMPONENT = cid(SAMPLE_ENTITY, COLOR_TYPE)
    const COUNTER_COMPONENT = cid(SAMPLE_ENTITY, COUNTER_TYPE)
    const scrolled: Element[] = []

    beforeEach(() => {
      scrolled.length = 0
      Element.prototype.scrollIntoView = function (this: Element) {
        scrolled.push(this)
      }
    })
    afterEach(() => {
      Reflect.deleteProperty(Element.prototype, 'scrollIntoView')
    })

    const mount = (model: Model = productModel) => {
      const hub: Hub = createHub({
        subsystems: [createStore({ model: { definitions: [], entities: [] } }), createStore({ id: 'product', model })],
      })
      hub.start()
      const output = hub.attach({ id: 'screen', kind: 'output' })
      const show = (extra: Partial<ProductToolProps>) => {
        act(() => {
          root.render(
            <ProductTool
              port={{ read: output.read, subscribe: output.subscribe, bytesUrl: (hash) => `/bytes/${hash}` }}
              input={undefined}
              stage={STAGE_OFF}
              {...extra}
            />,
          )
        })
      }
      return show
    }
    const field = (component: string, id: string): Reveal['place'] => ({
      kind: 'entity',
      entity: SAMPLE_ENTITY,
      component,
      field: id,
    })
    const reveal = (n: number, place: Reveal['place'], severity: Reveal['severity'] = 'error'): Reveal => ({
      n,
      place,
      severity,
      message: 'm',
    })
    const marked = () => Array.from(container.querySelectorAll('[data-problem-mark]'))
    const names = (nodes: Element[]) =>
      nodes.map((node) => node.getAttribute('data-field') ?? node.getAttribute('data-asset'))
    const chooseModel = (name: string) => {
      pressElement(textbox('Model'))
      const options = Array.from(document.querySelectorAll('[role="option"]'))
      pressElement(options.find((option) => option.textContent === name) as Element)
    }
    const COLOR_KEY = `${COLOR_COMPONENT}:${COLOR_FIELD}`
    const COUNT_KEY = `${COUNTER_COMPONENT}:${COUNT_FIELD}`

    it('sets the select Model to Game, selects the entity, and marks and scrolls to the field row', () => {
      const show = mount()
      show({})
      chooseModel('Workbench (tools)')
      expect(textbox('Model').textContent).toBe('Workbench (tools)')
      show({ reveal: reveal(1, field(COUNTER_COMPONENT, COUNT_FIELD)) })
      expect(textbox('Model').textContent).toBe('Game')
      expect(container.querySelector('nav [aria-current="true"]')?.textContent).toContain('Color, Counter')
      expect(names(marked())).toEqual([COUNT_KEY])
      expect(marked()[0]?.className).toContain('outline-danger-text')
      expect(names(scrolled)).toEqual([COUNT_KEY])
    })

    it('moves the mark at a second reveal of another field', () => {
      const show = mount()
      show({ reveal: reveal(1, field(COUNTER_COMPONENT, COUNT_FIELD)) })
      show({ reveal: reveal(2, field(COLOR_COMPONENT, COLOR_FIELD), 'warning') })
      expect(names(marked())).toEqual([COLOR_KEY])
      expect(marked()[0]?.className).toContain('outline-warning-text')
      expect(names(scrolled)).toEqual([COUNT_KEY, COLOR_KEY])
    })

    it('marks the component of a reveal with no field', () => {
      const show = mount()
      show({ reveal: reveal(1, { kind: 'entity', entity: SAMPLE_ENTITY, component: COUNTER_COMPONENT }) })
      expect(marked().map((node) => node.getAttribute('data-component'))).toEqual([COUNTER_COMPONENT])
    })

    it('removes the mark when another entity is selected', () => {
      const show = mount()
      show({ reveal: reveal(1, field(COUNTER_COMPONENT, COUNT_FIELD)) })
      expect(marked()).toHaveLength(1)
      select(1)
      expect(container.querySelector('nav [aria-current="true"]')?.textContent).toContain('Counter')
      expect(marked()).toEqual([])
      select(0)
      expect(marked()).toEqual([])
    })

    it('removes the mark when the select Model changes', () => {
      const show = mount()
      show({ reveal: reveal(1, field(COUNTER_COMPONENT, COUNT_FIELD)) })
      chooseModel('Workbench (tools)')
      expect(marked()).toEqual([])
      chooseModel('Game')
      expect(marked()).toEqual([])
    })

    it('removes the mark when the reveal leaves', () => {
      const show = mount()
      show({ reveal: reveal(1, field(COUNTER_COMPONENT, COUNT_FIELD)) })
      show({})
      expect(marked()).toEqual([])
    })

    it('shows all assets for a reveal of an asset beyond the limit, and marks it', () => {
      const show = mount(withAssets)
      show({})
      expect(container.querySelectorAll('[role="option"]')).toHaveLength(8)
      show({ reveal: reveal(1, { kind: 'asset', asset: assetId(0) }, 'warning') })
      expect(container.querySelectorAll('[role="option"]')).toHaveLength(10)
      expect(names(marked())).toEqual([assetId(0)])
      expect(names(scrolled)).toContain(assetId(0))
      expect(container.querySelector('[role="option"][aria-selected="true"]')?.getAttribute('data-asset')).toBe(
        assetId(0),
      )
    })

    it('marks nothing for a reveal of a type', () => {
      const show = mount()
      show({ reveal: reveal(1, { kind: 'type', componentType: COUNTER_TYPE }) })
      expect(marked()).toEqual([])
    })

    describe('the marks of the list', () => {
      const row = (extra: Partial<ProductProblem>): ProductProblem => ({
        severity: 'error',
        message: 'm',
        source: 'model',
        thing: { kind: 'entity', entity: SAMPLE_ENTITY, label: 'Entity' },
        ...extra,
      })
      const badges = (index: number) =>
        Array.from(items()[index]?.querySelectorAll('span') ?? [])
          .filter((span) => span.children.length === 0)
          .map((span) => span.textContent)

      it('shows the badge of the highest severity before Script error, and holds its text in the name', () => {
        const show = mount()
        show({
          problems: [row({ severity: 'warning' }), row({ severity: 'error' })],
          stage: connected(
            fakeStagePort({ update: updatePart(colorFault({ entity: SAMPLE_ENTITY, component: COLOR_COMPONENT })) }),
          ),
        })
        expect(badges(0).slice(1, 3)).toEqual(['Error', 'Script error'])
        expect(items()[0]?.textContent).toContain('Error')
        expect(badges(1)).not.toContain('Error')
      })

      it('shows the badge Warning for a warning only', () => {
        const show = mount()
        show({ problems: [row({ severity: 'warning' })] })
        expect(badges(0)).toContain('Warning')
        expect(items()[0]?.textContent).toContain('Warning')
      })

      it('shows no badge for a message, and no badge when the rows leave', () => {
        const show = mount()
        show({ problems: [row({ severity: 'message' })] })
        expect(badges(0)).not.toContain('Error')
        expect(badges(0)).not.toContain('Warning')
        show({ problems: [row({})] })
        expect(badges(0)).toContain('Error')
        show({ problems: [] })
        expect(badges(0)).not.toContain('Error')
      })

      it('shows no badge in the model Workbench', () => {
        const show = mount()
        show({ problems: [row({})] })
        chooseModel('Workbench (tools)')
        expect(container.textContent).not.toContain('ERROR')
        expect(items()).toHaveLength(0)
      })
    })
  })

  describe('a pick of the stage', () => {
    const scrolls: { row: Element; options: unknown }[] = []

    beforeEach(() => {
      scrolls.length = 0
      Element.prototype.scrollIntoView = function (this: Element, options?: boolean | ScrollIntoViewOptions) {
        scrolls.push({ row: this, options })
      }
    })
    afterEach(() => {
      Reflect.deleteProperty(Element.prototype, 'scrollIntoView')
    })

    const mount = () => {
      const hub: Hub = createHub({
        subsystems: [
          createStore({ model: { definitions: [], entities: [] } }),
          createStore({ id: 'product', model: productModel }),
        ],
      })
      hub.start()
      const output = hub.attach({ id: 'screen', kind: 'output' })
      return (extra: Partial<ProductToolProps>) => {
        act(() => {
          root.render(
            <ProductTool
              port={{ read: output.read, subscribe: output.subscribe, bytesUrl: (hash) => `/bytes/${hash}` }}
              input={undefined}
              stage={STAGE_OFF}
              {...extra}
            />,
          )
        })
      }
    }
    const current = () => container.querySelector('nav [aria-current="true"]')
    const chooseWorkbench = (show: (extra: Partial<ProductToolProps>) => void) => {
      show({})
      pressElement(textbox('Model'))
      const options = Array.from(document.querySelectorAll('[role="option"]'))
      pressElement(options.find((option) => option.textContent === 'Workbench (tools)') as Element)
    }

    it('selects the entity of a new n with the source product, from the workbench', () => {
      const show = mount()
      const reported: (readonly string[])[] = []
      const onSelection = (selection: readonly string[]) => reported.push(selection)
      chooseWorkbench(show)
      expect(textbox('Model').textContent).toBe('Workbench (tools)')
      show({ onSelection, pick: { n: 1, entity: SECOND_ENTITY } })
      expect(textbox('Model').textContent).toBe('Game')
      expect(current()?.getAttribute('data-entity-row')).toBe(SECOND_ENTITY)
      expect(reported.at(-1)).toEqual([`product:${SECOND_ENTITY}`])
    })

    it('scrolls the row with block nearest', () => {
      const show = mount()
      show({ pick: { n: 1, entity: SECOND_ENTITY } })
      const hit = scrolls.filter(({ row }) => row.getAttribute('data-entity-row') === SECOND_ENTITY)
      expect(hit.length).toBeGreaterThan(0)
      expect(hit.at(-1)?.options).toEqual({ block: 'nearest' })
    })

    it('moves no focus', () => {
      const show = mount()
      const outside = document.createElement('button')
      document.body.append(outside)
      outside.focus()
      show({ pick: { n: 1, entity: SECOND_ENTITY } })
      expect(document.activeElement).toBe(outside)
      outside.remove()
    })

    it('does nothing for the same n again, and selects again for a new n', () => {
      const show = mount()
      show({ pick: { n: 1, entity: SECOND_ENTITY } })
      pressElement(container.querySelector(`[data-entity-row="${SAMPLE_ENTITY}"]`) as Element)
      expect(current()?.getAttribute('data-entity-row')).toBe(SAMPLE_ENTITY)
      scrolls.length = 0
      show({ pick: { n: 1, entity: SECOND_ENTITY } })
      expect(current()?.getAttribute('data-entity-row')).toBe(SAMPLE_ENTITY)
      expect(scrolls).toHaveLength(0)
      show({ pick: { n: 2, entity: SECOND_ENTITY } })
      expect(current()?.getAttribute('data-entity-row')).toBe(SECOND_ENTITY)
    })
  })
})
