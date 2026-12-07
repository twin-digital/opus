import { ViewError } from '../../../components/ViewError.js'
import { Specimen } from '../../Specimen.js'

const LONG_LINE = 'The note view reads a field that the component does not have. '.repeat(7)
const LONG_WORD = 'a'.repeat(60)

/**
 * The error state of a view that cannot be drawn: a short message, a message that the first line cuts, and a narrow column.
 */
export const ViewSpecimens = () => (
  <div className='grid gap-4'>
    <Specimen label='View error'>
      <div data-testid='view-error'>
        <ViewError file='Note.tsx' message='The note is broken.' />
      </div>
    </Specimen>
    <Specimen label='View error, long message'>
      <div data-testid='view-error-long'>
        <ViewError file='Note.tsx' message={`${LONG_LINE}\nat NoteView (Note.tsx:12:5)`} />
      </div>
    </Specimen>
    <Specimen label='View error, narrow'>
      <div className='w-80 max-w-full' data-testid='view-error-narrow'>
        <ViewError
          file={`TheProjectViewOfTheLongNamedComponent${LONG_WORD}.tsx`}
          message={`Failed to resolve the import ${LONG_WORD}`}
        />
      </div>
    </Specimen>
  </div>
)
