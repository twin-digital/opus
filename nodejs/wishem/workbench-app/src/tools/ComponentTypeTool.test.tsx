import { agentInputs, type AgentPart, type WishEntry } from '@thrashplay/wishem-agent/wishes'
import type { Model } from '@thrashplay/wishem-core'
import type { InputPort } from '@thrashplay/wishem-renderer-react'
import { COLOR_FIELD, COLOR_TYPE, SAMPLE_ENTITY } from '@thrashplay/wishem-sample-product'
import { wishCodeMark } from '@thrashplay/wishem-scripts'
import { act } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { pressElement } from '../test/press.js'
import { useRender } from '../test/render.js'
import { stubSecrets } from '../test/fake-secrets.js'
import { buttonOf, flush, inputOf, pageDump, press, typeInto } from '../test/secrets-dom.js'
import { colorFault, connected, fakeStagePort, STAGE_OFF, updatePart } from '../test/stage.js'
import { ComponentTypeTool, type ComponentTypeToolProps } from './ComponentTypeTool.js'

const UUID = '0f3c2b1a-9d8e-4c7b-a6f5-e4d3c2b1a098'
const WISH = `wish-${UUID}`
const TEXT = 'Flicker between warm colors, two times a second.'
const CODE = 'export default {}\n'
const SELECTION = [`product:${SAMPLE_ENTITY}`]

const model: Model = {
  assets: [],
  definitions: [{ id: COLOR_TYPE, label: 'Color', fields: [{ id: COLOR_FIELD, label: 'color', type: 'string' }] }],
  entities: [
    {
      id: SAMPLE_ENTITY,
      enabled: true,
      components: [{ id: 'c_00000000-0000-4000-8000-000000000001', type: COLOR_TYPE, enabled: true, fields: {} }],
    },
  ],
}

const sidecar = (stored: string | undefined, code = CODE) =>
  JSON.stringify({
    componentType: COLOR_TYPE,
    ...(stored === undefined ? {} : { wish: { text: stored, by: 'designer' } }),
    wishCode: wishCodeMark(stored, code),
  })
const codePart = (stored: string | undefined, code = CODE) => ({
  'scripts/Color.script.json': sidecar(stored, code),
  'scripts/Color.ts': code,
})
const entry = (extra: Partial<WishEntry> = {}): WishEntry => ({
  wish: WISH,
  text: TEXT,
  place: { kind: 'component-type', target: 'product', componentType: COLOR_TYPE },
  seq: 1,
  status: 'running',
  tools: [],
  changes: 0,
  ...extra,
})
const agent = (...wishes: WishEntry[]): AgentPart => ({ wishes, used: wishes.map((item) => item.wish) })

