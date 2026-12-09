import { useEffect, useId, useRef, useState, type KeyboardEvent } from 'react'
import { Button, Field, TextInput } from '@thrashplay/wishem-ui'
import type { ChangeOutcome } from './FieldRow.js'

const FAILED = 'The workbench failed to apply the change.'

/**
 * The first state of the form, for the style guide and the tests.
 */
export interface LabelFormInitial {
  text: string
  state: 'open' | 'exists' | 'refused' | 'saving'
  /**
   * The text of the refusal, for the state `refused`.
   */
  reason?: string
}

export interface LabelFormProps {
  /**
   * The label before the change.
   */
  label: string
  /**
   * The labels that other types or other fields have.
   */
  takenLabels: readonly string[]
  /**
   * The text for a label that is taken.
   */
  takenText: (label: string) => string
  onSave: (label: string) => Promise<ChangeOutcome>
  onCancel: () => void
  initial?: LabelFormInitial
}

/**
 * The form that replaces a label while it is open: `Label`, `Save`, and `Cancel`. Enter saves and Escape cancels. The
 * caller closes the form when `onSave` gives a saved outcome or when `onCancel` is called. A label that is the same
 * as before calls `onCancel` with no save. A refusal keeps the text.
 */
export const LabelForm = ({ label, takenLabels, takenText, onSave, onCancel, initial }: LabelFormProps) => {
  const errorId = useId()
  const [text, setText] = useState(initial?.text ?? label)
  const [exists, setExists] = useState(initial?.state === 'exists')
  const [refusal, setRefusal] = useState(initial?.state === 'refused' ? (initial.reason ?? '') : '')
  const [saving, setSaving] = useState(initial?.state === 'saving')
  const input = useRef<HTMLInputElement>(null)
  const busy = useRef(false)
  const mounted = useRef(true)
  const trimmed = text.trim()

  useEffect(() => {
    mounted.current = true
    input.current?.focus()
    input.current?.select()
    return () => {
      mounted.current = false
    }
  }, [])

  const save = () => {
    if (trimmed === '' || busy.current || saving) {
      return
    }
    if (trimmed === label) {
      onCancel()
      return
    }
    if (takenLabels.includes(trimmed)) {
      setExists(true)
      return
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
      sent = onSave(trimmed)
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

  const message = exists ? takenText(trimmed) : refusal
  const hasMessage = message !== ''
  const onEnter = (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.key === 'Enter' && !event.nativeEvent.isComposing) {
      event.preventDefault()
      save()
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
        save()
      }}
    >
      <Field label='Label'>
        <TextInput
          ref={input}
          onKeyDown={onEnter}
          value={text}
          disabled={saving}
          invalid={hasMessage}
          aria-describedby={hasMessage ? errorId : undefined}
          autoComplete='off'
          onChange={(event) => {
            setText(event.target.value)
            setExists(false)
          }}
        />
      </Field>
      {hasMessage && (
        <p id={errorId} role='alert' className='text-small break-words text-danger-text'>
          {message}
        </p>
      )}
      <div className='flex flex-wrap justify-end gap-2'>
        <Button onClick={onCancel}>Cancel</Button>
        <Button type='submit' variant='maker' loading={saving} disabled={trimmed === ''}>
          Save
        </Button>
      </div>
    </form>
  )
}
