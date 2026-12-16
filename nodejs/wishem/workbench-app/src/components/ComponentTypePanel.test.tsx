import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { useRender } from '../test/render.js'
import { pressElement } from '../test/press.js'
import { flush, inputOf, pageDump, press, typeInto } from '../test/secrets-dom.js'
import { ComponentTypePanel, type ComponentTypePanelProps } from './ComponentTypePanel.js'
import { ScriptStatusBadge } from './ScriptStatusBadge.js'
import type { ScriptInfo } from './script-status.js'

const noop = () => undefined

const lineTexts = (region: Element | null | undefined): string[] =>
  Array.from(region?.querySelectorAll('[data-line]') ?? []).map((line) => line.lastElementChild?.textContent ?? '')

const color: ScriptInfo = {
  status: 'from-wish',
  codePath: 'scripts/Color.ts',
  code: "export default { 'time/advance': () => ({}) }\n",
  views: [{ name: 'ClearColor', kind: 'react' }],
  secrets: [],
  stored: { text: 'Flicker between warm colors.', by: 'designer' },
}

const base: ComponentTypePanelProps = {
  label: 'Color',
  target: 'product',
  fields: [{ id: 'fld_color', label: 'color', type: 'string' }],
  assetTypes: [],
  info: color,
  files: [{ path: 'scripts/Color.ts', text: color.code ?? '' }],
  file: undefined,
  onFile: noop,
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
  const rows = () =>
    Object.fromEntries(
      Array.from(view.container.querySelectorAll('dt')).map((dt) => [
        dt.textContent,
        dt.nextElementSibling?.textContent,
      ]),
    )
  const text = () => view.container.textContent

  it('shows the heading, the badge, and the rows of Color', () => {
    draw()
    const section = view.container.querySelector('section')
    expect(section?.getAttribute('aria-label')).toBe('Component type Color')
    expect(view.container.querySelector('h2')?.textContent).toBe('Color')
    expect(text()).toContain('Component type')
    expect(rows()).toEqual({
      Fields: 'color · stringRenameRemoveAdd field',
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
      Fields: 'No fieldsAdd field',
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
        { id: 'fld_a', label: 'a', type: 'string' },
        { id: 'fld_b', label: 'b', type: 'number' },
      ],
      info: {
        ...color,
        views: [
          { name: 'One', kind: 'react' },
          { name: 'Two', kind: 'text' },
        ],
      },
    })
    expect(Array.from(view.container.querySelectorAll('li')).map((li) => li.textContent)).toEqual([
      'a · stringRenameRemove',
      'b · numberRenameRemove',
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

  it('marks the stored problem and `sendLine` as shown errors', () => {
    draw({
      info: { ...color, stored: undefined, storedProblem: 'A stored problem.' },
      sendLine: 'Not sent. A problem.',
    })
    expect(Array.from(view.container.querySelectorAll('[data-shown-error]')).map((item) => item.textContent)).toEqual([
      'A stored problem.',
      'Not sent. A problem.',
    ])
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
    expect(lineTexts(region)).toEqual([color.code?.trimEnd()])
    expect(region?.classList.contains('font-mono')).toBe(true)
    expect(view.container.querySelector('[role="tabpanel"]:not([hidden])')?.textContent).toContain('scripts/Color.ts')
    expect(view.container.querySelector('textarea')).toBeNull()
    expect(view.container.querySelector('[role="tabpanel"]:not([hidden]) input')).toBeNull()
  })

  it('shows the text for a type with no script in the tab Code', () => {
    draw({ tab: 'code', files: [], info: { status: 'none', views: [], secrets: [] } })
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
      fields: [{ id: 'fld_html', label: html, type: 'string' }],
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
      expect(rows().Fields).toBe(`${html} · stringRenameRemoveAdd field`)
      expect(text()).toContain(html)
    })

    it('draws the tab Code as text', () => {
      draw({ ...hostile, tab: 'code', files: [{ path: html, text: html }] })
      noMarkup()
      expect(lineTexts(view.container.querySelector('pre'))).toEqual([html])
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
    const header = view.container.querySelector('h2')?.parentElement
    expect(header?.textContent).toBe('ColorComponent typeNeeds a key')
  })

  it('shows Stored and no badge in the header when the store holds the key', () => {
    draw({ storedSecrets: { status: 'ready', names: ['fake-image'] } })
    expect(row().textContent).toContain('Stored')
    expect(view.container.querySelector('h2')?.parentElement?.textContent).toBe('ColorComponent type')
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
    expect(order.slice(1, 8)).toEqual([
      'Rename',
      'Remove component type',
      'Rename field color',
      'Remove field color',
      'Add field',
      '',
      'Save key of fake-image',
    ])
    expect(order.indexOf('Wish')).toBeGreaterThan(7)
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

  it('marks the secrets problem as a shown error', () => {
    draw({ info: { ...color, secretsProblem: 'A secrets problem.' }, secrets: [] })
    expect(Array.from(view.container.querySelectorAll('[data-shown-error]')).map((item) => item.textContent)).toEqual([
      'A secrets problem.',
    ])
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

describe('the source of the component type panel', () => {
  const src = join(import.meta.dirname, '..')
  const files = [
    'components/script-status.ts',
    'components/ScriptStatusBadge.tsx',
    'components/ComponentTypePanel.tsx',
    'components/FieldEditor.tsx',
    'style-guide/Drive.tsx',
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

describe('ComponentTypePanel tab Code', () => {
  const view = useRender()
  const FILES = [
    { path: 'scripts/Count.ts', text: 'export default {\n  tick() {\n    throw new Error()\n  },\n}\n' },
    { path: 'scripts/Count.script.json', text: '{\n  "componentType": "ct_counter"\n}' },
    { path: 'views/Count.tsx', text: 'export const View = () => null' },
  ]
  const draw = (props: Partial<ComponentTypePanelProps> = {}) => {
    view.draw(<ComponentTypePanel {...base} tab='code' files={FILES} {...props} />)
  }
  const region = () => view.container.querySelector('pre')
  const trigger = () => view.container.querySelector<HTMLElement>('[role="combobox"]')
  const marks = () => Array.from(view.container.querySelectorAll('mark'))
  const scroll = vi.fn()

  beforeEach(() => {
    scroll.mockReset()
    Element.prototype.scrollIntoView = scroll
  })
  afterEach(() => {
    Reflect.deleteProperty(Element.prototype, 'scrollIntoView')
  })

  it('shows no select for one file', () => {
    draw({ files: [FILES[0]] })
    expect(trigger()).toBeNull()
    expect(region()?.getAttribute('aria-label')).toBe('Code of scripts/Count.ts')
    expect(view.container.querySelector('[role="tabpanel"]:not([hidden]) > div > p')?.textContent).toBe(
      'scripts/Count.ts',
    )
  })

  it('shows the select File with the first file, above the code, for two or more files', () => {
    draw()
    expect(trigger()?.textContent).toBe('scripts/Count.ts')
    expect(view.container.querySelector('[role="tabpanel"]:not([hidden]) > div > p')).toBeNull()
    const label = Array.from(view.container.querySelectorAll('label')).find((l) => l.textContent === 'File')
    expect(label?.htmlFor).toBe(trigger()?.id)
    expect(trigger()?.compareDocumentPosition(region() as Element)).toBe(Node.DOCUMENT_POSITION_FOLLOWING)
  })

  it('offers each file in order and reports the choice', () => {
    const onFile = vi.fn()
    draw({ onFile })
    pressElement(trigger() as HTMLElement)
    const choices = Array.from(document.querySelectorAll('[role="option"]'))
    expect(choices.map((option) => option.textContent)).toEqual(FILES.map((file) => file.path))
    pressElement(choices[2])
    expect(onFile).toHaveBeenCalledExactlyOnceWith('views/Count.tsx')
  })

  it('shows the file that `file` names, and the first file for a name that is not a file', () => {
    draw({ file: 'views/Count.tsx' })
    expect(region()?.getAttribute('aria-label')).toBe('Code of views/Count.tsx')
    expect(lineTexts(region())).toEqual(['export const View = () => null'])
    expect(trigger()?.textContent).toBe('views/Count.tsx')
    draw({ file: 'views/Gone.tsx' })
    expect(region()?.getAttribute('aria-label')).toBe('Code of scripts/Count.ts')
  })

  it('shows one line for each line of the text, and numbers that are not a part of the text', () => {
    draw()
    expect(lineTexts(region())).toEqual(['export default {', '  tick() {', '    throw new Error()', '  },', '}'])
    const numbers = Array.from(region()?.querySelectorAll('[data-line] > :first-child') ?? [])
    expect(numbers.map((number) => number.textContent)).toEqual(['1', '2', '3', '4', '5'])
    for (const number of numbers) {
      expect(number.getAttribute('aria-hidden')).toBe('true')
      expect(number.classList.contains('select-none')).toBe(true)
    }
    expect(marks()).toHaveLength(0)
    expect(view.container.querySelector('[data-line-note]')).toBeNull()
  })

  it('marks the line in the role of the severity and shows the line below the code', () => {
    const roles = [
      ['error', 'border-danger-text'],
      ['warning', 'border-warning-text'],
      ['message', 'border-info-text'],
    ] as const
    for (const [severity, border] of roles) {
      draw({ markedLine: { line: 3, severity, message: 'Count failed in tick: boom' } })
      const [mark, ...rest] = marks()
      expect(rest).toHaveLength(0)
      expect(mark.getAttribute('data-line')).toBe('3')
      expect(mark.lastElementChild?.textContent).toBe('    throw new Error()')
      expect(mark.classList.contains('bg-surface')).toBe(true)
      expect(mark.classList.contains('border-s-2')).toBe(true)
      expect(mark.classList.contains(border)).toBe(true)
      expect(region()?.contains(mark)).toBe(true)
      expect(view.container.querySelector('[data-line-note]')?.textContent).toBe('Line 3: Count failed in tick: boom')
      expect(view.container.querySelector('[data-line-note]')?.classList.contains('text-small')).toBe(true)
    }
  })

  it('scrolls the marked line to the center', () => {
    draw({ markedLine: { line: 3, severity: 'error', message: 'm' } })
    expect(scroll).toHaveBeenCalledExactlyOnceWith({ block: 'center' })
    expect(scroll.mock.contexts[0]).toBe(marks()[0])
  })

  it('does not scroll with scroll false', () => {
    draw({ markedLine: { line: 3, severity: 'error', message: 'm', scroll: false } })
    expect(marks()).toHaveLength(1)
    expect(scroll).not.toHaveBeenCalled()
  })

  it('moves the mark and the scroll to another line', () => {
    draw({ markedLine: { line: 3, severity: 'error', message: 'a' } })
    draw({ markedLine: { line: 2, severity: 'warning', message: 'b' } })
    expect(marks().map((mark) => mark.getAttribute('data-line'))).toEqual(['2'])
    expect(view.container.querySelector('[data-line-note]')?.textContent).toBe('Line 2: b')
    expect(scroll).toHaveBeenCalledTimes(2)
  })

  it('keeps the mark at the same line number for a new text', () => {
    const markedLine = { line: 3, severity: 'error', message: 'm' } as const
    draw({ markedLine })
    draw({ markedLine, files: [{ path: 'scripts/Count.ts', text: 'a\nb\nc\nd' }, ...FILES.slice(1)] })
    expect(marks().map((mark) => mark.lastElementChild?.textContent)).toEqual(['c'])
    expect(scroll).toHaveBeenCalledTimes(1)
  })

  it('gives no mark for a line after the end', () => {
    draw({ markedLine: { line: 40, severity: 'error', message: 'm' } })
    expect(marks()).toHaveLength(0)
    expect(view.container.querySelector('[data-line-note]')?.textContent).toBe('Line 40 is not in the file now.')
    expect(scroll).not.toHaveBeenCalled()
  })

  it('counts a line after the final newline as after the end', () => {
    draw({ markedLine: { line: 6, severity: 'error', message: 'm' } })
    expect(view.container.querySelector('[data-line-note]')?.textContent).toBe('Line 6 is not in the file now.')
  })

  it('shows the badge of the mark in the tab Code', () => {
    draw({ codeMark: 'error' })
    const tab = view.container.querySelector('[role="tab"][aria-selected="true"]')
    expect(tab?.textContent).toBe('CodeError')
    draw({ codeMark: 'warning' })
    expect(view.container.querySelector('[role="tab"][aria-selected="true"]')?.textContent).toBe('CodeWarning')
    draw({ tab: 'wish' })
    expect(Array.from(view.container.querySelectorAll('[role="tab"]')).map((t) => t.textContent)).toEqual([
      'Wish',
      'Code',
    ])
  })

  it('shows the text of no script for no file', () => {
    draw({ files: [] })
    expect(view.container.textContent).toContain('This type has no script. Make a wish in the tab Wish to make one.')
    expect(region()).toBeNull()
  })
})
