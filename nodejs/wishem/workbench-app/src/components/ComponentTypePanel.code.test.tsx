import { EditorView } from '@codemirror/view'
import { act } from 'react'
import { describe, expect, it, vi } from 'vitest'
import { pressElement } from '../test/press.js'
import { useRender } from '../test/render.js'
import type { CodeDraft } from '../tools/code-drafts.js'
import { createEditorState } from './CodeEditor.js'
import { ComponentTypePanel, type CodeEditProps, type ComponentTypePanelProps } from './ComponentTypePanel.js'

const noop = () => undefined
const SCRIPT = 'export default {\n  tick() {},\n}\n'

const FILES = [
  { path: 'scripts/Count.ts', text: SCRIPT },
  { path: 'scripts/Count.script.json', text: '{}' },
]

const base: ComponentTypePanelProps = {
  label: 'Counter',
  target: 'product',
  fields: [],
  assetTypes: [],
  info: { status: 'hand-written', codePath: 'scripts/Count.ts', code: SCRIPT, views: [], secrets: [] },
  files: FILES,
  file: 'scripts/Count.ts',
  onFile: noop,
  entityCount: 1,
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

const draftOf = (text = SCRIPT, extra: Partial<CodeDraft> = {}): CodeDraft => ({
  base: SCRIPT,
  state: createEditorState('scripts/Count.ts', text),
  ...extra,
})

const editOf = (extra: Partial<CodeEditProps> = {}): CodeEditProps => ({
  draft: draftOf(),
  dirty: [],
  saving: false,
  onChange: noop,
  onSave: noop,
  onKeep: noop,
  onLoad: noop,
  onLeave: noop,
  onStay: noop,
  ...extra,
})

describe('ComponentTypePanel tab Code with an editor', () => {
  const view = useRender()
  const draw = (codeEdit: CodeEditProps | undefined, props: Partial<ComponentTypePanelProps> = {}) => {
    view.draw(<ComponentTypePanel {...base} {...(codeEdit && { codeEdit })} {...props} />)
  }
  const button = (name: string) =>
    Array.from(view.container.querySelectorAll('button')).find((entry) => entry.textContent === name)
  const trigger = () => view.container.querySelector('[role="combobox"]') as HTMLElement
  const keydown = (target: Element, init: KeyboardEventInit = { key: 's', ctrlKey: true }) => {
    const event = new KeyboardEvent('keydown', { bubbles: true, cancelable: true, ...init })
    act(() => {
      target.dispatchEvent(event)
    })
    return event
  }

  it('fills the free height with the Tabs, the panel, and the code section', () => {
    draw(editOf())
    const tabs = view.container.querySelector('[role="tablist"]')?.parentElement as HTMLElement
    expect(tabs.className).toContain('flex h-full min-h-0 flex-col')
    const panel = view.container.querySelector('[role="tabpanel"]:not([hidden])') as HTMLElement
    expect(panel.className).toContain('min-h-0 flex-1')
    expect(panel.firstElementChild?.className).toContain('flex min-h-0 flex-1 flex-col')
    expect(view.container.querySelector('section')?.className).toContain('min-h-0 flex-1')
  })

  it('shows the file with a draft in the editor, and no read-only region', () => {
    draw(editOf())
    expect(view.container.querySelector('.cm-content')?.getAttribute('aria-label')).toBe('Code of scripts/Count.ts')
    expect(view.container.querySelector('pre')).toBeNull()
    expect(button('Save')).toBeDefined()
    expect(view.container.textContent).toContain('Ctrl+S saves. Esc, then Tab, leaves the editor.')
  })

  it('shows a file with no draft read-only, with no Save', () => {
    draw(editOf({ draft: undefined }), { file: 'scripts/Count.script.json' })
    expect(view.container.querySelector('pre')?.getAttribute('aria-label')).toBe('Code of scripts/Count.script.json')
    expect(view.container.querySelector('.cm-editor')).toBeNull()
    expect(button('Save')).toBeUndefined()
  })

  it('shows each file read-only with no edit props', () => {
    draw(undefined)
    expect(view.container.querySelector('pre')).not.toBeNull()
    expect(button('Save')).toBeUndefined()
  })

  it('shows Not saved beside the path, and (not saved) in the select, for a dirty path', () => {
    draw(editOf({ dirty: ['scripts/Count.ts'] }))
    expect(view.container.textContent).toContain('Not saved')
    pressElement(trigger())
    const options = Array.from(document.querySelectorAll('[role="option"]')).map((entry) => entry.textContent)
    expect(options).toEqual(['scripts/Count.ts (not saved)', 'scripts/Count.script.json'])
  })

  it('shows no Not saved when the path is clean', () => {
    draw(editOf())
    expect(view.container.textContent).not.toContain('Not saved')
    expect(view.container.textContent).not.toContain('(not saved)')
  })

  it('calls onSave one time for a press of Save', () => {
    const onSave = vi.fn()
    draw(editOf({ onSave }))
    act(() => {
      button('Save')?.click()
    })
    expect(onSave).toHaveBeenCalledTimes(1)
  })

  it('disables Save while a save runs', () => {
    draw(editOf({ saving: true }))
    expect((button('Save') as HTMLButtonElement).disabled).toBe(true)
  })

  it('handles Ctrl+S with the focus on File: no dialog, one save', () => {
    const onSave = vi.fn()
    draw(editOf({ onSave }))
    const event = keydown(trigger())
    expect(event.defaultPrevented).toBe(true)
    expect(onSave).toHaveBeenCalledTimes(1)
  })

  it('handles Cmd+S with the focus on Save: no dialog, one save', () => {
    const onSave = vi.fn()
    draw(editOf({ onSave }))
    const event = keydown(button('Save') as HTMLButtonElement, { key: 's', metaKey: true })
    expect(event.defaultPrevented).toBe(true)
    expect(onSave).toHaveBeenCalledTimes(1)
  })

  it('prevents the dialog but saves nothing while a save runs', () => {
    const onSave = vi.fn()
    draw(editOf({ onSave, saving: true }))
    const event = keydown(trigger())
    expect(event.defaultPrevented).toBe(true)
    expect(onSave).not.toHaveBeenCalled()
  })

  it('prevents the dialog but saves nothing for a read-only file', () => {
    const onSave = vi.fn()
    draw(editOf({ onSave, draft: undefined }), { file: 'scripts/Count.script.json' })
    const event = keydown(view.container.querySelector('pre') as HTMLElement)
    expect(event.defaultPrevented).toBe(true)
    expect(onSave).not.toHaveBeenCalled()
  })

  it('saves one time for Ctrl+S in the editor', () => {
    const onSave = vi.fn()
    draw(editOf({ onSave }))
    const event = keydown(view.container.querySelector('.cm-content') as HTMLElement)
    expect(event.defaultPrevented).toBe(true)
    expect(onSave).toHaveBeenCalledTimes(1)
  })

  it('passes the text of each key to onChange', () => {
    const onChange = vi.fn()
    draw(editOf({ onChange }))
    const editor = EditorView.findFromDOM(view.container.querySelector('.cm-editor') as HTMLElement) as EditorView
    act(() => {
      editor.dispatch({ changes: { from: 0, insert: 'x' } })
    })
    expect(onChange).toHaveBeenCalledTimes(1)
  })

  it('shows the status line as a status', () => {
    draw(editOf({ status: 'Saved. The check found 1 problem.' }))
    const status = view.container.querySelector('[data-code-status]')
    expect(status?.textContent).toBe('Saved. The check found 1 problem.')
  })

  it('shows the problems of the last save, and the count of the rest', () => {
    const problems = [
      {
        file: 'Count.ts',
        line: 4,
        column: 7,
        code: 'TS2322',
        message: "Type 'string' is not assignable to type 'number'.",
      },
      { file: 'Count.ts', line: 9, message: 'No column here.' },
    ]
    draw(editOf({ draft: draftOf(SCRIPT, { problems, more: 3 }) }))
    expect(view.container.textContent).toContain('Problems of the last save')
    const items = Array.from(view.container.querySelectorAll('[data-code-problems] li')).map(
      (entry) => entry.textContent,
    )
    expect(items).toEqual([
      "Line 4, column 7: TS2322 Type 'string' is not assignable to type 'number'.",
      'Line 9: No column here.',
      '3 more problems',
    ])
  })

  it('shows no list when the last save had no problems', () => {
    draw(editOf({ draft: draftOf(SCRIPT, { problems: [] }) }))
    expect(view.container.textContent).not.toContain('Problems of the last save')
  })

  it('shows the message of a change outside the editor, with its two buttons', () => {
    const onKeep = vi.fn()
    const onLoad = vi.fn()
    draw(editOf({ outside: 'scripts/Count.ts', onKeep, onLoad }))
    expect(view.container.textContent).toContain('scripts/Count.ts changed outside the editor.')
    act(() => {
      button('Keep my text')?.click()
    })
    act(() => {
      button('Load the file')?.click()
    })
    expect(onKeep).toHaveBeenCalledTimes(1)
    expect(onLoad).toHaveBeenCalledTimes(1)
  })

  it('shows no message with no outside path', () => {
    draw(editOf())
    expect(view.container.textContent).not.toContain('changed outside the editor')
  })

  it('marks the line of a go-to in the editor', () => {
    draw(editOf(), { markedLine: { line: 2, severity: 'error', message: 'Bad.', scroll: false } })
    const marked = view.container.querySelector('.cm-marked-line')
    expect(marked?.textContent).toContain('tick()')
  })

  describe('the leave check', () => {
    const check = () => view.container.querySelector('[data-leave-check]')
    const backButton = () => view.container.querySelector('[data-back]')

    it('shows no check with no leaveCheck', () => {
      draw(editOf())
      expect(check()).toBeNull()
    })

    it('shows the check below Back with each path, and the focus on Cancel', () => {
      draw(editOf())
      draw(editOf({ leaveCheck: ['scripts/Count.ts', 'scripts/Other.ts'] }))
      expect(check()?.textContent).toContain('Leave with text that is not saved?')
      expect(check()?.textContent).toContain('scripts/Count.ts')
      expect(check()?.textContent).toContain('scripts/Other.ts')
      expect(
        backButton()
          ?.closest('div')
          ?.compareDocumentPosition(check() as Node),
      ).toBe(Node.DOCUMENT_POSITION_FOLLOWING)
      expect(document.activeElement).toBe(button('Cancel'))
    })

    it('shows the check in the tab Wish too', () => {
      draw(editOf({ leaveCheck: ['scripts/Count.ts'] }), { tab: 'wish' })
      expect(check()).not.toBeNull()
    })

    it('calls onLeave and onStay', () => {
      const onLeave = vi.fn()
      const onStay = vi.fn()
      draw(editOf({ leaveCheck: ['scripts/Count.ts'], onLeave, onStay }))
      act(() => {
        button('Cancel')?.click()
      })
      expect(onStay).toHaveBeenCalledTimes(1)
      act(() => {
        button('Leave')?.click()
      })
      expect(onLeave).toHaveBeenCalledTimes(1)
    })

    it('moves the focus to Back when the check ends', () => {
      draw(editOf({ leaveCheck: ['scripts/Count.ts'] }))
      draw(editOf())
      expect(check()).toBeNull()
      expect(document.activeElement).toBe(backButton())
    })
  })
})
