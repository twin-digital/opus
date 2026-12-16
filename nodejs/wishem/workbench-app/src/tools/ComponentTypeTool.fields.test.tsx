import type { AgentPart } from '@thrashplay/wishem-agent/wishes'
import type { Model } from '@thrashplay/wishem-core'
import type { InputPort } from '@thrashplay/wishem-renderer-react'
import { COLOR_FIELD, COLOR_TYPE, SAMPLE_ENTITY } from '@thrashplay/wishem-sample-product'
import { act } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { pressElement } from '../test/press.js'
import { useRender } from '../test/render.js'
import { buttonOf, flush, inputOf, press, typeInto } from '../test/secrets-dom.js'
import { fakeStagePort, STAGE_OFF } from '../test/stage.js'
import { ComponentTypeTool, type ComponentTypeToolProps } from './ComponentTypeTool.js'

const UUID = '0f3c2b1a-9d8e-4c7b-a6f5-e4d3c2b1a098'
const IMAGE_TYPE = 'ct_00000000-0000-4000-8000-0000000000aa'
const SELECTION = [`product:${SAMPLE_ENTITY}`]
const COMPONENT = 'c_00000000-0000-4000-8000-000000000001'

const model = (value?: string): Model => ({
  assets: [],
  definitions: [
    { id: COLOR_TYPE, label: 'Color', fields: [{ id: COLOR_FIELD, label: 'color', type: 'string' }] },
    { id: IMAGE_TYPE, label: 'Image', fields: [] },
  ],
  entities: [
    {
      id: SAMPLE_ENTITY,
      enabled: true,
      components: [
        {
          id: COMPONENT,
          type: COLOR_TYPE,
          enabled: true,
          fields: value === undefined ? {} : { [COLOR_FIELD]: value },
        },
      ],
    },
  ],
})

const agent: AgentPart = { wishes: [], used: [] }

