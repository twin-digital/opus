import { agentInputs, type AgentPart, type WishEntry } from '@thrashplay/wishem-agent/wishes'
import type { Model, ProductProblem } from '@thrashplay/wishem-core'
import type { Reveal } from '../components/reveal.js'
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
        closeGuard={{}}
        onClose={() => undefined}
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

  it('calls onClose from the back button', () => {
    const onClose = vi.fn()
    set(parts())
    draw({ onClose })
    const back = button('Back to the product panel')
    if (back) {
      pressElement(back)
    }
    expect(onClose).toHaveBeenCalledTimes(1)
  })
})

describe('ComponentTypeTool tab Code', () => {
  const view = useRender()
  const port = fakeStagePort()
  const FIVE = 'export default {\n  tick() {\n    throw new Error()\n  },\n}\n'
  const PLACE = { kind: 'code', componentType: COLOR_TYPE, file: 'scripts/Color.ts', line: 3 } as const
  const revealOf = (extra: Partial<Reveal> = {}): Reveal => ({
    n: 1,
    place: PLACE,
    severity: 'error',
    message: 'Color failed in tick: boom',
    ...extra,
  })
  const parts = (code: Record<string, string> = codePart(TEXT, FIVE)) => ({
    product: model,
    'product-code': code,
    agent: agent(),
  })
  const draw = (props: Partial<ComponentTypeToolProps> = {}) => {
    act(() => {
      port.set(parts())
    })
    view.draw(
      <ComponentTypeTool
        port={Object.assign(port, { bytesUrl: (hash: string) => `/bytes/${hash}` })}
        input={{ submit: vi.fn() }}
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
  const set = (next: Record<string, unknown>) => {
    act(() => {
      port.set(next)
    })
  }
  const tabs = () =>
    Array.from(view.container.querySelectorAll('[role="tab"]')).map((tab) => [
      tab.textContent,
      tab.getAttribute('aria-selected'),
    ])
  const region = () => view.container.querySelector('pre')
  const marks = () => Array.from(view.container.querySelectorAll('mark'))
  const editorLabel = () => view.container.querySelector('.cm-content')?.getAttribute('aria-label')
  const editorMarks = () =>
    Array.from(view.container.querySelectorAll('.cm-marked-line')).map((line) => line.textContent)
  const note = () => view.container.querySelector('[data-line-note]')?.textContent

  it('shows the files of the type in the select File, the script first', () => {
    draw()
    const tab = view.container.querySelectorAll<HTMLElement>('[role="tab"]')[1]
    pressElement(tab)
    const trigger = view.container.querySelector<HTMLElement>('[role="combobox"]')
    expect(trigger?.textContent).toBe('scripts/Color.ts')
    pressElement(trigger as HTMLElement)
    expect(Array.from(document.querySelectorAll('[role="option"]')).map((option) => option.textContent)).toEqual([
      'scripts/Color.ts',
      'scripts/Color.script.json',
    ])
  })

  it('shows the file that the select names', () => {
    draw()
    pressElement(view.container.querySelectorAll<HTMLElement>('[role="tab"]')[1])
    pressElement(view.container.querySelector<HTMLElement>('[role="combobox"]') as HTMLElement)
    pressElement(document.querySelectorAll('[role="option"]')[1])
    expect(region()?.getAttribute('aria-label')).toBe('Code of scripts/Color.script.json')
    expect(region()?.textContent).toContain('"componentType"')
  })

  it('selects the tab Code, the file, and the line for a reveal, and the heading keeps no focus', () => {
    draw({ reveal: revealOf() })
    expect(tabs()).toEqual([
      ['Wish', 'false'],
      ['Code', 'true'],
    ])
    expect(editorLabel()).toBe('Code of scripts/Color.ts')
    expect(editorMarks()).toEqual(['    throw new Error()'])
    expect(note()).toBe('Line 3: Color failed in tick: boom')
    expect(document.activeElement).not.toBe(view.container.querySelector('h2'))
    expect(view.container.contains(document.activeElement)).toBe(false)
  })

  it('selects the file of the reveal when it is not the first file', () => {
    draw({ reveal: revealOf({ place: { ...PLACE, file: 'scripts/Color.script.json', line: 1 } }) })
    expect(region()?.getAttribute('aria-label')).toBe('Code of scripts/Color.script.json')
    expect(marks().map((mark) => mark.getAttribute('data-line'))).toEqual(['1'])
  })

  it('gives no mark for a line after the end', () => {
    draw({ reveal: revealOf({ place: { ...PLACE, line: 40 } }) })
    expect(marks()).toHaveLength(0)
    expect(note()).toBe('Line 40 is not in the file now.')
  })

  it('shows the file and no mark for a reveal with no line', () => {
    const { line: _line, ...place } = PLACE
    draw({ reveal: revealOf({ place }) })
    expect(editorLabel()).toBe('Code of scripts/Color.ts')
    expect(editorMarks()).toHaveLength(0)
    expect(note()).toBeUndefined()
  })

  it('keeps the mark for a new text of the file', () => {
    draw({ reveal: revealOf() })
    set(parts(codePart(TEXT, 'a\nb\nc\nd')))
    expect(editorMarks()).toEqual(['c'])
    expect(note()).toBe('Line 3: Color failed in tick: boom')
  })

  it('moves the mark for a second reveal of another line and file, and takes back the tab', () => {
    draw({ reveal: revealOf() })
    pressElement(view.container.querySelectorAll<HTMLElement>('[role="tab"]')[0])
    expect(tabs()[0]).toEqual(['Wish', 'true'])
    draw({
      reveal: revealOf({ n: 2, place: { ...PLACE, file: 'scripts/Color.script.json', line: 1 }, message: 'two' }),
    })
    expect(tabs()[1]).toEqual(['Code', 'true'])
    expect(region()?.getAttribute('aria-label')).toBe('Code of scripts/Color.script.json')
    expect(marks().map((mark) => mark.getAttribute('data-line'))).toEqual(['1'])
    expect(note()).toBe('Line 1: two')
  })

  it('leaves the tab to the person while the reveal stays the same', () => {
    draw({ reveal: revealOf() })
    pressElement(view.container.querySelectorAll<HTMLElement>('[role="tab"]')[0])
    draw({ reveal: revealOf() })
    expect(tabs()[0]).toEqual(['Wish', 'true'])
  })

  it('keeps the mark in its file and shows no mark in another file', () => {
    draw({ reveal: revealOf() })
    pressElement(view.container.querySelector<HTMLElement>('[role="combobox"]') as HTMLElement)
    pressElement(document.querySelectorAll('[role="option"]')[1])
    expect(marks()).toHaveLength(0)
  })

  it('ignores a reveal of another type, and the heading takes the focus', () => {
    draw({ reveal: revealOf({ place: { ...PLACE, componentType: 'ct_other' } }) })
    expect(tabs()[0]).toEqual(['Wish', 'true'])
    expect(document.activeElement).toBe(view.container.querySelector('h2'))
  })

  it('shows the badge in the tab Code for the problems of the code of the type', () => {
    const problem = (severity: ProductProblem['severity'], file: string): ProductProblem => ({
      severity,
      message: 'm',
      source: 'run',
      file,
      line: 3,
    })
    draw({ problems: [problem('warning', 'Color.ts'), problem('error', 'Color.ts'), problem('error', 'Other.ts')] })
    expect(tabs()[1][0]).toBe('CodeError')
    draw({ problems: [problem('warning', 'Color.ts')] })
    expect(tabs()[1][0]).toBe('CodeWarning')
    draw({ problems: [] })
    expect(tabs()[1][0]).toBe('Code')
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
        closeGuard={{}}
        onClose={() => undefined}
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
