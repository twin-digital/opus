import { EditorView } from '@codemirror/view'
import { describe, expect, it } from 'vitest'
import { useRender } from '../../../test/render.js'
import { CodeEditorSpecimens } from './CodeEditorSpecimens.js'

describe('the specimens of the code editor', () => {
  const view = useRender()
  const specimen = (name: string) =>
    Array.from(view.container.querySelectorAll<HTMLElement>('section[aria-label]')).find(
      (section) => section.getAttribute('aria-label') === name,
    ) as HTMLElement

  it('shows a file with at least 8 lines', () => {
    view.draw(<CodeEditorSpecimens />)
    const editor = EditorView.findFromDOM(specimen('Code editor, a file').querySelector('.cm-editor') as HTMLElement)
    expect(editor?.state.doc.lines).toBeGreaterThanOrEqual(8)
    expect(specimen('Code editor, a file').querySelector('[aria-label="Code of scripts/Count.ts"]')).not.toBeNull()
  })

  it('shows a problem line with its mark', () => {
    view.draw(<CodeEditorSpecimens />)
    const lines = specimen('Code editor, problem line').querySelectorAll('.cm-line.cm-problem-line')
    expect(lines).toHaveLength(1)
  })

  it.each(['Code editor, a file', 'Code editor, problem line'])('gives %s no fixed height above the editor', (name) => {
    view.draw(<CodeEditorSpecimens />)
    const section = specimen(name)
    const fixed: string[] = []
    for (
      let node = section.querySelector('[data-path]')?.parentElement;
      node && node !== section;
      node = node.parentElement
    ) {
      fixed.push(...Array.from(node.classList).filter((name) => /^(h|max-h)-/.test(name)))
    }
    expect(section.querySelector('.cm-editor')).not.toBeNull()
    expect(fixed).toEqual([])
  })

  it('shows the panel states of the editor', () => {
    view.draw(<CodeEditorSpecimens />)
    expect(specimen('Code editor, no file').textContent).toContain('This type has no script and no view.')
    expect(specimen('Code editor, no file').textContent).toContain(
      'Select New script or New view to make one, or make a wish in the tab Wish.',
    )
    const notSaved = specimen('Code editor, not saved')
    expect(notSaved.textContent).toContain('Not saved')
    expect(notSaved.textContent).toContain('Ctrl+S saves. Esc, then Tab, leaves the editor.')
    const problems = specimen('Code editor, saved with problems')
    expect(problems.querySelector('[data-code-status]')?.textContent).toBe('Saved. The check found 3 problems.')
    expect(Array.from(problems.querySelectorAll('[data-code-problems] li')).map((item) => item.textContent)).toEqual([
      "Line 4, column 11: TS2322 Type 'string' is not assignable to type 'number'.",
      '2 more problems',
    ])
    const outside = specimen('Code editor, changed outside')
    expect(outside.textContent).toContain('scripts/Count.ts changed outside the editor.')
    expect(Array.from(outside.querySelectorAll('button')).map((button) => button.textContent)).toEqual(
      expect.arrayContaining(['Keep my text', 'Load the file', 'Save']),
    )
    const leave = specimen('Code editor, leave check')
    expect(leave.textContent).toContain('Leave with text that is not saved?')
    expect(leave.textContent).toContain('scripts/Count.ts')
    expect(Array.from(leave.querySelectorAll('button')).map((button) => button.textContent)).toEqual(
      expect.arrayContaining(['Leave', 'Cancel']),
    )
  })
})
