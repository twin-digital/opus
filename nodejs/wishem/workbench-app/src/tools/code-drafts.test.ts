import { describe, expect, it } from 'vitest'
import { createEditorState } from '../components/CodeEditor.js'
import { isDirty, isEditable, type CodeDraft } from './code-drafts.js'

const CODE = {
  'scripts/Count.ts': 'export default {}\n',
  'scripts/Count.script.json': '{}',
  'views/Count.tsx': 'export const Count = () => null\n',
  'views/Count.view.json': '{}',
  'scripts/Lone.ts': 'export default {}\n',
}

describe('isEditable', () => {
  it.each([
    ['product', 'scripts/Count.ts', true],
    ['product', 'views/Count.tsx', true],
    ['product', 'scripts/Count.script.json', false],
    ['product', 'views/Count.view.json', false],
    ['product', 'scripts/Lone.ts', false],
    ['product', 'scripts/Missing.ts', false],
    ['product', 'scripts/sub/Count.ts', false],
    ['product', 'helpers/Count.ts', false],
    ['workbench', 'scripts/Count.ts', false],
    ['workbench', 'views/Count.tsx', false],
  ] as const)('%s %s is %s', (target, path, expected) => {
    expect(isEditable(target, path, CODE)).toBe(expected)
  })
})

describe('isDirty', () => {
  const draft = (base: string, text: string): CodeDraft => ({
    base,
    state: createEditorState('scripts/Count.ts', text),
  })

  it('is false while the text is the base', () => {
    expect(isDirty(draft('a', 'a'))).toBe(false)
  })

  it('is true when the text differs from the base', () => {
    expect(isDirty(draft('a', 'ab'))).toBe(true)
  })
})
