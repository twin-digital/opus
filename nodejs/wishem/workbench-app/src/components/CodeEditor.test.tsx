import type { EditorState } from '@codemirror/state'
import { EditorView } from '@codemirror/view'
import { forEachDiagnostic } from '@codemirror/lint'
import { act, useState } from 'react'
import { describe, expect, it, vi } from 'vitest'
import { useRender } from '../test/render.js'
import { CodeEditor, createEditorState, type CodeEditorProps } from './CodeEditor.js'

const SOURCE = 'export default {\n  tick() {},\n}\n'

describe('CodeEditor', () => {
  const view = useRender()

  const draw = (props: Partial<CodeEditorProps> = {}) => {
    const full: CodeEditorProps = {
      path: 'scripts/Count.ts',
      state: createEditorState('scripts/Count.ts', SOURCE),
      onChange: () => undefined,
      onSave: () => undefined,
      ...props,
    }
    view.draw(<CodeEditor {...full} />)
    return full
  }
  const editor = () => EditorView.findFromDOM(view.container.querySelector('.cm-editor') as HTMLElement) as EditorView
  const content = () => view.container.querySelector('.cm-content') as HTMLElement
  const press = (init: KeyboardEventInit) => {
    const event = new KeyboardEvent('keydown', { bubbles: true, cancelable: true, ...init })
    act(() => {
      content().dispatchEvent(event)
    })
    return event
  }
  const diagnostics = (state: EditorState) => {
    const found: { from: number; to: number; severity: string; message: string }[] = []
    forEachDiagnostic(state, (d, from, to) => found.push({ from, to, severity: d.severity, message: d.message }))
    return found
  }

  it('shows the text and the line numbers', () => {
    draw()
    expect(editor().state.doc.toString()).toBe(SOURCE)
    const numbers = Array.from(view.container.querySelectorAll('.cm-lineNumbers .cm-gutterElement')).map(
      (element) => element.textContent,
    )
    expect(numbers).toEqual(expect.arrayContaining(['1', '2', '3', '4']))
  })

  it('labels the textbox with the path', () => {
    draw()
    expect(content().getAttribute('aria-label')).toBe('Code of scripts/Count.ts')
    expect(content().getAttribute('role')).toBe('textbox')
  })

  it('calls onChange with a new state when a key changes the text', () => {
    const onChange = vi.fn()
    const props = draw({ onChange })
    act(() => {
      editor().dispatch({ selection: { anchor: 0 } })
    })
    onChange.mockClear()
    press({ key: 'Enter', keyCode: 13 })
    expect(onChange).toHaveBeenCalled()
    const next = onChange.mock.calls.at(-1)?.[0] as EditorState
    expect(next).not.toBe(props.state)
    expect(next.doc.toString()).toBe('\n' + SOURCE)
  })

  it('saves on Mod-s and prevents the default of the event', () => {
    const onSave = vi.fn()
    draw({ onSave })
    const event = press({ key: 's', keyCode: 83, ctrlKey: true })
    expect(onSave).toHaveBeenCalledTimes(1)
    expect(event.defaultPrevented).toBe(true)
  })

  it('inserts an indent on Tab', () => {
    draw({ state: createEditorState('scripts/Count.ts', '') })
    press({ key: 'Tab', keyCode: 9 })
    expect(editor().state.doc.toString()).toBe('  ')
  })

  it('inserts no indent on Tab after Esc', () => {
    draw({ state: createEditorState('scripts/Count.ts', '') })
    press({ key: 'Escape', keyCode: 27 })
    const event = press({ key: 'Tab', keyCode: 9 })
    expect(editor().state.doc.toString()).toBe('')
    expect(event.defaultPrevented).toBe(false)
  })

  it('gives one diagnostic for each problem at its line and column', () => {
    draw({
      problems: [
        { file: 'Count.ts', message: 'First.', line: 2, column: 3, code: 'TS1' },
        { file: 'Count.ts', message: 'Second.', line: 1, column: 1 },
      ],
    })
    const found = diagnostics(editor().state)
    expect(found).toHaveLength(2)
    const doc = editor().state.doc
    const first = found.find((d) => d.message.includes('First.')) as (typeof found)[number]
    expect(first.from).toBe(doc.line(2).from + 2)
    expect(first.message).toContain('TS1')
    expect(first.severity).toBe('error')
    expect(found.find((d) => d.message.includes('Second.'))?.from).toBe(0)
  })

  it('puts a line past the end on the last line', () => {
    draw({ problems: [{ file: 'Count.ts', message: 'Late.', line: 99, column: 1 }] })
    const doc = editor().state.doc
    expect(diagnostics(editor().state).map((d) => d.from)).toEqual([doc.line(doc.lines).from])
  })

  it('marks the line of each problem', () => {
    draw({ problems: [{ file: 'Count.ts', message: 'Bad.', line: 2, column: 1 }] })
    const lines = Array.from(view.container.querySelectorAll('.cm-line'))
    expect(lines[1]?.classList.contains('cm-problem-line')).toBe(true)
    expect(lines[0]?.classList.contains('cm-problem-line')).toBe(false)
  })

  it('gives the marked line a line decoration of its severity', () => {
    draw({ markedLine: { line: 2, severity: 'warning' } })
    const lines = Array.from(view.container.querySelectorAll('.cm-line'))
    expect(lines[1]?.classList.contains('cm-marked-line')).toBe(true)
    expect(lines[1]?.classList.contains('cm-marked-line-warning')).toBe(true)
    expect(lines[0]?.classList.contains('cm-marked-line')).toBe(false)
  })

  it('replaces the text when a new state comes in', () => {
    draw()
    draw({ state: createEditorState('scripts/Other.ts', 'const a = 1\n'), path: 'scripts/Other.ts' })
    expect(editor().state.doc.toString()).toBe('const a = 1\n')
    expect(content().getAttribute('aria-label')).toBe('Code of scripts/Other.ts')
  })

  it('does not call onChange for the problems and the marks that the owner gives', () => {
    const onChange = vi.fn()
    const Owner = () => {
      const [state, setState] = useState(() => createEditorState('scripts/Count.ts', SOURCE))
      return (
        <CodeEditor
          path='scripts/Count.ts'
          state={state}
          onChange={(next) => {
            onChange(next)
            if (onChange.mock.calls.length < 20) {
              setState(next)
            }
          }}
          onSave={() => undefined}
          problems={[{ file: 'Count.ts', message: 'Bad.', line: 2, column: 1 }]}
          markedLine={{ line: 1, severity: 'error' }}
        />
      )
    }
    view.draw(<Owner />)
    expect(onChange).not.toHaveBeenCalled()
    expect(diagnostics(editor().state)).toHaveLength(1)
    act(() => {
      editor().dispatch({ changes: { from: 0, insert: 'x' } })
    })
    expect(onChange).toHaveBeenCalledTimes(1)
  })

  it('colors the lint marker of the gutter with a token', () => {
    draw({ problems: [{ file: 'Count.ts', message: 'Bad.', line: 2, column: 1 }] })
    const marker = view.container.querySelector('.cm-lint-marker-error') as HTMLElement
    expect(marker).not.toBeNull()
    expect(getComputedStyle(marker).backgroundColor).toBe('var(--color-danger-text)')
  })

  it('has no focus with no focusKey', () => {
    draw()
    expect(document.activeElement).not.toBe(content())
  })

  it('moves the focus into the editor for a focusKey, and again for a new one', () => {
    draw({ focusKey: 1 })
    expect(document.activeElement).toBe(content())
    act(() => {
      ;(document.activeElement as HTMLElement).blur()
    })
    draw({ focusKey: 1 })
    expect(document.activeElement).not.toBe(content())
    draw({ focusKey: 2 })
    expect(document.activeElement).toBe(content())
  })

  it('calls onFocused after it takes the focus', () => {
    const onFocused = vi.fn()
    draw({ focusKey: 1, onFocused })
    expect(onFocused).toHaveBeenCalledTimes(1)
  })
})
