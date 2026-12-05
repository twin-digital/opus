import type { PackageSide } from '@thrashplay/wishem-core'
import type { KeyboardEvent } from 'react'
import { Button } from './Button.js'
import { Field } from './Field.js'
import { Select, type SelectOption } from './Select.js'
import { TextInput } from './TextInput.js'

export interface AddPackageFormValues {
  name: string
  range: string
  side: PackageSide
}

export interface AddPackageFormProps {
  values: AddPackageFormValues
  /**
   * The problem of a field. The field shows it and takes the error state.
   */
  problems?: { name?: string; range?: string }
  /**
   * Shows the loading state of `Add package`. Enter sends nothing.
   */
  sending?: boolean
  /**
   * Disables each control and shows `Not connected`.
   */
  disabled?: boolean
  /**
   * The outcome line, for example `Not added. <problem>`. It shows in the danger text.
   */
  notice?: string
  onChange: (values: AddPackageFormValues) => void
  onSubmit: () => void
}

const SIDES: readonly SelectOption[] = [
  { value: 'workbench', label: 'Workbench' },
  { value: 'product', label: 'Product' },
]

/**
 * The fields `Name`, `Range`, and `Side`, and the button `Add package`. Enter in `Name` or `Range` sends the form.
 */
export const AddPackageForm = ({
  values,
  problems,
  sending = false,
  disabled = false,
  notice,
  onChange,
  onSubmit,
}: AddPackageFormProps) => {
  const send = () => {
    if (!sending && !disabled) {
      onSubmit()
    }
  }
  const onEnter = (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.key === 'Enter' && !event.nativeEvent.isComposing) {
      event.preventDefault()
      send()
    }
  }
  return (
    <form
      noValidate
      className='grid gap-2'
      onSubmit={(event) => {
        event.preventDefault()
        send()
      }}
    >
      <div className='grid grid-cols-[repeat(auto-fit,minmax(9rem,1fr))] gap-2'>
        <Field label='Name' error={problems?.name}>
          <TextInput
            value={values.name}
            disabled={disabled}
            autoComplete='off'
            spellCheck={false}
            onKeyDown={onEnter}
            onChange={(event) => {
              onChange({ ...values, name: event.target.value })
            }}
          />
        </Field>
        <Field label='Range' error={problems?.range}>
          <TextInput
            value={values.range}
            disabled={disabled}
            autoComplete='off'
            spellCheck={false}
            onKeyDown={onEnter}
            onChange={(event) => {
              onChange({ ...values, range: event.target.value })
            }}
          />
        </Field>
        <Field label='Side'>
          <Select
            options={SIDES}
            value={values.side}
            disabled={disabled}
            onChange={(side) => {
              onChange({ ...values, side: side === 'workbench' ? 'workbench' : 'product' })
            }}
          />
        </Field>
      </div>
      <div className='flex flex-wrap items-center gap-2'>
        <Button type='submit' variant='maker' loading={sending} disabled={disabled}>
          Add package
        </Button>
        {notice !== undefined && notice !== '' ?
          <p role='alert' className='text-small break-words text-danger-text'>
            {notice}
          </p>
        : disabled && <p className='text-small text-fg-muted'>Not connected</p>}
      </div>
    </form>
  )
}
