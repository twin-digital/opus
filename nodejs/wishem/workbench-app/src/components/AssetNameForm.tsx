import { useEffect, useLayoutEffect, useRef, useState, type KeyboardEvent } from 'react'
import { Field, Spinner, TextInput } from '@thrashplay/wishem-ui'
import type { ChangeOutcome } from './FieldRow.js'

const FAILED = 'The workbench failed to apply the change.'

type Phase = 'edit' | 'sending' | 'refused' | 'closed'

export interface AssetNameFormProps {
  /**
   * The first text: the name, else the label.
   */
  text: string
  onSave: (name: string) => Promise<ChangeOutcome>
  onClose: () => void
  /**
   * The first state, for the style guide.
   */
  initial?: { text?: string; phase?: 'sending' | 'refused'; reason?: string }
}

/**
 * The form that renames an asset: one text input with the label `Asset name`. Enter and a blur save the trimmed text,
 * Escape closes, and a text equal to the first text closes with no save. An empty text saves the empty name.
 */
export const AssetNameForm = ({ text, onSave, onClose, initial }: AssetNameFormProps) => {
  const [draft, setDraft] = useState(initial?.text ?? text)
  const [phase, setPhase] = useState<Phase>(
    initial?.phase === 'sending' ? 'sending'
    : initial?.phase ? 'refused'
    : 'edit',
  )
  const [reason, setReason] = useState(initial?.reason ?? '')
  const phaseRef = useRef<Phase>(phase)
  const mounted = useRef(true)
  const input = useRef<HTMLInputElement>(null)

  const go = (next: Phase) => {
    phaseRef.current = next
    setPhase(next)
  }

  useEffect(() => {
    mounted.current = true
    return () => {
      mounted.current = false
    }
  }, [])

  useLayoutEffect(() => {
    if (initial?.phase === undefined) {
      input.current?.focus()
      input.current?.select()
    }
  }, []) // eslint-disable-line react-hooks/exhaustive-deps

  const close = () => {
    go('closed')
    onClose()
  }

  const commit = () => {
    if (phaseRef.current !== 'edit' && phaseRef.current !== 'refused') {
      return
    }
    const name = draft.trim()
    if (name === text) {
      close()
      return
    }
    setReason('')
    go('sending')
    const fail = (error: unknown) => {
      console.error(error)
      if (mounted.current) {
        setReason(FAILED)
        go('refused')
      }
    }
    let sent: Promise<ChangeOutcome>
    try {
      sent = onSave(name)
    } catch (error) {
      fail(error)
      return
    }
    void sent.then((outcome) => {
      if (!mounted.current) {
        return
      }
      if (outcome.saved) {
        close()
      } else {
        setReason(outcome.reason)
        go('refused')
      }
    }, fail)
  }

  const onKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.key === 'Enter' && !event.nativeEvent.isComposing) {
      event.preventDefault()
      commit()
    } else if (event.key === 'Escape' && phaseRef.current !== 'sending') {
      event.preventDefault()
      close()
    }
  }

  return (
    <form
      data-asset-name-form
      className='grid min-w-0 gap-1 bg-surface px-4 py-2'
      onSubmit={(event) => {
        event.preventDefault()
      }}
    >
      <Field label='Asset name'>
        <div className='flex min-w-0 items-center gap-2'>
          <span className='min-w-0 flex-1'>
            <TextInput
              ref={input}
              type='text'
              value={draft}
              readOnly={phase === 'sending'}
              aria-busy={phase === 'sending' ? true : undefined}
              onChange={(event) => {
                setDraft(event.target.value)
                if (phaseRef.current === 'refused') {
                  setReason('')
                  go('edit')
                }
              }}
              onKeyDown={onKeyDown}
              onBlur={() => {
                if (phaseRef.current === 'edit') {
                  commit()
                }
              }}
            />
          </span>
          {phase === 'sending' && <Spinner />}
        </div>
      </Field>
      {phase === 'refused' && (
        <p role='alert' className='text-small break-words text-danger-text'>
          The name is not saved. {reason}
        </p>
      )}
    </form>
  )
}
