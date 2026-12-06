import { Button } from './Button.js'
import { Callout } from './Callout.js'

export interface RemoveSecretCheckProps {
  name: string
  /**
   * Shows the loading state of `Remove`.
   */
  removing?: boolean
  /**
   * The refusal of the remove. It shows as an alert.
   */
  error?: string
  onCancel: () => void
  onRemove: () => void
}

/**
 * The question before the remove of a secret: `Cancel` and the danger button `Remove`. Escape calls `onCancel`. It
 * moves no focus.
 */
export const RemoveSecretCheck = ({ name, removing = false, error, onCancel, onRemove }: RemoveSecretCheckProps) => (
  <Callout variant='warning'>
    <div
      className='grid gap-2'
      onKeyDown={(event) => {
        if (event.key === 'Escape') {
          event.preventDefault()
          onCancel()
        }
      }}
    >
      <p className='text-small break-words'>
        {`Remove the secret ${name}? A script that declares it shows Needs a key until you add it again.`}
      </p>
      {error !== undefined && error !== '' && (
        <p role='alert' className='text-small break-words text-danger-text'>
          {error}
        </p>
      )}
      <div className='flex flex-wrap justify-end gap-2'>
        <Button onClick={onCancel}>Cancel</Button>
        <Button variant='danger' loading={removing} accessibleName={`Remove the secret ${name}`} onClick={onRemove}>
          Remove
        </Button>
      </div>
    </div>
  </Callout>
)
