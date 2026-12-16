import { UndoBar } from '../../../components/UndoBar.js'
import { Specimen } from '../../Specimen.js'

const noop = () => undefined

/**
 * The undo bar in each state: a step, no step, a wish that runs, busy, a refusal line, and five items in a narrow column.
 */
export const UndoBarSpecimens = () => (
  <div className='grid gap-4'>
    <Specimen label='Undo bar'>
      <UndoBar items={['the model of the product']} busy={false} onUndo={noop} />
    </Specimen>
    <Specimen label='Undo bar, no step'>
      <UndoBar busy={false} onUndo={noop} />
    </Specimen>
    <Specimen label='Undo bar, a wish runs'>
      <UndoBar items={['the model of the product']} disabledReason='A wish runs.' busy={false} onUndo={noop} />
    </Specimen>
    <Specimen label='Undo bar, busy'>
      <UndoBar items={['the model of the product']} busy onUndo={noop} />
    </Specimen>
    <Specimen label='Undo bar, refused'>
      <UndoBar
        items={['the model of the product']}
        busy={false}
        line='Not undone. The last change is not the same now.'
        onUndo={noop}
      />
    </Specimen>
    <Specimen label='Undo bar, five items, narrow'>
      <div className='w-80 max-w-full' data-testid='undo-bar-narrow'>
        <UndoBar
          items={[
            'the model of the product',
            'the script Counter',
            'the view Note',
            'the asset Ring',
            'the entity Hero',
          ]}
          busy={false}
          onUndo={noop}
        />
      </div>
    </Specimen>
  </div>
)
