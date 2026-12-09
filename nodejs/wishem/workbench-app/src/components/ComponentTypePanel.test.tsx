import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it, vi } from 'vitest'
import { useRender } from '../test/render.js'
import { pressElement } from '../test/press.js'
import { buttonOf, flush, inputOf, pageDump, press, pressKey, typeInto } from '../test/secrets-dom.js'
import type { Id } from '@thrashplay/wishem-core'
import type { NewField } from './FieldForm.js'
import type { ChangeOutcome } from './FieldRow.js'
import { ComponentTypePanel, type ComponentTypePanelProps } from './ComponentTypePanel.js'
import { ScriptStatusBadge } from './ScriptStatusBadge.js'
import type { ScriptInfo } from './script-status.js'

const noop = () => undefined

const color: ScriptInfo = {
  status: 'from-wish',
  codePath: 'scripts/Color.ts',
  code: "export default { 'time/advance': () => ({}) }\n",
  views: [{ name: 'ClearColor', kind: 'react' }],
  secrets: [],
  stored: { text: 'Flicker between warm colors.', by: 'designer' },
}

const ok = () => Promise.resolve({ saved: true as const })

const edit: NonNullable<ComponentTypePanelProps['edit']> = {
  onAddField: ok,
  onRename: ok,
  onRemoveField: ok,
  onRemoveType: ok,
}

const base: ComponentTypePanelProps = {
  label: 'Color',
  target: 'product',
  fields: [{ id: 'fld_color', label: 'color', type: 'string', count: { entities: 1, assets: 0 } }],
  typeLabels: ['Player'],
  types: [{ id: 'ct_color', label: 'Color' }],
  typeCount: { entities: 1, assets: 0 },
  edit,
  info: color,
  entityCount: 1,
  tab: 'wish',
  onTab: noop,
  box: { key: 0, draft: 'Flicker between warm colors.' },
  working: false,
  gone: false,
  secrets: [],
  storedSecrets: { status: 'ready', names: [] },
  onSaveKey: () => Promise.resolve({ ok: true }),
  onSend: noop,
  onStop: noop,
  onBack: noop,
}

describe('ScriptStatusBadge', () => {
  const view = useRender()
  const cases = [
    ['none', 'No script', 'text-fg-muted'],
    ['from-wish', 'From wish', 'text-spirit-text'],
    ['hand-written', 'Hand-written', 'text-maker-text'],
    ['error', 'Error', 'text-danger-text'],
  ] as const

  it.each(cases)('shows %s as %s in its role', (status, text, role) => {
    view.draw(<ScriptStatusBadge status={status} />)
    const badge = view.container.firstElementChild
    expect(badge?.textContent).toBe(text)
    expect(badge?.classList.contains(role)).toBe(true)
  })
})

