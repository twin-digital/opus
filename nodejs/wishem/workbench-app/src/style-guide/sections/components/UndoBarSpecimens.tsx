import { UndoBar } from '../../../components/UndoBar.js'
import { Specimen } from '../../Specimen.js'

const noop = () => undefined
const actions = { onUndo: noop, onRedo: noop }

/**
 * The undo bar in each state: both steps, one step, no step, a limit, a reason, busy, a done line, a refusal line, and
 * two long labels in a narrow column.
 */
export const UndoBarSpecimens = () => (
  <div className='grid gap-4'>
    <Specimen label='Undo bar'>
      <UndoBar undo='set x' redo='add Hero' {...actions} />
    </Specimen>
    <Specimen label='Undo bar, undo only'>
      <UndoBar undo='set x' {...actions} />
    </Specimen>
    <Specimen label='Undo bar, redo only'>
      <UndoBar redo='add Hero' line={{ text: 'Undone: set x.', tone: 'done' }} {...actions} />
    </Specimen>
    <Specimen label='Undo bar, no step'>
      <UndoBar {...actions} />
    </Specimen>
    <Specimen label='Undo bar, a limit'>
      <UndoBar note='Undo stops at the start of the run.' {...actions} />
    </Specimen>
    <Specimen label='Undo bar, a wish runs'>
      <UndoBar undo='set x' redo='add Hero' disabledReason='A wish runs.' {...actions} />
    </Specimen>
    <Specimen label='Undo bar, not connected'>
      <UndoBar undo='set x' redo='add Hero' disabledReason='Not connected.' {...actions} />
    </Specimen>
    <Specimen label='Undo bar, busy'>
      <UndoBar undo='set x' redo='add Hero' busy='undo' {...actions} />
    </Specimen>
    <Specimen label='Undo bar, refused'>
      <UndoBar
        undo='set x'
        line={{ text: 'Not undone. The last change is not the same now.', tone: 'refused' }}
        {...actions}
      />
    </Specimen>
    <Specimen label='Undo bar, long labels, narrow'>
      <div className='w-[30rem] max-w-full' data-testid='undo-bar-narrow'>
        <UndoBar
          undo='set the name of the entity Hero to Zeds'
          redo='add the entity Hero to the scene Town123'
          line={{ text: 'Undone: set the name of the entity Hero to Zeds.', tone: 'done' }}
          {...actions}
        />
      </div>
    </Specimen>
  </div>
)
