import type { AgentPart } from '@thrashplay/wishem-agent/wishes'
import type { Model } from '@thrashplay/wishem-core'
import type { InputPort } from '@thrashplay/wishem-renderer-react'
import { COLOR_FIELD, COLOR_TYPE, SAMPLE_ENTITY } from '@thrashplay/wishem-sample-product'
import { act } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { useRender } from '../test/render.js'
import { buttonOf, flush, inputOf, press, typeInto } from '../test/secrets-dom.js'
import { fakeStagePort, STAGE_OFF } from '../test/stage.js'
import { ComponentTypeTool, type ComponentTypeToolProps } from './ComponentTypeTool.js'

const IMAGE_TYPE = 'ct_00000000-0000-4000-8000-0000000000aa'
const COMPONENT = 'c_00000000-0000-4000-8000-000000000001'

const model: Model = {
  assets: [],
  definitions: [
    { id: COLOR_TYPE, label: 'Color', fields: [{ id: COLOR_FIELD, label: 'color', type: 'string' }] },
    { id: IMAGE_TYPE, label: 'Image', fields: [] },
  ],
  entities: [
    { id: SAMPLE_ENTITY, enabled: true, components: [{ id: COMPONENT, type: COLOR_TYPE, enabled: true, fields: {} }] },
  ],
}

const agent: AgentPart = { wishes: [], used: [] }

describe('ComponentTypeTool, rename and remove of the type', () => {
  const view = useRender()
  const port = fakeStagePort()
  const submit = vi.fn()
  const onClose = vi.fn()

  beforeEach(() => {
    submit.mockReset()
    onClose.mockReset()
    submit.mockResolvedValue({ ok: true, seq: 5 })
  })
  afterEach(() => {
    vi.restoreAllMocks()
  })

  const draw = (
    type: string,
    parts: Record<string, unknown> = { product: model, 'product-code': {}, agent },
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
        type={type}
        selection={[`product:${SAMPLE_ENTITY}`]}
        closeGuard={{}}
        onClose={onClose}
        {...props}
      />,
    )
  }
  const text = () => view.container.textContent
  const label = () => inputOf(view.container, 'Label') as HTMLInputElement
  const sent = () => submit.mock.calls.map((call) => call[0] as { type: string; payload: unknown })

  it('sends set-component-type-label with the trimmed label', async () => {
    draw(IMAGE_TYPE)
    press(view.container, 'Rename')
    typeInto(label(), ' Picture ')
    press(view.container, 'Save')
    await flush()
    expect(sent()).toEqual([
      { type: 'product/set-component-type-label', payload: { componentType: IMAGE_TYPE, label: 'Picture' } },
    ])
  })

  it('sends to the store for the target workbench', async () => {
    draw(IMAGE_TYPE, { store: model, code: {}, agent }, { target: 'workbench' })
    press(view.container, 'Rename')
    typeInto(label(), 'Picture')
    press(view.container, 'Save')
    await flush()
    expect(sent().map((input) => input.type)).toEqual(['store/set-component-type-label'])
  })

  it('checks a label against the other types of the model', async () => {
    draw(IMAGE_TYPE)
    press(view.container, 'Rename')
    typeInto(label(), 'Color')
    press(view.container, 'Save')
    await flush()
    expect(text()).toContain('A component type has the label Color.')
    expect(submit).not.toHaveBeenCalled()
  })

  it('sends no input for the own label', async () => {
    draw(IMAGE_TYPE)
    press(view.container, 'Rename')
    press(view.container, 'Save')
    await flush()
    expect(submit).not.toHaveBeenCalled()
  })

  it('shows the text of a refused rename in the form', async () => {
    submit.mockResolvedValue({ ok: false, reason: 'not-running', problems: [] })
    draw(IMAGE_TYPE)
    press(view.container, 'Rename')
    typeInto(label(), 'Picture')
    press(view.container, 'Save')
    await flush()
    expect(text()).toContain('The workbench does not run. Start it, and try again.')
    expect(label().value).toBe('Picture')
  })

  it('sends remove-component-type and then calls onClose', async () => {
    draw(IMAGE_TYPE)
    press(view.container, 'Remove component type')
    expect(onClose).not.toHaveBeenCalled()
    press(view.container, 'Remove')
    await flush()
    expect(sent()).toEqual([{ type: 'product/remove-component-type', payload: { componentType: IMAGE_TYPE } }])
    expect(onClose).toHaveBeenCalledTimes(1)
  })

  it('does not call onClose for a refused removal and keeps the check with the text', async () => {
    submit.mockResolvedValue({ ok: false, reason: 'invalid', problems: [{ message: 'The type is in use.' }] })
    draw(IMAGE_TYPE)
    press(view.container, 'Remove component type')
    press(view.container, 'Remove')
    await flush()
    expect(onClose).not.toHaveBeenCalled()
    expect(text()).toContain('The type is in use.')
    expect(buttonOf(view.container, 'Remove')).toBeDefined()
  })

  it('refuses a type in use from the model and sends nothing', async () => {
    draw(COLOR_TYPE)
    press(view.container, 'Remove component type')
    await flush()
    expect(text()).toContain('Color cannot be removed. 1 entity has a Color component. Remove these components first.')
    expect(submit).not.toHaveBeenCalled()
    expect(onClose).not.toHaveBeenCalled()
  })

  it('disables both buttons with no input port', () => {
    draw(IMAGE_TYPE, undefined, {}, null)
    expect(buttonOf(view.container, 'Rename')?.disabled).toBe(true)
    expect(buttonOf(view.container, 'Remove component type')?.disabled).toBe(true)
  })
})
