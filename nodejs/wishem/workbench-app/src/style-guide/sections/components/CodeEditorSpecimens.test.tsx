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
})
