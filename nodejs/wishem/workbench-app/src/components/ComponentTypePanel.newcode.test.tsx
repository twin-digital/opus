import { act } from 'react'
import { describe, expect, it, vi } from 'vitest'
import { pressElement } from '../test/press.js'
import { useRender } from '../test/render.js'
import { ComponentTypePanel, type ComponentTypePanelProps, type NewCodeProps } from './ComponentTypePanel.js'

const noop = () => undefined
const ZERO = 'This type has no script and no view.'
const HINT = 'Select New script or New view to make one, or make a wish in the tab Wish.'

const base: ComponentTypePanelProps = {
  label: 'Player',
  target: 'product',
  fields: [],
  assetTypes: [],
  info: { status: 'none', views: [], secrets: [] },
  files: [],
  file: undefined,
  onFile: noop,
  entityCount: 0,
  tab: 'code',
  onTab: noop,
  box: { key: 0, draft: '' },
  working: false,
  gone: false,
  secrets: [],
  storedSecrets: { status: 'ready', names: [] },
  onSaveKey: () => Promise.resolve({ ok: true }),
  onSend: noop,
  onStop: noop,
  onBack: noop,
}

const newCodeOf = (extra: Partial<NewCodeProps> = {}): NewCodeProps => ({
  script: true,
  view: true,
  adding: false,
  onNew: noop,
  onName: noop,
  onCreate: noop,
  onCancel: noop,
  onAdd: noop,
  ...extra,
})

