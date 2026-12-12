import { CodeEditor, createEditorState } from '../../../components/CodeEditor.js'
import { Specimen } from '../../Specimen.js'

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

/**
 * The code editor in each state: a file, and a file with a problem line. The specimens have no focus and no cursor blink.
 */
export const CodeEditorSpecimens = () => (
  <div className='grid gap-4'>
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
  </div>
)