describe('ComponentTypeTool', () => {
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

  const parts = (extra: Record<string, unknown> = {}) => ({
    product: model,
    'product-code': codePart(TEXT),
    agent: agent(),
    ...extra,
  })
  const draw = (props: Partial<ComponentTypeToolProps> = {}, input: InputPort | null = { submit }) => {
    view.draw(
      <ComponentTypeTool
        port={Object.assign(port, { bytesUrl: (hash: string) => `/bytes/${hash}` })}
        input={input ?? undefined}
        stage={STAGE_OFF}
        target='product'
        type={COLOR_TYPE}
        selection={SELECTION}
        onBack={() => undefined}
        {...props}
      />,
    )
  }
  const set = (next: Record<string, unknown>) => {
    act(() => {
      port.set(next)
    })
  }
  const text = () => view.container.textContent
  const area = () => view.container.querySelector('textarea') as HTMLTextAreaElement
  const button = (name: string) =>
    Array.from(view.container.querySelectorAll('button')).find((b) => b.textContent.includes(name))
  const type = (value: string) => {
    act(() => {
      Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value')?.set?.call(area(), value)
      area().dispatchEvent(new Event('input', { bubbles: true }))
    })
  }
  const press = async (name: string) => {
    await act(async () => {
      button(name)?.click()
      await new Promise((done) => setTimeout(done, 0))
    })
  }

  it('sends the exact wish of the examples', async () => {
    set(parts({ 'product-code': codePart(undefined) }))
    draw()
    type(TEXT)
    await press('Make a wish')
    expect(submit).toHaveBeenCalledTimes(1)
    expect(submit.mock.calls[0]?.[0]).toEqual({
      type: 'agent/wish',
      payload: {
        wish: WISH,
        text: TEXT,
        place: { kind: 'component-type', target: 'product', componentType: COLOR_TYPE },
        selection: SELECTION,
        turns: [],
      },
    })
  })

  it('sends the last turns of the part agent', async () => {
    const earlier = entry({ wish: 'wish-aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', status: 'done', reply: 'Done.' })
    set(parts({ agent: agent(earlier) }))
    draw()
    await press('Make a wish')
    const payload = (submit.mock.calls[0]?.[0] as { payload: { turns: unknown[] } }).payload
    expect(payload.turns).toEqual([{ wish: earlier.text, reply: 'Done.' }])
  })

  it('sends the place of the workbench for the target workbench', async () => {
    set({ store: model, code: codePart(TEXT), agent: agent() })
    draw({ target: 'workbench' })
    await press('Make a wish')
    const payload = (submit.mock.calls[0]?.[0] as { payload: { place: unknown } }).payload
    expect(payload.place).toEqual({ kind: 'component-type', target: 'workbench', componentType: COLOR_TYPE })
  })

  it('shows a refused send, keeps the text, and sends again on a new press', async () => {
    submit.mockResolvedValueOnce({ ok: false, reason: 'not-running', problems: [] })
    set(parts())
    draw()
    type('Something else.')
    await press('Make a wish')
    expect(text()).toContain('Not sent. The workbench does not run. Start it, and try again.')
    expect(area().value).toBe('Something else.')
    await press('Make a wish')
    expect(submit).toHaveBeenCalledTimes(2)
    expect(text()).not.toContain('Not sent.')
  })

  it('shows Stop for an own wish and sends the stop of that wish', async () => {
    set(parts({ agent: agent() }))
    draw()
    await press('Make a wish')
    set(parts({ agent: agent(entry()) }))
    expect(button('Stop')).toBeDefined()
    submit.mockClear()
    await press('Stop')
    expect(submit.mock.calls[0]?.[0]).toEqual(agentInputs.stop(WISH))
  })

  it('shows Stop for a running wish of this panel after the panel opens again', async () => {
    set(parts({ agent: agent() }))
    draw()
    await press('Make a wish')
    set(parts({ agent: agent(entry()) }))
    view.draw(<div />)
    draw()
    expect(button('Stop')).toBeDefined()
    expect(text()).not.toContain('A wish runs.')
    submit.mockClear()
    await press('Stop')
    expect(submit.mock.calls[0]?.[0]).toEqual(agentInputs.stop(WISH))
  })

  it('disables the box with `A wish runs.` for another wish', () => {
    set(
      parts({
        agent: agent(entry({ wish: 'wish-bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb', place: { kind: 'wish-box' } })),
      }),
    )
    draw()
    expect(text()).toContain('A wish runs.')
    expect(area().disabled).toBe(true)
    expect(button('Stop')).toBeUndefined()
  })

  it('disables the box with `Not connected` with no input', () => {
    set(parts())
    draw({}, null)
    expect(text()).toContain('Not connected')
    expect(area().disabled).toBe(true)
  })

  it('shows the stored wish after the own wish ends', async () => {
    set(parts({ 'product-code': codePart(undefined) }))
    draw()
    type('Sent text.')
    await press('Make a wish')
    set(parts({ 'product-code': codePart(undefined), agent: agent(entry({ text: 'Sent text.' })) }))
    expect(button('Stop')).toBeDefined()
    set(parts({ 'product-code': codePart('Stored by the agent.'), agent: agent(entry({ status: 'done' })) }))
    expect(area().value).toBe('Stored by the agent.')
  })

  it('shows the sent text after the own wish ends with no stored wish', async () => {
    set(parts({ 'product-code': codePart(undefined) }))
    draw()
    type('Sent text.')
    await press('Make a wish')
    set(parts({ 'product-code': codePart(undefined), agent: agent(entry({ text: 'Sent text.' })) }))
    type('A different edit.')
    set(parts({ 'product-code': codePart(undefined), agent: agent(entry({ status: 'done' })) }))
    expect(area().value).toBe('Sent text.')
  })

  it('shows the stored wish at each change while no wish runs', () => {
    set(parts({ 'product-code': codePart('First.') }))
    draw()
    expect(area().value).toBe('First.')
    for (const stored of ['Second.', 'Third.', 'First.']) {
      set(parts({ 'product-code': codePart(stored) }))
      expect(area().value).toBe(stored)
    }
  })

  it('keeps the focus in the text through the remount', async () => {
    set(parts())
    draw()
    await press('Make a wish')
    set(parts({ agent: agent(entry()) }))
    area().focus()
    set(parts({ 'product-code': codePart('Stored.'), agent: agent(entry({ status: 'done' })) }))
    expect(area().value).toBe('Stored.')
    expect(document.activeElement).toBe(area())
  })

  it('moves the focus to the heading when it mounts', () => {
    set(parts())
    draw()
    expect(document.activeElement).toBe(view.container.querySelector('h2'))
  })

  it('shows the status Error from the fault of the stage for the product', () => {
    const stage = fakeStagePort({ update: updatePart(colorFault()) })
    set(parts())
    draw({ stage: connected(stage) })
    expect(text()).toContain('Error')
    expect(text()).toContain('The script Color failed at the event time/advance: boom')
  })

  it('shows the status Error from the part update for the workbench', () => {
    set({ store: model, code: codePart(TEXT), agent: agent(), update: updatePart(colorFault()) })
    draw({ target: 'workbench' })
    expect(text()).toContain('The script Color failed at the event time/advance: boom')
  })

  it('shows the label, the stored wish, and the fault text of a type as plain text', () => {
    const html = '<img src=x onerror="window.injected=1"><script>window.injected=2</script> <a href="/x">link</a>'
    const stage = fakeStagePort({ update: updatePart(colorFault({ message: html })) })
    const [definition] = model.definitions
    set(
      parts({
        product: { ...model, definitions: [{ ...definition, label: html }] },
        'product-code': codePart(html),
      }),
    )
    draw({ stage: connected(stage) })
    expect(text()).toContain(html)
    expect(area().value).toBe(html)
    expect(view.container.querySelectorAll('img, script, a')).toHaveLength(0)
    expect((window as { injected?: number }).injected).toBeUndefined()
  })

  it('reads the product code for the product, and the code for the workbench', () => {
    set({ product: model, 'product-code': codePart('Product wish.'), store: model, code: codePart('Workbench wish.') })
    draw()
    expect(area().value).toBe('Product wish.')
    draw({ target: 'workbench' })
    expect(area().value).toBe('Workbench wish.')
  })

  it('shows the zero state for a type that the model does not have', () => {
    set(parts({ product: { ...model, definitions: [] } }))
    draw()
    expect(text()).toContain('This component type is not in the product.')
  })

  it('calls onBack from the back button', () => {
    const onBack = vi.fn()
    set(parts())
    draw({ onBack })
    const back = button('Back to the product panel')
    if (back) {
      pressElement(back)
    }
    expect(onBack).toHaveBeenCalledTimes(1)
  })

  describe('the controls of the definition', () => {
    const SPARE = 'ct_11111111-2222-4333-8444-555555555555'
    const SPARE_FIELD = 'fld_aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee'
    const edited: Model = {
      assets: [],
      definitions: [
        ...model.definitions,
        { id: SPARE, label: 'Spare', fields: [{ id: SPARE_FIELD, label: 'n', type: 'number' }] },
      ],
      entities: model.entities,
    }
    const drawEdit = (props: Partial<ComponentTypeToolProps> = {}, input: InputPort | null = { submit }) => {
      set({ ...parts(), product: edited })
      draw({ type: SPARE, ...props }, input)
    }
    const sent = () => submit.mock.calls.map((call) => call[0] as unknown)
    const tap = (name: string) => {
      const target = buttonOf(view.container, name)
      expect(target, name).toBeDefined()
      pressElement(target as HTMLElement)
    }
    const name = (value: string) => {
      const input = inputOf(view.container, 'Label')
      expect(input).toBeDefined()
      typeInto(input as HTMLInputElement, value)
    }

    it('sends add-field with a new field ID, the label, and the type', async () => {
      drawEdit()
      tap('Add field')
      name('size')
      tap('Add')
      await flush()
      expect(sent()).toEqual([
        {
          type: 'product/add-field',
          payload: { componentType: SPARE, field: { id: `fld_${UUID}`, label: 'size', type: 'string' } },
        },
      ])
    })

    it('sends add-field to the store of the workbench model', async () => {
      set({ ...parts(), store: edited, code: codePart(undefined) })
      draw({ type: SPARE, target: 'workbench' })
      tap('Add field')
      name('size')
      tap('Add')
      await flush()
      expect((sent()[0] as { type: string }).type).toBe('store/add-field')
    })

    it('sends set-label for the type and for a field', async () => {
      drawEdit()
      tap('Rename the component type Spare')
      name('Hero')
      tap('Save')
      await flush()
      tap('Rename the field n')
      name('count')
      tap('Save')
      await flush()
      expect(sent()).toEqual([
        { type: 'product/set-label', payload: { componentType: SPARE, label: 'Hero' } },
        { type: 'product/set-label', payload: { componentType: SPARE, field: SPARE_FIELD, label: 'count' } },
      ])
    })

    it('sends remove-field', async () => {
      drawEdit()
      tap('Remove the field n')
      tap('Remove the field n')
      await flush()
      expect(sent()).toEqual([{ type: 'product/remove-field', payload: { componentType: SPARE, field: SPARE_FIELD } }])
    })

    it('sends remove-component-type and calls onRemoved when it is accepted', async () => {
      const onRemoved = vi.fn()
      drawEdit({ onRemoved })
      tap('Remove component type')
      tap('Remove the component type Spare')
      await flush()
      expect(sent()).toEqual([{ type: 'product/remove-component-type', payload: { componentType: SPARE } }])
      expect(onRemoved).toHaveBeenCalledTimes(1)
    })

    it('keeps the form text and shows the refusal text when the input is refused', async () => {
      const onRemoved = vi.fn()
      submit.mockResolvedValue({ ok: false, reason: 'invalid', problems: [{ message: 'The label is not allowed.' }] })
      drawEdit({ onRemoved })
      tap('Add field')
      name('size')
      tap('Add')
      await flush()
      expect(text()).toContain('The label is not allowed.')
      expect(inputOf(view.container, 'Label')?.value).toBe('size')
      tap('Remove component type')
      tap('Remove the component type Spare')
      await flush()
      expect(onRemoved).not.toHaveBeenCalled()
    })

    it('disables each control with no input port', () => {
      drawEdit({}, null)
      for (const control of [
        'Rename the component type Spare',
        'Rename the field n',
        'Remove the field n',
        'Add field',
        'Remove component type',
      ]) {
        expect(buttonOf(view.container, control)?.disabled, control).toBe(true)
      }
    })

    it('takes the counts from the model of the target', () => {
      const used: Model = {
        ...edited,
        entities: [
          {
            id: SAMPLE_ENTITY,
            enabled: true,
            components: [{ id: 'c_00000000-0000-4000-8000-000000000002', type: SPARE, enabled: true, fields: {} }],
          },
        ],
      }
      set({ ...parts(), product: used })
      draw({ type: SPARE })
      tap('Remove component type')
      expect(text()).toContain('Spare cannot be removed. 1 entity has a component of this type.')
      expect(submit).not.toHaveBeenCalled()
    })
  })
})