describe('ComponentTypePanel', () => {
  const view = useRender()
  const draw = (props: Partial<ComponentTypePanelProps> = {}) => {
    view.draw(<ComponentTypePanel {...base} {...props} />)
  }
  const plain = (element: Element | null | undefined) => {
    const copy = element?.cloneNode(true) as Element | undefined
    copy?.querySelectorAll('button').forEach((button) => {
      button.remove()
    })
    return copy?.textContent
  }
  const rows = () =>
    Object.fromEntries(
      Array.from(view.container.querySelectorAll('dt')).map((dt) => [dt.textContent, plain(dt.nextElementSibling)]),
    )
  const text = () => view.container.textContent

  it('shows the heading, the badge, and the rows of Color', () => {
    draw()
    const section = view.container.querySelector('section')
    expect(section?.getAttribute('aria-label')).toBe('Component type Color')
    expect(view.container.querySelector('h2')?.textContent).toBe('Color')
    expect(text()).toContain('Component type')
    expect(rows()).toEqual({
      Fields: 'color · string',
      Script: 'scripts/Color.tsFrom wish',
      Secrets: 'None',
      Views: 'ClearColor · react',
      'Used by': '1 entity',
    })
  })

  it('shows the empty texts and the badge of Sprite', () => {
    draw({
      label: 'Sprite',
      fields: [],
      info: { status: 'none', views: [], secrets: [] },
      entityCount: 0,
    })
    expect(rows()).toEqual({
      Fields: 'No fields',
      Script: 'No script',
      Secrets: 'None',
      Views: 'No views',
      'Used by': 'No entity',
    })
  })

  it('counts the entities', () => {
    draw({ entityCount: 3 })
    expect(rows()['Used by']).toBe('3 entities')
  })

  it('shows each field and each view on its own line', () => {
    draw({
      fields: [
        { id: 'fld_a', label: 'a', type: 'string', count: { entities: 0, assets: 0 } },
        { id: 'fld_b', label: 'b', type: 'number', count: { entities: 0, assets: 0 } },
      ],
      info: {
        ...color,
        views: [
          { name: 'One', kind: 'react' },
          { name: 'Two', kind: 'text' },
        ],
      },
    })
    expect(Array.from(view.container.querySelectorAll('li')).map((li) => plain(li))).toEqual([
      'a · string',
      'b · number',
      'One · react',
      'Two · text',
    ])
  })

  it('shows no callout unless the status is Error', () => {
    draw({ faultText: 'The script Color failed at the event time/advance: Error: boom' })
    expect(text()).not.toContain('Script error')
  })

  it('shows the callout with the text of the fault for Error', () => {
    draw({
      info: { ...color, status: 'error' },
      faultText: 'The script Color failed at the event time/advance: Error: boom',
    })
    expect(text()).toContain('Script error')
    expect(text()).toContain('The script Color failed at the event time/advance: Error: boom')
    expect(rows().Script).toBe('scripts/Color.tsError')
  })

  it('has the tabs Wish and Code, with Wish selected', () => {
    draw()
    const list = view.container.querySelector('[role="tablist"]')
    expect(list?.getAttribute('aria-label')).toBe('Component type views')
    const tabs = Array.from(view.container.querySelectorAll('[role="tab"]'))
    expect(tabs.map((tab) => [tab.textContent, tab.getAttribute('aria-selected')])).toEqual([
      ['Wish', 'true'],
      ['Code', 'false'],
    ])
  })

  it('sends the selected tab', () => {
    const onTab = vi.fn()
    draw({ onTab })
    pressElement(view.container.querySelectorAll('[role="tab"]')[1])
    expect(onTab).toHaveBeenCalledWith('code')
  })

  it('shows the stored wish in a named box with the placeholder', () => {
    draw()
    const area = view.container.querySelector('textarea')
    expect(area?.getAttribute('aria-label')).toBe('Stored wish')
    expect(area?.value).toBe('Flicker between warm colors.')
    expect(area?.getAttribute('placeholder')).toBe('Describe what this component type does.')
    expect(view.container.querySelector('[role="tabpanel"] pre')).toBeNull()
  })

  it('shows the line of the agent only for a wish of the agent', () => {
    draw()
    expect(text()).not.toContain('The agent wrote this wish.')
    draw({ info: { ...color, stored: { text: 'x', by: 'agent' } } })
    expect(text()).toContain('The agent wrote this wish.')
  })

  it('shows the problem text of a stored wish that is not correct', () => {
    draw({
      info: {
        ...color,
        stored: undefined,
        storedProblem: 'The stored wish of scripts/Color.script.json is not correct.',
      },
    })
    expect(text()).toContain('The stored wish of scripts/Color.script.json is not correct.')
  })

  it('shows Not sent. and the reason', () => {
    draw({ sendLine: 'Not sent. The hub is not connected.' })
    const line = Array.from(view.container.querySelectorAll('p')).find((p) => p.textContent.startsWith('Not sent.'))
    expect(line?.textContent).toBe('Not sent. The hub is not connected.')
    expect(line?.classList.contains('text-danger-text')).toBe(true)
  })

  it('sends the text of the box and calls the callbacks', () => {
    const onSend = vi.fn()
    const onBack = vi.fn()
    draw({ onSend, onBack })
    pressElement(Array.from(view.container.querySelectorAll('button')).find((b) => b.textContent === 'Make a wish')!)
    expect(onSend).toHaveBeenCalledWith('Flicker between warm colors.')
    const back = Array.from(view.container.querySelectorAll('button')).find((b) =>
      b.textContent.includes('Back to the product panel'),
    )
    pressElement(back!)
    expect(onBack).toHaveBeenCalledTimes(1)
  })

  it('keeps a space between the arrow and the text of the back button', () => {
    draw({})
    const back = Array.from(view.container.querySelectorAll('button')).find((b) =>
      b.textContent.includes('Back to the product panel'),
    )
    const arrow = back?.querySelector('span[aria-hidden="true"]')
    expect(arrow?.textContent).toBe('‹')
    expect(arrow?.classList.contains('mr-1')).toBe(true)
  })

  it('shows the working box with Stop', () => {
    const onStop = vi.fn()
    draw({ working: true, onStop })
    expect(text()).toContain('Wishem is working')
    pressElement(Array.from(view.container.querySelectorAll('button')).find((b) => b.textContent === 'Stop')!)
    expect(onStop).toHaveBeenCalledTimes(1)
  })

  it('shows a disabled box with the reason', () => {
    draw({ disabledReason: 'A wish runs.' })
    expect(view.container.querySelector('textarea')?.disabled).toBe(true)
    expect(text()).toContain('A wish runs.')
  })

  it('shows the code region of the tab Code, read-only', () => {
    draw({ tab: 'code' })
    const region = view.container.querySelector('pre')
    expect(region?.tabIndex).toBe(0)
    expect(region?.getAttribute('aria-label')).toBe('Code of scripts/Color.ts')
    expect(region?.textContent).toBe(color.code)
    expect(region?.classList.contains('font-mono')).toBe(true)
    expect(view.container.querySelector('[role="tabpanel"]')?.textContent).toContain('scripts/Color.ts')
    expect(view.container.querySelector('textarea')).toBeNull()
    expect(view.container.querySelector('[role="tabpanel"] input')).toBeNull()
  })

  it('shows the text for a type with no script in the tab Code', () => {
    draw({ tab: 'code', info: { status: 'none', views: [], secrets: [] } })
    expect(text()).toContain('This type has no script. Make a wish in the tab Wish to make one.')
    expect(view.container.querySelector('pre')).toBeNull()
  })

  it('shows the zero state and the button of a gone type', () => {
    const onBack = vi.fn()
    draw({ gone: true, onBack })
    expect(text()).toContain('This component type is not in the product.')
    expect(view.container.querySelector('[role="tablist"]')).toBeNull()
    pressElement(
      Array.from(view.container.querySelectorAll('button')).find((b) =>
        b.textContent.includes('Back to the product panel'),
      )!,
    )
    expect(onBack).toHaveBeenCalledTimes(1)
  })

  it('names the target in the zero state', () => {
    draw({ gone: true, target: 'workbench' })
    expect(text()).toContain('This component type is not in the workbench.')
  })

  describe('plain text', () => {
    const html =
      '<img src=x onerror="window.injected=1"><script>window.injected=2</script> **bold** <a href="https://example.com">link</a>'
    const hostile: Partial<ComponentTypePanelProps> = {
      label: html,
      fields: [{ id: 'fld_html', label: html, type: 'string', count: { entities: 0, assets: 0 } }],
      info: {
        status: 'error',
        codePath: html,
        code: html,
        views: [{ name: html, kind: 'react' }],
        secrets: [],
        stored: { text: html, by: 'agent' },
      },
      faultText: html,
      box: { key: 0, draft: html },
      sendLine: html,
    }
    const noMarkup = () => {
      expect(view.container.querySelectorAll('img, script, a, strong, em')).toHaveLength(0)
      expect((window as { injected?: number }).injected).toBeUndefined()
    }

    it('draws the tab Wish as text', () => {
      draw(hostile)
      noMarkup()
      expect(view.container.querySelector('textarea')?.value).toBe(html)
      expect(view.container.querySelector('h2')?.textContent).toBe(html)
      expect(rows().Fields).toBe(`${html} · string`)
      expect(text()).toContain(html)
    })

    it('draws the tab Code as text', () => {
      draw({ ...hostile, tab: 'code' })
      noMarkup()
      expect(view.container.querySelector('pre')?.textContent).toBe(html)
    })
  })
})

