import type { ReactNode } from 'react'
import { NewComponentTypeForm, type NewComponentTypeFormProps } from '../../../components/NewComponentTypeForm.js'
import { Specimen } from '../../Specimen.js'

const TAKEN = ['Player', 'Door']

const Block = ({ children }: { children: ReactNode }) => (
  <div className='w-[288px] max-w-full bg-surface px-4 py-3'>{children}</div>
)

const Form = (props: Partial<NewComponentTypeFormProps>) => (
  <Block>
    <NewComponentTypeForm
      takenLabels={TAKEN}
      disabled={false}
      onMake={() => Promise.resolve({ saved: true })}
      {...props}
    />
  </Block>
)

/**
 * The control `New component type` of the product panel in each state.
 */
export const NewComponentTypeSpecimens = () => (
  <>
    <Specimen label='New component type'>
      <Form />
    </Specimen>
    <Specimen label='New component type, form'>
      <Form initial={{ text: 'Chest', state: 'open' }} />
    </Specimen>
    <Specimen label='New component type, label exists'>
      <Form initial={{ text: 'Player', state: 'exists' }} />
    </Specimen>
    <Specimen label='New component type, refused'>
      <Form initial={{ text: 'Chest', state: 'refused', reason: 'The workbench failed to apply the change.' }} />
    </Specimen>
    <Specimen label='New component type, saving'>
      <Form initial={{ text: 'Chest', state: 'saving' }} />
    </Specimen>
    <Specimen label='New component type, disabled'>
      <Form disabled />
    </Specimen>
  </>
)