describe('ComponentTypeTool secrets', () => {
  const view = useRender()
  const port = fakeStagePort()
  const generatorCode = {
    'scripts/Color.script.json': JSON.stringify({ componentType: COLOR_TYPE, secrets: ['fake-image'] }),
    'scripts/Color.ts': CODE,
  }
  afterEach(() => {
    vi.unstubAllGlobals()
  })
  const draw = () => {
    act(() => {
      port.set({ product: model, 'product-code': generatorCode, agent: agent() })
    })
    view.draw(
      <ComponentTypeTool
        port={Object.assign(port, { bytesUrl: (hash: string) => `/bytes/${hash}` })}
        input={{ submit: vi.fn() }}
        stage={STAGE_OFF}
        target='product'
        type={COLOR_TYPE}
        selection={SELECTION}
        onBack={() => undefined}
      />,
    )
  }
  const text = () => view.container.textContent

  it('shows Reading the secret store, no form, and no badge before the first answer', () => {
    const fake = stubSecrets()
    fake.hold = true
    draw()
    expect(text()).toContain('Reading the secret store')
    expect(inputOf(view.container, 'Key of fake-image')).toBeUndefined()
    expect(text()).not.toContain('Needs a key')
    fake.release()
  })

  it('shows Needs a key with a form, and Stored after the save, with no value in the page', async () => {
    const fake = stubSecrets()
    draw()
    await flush()
    expect(text()).toContain('Needs a key')
    typeInto(inputOf(view.container, 'Key of fake-image') as HTMLInputElement, 'fake-key-5f2c')
    press(view.container, 'Save key of fake-image')
    await flush()
    expect(fake.values.get('fake-image')).toBe('fake-key-5f2c')
    expect(text()).not.toContain('Needs a key')
    expect(text()).toContain('Stored')
    expect(text()).toContain('The key of fake-image is saved.')
    expect(buttonOf(view.container, 'Save key of fake-image')).toBeUndefined()
    expect(pageDump(view.container)).not.toContain('fake-key')
  })

  it('follows a hand edit of the store on the focus event', async () => {
    const fake = stubSecrets()
    draw()
    await flush()
    fake.values.set('fake-image', 'fake-key-9b03')
    window.dispatchEvent(new Event('focus'))
    await flush()
    expect(text()).not.toContain('Needs a key')
  })

  it('shows the error of the store with no form', async () => {
    const fake = stubSecrets()
    fake.storeError = 'The secret store /x is not correct: the text is not valid JSON.'
    draw()
    await flush()
    expect(text()).toContain('The secret store /x is not correct: the text is not valid JSON.')
    expect(inputOf(view.container, 'Key of fake-image')).toBeUndefined()
    expect(text()).not.toContain('Needs a key')
  })
})