describe('ComponentTypePanel secrets', () => {
  const view = useRender()
  const generator: ScriptInfo = { ...color, secrets: ['fake-image'] }
  const draw = (props: Partial<ComponentTypePanelProps> = {}) => {
    view.draw(<ComponentTypePanel {...base} info={generator} secrets={['fake-image']} {...props} />)
  }
  const text = () => view.container.textContent
  const row = () =>
    Array.from(view.container.querySelectorAll('dt')).find((dt) => dt.textContent === 'Secrets')
      ?.parentElement as HTMLElement
  const labels = () => Array.from(row().querySelectorAll('label')).map((label) => label.textContent)

  it('puts the row Secrets after Script and before Views', () => {
    draw()
    expect(Array.from(view.container.querySelectorAll('dt')).map((dt) => dt.textContent)).toEqual([
      'Fields',
      'Script',
      'Secrets',
      'Views',
      'Used by',
    ])
  })

  it('shows None with no declared secret', () => {
    draw({ info: color, secrets: [] })
    expect(row().textContent).toBe('SecretsNone')
    expect(text()).not.toContain('Needs a key')
  })

  it('shows Needs a key in the row and in the header for a missing key', () => {
    draw()
    expect(row().textContent).toContain('fake-image')
    expect(row().textContent).toContain('Needs a key')
    const header = view.container.querySelector('h2')?.parentElement?.parentElement
    expect(header?.textContent).toBe('ColorRenameComponent typeNeeds a key')
  })

  it('shows Stored and no badge in the header when the store holds the key', () => {
    draw({ storedSecrets: { status: 'ready', names: ['fake-image'] } })
    expect(row().textContent).toContain('Stored')
    expect(view.container.querySelector('h2')?.parentElement?.parentElement?.textContent).toBe(
      'ColorRenameComponent type',
    )
    expect(labels()).toEqual([])
  })

  it('uses the success badge for Stored and the warning badge for Needs a key', () => {
    draw({ secrets: ['fake-image', 'other'], storedSecrets: { status: 'ready', names: ['fake-image'] } })
    const badges = Array.from(row().querySelectorAll('span.rounded-full'))
    expect(badges.map((badge) => badge.textContent)).toEqual(['Stored', 'Needs a key'])
    expect(badges[0]?.className).toContain('text-success-text')
    expect(badges[1]?.className).toContain('text-warning-text')
  })

  it('shows a form for each missing key in the order of the row', () => {
    draw({ secrets: ['b-key', 'a-key'] })
    expect(labels()).toEqual(['Key of b-key', 'Key of a-key'])
    expect(row().querySelector('button[aria-label="Save key of a-key"]')?.textContent).toBe('Save key')
  })

  it('puts the forms in the focus order before the tabs', () => {
    draw()
    const order = Array.from(view.container.querySelectorAll('button, input, [role="tab"]')).map(
      (element) => element.getAttribute('aria-label') ?? element.textContent,
    )
    expect(order[0]).toContain('Back to the product panel')
    expect(order.slice(1, 7)).toEqual([
      'Rename the component type Color',
      'Rename the field color',
      'Remove the field color',
      'Add field',
      '',
      'Save key of fake-image',
    ])
    expect(order.indexOf('Wish')).toBeGreaterThan(6)
  })

  it('shows Reading the secret store, no form, no badge, and no header badge while it loads', () => {
    draw({ storedSecrets: { status: 'loading', names: [] } })
    expect(row().textContent).toContain('fake-image')
    expect(row().textContent).toContain('Reading the secret store')
    expect(view.container.querySelector('input')).toBeNull()
    expect(text()).not.toContain('Needs a key')
    expect(text()).not.toContain('Stored')
  })

  it('shows the error as plain text in a danger callout, with no form and no badge', () => {
    draw({ storedSecrets: { status: 'error', names: [], error: 'The secret store /x is not correct: <b>bad</b>' } })
    expect(row().textContent).toContain('fake-image')
    expect(row().textContent).toContain('The secret store /x is not correct: <b>bad</b>')
    expect(row().querySelector('b')).toBeNull()
    expect(row().querySelector('[class*="border-s-danger"]')).not.toBeNull()
    expect(view.container.querySelector('input')).toBeNull()
    expect(text()).not.toContain('Needs a key')
  })

  it('shows the problem text of a secrets entry as plain text', () => {
    draw({
      info: { ...color, secretsProblem: 'scripts/Gen.script.json: <img src=x onerror="window.injected=3">' },
      secrets: [],
    })
    expect(row().textContent).toContain('<img src=x onerror="window.injected=3">')
    expect(view.container.querySelector('img')).toBeNull()
  })

  it('shows the names with markup as plain text', () => {
    draw({ secrets: ['<img src=x onerror="window.injected=3">'] })
    expect(view.container.querySelector('img')).toBeNull()
  })

  it('saves a key as typed, clears the field, shows the line, and moves the focus to the name', async () => {
    const onSaveKey = vi.fn().mockResolvedValue({ ok: true })
    draw({ onSaveKey })
    typeInto(inputOf(view.container, 'Key of fake-image') as HTMLInputElement, 'fake-key-5f2c ')
    press(view.container, 'Save key of fake-image')
    await flush()
    expect(onSaveKey).toHaveBeenCalledWith('fake-image', 'fake-key-5f2c ')
    expect(inputOf(view.container, 'Key of fake-image')?.value).toBe('')
    expect(row().querySelector('[role="status"]')?.textContent).toBe('The key of fake-image is saved.')
    expect(document.activeElement?.textContent).toBe('fake-image')
    expect(pageDump(view.container)).not.toContain('fake-key')
  })

  it('keeps the empty status region in the row, not hidden', () => {
    draw()
    const region = row().querySelector('[role="status"]')
    expect(region).not.toBeNull()
    expect(region?.className).not.toMatch(/hidden/)
  })

  it('shows a refusal under the field and keeps the text', async () => {
    const onSaveKey = vi.fn().mockResolvedValue({
      ok: false,
      error: 'A secret value has 8 to 4096 characters and no line break or control character.',
    })
    draw({ onSaveKey })
    typeInto(inputOf(view.container, 'Key of fake-image') as HTMLInputElement, 'abc')
    press(view.container, 'Save key of fake-image')
    await flush()
    expect(row().querySelector('[role="alert"]')?.textContent).toBe(
      'A secret value has 8 to 4096 characters and no line break or control character.',
    )
    expect(inputOf(view.container, 'Key of fake-image')?.value).toBe('abc')
  })

  it('sends nothing while a save runs', async () => {
    let finish: (value: { ok: true }) => void = noop
    const onSaveKey = vi.fn(() => new Promise<{ ok: true }>((done) => (finish = done)))
    draw({ onSaveKey })
    typeInto(inputOf(view.container, 'Key of fake-image') as HTMLInputElement, 'fake-key-5f2c')
    press(view.container, 'Save key of fake-image')
    press(view.container, 'Save key of fake-image')
    expect(onSaveKey).toHaveBeenCalledTimes(1)
    finish({ ok: true })
    await flush()
  })
})

