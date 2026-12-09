import { useEffect, useId, useRef, useState, type KeyboardEvent } from 'react'
import { FIELD_TYPES, type FieldType, type Id } from '@thrashplay/wishem-core'
import { Button, Field, Select, type SelectOption, TextInput } from '@thrashplay/wishem-ui'
import type { ChangeOutcome } from './FieldRow.js'

const FAILED = 'The workbench failed to apply the change.'
const ANY = 'any'
const DEFAULT_MEDIA = 'image/*'

const TYPE_OPTIONS: readonly SelectOption[] = FIELD_TYPES.map((type) => ({ value: type, label: type }))

export interface NewField {
  label: string
  type: FieldType
  accept?: string[]
  requires?: Id
}

/**
 * The first state of the form, for the style guide and the tests.
 */
export interface FieldFormInitial {
  label: string
  type: FieldType
  /**
   * The text of `Media types`.
   */
  media?: string
  /**
   * The ID of the type of `Required type`.
   */
  requires?: Id
  state: 'open' | 'exists' | 'refused' | 'saving'
  /**
   * The text of the refusal, for the state `refused`.
   */
  reason?: string
}

export interface FieldFormProps {
  /**
   * The labels of the fields of the type.
   */
  takenLabels: readonly string[]
  /**
   * Each type of the model, for `Required type`.
   */
  types: readonly { id: Id; label: string }[]
  onAdd: (field: NewField) => Promise<ChangeOutcome>
  onCancel: () => void
  initial?: FieldFormInitial
}

const items = (text: string): string[] =>
  text
    .split(',')
    .map((item) => item.trim())
    .filter((item) => item !== '')

/**
 * The form of `Add field`: `Label`, `Type`, the control that the type needs (`Media types` for `bytes`, `Required
 * type` for `asset` and `asset-list`), `Add`, and `Cancel`. The form has no state of open or closed: the caller shows
 * it and closes it when `onAdd` gives a saved outcome or when `onCancel` is called. A refusal keeps the values.
 * Escape calls `onCancel`.
 */
export const FieldForm = ({ takenLabels, types, onAdd, onCancel, initial }: FieldFormProps) => {
  const errorId = useId()
  const [label, setLabel] = useState(initial?.label ?? '')
  const [type, setType] = useState<FieldType>(initial?.type ?? 'string')
  const [media, setMedia] = useState(initial?.media ?? DEFAULT_MEDIA)
  const [requires, setRequires] = useState(initial?.requires ?? ANY)
  const [exists, setExists] = useState(initial?.state === 'exists')
  const [refusal, setRefusal] = useState(initial?.state === 'refused' ? (initial.reason ?? '') : '')
  const [saving, setSaving] = useState(initial?.state === 'saving')
  const input = useRef<HTMLInputElement>(null)
  const busy = useRef(false)
  const mounted = useRef(true)
  const trimmed = label.trim()

  useEffect(() => {
    mounted.current = true
    input.current?.focus()
    return () => {
      mounted.current = false
    }
  }, [])

  const add = () => {
    if (trimmed === '' || busy.current || saving) {
      return
    }
    if (takenLabels.includes(trimmed)) {
      setExists(true)
      return
    }
    const field: NewField = { label: trimmed, type }
    if (type === 'bytes') {
      field.accept = items(media)
    }
    if ((type === 'asset' || type === 'asset-list') && requires !== ANY) {
      field.requires = requires
    }
    busy.current = true
    setSaving(true)
    setRefusal('')
    const settle = (reason?: string) => {
      busy.current = false
      if (!mounted.current) {
        return
      }
      setSaving(false)
      if (reason !== undefined) {
        setRefusal(reason)
      }
    }
    let sent: Promise<ChangeOutcome>
    try {
      sent = onAdd(field)
    } catch (error) {
      console.error(error)
      settle(FAILED)
      return
    }
    void sent.then(
      (outcome) => {
        settle(outcome.saved ? undefined : outcome.reason)
      },
      (error: unknown) => {
        console.error(error)
        settle(FAILED)
      },
    )
  }

  const message = exists ? `The type has a field with the label "${trimmed}".` : refusal
  const hasMessage = message !== ''
  const typeOptions: readonly SelectOption[] = [
    { value: ANY, label: 'Any' },
    ...types.map((entry) => ({ value: entry.id, label: entry.label })),
  ]
  const onEnter = (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.key === 'Enter' && !event.nativeEvent.isComposing) {
      event.preventDefault()
      add()
    }
  }
  return (
    <form
      noValidate
      className='grid gap-2'
      onKeyDown={(event) => {
        if (event.key === 'Escape') {
          event.preventDefault()
          onCancel()
        }
      }}
      onSubmit={(event) => {
        event.preventDefault()
        add()
      }}
    >
      <Field label='Label'>
        <TextInput
          ref={input}
          onKeyDown={onEnter}
          value={label}
          disabled={saving}
          invalid={exists}
          aria-describedby={hasMessage ? errorId : undefined}
          autoComplete='off'
          onChange={(event) => {
            setLabel(event.target.value)
            setExists(false)
          }}
        />
      </Field>
      <Field label='Type'>
        <Select
          options={TYPE_OPTIONS}
          value={type}
          disabled={saving}
          onChange={(next) => {
            setType(next as FieldType)
          }}
        />
      </Field>
      {type === 'bytes' && (
        <Field label='Media types'>
          <TextInput
            onKeyDown={onEnter}
            value={media}
            disabled={saving}
            autoComplete='off'
            spellCheck={false}
            onChange={(event) => {
              setMedia(event.target.value)
            }}
          />
        </Field>
      )}
      {(type === 'asset' || type === 'asset-list') && (
        <Field label='Required type'>
          <Select options={typeOptions} value={requires} disabled={saving} onChange={setRequires} />
        </Field>
      )}
      {hasMessage && (
        <p id={errorId} role='alert' className='text-small break-words text-danger-text'>
          {message}
        </p>
      )}
      <div className='flex flex-wrap justify-end gap-2'>
        <Button onClick={onCancel}>Cancel</Button>
        <Button type='submit' variant='maker' loading={saving} disabled={trimmed === ''}>
          Add
        </Button>
      </div>
    </form>
  )
}
