import { useId, type KeyboardEvent } from 'react'
import { Button } from './Button.js'
import { Field } from './Field.js'
import { TextInput } from './TextInput.js'

export interface SecretKeyFormProps {
  /**
   * The name of the secret. It names the save button: `Save key of <name>`.
   */
  name: string
  /**
   * The label of the password field, for example `Key of <name>` or `New value of <name>`.
   */
  label: string
  /**
   * The text of the field, as typed.
   */
  value: string
  onChange: (value: string) => void
  onSubmit: () => void
  /**
   * With a handler, the form shows `Cancel`, and Escape in any control of the form calls it.
   */
  onCancel?: () => void
  /**
   * Shows the loading state of `Save key` and disables the field. Enter sends nothing.
   */
  saving?: boolean
  /**
   * The refusal. It shows under the field as an alert, and the field takes the error state.
   */
  error?: string
}

/**
 * A password field and the button `Save key`. The text goes to the handler as typed, with no trim. Enter in the field
 * sends the form.
 */
export const SecretKeyForm = ({
  name,
  label,
  value,
  onChange,
  onSubmit,
  onCancel,
  saving = false,
  error,
}: SecretKeyFormProps) => {
  const errorId = useId()
  const hasError = error !== undefined && error !== ''
  const send = () => {
    if (!saving) {
      onSubmit()
    }
  }
  const onEnter = (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.key === 'Enter' && !event.nativeEvent.isComposing) {
      event.preventDefault()
      send()
    }
  }
  const onEscape = (event: KeyboardEvent<HTMLFormElement>) => {
    if (event.key === 'Escape' && onCancel !== undefined) {
      event.preventDefault()
      onCancel()
    }
  }
  return (
    <form
      noValidate
      className='grid gap-2'
      onKeyDown={onEscape}
      onSubmit={(event) => {
        event.preventDefault()
        send()
      }}
    >
      <Field label={label}>
        <TextInput
          type='password'
          autoComplete='new-password'
          spellCheck={false}
          autoCapitalize='off'
          value={value}
          disabled={saving}
          invalid={hasError}
          aria-describedby={hasError ? errorId : undefined}
          onKeyDown={onEnter}
          onChange={(event) => {
            onChange(event.target.value)
          }}
        />
      </Field>
      {hasError && (
        <p id={errorId} role='alert' className='text-small break-words text-danger-text'>
          {error}
        </p>
      )}
      <div className='flex flex-wrap items-center gap-2'>
        <Button type='submit' variant='maker' loading={saving} accessibleName={`Save key of ${name}`}>
          Save key
        </Button>
        {onCancel && <Button onClick={onCancel}>Cancel</Button>}
      </div>
    </form>
  )
}
