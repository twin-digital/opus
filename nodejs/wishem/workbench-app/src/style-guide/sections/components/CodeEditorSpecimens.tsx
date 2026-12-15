import { CodeEditor, createEditorState } from '../../../components/CodeEditor.js'
import type { CodeEditProps } from '../../../components/ComponentTypePanel.js'
import type { CodeDraft } from '../../../tools/code-drafts.js'
import { Specimen } from '../../Specimen.js'
import { Panel } from './ComponentTypePanelSpecimens.js'

const PATH = 'scripts/Count.ts'

const TEXT = `export default {
  tick(ctx) {
    // Add 1 at each tick.
    const step: number = 'a'
    const label = "count"
    return { label, step, done: true, limit: 10 }
  },
}
`

const noop = () => undefined

const FILES = [
  { path: PATH, text: TEXT },
  { path: 'scripts/Count.script.json', text: '{\n  "componentType": "ct_specimen"\n}\n' },
]

const draftOf = (extra: Partial<CodeDraft> = {}): CodeDraft => ({
  base: TEXT,
  state: createEditorState(PATH, TEXT),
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

const CODE_PROBLEM = {
  file: 'Count.ts',
  line: 4,
  column: 11,
  code: 'TS2322',
  message: "Type 'string' is not assignable to type 'number'.",
}

const EDITED = TEXT.replace('limit: 10', 'limit: 12')

/**
 * The code editor in each state: a file, and a file with a problem line. The specimens have no focus and no cursor blink.
 */
export const CodeEditorSpecimens = () => (
  <div className='grid gap-4'>
    <Specimen label='Code editor, no file'>
      <Panel tab='code' files={[]} info={{ status: 'none', views: [], secrets: [] }} />
    </Specimen>
    <Specimen label='Code editor, a file'>
      <div className='h-56'>
        <CodeEditor path={PATH} state={createEditorState(PATH, TEXT)} onChange={noop} onSave={noop} />
      </div>
    </Specimen>
    <Specimen label='Code editor, problem line'>
      <div className='h-56'>
        <CodeEditor
          path={PATH}
          state={createEditorState(PATH, TEXT)}
          onChange={noop}
          onSave={noop}
          problems={[
            {
              file: 'Count.ts',
              line: 4,
              column: 11,
              code: 'TS2322',
              message: "Type 'string' is not assignable to type 'number'.",
            },
          ]}
        />
      </div>
    </Specimen>
    <Specimen label='Code editor, not saved'>
      <Panel
        tab='code'
        files={FILES}
        file={PATH}
        codeEdit={editOf({ draft: draftOf({ state: createEditorState(PATH, EDITED) }), dirty: [PATH] })}
      />
    </Specimen>
    <Specimen label='Code editor, saved with problems'>
      <Panel
        tab='code'
        files={FILES}
        file={PATH}
        codeEdit={editOf({
          draft: draftOf({
            base: EDITED,
            state: createEditorState(PATH, EDITED),
            problems: [CODE_PROBLEM],
            more: 2,
          }),
          status: 'Saved. The check found 3 problems.',
        })}
      />
    </Specimen>
    <Specimen label='Code editor, changed outside'>
      <Panel
        tab='code'
        files={FILES}
        file={PATH}
        codeEdit={editOf({
          draft: draftOf({ state: createEditorState(PATH, EDITED) }),
          dirty: [PATH],
          outside: PATH,
        })}
      />
    </Specimen>
    <Specimen label='Code editor, leave check'>
      <Panel
        tab='code'
        files={FILES}
        file={PATH}
        codeEdit={editOf({
          draft: draftOf({ state: createEditorState(PATH, EDITED) }),
          dirty: [PATH],
          leaveCheck: [PATH],
        })}
      />
    </Specimen>
  </div>
)