describe('ComponentTypePanel new code controls', () => {
  const view = useRender()
  const draw = (extra: Partial<ComponentTypePanelProps> = {}) => {
    view.draw(<ComponentTypePanel {...base} {...extra} />)
  }
  const buttons = () => Array.from(view.container.querySelectorAll('button')).map((b) => b.textContent)
  const button = (name: string) =>
    Array.from(view.container.querySelectorAll('button')).find((b) => b.textContent === name) as HTMLButtonElement
  const input = () => view.container.querySelector('input') as HTMLInputElement
  const text = () => view.container.textContent

  it('shows both buttons and the zero state with no file', () => {
    draw({ newCode: newCodeOf() })
    expect(text()).toContain(ZERO)
    expect(text()).toContain(HINT)
    expect(buttons()).toContain('New script')
    expect(buttons()).toContain('New view')
  })

  it('shows only New view with a script', () => {
    draw({
      newCode: newCodeOf({ script: false }),
      files: [{ path: 'scripts/Player.ts', text: 'x' }],
      file: 'scripts/Player.ts',
    })
    expect(buttons()).not.toContain('New script')
    expect(buttons()).toContain('New view')
  })

  it('shows the hint with no newCode for a product type', () => {
    draw()
    expect(text()).toContain(HINT)
    expect(buttons()).not.toContain('New script')
  })

  it('shows no button with no newCode, and the short zero state', () => {
    draw({ target: 'workbench' })
    expect(buttons()).not.toContain('New script')
    expect(buttons()).not.toContain('New view')
    expect(text()).toContain(ZERO)
    expect(text()).not.toContain(HINT)
  })

  it('shows no button when neither is offered', () => {
    draw({
      newCode: newCodeOf({ script: false, view: false }),
      files: [{ path: 'scripts/Player.ts', text: 'x' }],
      file: 'scripts/Player.ts',
    })
    expect(buttons()).not.toContain('New script')
    expect(buttons()).not.toContain('New view')
  })

  it('puts the buttons above the select File', () => {
    draw({
      newCode: newCodeOf({ script: false }),
      files: [
        { path: 'scripts/Player.ts', text: 'x' },
        { path: 'scripts/Player.script.json', text: '{}' },
      ],
      file: 'scripts/Player.ts',
    })
    const add = button('New view')
    const select = view.container.querySelector('[role="combobox"]') as HTMLElement
    expect(add.compareDocumentPosition(select) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
  })

  it('sends the kind of the pressed button', () => {
    const onNew = vi.fn()
    draw({ newCode: newCodeOf({ onNew }) })
    pressElement(button('New script'))
    pressElement(button('New view'))
    expect(onNew.mock.calls).toEqual([['script'], ['view']])
  })

  it('shows the busy button disabled, and the other disabled', () => {
    const onNew = vi.fn()
    draw({ newCode: newCodeOf({ onNew, making: 'script' }) })
    const busy = button('Making…')
    expect(busy.disabled).toBe(true)
    expect(busy.getAttribute('aria-busy')).toBe('true')
    expect(button('New view').disabled).toBe(true)
    pressElement(busy)
    expect(onNew).not.toHaveBeenCalled()
  })

  it('shows the status line in a status region', () => {
    draw({ newCode: newCodeOf({ status: 'Made scripts/Player.ts.' }) })
    const status = view.container.querySelector('[data-new-status]')
    expect(status?.getAttribute('role')).toBe('status')
    expect(status?.textContent).toBe('Made scripts/Player.ts.')
    expect(status?.className).toContain('text-small')
  })

  it('shows the question with the name, the error, and the focus in Name', () => {
    draw({
      newCode: newCodeOf({ question: { kind: 'script', name: 'HealthBar', error: 'The name HealthBar is in use.' } }),
    })
    expect(input().value).toBe('HealthBar')
    expect(document.activeElement).toBe(input())
    expect(view.container.querySelector('[data-shown-error]')?.textContent).toBe('The name HealthBar is in use.')
    expect(buttons()).toEqual(expect.arrayContaining(['Create', 'Cancel']))
    expect(view.container.querySelector('label')?.textContent).toBe('Name')
  })

  it('sends each typed name', () => {
    const onName = vi.fn()
    draw({ newCode: newCodeOf({ onName, question: { kind: 'view', name: '' } }) })
    const set = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')?.set
    act(() => {
      set?.call(input(), 'Hp')
      input().dispatchEvent(new Event('input', { bubbles: true }))
    })
    expect(onName).toHaveBeenCalledWith('Hp')
  })

  it('creates with the button and with Enter in Name', () => {
    const onCreate = vi.fn()
    draw({ newCode: newCodeOf({ onCreate, question: { kind: 'view', name: 'Hp' } }) })
    pressElement(button('Create'))
    expect(onCreate).toHaveBeenCalledTimes(1)
    act(() => {
      input().dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true }))
    })
    expect(onCreate).toHaveBeenCalledTimes(2)
  })

  it('cancels with Cancel and with Esc, and focuses the button of the kind', () => {
    const onCancel = vi.fn()
    draw({ newCode: newCodeOf({ onCancel, question: { kind: 'view', name: 'Hp' } }) })
    pressElement(button('Cancel'))
    expect(onCancel).toHaveBeenCalledTimes(1)
    expect(document.activeElement).toBe(button('New view'))
    act(() => {
      input().focus()
      input().dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true }))
    })
    expect(onCancel).toHaveBeenCalledTimes(2)
    expect(document.activeElement).toBe(button('New view'))
  })

  it('keeps the focus order of the spec', () => {
    draw({
      newCode: newCodeOf({ question: { kind: 'script', name: 'Hp' } }),
      files: [
        { path: 'scripts/Player.ts', text: 'x' },
        { path: 'scripts/Player.script.json', text: '{}' },
      ],
      file: 'scripts/Player.ts',
    })
    const tab = view.container.querySelector('[role="tabpanel"]:not([hidden])') as HTMLElement
    const order = Array.from(tab.querySelectorAll<HTMLElement>('button, input')).flatMap((element) =>
      element.tabIndex < 0 ? []
      : element.getAttribute('role') === 'combobox' ? ['File']
      : element.tagName === 'INPUT' ? ['Name']
      : [element.textContent],
    )
    expect(order).toEqual(['New script', 'New view', 'Name', 'Create', 'Cancel', 'File'])
  })

  describe('the prop map callout', () => {
    const missing = { sidecar: 'views/Player.view.json', labels: ['lives'] }
    const callout = () => view.container.querySelector('[data-new-props]')
    const withFile = (extra: Partial<NewCodeProps>) => {
      draw({
        newCode: newCodeOf({ script: false, view: false, ...extra }),
        files: [
          { path: 'views/Player.tsx', text: 'x' },
          { path: 'views/Player.view.json', text: '{}' },
        ],
        file: 'views/Player.tsx',
      })
    }

    it('shows the text with one label', () => {
      withFile({ missing })
      expect(callout()?.textContent).toContain('The prop map of views/Player.view.json has no prop for lives.')
      expect(buttons()).toContain('Add to the prop map')
    })

    it('shows the labels in the order given, joined with a comma and a space', () => {
      withFile({ missing: { sidecar: 'views/Player.view.json', labels: ['score', 'lives'] } })
      expect(callout()?.textContent).toContain('has no prop for score, lives.')
    })

    it('is an info callout and shows after the status line and before File', () => {
      withFile({ missing, status: 'Made views/Player.tsx.' })
      expect(callout()?.innerHTML).toContain('border-s-info')
      const status = view.container.querySelector('[data-new-status]') as HTMLElement
      const select = view.container.querySelector('[role="combobox"]') as HTMLElement
      expect(status.compareDocumentPosition(callout() as Element) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
      expect((callout() as Element).compareDocumentPosition(select) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    })

    it('shows nothing without missing', () => {
      withFile({})
      expect(callout()).toBeNull()
      expect(buttons()).not.toContain('Add to the prop map')
    })

    it('calls onAdd for a press', () => {
      const onAdd = vi.fn()
      withFile({ missing, onAdd })
      pressElement(button('Add to the prop map'))
      expect(onAdd).toHaveBeenCalledTimes(1)
    })

    it('shows the button busy and disabled while adding', () => {
      const onAdd = vi.fn()
      withFile({ missing, onAdd, adding: true })
      const busy = button('Add to the prop map')
      expect(busy.disabled).toBe(true)
      expect(busy.getAttribute('aria-busy')).toBe('true')
      pressElement(busy)
      expect(onAdd).not.toHaveBeenCalled()
    })

    it('shows with the New buttons', () => {
      draw({
        newCode: newCodeOf({ missing }),
        files: [{ path: 'views/Player.tsx', text: 'x' }],
        file: 'views/Player.tsx',
      })
      expect(callout()).not.toBeNull()
      expect(buttons()).toContain('New script')
    })
  })
})
