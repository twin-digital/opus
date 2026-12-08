import { useState, type ReactNode } from 'react'
import { RemoveSecretCheck, type RemoveSecretCheckProps } from '../../../components/RemoveSecretCheck.js'
import { SecretKeyForm, type SecretKeyFormProps } from '../../../components/SecretKeyForm.js'
import { SettingsPanel, type SettingsPanelProps } from '../../../components/SettingsPanel.js'
import { Specimen } from '../../Specimen.js'
import { color, Panel as TypePanel } from './ComponentTypePanelSpecimens.js'

const noop = () => undefined

const FILE = '/home/designer/.config/wishem/secrets.json'
const NAMES = ['fake-image', 'retro-diffusion']
const SHORT_VALUE = 'A secret value has 8 to 4096 characters and no line break or control character.'
const FAKE_VALUE = 'fake-key-5f2c'

const Box = ({ children }: { children: ReactNode }) => <div className='bg-surface p-3'>{children}</div>

/**
 * The form with its own text, so that the field works in the specimen.
 */
const Form = (props: Partial<SecretKeyFormProps>) => {
  const [value, setValue] = useState(props.value ?? '')
  return (
    <Box>
      <SecretKeyForm
        name='fake-image'
        label='Key of fake-image'
        {...props}
        value={value}
        onChange={setValue}
        onSubmit={noop}
      />
    </Box>
  )
}

const Check = (props: Partial<RemoveSecretCheckProps>) => (
  <Box>
    <RemoveSecretCheck name='fake-image' onCancel={noop} onRemove={noop} {...props} />
  </Box>
)

const Settings = (props: Partial<SettingsPanelProps>) => (
  <Box>
    <SettingsPanel
      status='ready'
      file={FILE}
      names={NAMES}
      onReplace={noop}
      onReplaceChange={noop}
      onReplaceSave={noop}
      onReplaceCancel={noop}
      onRemove={noop}
      onCancelRemove={noop}
      onConfirmRemove={noop}
      {...props}
    />
  </Box>
)

const { stored: _stored, ...withoutWish } = color
const generator = { ...withoutWish, secrets: ['fake-image'] }
const needsKey = { secrets: ['fake-image'], info: generator }

/**
 * The secret key form, the remove check, the panel Settings, and the row `Secrets` of the component type panel.
 */
export const SecretsSpecimens = () => (
  <div className='grid gap-4'>
    <Specimen label='Secret key form'>
      <Form />
    </Specimen>
    <Specimen label='Secret key form, refused'>
      <Form value='abc' error={SHORT_VALUE} />
    </Specimen>
    <Specimen label='Secret key form, saving'>
      <Form value={FAKE_VALUE} saving />
    </Specimen>
    <Specimen label='Remove check of a secret'>
      <Check />
    </Specimen>
    <Specimen label='Remove check of a secret, removing'>
      <Check removing />
    </Specimen>
    <Specimen label='Settings panel'>
      <Settings notice='The key of fake-image is saved.' />
    </Specimen>
    <Specimen label='Settings panel, empty'>
      <Settings names={[]} />
    </Specimen>
    <Specimen label='Settings panel, loading'>
      <Settings status='loading' names={[]} />
    </Specimen>
    <Specimen label='Settings panel, error'>
      <Settings
        status='error'
        names={[]}
        error='The secret store /home/designer/.config/wishem/secrets.json is not correct: the text is not valid JSON.'
      />
    </Specimen>
    <Specimen label='Settings panel, narrow'>
      <div className='w-[320px]' data-testid='settings-narrow'>
        <Settings replacing={{ name: 'fake-image', value: FAKE_VALUE }} checking={{ name: 'retro-diffusion' }} />
      </div>
    </Specimen>
    <Specimen label='Component type panel, needs a key'>
      <TypePanel {...needsKey} storedSecrets={{ status: 'ready', names: [] }} />
    </Specimen>
    <Specimen label='Component type panel, key stored'>
      <TypePanel {...needsKey} storedSecrets={{ status: 'ready', names: ['fake-image'] }} />
    </Specimen>
    <Specimen label='Component type panel, reading the store'>
      <TypePanel {...needsKey} storedSecrets={{ status: 'loading', names: [] }} />
    </Specimen>
    <Specimen label='Component type panel, store error'>
      <TypePanel
        {...needsKey}
        storedSecrets={{
          status: 'error',
          names: [],
          error:
            'The secret store /home/designer/.config/wishem/secrets.json is not correct: the text is not valid JSON.',
        }}
      />
    </Specimen>
  </div>
)