describe('the controls of a definition', () => {
  const view = useRender()
  const none = { entities: 0, assets: 0 }
  const two = { entities: 2, assets: 0 }
  const fields = [
    { id: 'fld_x', label: 'x', type: 'number', count: two },
    { id: 'fld_title', label: 'title', type: 'string', count: none },
  ]
  const draw = (props: Partial<ComponentTypePanelProps> = {}) => {
    view.draw(<ComponentTypePanel {...base} fields={fields} {...props} />)
  }
  const button = (name: string) => buttonOf(view.container, name)
  const text = () => view.container.textContent
  const focused = () => document.activeElement
  const stub = (overrides: Partial<NonNullable<ComponentTypePanelProps['edit']>> = {}) => {
    const mocks = {
      onAddField: vi.fn<(field: NewField) => Promise<ChangeOutcome>>(ok),
      onRename: vi.fn<(label: string, field?: Id) => Promise<ChangeOutcome>>(ok),
      onRemoveField: vi.fn<(field: Id) => Promise<ChangeOutcome>>(ok),
      onRemoveType: vi.fn<() => Promise<ChangeOutcome>>(ok),
    }
    return Object.assign(mocks, overrides)
  }

  it('names Rename and Remove of each field and puts Add field below the fields', () => {
    draw()
    expect(button('Rename the field x')?.textContent).toBe('Rename')
    expect(button('Remove the field x')?.textContent).toBe('Remove')
    expect(button('Rename the field title')).toBeDefined()
    expect(button('Remove the field title')).toBeDefined()
    const list = view.container.querySelector('ul')
    const add = button('Add field') as HTMLElement
    expect(list?.compareDocumentPosition(add)).toBe(Node.DOCUMENT_POSITION_FOLLOWING)
    expect(list?.contains(add)).toBe(false)
  })

  it('shows Add field with No fields', () => {
    draw({ fields: [] })
    expect(text()).toContain('No fields')
    expect(button('Add field')).toBeDefined()
  })

  it('shows the button Rename the component type in the heading line', () => {
    draw()
    expect(button('Rename the component type Color')?.textContent).toBe('Rename')
    expect(view.container.querySelector('h2')?.textContent).toBe('Color')
  })

  it('opens the label form in place of the heading with the focus on the text', () => {
    draw()
    press(view.container, 'Rename the component type Color')
    expect(view.container.querySelector('h2')).toBeNull()
    expect(button('Rename the component type Color')).toBeUndefined()
    const input = inputOf(view.container, 'Label')
    expect(input?.value).toBe('Color')
    expect(focused()).toBe(input)
  })

  it('sends the new label of the type and gives the focus back to Rename', async () => {
    const edit = stub()
    draw({ edit })
    press(view.container, 'Rename the component type Color')
    typeInto(inputOf(view.container, 'Label') as HTMLInputElement, 'Hue')
    press(view.container, 'Save')
    await flush()
    expect(edit.onRename).toHaveBeenCalledExactlyOnceWith('Hue')
    expect(inputOf(view.container, 'Label')).toBeUndefined()
    expect(view.container.querySelector('h2')?.textContent).toBe('Color')
    expect(focused()).toBe(button('Rename the component type Color'))
  })

  it('refuses the label of another type', async () => {
    const edit = stub()
    draw({ edit })
    press(view.container, 'Rename the component type Color')
    typeInto(inputOf(view.container, 'Label') as HTMLInputElement, 'Player')
    press(view.container, 'Save')
    await flush()
    expect(text()).toContain('A component type has the label "Player".')
    expect(edit.onRename).not.toHaveBeenCalled()
  })

  it('cancels the rename of the type with the button and with Escape', () => {
    draw()
    press(view.container, 'Rename the component type Color')
    press(view.container, 'Cancel')
    expect(view.container.querySelector('h2')?.textContent).toBe('Color')
    expect(focused()).toBe(button('Rename the component type Color'))
    press(view.container, 'Rename the component type Color')
    pressKey(inputOf(view.container, 'Label') as HTMLInputElement, 'Escape')
    expect(view.container.querySelector('h2')).not.toBeNull()
    expect(focused()).toBe(button('Rename the component type Color'))
  })

  it('renames a field with its ID and gives the focus back to its Rename', async () => {
    const edit = stub()
    draw({ edit })
    press(view.container, 'Rename the field title')
    const input = inputOf(view.container, 'Label') as HTMLInputElement
    expect(input.value).toBe('title')
    expect(focused()).toBe(input)
    typeInto(input, 'name')
    press(view.container, 'Save')
    await flush()
    expect(edit.onRename).toHaveBeenCalledExactlyOnceWith('name', 'fld_title')
    expect(inputOf(view.container, 'Label')).toBeUndefined()
    expect(focused()).toBe(button('Rename the field title'))
  })

  it('refuses the label of another field and keeps the other fields', async () => {
    const edit = stub()
    draw({ edit })
    press(view.container, 'Rename the field title')
    typeInto(inputOf(view.container, 'Label') as HTMLInputElement, 'x')
    press(view.container, 'Save')
    await flush()
    expect(text()).toContain('The type has a field with the label "x".')
    expect(edit.onRename).not.toHaveBeenCalled()
  })

  it('cancels the rename of a field and gives the focus back to its Rename', () => {
    draw()
    press(view.container, 'Rename the field x')
    press(view.container, 'Cancel')
    expect(inputOf(view.container, 'Label')).toBeUndefined()
    expect(focused()).toBe(button('Rename the field x'))
  })

  it('opens the form of a field, sends it, and gives the focus back to Add field', async () => {
    const edit = stub()
    draw({ edit })
    press(view.container, 'Add field')
    const input = inputOf(view.container, 'Label') as HTMLInputElement
    expect(focused()).toBe(input)
    typeInto(input, 'score')
    press(view.container, 'Add')
    await flush()
    expect(edit.onAddField).toHaveBeenCalledTimes(1)
    expect(edit.onAddField.mock.calls[0][0]).toMatchObject({ label: 'score' })
    expect(inputOf(view.container, 'Label')).toBeUndefined()
    expect(focused()).toBe(button('Add field'))
  })

  it('keeps the form of a field and its text on a refusal', async () => {
    const edit = stub({ onAddField: vi.fn(() => Promise.resolve({ saved: false as const, reason: 'No.' })) })
    draw({ edit })
    press(view.container, 'Add field')
    typeInto(inputOf(view.container, 'Label') as HTMLInputElement, 'score')
    press(view.container, 'Add')
    await flush()
    expect(inputOf(view.container, 'Label')?.value).toBe('score')
    expect(text()).toContain('No.')
  })

  it('refuses a field with the label of another field', async () => {
    const edit = stub()
    draw({ edit })
    press(view.container, 'Add field')
    typeInto(inputOf(view.container, 'Label') as HTMLInputElement, 'x')
    press(view.container, 'Add')
    await flush()
    expect(text()).toContain('The type has a field with the label "x".')
    expect(edit.onAddField).not.toHaveBeenCalled()
  })

  it('cancels the form of a field with Escape and gives the focus back to Add field', () => {
    draw()
    press(view.container, 'Add field')
    pressKey(inputOf(view.container, 'Label') as HTMLInputElement, 'Escape')
    expect(inputOf(view.container, 'Label')).toBeUndefined()
    expect(focused()).toBe(button('Add field'))
  })

  it('removes a field with no value at once and moves the focus to Add field', async () => {
    const edit = stub()
    draw({ edit })
    press(view.container, 'Remove the field title')
    await flush()
    expect(edit.onRemoveField).toHaveBeenCalledExactlyOnceWith('fld_title')
    expect(text()).not.toContain('The values are lost.')
    expect(focused()).toBe(button('Add field'))
  })

  it('shows the refusal of a remove with no value next to the field', async () => {
    const edit = stub({ onRemoveField: vi.fn(() => Promise.resolve({ saved: false as const, reason: 'Refused.' })) })
    draw({ edit })
    press(view.container, 'Remove the field title')
    await flush()
    expect(view.container.querySelector('[role="alert"]')?.textContent).toBe('Refused.')
    expect(button('Remove the field title')).toBeDefined()
  })

  it('asks first for a field with values and sends no input', () => {
    const edit = stub()
    draw({ edit })
    press(view.container, 'Remove the field x')
    expect(text()).toContain('Remove the field x? 2 entities have a value. The values are lost.')
    expect(edit.onRemoveField).not.toHaveBeenCalled()
  })

  it('shows the check under the row of its field', () => {
    draw()
    press(view.container, 'Remove the field x')
    const row = Array.from(view.container.querySelectorAll('li')).find((li) =>
      li.textContent.includes('Remove the field x?'),
    )
    expect(row?.textContent).toContain('x · number')
    expect(row?.textContent).not.toContain('title')
  })

  it('cancels the check with the button and with Escape and gives the focus back to Remove', () => {
    draw()
    press(view.container, 'Remove the field x')
    press(view.container, 'Cancel')
    expect(text()).not.toContain('The values are lost.')
    expect(focused()).toBe(button('Remove the field x'))
    press(view.container, 'Remove the field x')
    pressKey(buttonOf(view.container, 'Cancel') as HTMLElement, 'Escape')
    expect(text()).not.toContain('The values are lost.')
    expect(focused()).toBe(button('Remove the field x'))
  })

  it('removes the field after the check and moves the focus to Add field', async () => {
    const edit = stub()
    draw({ edit })
    press(view.container, 'Remove the field x')
    // The check has the danger button with the same name; it is the last of its name.
    const named = Array.from(view.container.querySelectorAll('button')).filter(
      (candidate) => candidate.getAttribute('aria-label') === 'Remove the field x',
    )
    expect(named).toHaveLength(2)
    pressElement(named[1])
    await flush()
    expect(edit.onRemoveField).toHaveBeenCalledExactlyOnceWith('fld_x')
    expect(text()).not.toContain('The values are lost.')
    expect(focused()).toBe(button('Add field'))
  })

  it('keeps the check and shows the refusal text of a remove', async () => {
    const edit = stub({ onRemoveField: vi.fn(() => Promise.resolve({ saved: false as const, reason: 'Refused.' })) })
    draw({ edit })
    press(view.container, 'Remove the field x')
    const named = Array.from(view.container.querySelectorAll('button')).filter(
      (candidate) => candidate.getAttribute('aria-label') === 'Remove the field x',
    )
    pressElement(named[1])
    await flush()
    expect(text()).toContain('The values are lost.')
    expect(view.container.querySelector('[role="alert"]')?.textContent).toBe('Refused.')
  })

  it('keeps the other controls enabled while an input is in flight', async () => {
    const edit = stub({ onRemoveField: vi.fn(() => new Promise<ChangeOutcome>(() => undefined)) })
    draw({ edit })
    press(view.container, 'Remove the field title')
    await flush()
    expect(button('Remove the field title')?.getAttribute('aria-busy')).toBe('true')
    for (const name of ['Add field', 'Rename the field x', 'Remove the field x', 'Remove component type']) {
      expect(button(name)?.disabled, name).toBe(false)
    }
  })

  it('refuses Remove component type while a component has the type', () => {
    const edit = stub()
    draw({ edit, typeCount: { entities: 1, assets: 0 } })
    press(view.container, 'Remove component type')
    expect(text()).toContain(
      'Color cannot be removed. 1 entity has a component of this type. Remove the components first.',
    )
    expect(edit.onRemoveType).not.toHaveBeenCalled()
  })

  it('removes a type with no component after the check', async () => {
    const edit = stub()
    draw({ edit, typeCount: none })
    press(view.container, 'Remove component type')
    expect(text()).toContain('Remove the component type Color? Its definition file is removed.')
    press(view.container, 'Remove the component type Color')
    await flush()
    expect(edit.onRemoveType).toHaveBeenCalledTimes(1)
  })

  it('shows Remove component type below the tabs', () => {
    draw()
    const tabs = view.container.querySelector('[role="tabpanel"]') as HTMLElement
    expect(tabs.compareDocumentPosition(button('Remove component type') as HTMLElement)).toBe(
      Node.DOCUMENT_POSITION_FOLLOWING,
    )
  })

  it('disables each control with no input port', () => {
    const { edit: _edit, ...rest } = base
    view.draw(<ComponentTypePanel {...rest} fields={fields} />)
    for (const name of [
      'Rename the component type Color',
      'Rename the field x',
      'Remove the field x',
      'Rename the field title',
      'Remove the field title',
      'Add field',
      'Remove component type',
    ]) {
      expect(button(name)?.disabled, name).toBe(true)
    }
  })

  it('moves the focus in the order of the spec', () => {
    draw({
      secrets: ['fake-image'],
      storedSecrets: { status: 'ready', names: [] },
      info: { ...color, secrets: ['fake-image'] },
    })
    const names = [
      'Back to the product panel',
      'Rename the component type Color',
      'Rename the field x',
      'Remove the field x',
      'Rename the field title',
      'Remove the field title',
      'Add field',
      'Save key of fake-image',
      'Remove component type',
    ]
    const found = names.map(
      (name) =>
        buttonOf(view.container, name) ??
        Array.from(view.container.querySelectorAll('button')).find((candidate) => candidate.textContent.endsWith(name)),
    )
    const order = (a: Element, b: Element) => a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING
    for (let index = 1; index < found.length; index++) {
      expect(found[index], names[index]).toBeDefined()
      expect(order(found[index - 1] as Element, found[index] as Element), names[index]).toBeTruthy()
    }
  })
})

describe('the source of the component type panel', () => {
  const src = join(import.meta.dirname, '..')
  const files = [
    'components/script-status.ts',
    'components/ScriptStatusBadge.tsx',
    'components/ComponentTypePanel.tsx',
    'style-guide/sections/components/ComponentTypePanelSpecimens.tsx',
    'tools/ComponentTypeTool.tsx',
  ]
  const forbidden = [
    'dangerouslySetInnerHTML',
    'innerHTML',
    'outerHTML',
    'insertAdjacentHTML',
    'createContextualFragment',
    'DOMParser',
  ]

  it('reads at least the four files of the panel', () => {
    expect(files.length).toBeGreaterThanOrEqual(4)
  })

  it.each(files)('%s makes no HTML from a text', (file) => {
    const source = readFileSync(join(src, file), 'utf8')
    expect(forbidden.filter((word) => source.includes(word))).toEqual([])
  })
})