describe('ComponentTypeTool, the fields', () => {
  const view = useRender()
  const port = fakeStagePort()
  const submit = vi.fn()

  beforeEach(() => {
    submit.mockReset()
    submit.mockResolvedValue({ ok: true, seq: 5 })
    vi.spyOn(crypto, 'randomUUID').mockReturnValue(UUID)
  })
  afterEach(() => {
    vi.restoreAllMocks()
  })

  const draw = (
    parts: Record<string, unknown> = { product: model(), 'product-code': {}, agent },
    props: Partial<ComponentTypeToolProps> = {},
    input: InputPort | null = { submit },
  ) => {
    act(() => {
      port.set(parts)
    })
    view.draw(
      <ComponentTypeTool
        port={Object.assign(port, { bytesUrl: (hash: string) => `/bytes/${hash}` })}
        input={input ?? undefined}
        stage={STAGE_OFF}
        target='product'
        type={COLOR_TYPE}
        selection={SELECTION}
        closeGuard={{}}
        onClose={() => undefined}
        {...props}
      />,
    )
  }
  const text = () => view.container.textContent
  const label = () => inputOf(view.container, 'Label') as HTMLInputElement
  const choose = (trigger: string, option: string) => {
    const htmlFor = Array.from(view.container.querySelectorAll('label')).find((l) => l.textContent === trigger)?.htmlFor
    pressElement(view.container.querySelector(`button[role="combobox"][id="${htmlFor ?? ''}"]`) as Element)
    pressElement(
      Array.from(document.querySelectorAll('[role="option"]')).find((o) => o.textContent === option) as Element,
    )
  }
  const sent = () => submit.mock.calls.map((call) => call[0] as { type: string; payload: unknown })

  it('sends add-field to the part product with a new field ID and the trimmed label', async () => {
    draw()
    press(view.container, 'Add field')
    typeInto(label(), ' size ')
    choose('Type', 'number')
    press(view.container, 'Add')
    await flush()
    expect(sent()).toEqual([
      {
        type: 'product/add-field',
        payload: { componentType: COLOR_TYPE, field: { id: `fld_${UUID}`, label: 'size', type: 'number' } },
      },
    ])
  })

  it('sends add-field to the store for the target workbench', async () => {
    draw({ store: model(), code: {}, agent }, { target: 'workbench' })
    press(view.container, 'Add field')
    typeInto(label(), 'size')
    press(view.container, 'Add')
    await flush()
    expect(sent().map((input) => input.type)).toEqual(['store/add-field'])
  })

  it('sends accept as a list for bytes', async () => {
    draw()
    press(view.container, 'Add field')
    typeInto(label(), 'picture')
    choose('Type', 'bytes')
    typeInto(inputOf(view.container, 'Accepted media types') as HTMLInputElement, 'image/png, image/webp')
    press(view.container, 'Add')
    await flush()
    expect(sent()[0]?.payload).toEqual({
      componentType: COLOR_TYPE,
      field: { id: `fld_${UUID}`, label: 'picture', type: 'bytes', accept: ['image/png', 'image/webp'] },
    })
  })

  it('offers each type of the model and sends requires for an asset field', async () => {
    draw()
    press(view.container, 'Add field')
    typeInto(label(), 'sprite')
    choose('Type', 'asset')
    choose('Asset type', 'Image')
    press(view.container, 'Add')
    await flush()
    expect(sent()[0]?.payload).toEqual({
      componentType: COLOR_TYPE,
      field: { id: `fld_${UUID}`, label: 'sprite', type: 'asset', requires: IMAGE_TYPE },
    })
  })

  it('sends no requires for Any asset', async () => {
    draw()
    press(view.container, 'Add field')
    typeInto(label(), 'sprite')
    choose('Type', 'asset-list')
    press(view.container, 'Add')
    await flush()
    expect(sent()[0]?.payload).toEqual({
      componentType: COLOR_TYPE,
      field: { id: `fld_${UUID}`, label: 'sprite', type: 'asset-list' },
    })
  })

  it('checks a label against the fields of the type before the send', async () => {
    draw()
    press(view.container, 'Add field')
    typeInto(label(), 'color')
    press(view.container, 'Add')
    await flush()
    expect(text()).toContain('The type Color has a field with the label color.')
    expect(submit).not.toHaveBeenCalled()
  })

  it('sends set-field-label with the field ID', async () => {
    draw()
    press(view.container, 'Rename field color')
    typeInto(label(), 'tint')
    press(view.container, 'Save')
    await flush()
    expect(sent()).toEqual([
      { type: 'product/set-field-label', payload: { componentType: COLOR_TYPE, field: COLOR_FIELD, label: 'tint' } },
    ])
  })

  it('sends remove-field at once when no component holds a value', async () => {
    draw()
    press(view.container, 'Remove field color')
    await flush()
    expect(sent()).toEqual([
      { type: 'product/remove-field', payload: { componentType: COLOR_TYPE, field: COLOR_FIELD } },
    ])
  })

  it('counts the values from the model, and sends remove-field after Remove of the check', async () => {
    draw({ product: model('red'), 'product-code': {}, agent })
    press(view.container, 'Remove field color')
    await flush()
    expect(text()).toContain('1 entity has a value for color. The values are removed with the field.')
    expect(submit).not.toHaveBeenCalled()
    press(view.container, 'Remove')
    await flush()
    expect(sent().map((input) => input.type)).toEqual(['product/remove-field'])
  })

  it('shows the text of a refused outcome in the form', async () => {
    submit.mockResolvedValue({ ok: false, reason: 'not-running', problems: [] })
    draw()
    press(view.container, 'Rename field color')
    typeInto(label(), 'tint')
    press(view.container, 'Save')
    await flush()
    expect(text()).toContain('The workbench does not run. Start it, and try again.')
    expect(label().value).toBe('tint')
  })

  it('shows the first problem of an invalid outcome', async () => {
    submit.mockResolvedValue({
      ok: false,
      reason: 'invalid',
      problems: [{ message: 'The media type png is not valid.' }],
    })
    draw()
    press(view.container, 'Add field')
    typeInto(label(), 'picture')
    choose('Type', 'bytes')
    typeInto(inputOf(view.container, 'Accepted media types') as HTMLInputElement, 'png')
    press(view.container, 'Add')
    await flush()
    expect(text()).toContain('The media type png is not valid.')
  })

  it('disables the edit controls with no input port', () => {
    draw(undefined, {}, null)
    expect(buttonOf(view.container, 'Add field')?.disabled).toBe(true)
    expect(buttonOf(view.container, 'Rename field color')?.disabled).toBe(true)
    expect(buttonOf(view.container, 'Remove field color')?.disabled).toBe(true)
  })
})
