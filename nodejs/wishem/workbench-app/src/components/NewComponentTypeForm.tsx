import { useEffect, useId, useRef, useState, type KeyboardEvent } from 'react'
import { Button, Field, TextInput } from '@thrashplay/wishem-ui'
import type { ChangeOutcome } from './FieldRow.js'

const FAILED = 'The workbench failed to apply the change.'

/**
 * The first state of the form, for the style guide and the tests. The form starts open.
 */
export interface NewComponentTypeFormInitial {
  text: string
  state: 'open' | 'exists' | 'refused' | 'saving'
  /**
   * The text of the refusal, for the state `refused`.
   */
  reason?: string
}

export interface NewComponentTypeFormProps {
  /**
   * The labels of the component types of the model.
   */
  takenLabels: readonly string[]
  /**
   * With `true`, the button is disabled (no input port).
   */
  disabled: boolean
  onMake: (label: string) => Promise<ChangeOutcome>
  initial?: NewComponentTypeFormInitial
}

/**
 * The button `New component type` and, after a press, the field `Label` with `Make` and `Cancel`. The label goes to
 * `onMake` with no space at its ends. A label that a type has sends nothing. A refusal keeps the form open with its
 * text. Escape and `Cancel` close the form and move the focus to the button.
 */
export const NewComponentTypeForm = ({ takenLabels, disabled, onMake, initial }: NewComponentTypeFormProps) => {
  const errorId = useId()
  const [open, setOpen] = useState(initial !== undefined)
  const [text, setText] = useState(initial?.text ?? '')
  const [exists, setExists] = useState(initial?.state === 'exists')
  const [refusal, setRefusal] = useState(initial?.state === 'refused' ? (initial.reason ?? '') : '')
  const [saving, setSaving] = useState(initial?.state === 'saving')
  const button = useRef<HTMLButtonElement>(null)
  const input = useRef<HTMLInputElement>(null)
  const focus = useRef<'field' | 'button'>(undefined)
  const busy = useRef(false)
  const mounted = useRef(true)
  const label = text.trim()

  useEffect(() => {
    mounted.current = true
    return () => {
      mounted.current = false
    }
  }, [])

  useEffect(() => {
    const target =
      focus.current === 'field' ? input.current
      : focus.current === 'button' ? button.current
      : null
    focus.current = undefined
    if (!target?.closest('[hidden]')) {
      target?.focus()
    }
  })

  const close = () => {
    setOpen(false)
    setText('')
    setExists(false)
    setRefusal('')
    focus.current = 'button'
  }

  const make = () => {
    if (label === '' || busy.current || saving) {
      return
    }
    if (takenLabels.includes(label)) {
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
      if (reason === undefined) {
        close()
      } else {
        setRefusal(reason)
        focus.current = 'field'
      }
    }
    let sent: Promise<ChangeOutcome>
    try {
      sent = onMake(label)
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

  if (!open) {
    return (
      <Button
        variant='quiet'
        disabled={disabled}
        data-new-type=''
        ref={button}
        onClick={() => {
          setOpen(true)
          focus.current = 'field'
        }}
      >
        New component type
      </Button>
    )
  }

  const message = exists ? `A component type has the label "${label}".` : refusal
  const hasMessage = message !== ''
  const onEnter = (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.key === 'Enter' && !event.nativeEvent.isComposing) {
      event.preventDefault()
      make()
    }
  }
  const onKeyDown = (event: KeyboardEvent<HTMLFormElement>) => {
    if (event.key === 'Escape') {
      event.preventDefault()
      close()
    }
  }
  return (
    <form
      noValidate
      className='grid gap-2'
      onKeyDown={onKeyDown}
      onSubmit={(event) => {
        event.preventDefault()
        make()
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
        <Button onClick={close}>Cancel</Button>
        <Button type='submit' variant='maker' loading={saving} disabled={label === ''}>
          Make
        </Button>
      </div>
    </form>
  )
}
