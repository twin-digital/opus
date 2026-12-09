import type { ReactNode } from 'react'
import { FieldForm, type FieldFormProps } from '../../../components/FieldForm.js'
import { LabelForm, type LabelFormProps } from '../../../components/LabelForm.js'
import { RemoveFieldCheck, type RemoveFieldCheckProps } from '../../../components/RemoveFieldCheck.js'
import { Specimen } from '../../Specimen.js'

const noop = () => undefined
const saved = () => Promise.resolve({ saved: true as const })

const TYPES = [
  { id: 'ct_image', label: 'Image' },
  { id: 'ct_player', label: 'Player' },
]
const REFUSAL = 'The workbench failed to apply the change.'

const Block = ({ children }: { children: ReactNode }) => (
  <div className='w-[288px] max-w-full bg-surface px-4 py-3'>{children}</div>
)

const Add = (props: Partial<FieldFormProps>) => (
  <Block>
    <FieldForm takenLabels={['x']} types={TYPES} onAdd={saved} onCancel={noop} {...props} />
  </Block>
)

const Rename = (props: Partial<LabelFormProps>) => (
  <Block>
    <LabelForm
      label='Enemy'
      takenLabels={['Player']}
      takenText={(label) => `A component type has the label "${label}".`}
      onSave={saved}
      onCancel={noop}
      {...props}
    />
  </Block>
)

const Check = (props: Partial<RemoveFieldCheckProps>) => (
  <Block>
    <RemoveFieldCheck label='x' count={{ entities: 2, assets: 0 }} onCancel={noop} onRemove={noop} {...props} />
  </Block>
)

/**
 * The form of a field, the label form, and the remove check of a field in each state.
 */
export const FieldEditSpecimens = () => (
  <>
    <Specimen label='Field form'>
      <Add initial={{ label: 'score', type: 'number', state: 'open' }} />
    </Specimen>
    <Specimen label='Field form, bytes'>
      <Add initial={{ label: 'sound', type: 'bytes', media: 'audio/wav, audio/ogg', state: 'open' }} />
    </Specimen>
    <Specimen label='Field form, asset'>
      <Add initial={{ label: 'sprite', type: 'asset', requires: 'ct_image', state: 'open' }} />
    </Specimen>
    <Specimen label='Field form, label exists'>
      <Add initial={{ label: 'x', type: 'number', state: 'exists' }} />
    </Specimen>
    <Specimen label='Field form, refused'>
      <Add initial={{ label: 'pic', type: 'bytes', media: 'pictures', state: 'refused', reason: REFUSAL }} />
    </Specimen>
    <Specimen label='Field form, saving'>
      <Add initial={{ label: 'score', type: 'number', state: 'saving' }} />
    </Specimen>
    <Specimen label='Label form'>
      <Rename initial={{ text: 'Enemy', state: 'open' }} />
    </Specimen>
    <Specimen label='Label form, label exists'>
      <Rename initial={{ text: 'Player', state: 'exists' }} />
    </Specimen>
    <Specimen label='Label form, refused'>
      <Rename initial={{ text: 'Hero', state: 'refused', reason: REFUSAL }} />
    </Specimen>
    <Specimen label='Label form, saving'>
      <Rename initial={{ text: 'Hero', state: 'saving' }} />
    </Specimen>
    <Specimen label='Remove check of a field'>
      <Check />
    </Specimen>
    <Specimen label='Remove check of a field, removing'>
      <Check removing />
    </Specimen>
    <Specimen label='Remove check of a field, refused'>
      <Check error={REFUSAL} />
    </Specimen>
  </>
)
