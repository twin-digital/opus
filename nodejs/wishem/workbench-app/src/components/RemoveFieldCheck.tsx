import { Button, Callout } from '@thrashplay/wishem-ui'
import { countText, type OwnerCount } from './remove-count.js'

export interface RemoveFieldCheckProps {
  label: string
  /**
   * The owners with a value for the field.
   */
  count: OwnerCount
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
 * The question before the remove of a field that has values: `Cancel` and the danger button `Remove`. Escape calls
 * `onCancel`. It moves no focus.
 */
export const RemoveFieldCheck = ({
  label,
  count,
  removing = false,
  error,
  onCancel,
  onRemove,
}: RemoveFieldCheckProps) => (
  <div className='grid gap-2'>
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
          {`Remove the field ${label}? ${countText(count)} a value. The values are lost.`}
        </p>
        <div className='flex flex-wrap justify-end gap-2'>
          <Button onClick={onCancel}>Cancel</Button>
          <Button variant='danger' loading={removing} accessibleName={`Remove the field ${label}`} onClick={onRemove}>
            Remove
          </Button>
        </div>
      </div>
    </Callout>
    {error !== undefined && error !== '' && (
      <p role='alert' className='text-small break-words text-danger-text'>
        {error}
      </p>
    )}
  </div>
)
