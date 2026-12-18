import { useLayoutEffect, useRef, useState } from 'react'
import { Button, Field, TextInput } from '@thrashplay/wishem-ui'
import type { EditOutcome } from './ComponentTypePanel.js'
import { Form, onEnter, Refusal } from './FieldEditor.js'

export interface NewType {
  /**
   * Sends the new type with the trimmed label.
   */
  create: (label: string) => Promise<EditOutcome>
  /**
   * The check of a label before the send.
   */
  labelError: (label: string) => string | undefined
}

export interface NewTypeFormProps {
  /**
   * With no value, the button is disabled.
   */
  newType: NewType | undefined
  /**
   * A count. Each new value opens the form and moves the focus to `Label`.
   */
  openRequest?: number
}

/**
 * The button `New component type` and its form with the field `Label`, `Create`, and `Cancel`.
 */
export const NewTypeForm = ({ newType, openRequest }: NewTypeFormProps) => {
  const rootRef = useRef<HTMLDivElement>(null)
  const pending = useRef<'form' | 'button'>(undefined)
  const [open, setOpen] = useState(false)
  const [text, setText] = useState('')
  const [problem, setProblem] = useState<string>()
  const [refusal, setRefusal] = useState<string>()
  const [sending, setSending] = useState(false)
  const [seenOpen, setSeenOpen] = useState<number>()

  const openForm = () => {
    setText('')
    setProblem(undefined)
    setRefusal(undefined)
    setOpen(true)
    pending.current = 'form'
  }

  // A new request does what the button does. An open form only gets the focus.
  if (openRequest === undefined) {
    if (seenOpen !== undefined) {
      setSeenOpen(undefined)
    }
  } else if (openRequest !== seenOpen) {
    setSeenOpen(openRequest)
    if (newType !== undefined) {
      if (open) {
        pending.current = 'form'
      } else {
        openForm()
      }
    }
  }

  // The focus moves after the render that shows its target.
  useLayoutEffect(() => {
    const target = pending.current
    if (target === undefined) {
      return
    }
    pending.current = undefined
    const root = rootRef.current
    ;(target === 'form' ?
      root?.querySelector<HTMLElement>('form input')
    : root?.querySelector<HTMLElement>('[data-new-type]')
    )?.focus()
  })

  const close = () => {
    setOpen(false)
    setProblem(undefined)
    setRefusal(undefined)
    pending.current = 'button'
  }

  const submit = () => {
    if (newType === undefined || sending) {
      return
    }
    const label = text.trim()
    const error = newType.labelError(label)
    if (error !== undefined) {
      setProblem(error)
      pending.current = 'form'
      return
    }
    setProblem(undefined)
    setRefusal(undefined)
    setSending(true)
    void newType.create(label).then((outcome) => {
      setSending(false)
      if (outcome.ok) {
        setOpen(false)
        setText('')
      } else {
        setRefusal(outcome.reason)
        pending.current = 'form'
      }
    })
  }

  return (
    <div ref={rootRef} className='grid gap-2 px-4 pb-3'>
      <div>
        <Button variant='maker' data-new-type='' disabled={newType === undefined || open} onClick={openForm}>
          New component type
        </Button>
      </div>
      {open && (
        <Form onSubmit={submit} onCancel={close} sending={sending}>
          <Field label='Label' error={problem}>
            <TextInput
              value={text}
              disabled={sending}
              autoComplete='off'
              spellCheck={false}
              onKeyDown={onEnter(submit)}
              onChange={(event) => {
                setText(event.target.value)
                setProblem(undefined)
              }}
            />
          </Field>
          <Refusal text={refusal} />
          <div className='flex flex-wrap items-center gap-2'>
            <Button type='submit' variant='maker' loading={sending}>
              Create
            </Button>
            <Button disabled={sending} onClick={close}>
              Cancel
            </Button>
          </div>
        </Form>
      )}
    </div>
  )
}
