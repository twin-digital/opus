import { useEffect, useRef, useState } from 'react'
import { Button, Callout } from '@thrashplay/wishem-ui'
import type { ChangeOutcome } from './FieldRow.js'
import { countText, type OwnerCount } from './remove-count.js'

const FAILED = 'The workbench failed to apply the change.'

/**
 * The first state of the control, for the style guide and the tests.
 */
export interface RemoveTypeControlInitial {
  removing?: boolean
  /**
   * The text of the refusal.
   */
  error?: string
}

export interface RemoveTypeControlProps {
  label: string
  /**
   * The owners with a component of the type.
   */
  count: OwnerCount
  /**
   * With no input port, the button is disabled.
   */
  disabled: boolean
  onRemove: () => Promise<ChangeOutcome>
  /**
   * With a value, the control starts with the callout or the check open.
   */
  initial?: RemoveTypeControlInitial
}

/**
 * The button `Remove component type`. A press shows the refusal while an owner has a component of the type, and
 * otherwise the check with `Cancel` and the danger button `Remove`. Escape cancels the check. A cancel or a close
 * gives the focus back to the button. A saved outcome moves no focus: the caller closes the panel.
 */
export const RemoveTypeControl = ({ label, count, disabled, onRemove, initial }: RemoveTypeControlProps) => {
  const [open, setOpen] = useState(initial !== undefined)
  const [removing, setRemoving] = useState(initial?.removing ?? false)
  const [error, setError] = useState(initial?.error ?? '')
  const opener = useRef<HTMLButtonElement>(null)
  const busy = useRef(false)
  const mounted = useRef(true)
  const used = count.entities + count.assets > 0

  useEffect(() => {
    mounted.current = true
    return () => {
      mounted.current = false
    }
  }, [])

  const close = () => {
    setOpen(false)
    setError('')
    opener.current?.focus()
  }

  const remove = () => {
    if (busy.current) {
      return
    }
    busy.current = true
    setRemoving(true)
    setError('')
    const settle = (reason?: string) => {
      busy.current = false
      if (!mounted.current) {
        return
      }
      setRemoving(false)
      if (reason !== undefined) {
        setError(reason)
      }
    }
    let sent: Promise<ChangeOutcome>
    try {
      sent = onRemove()
    } catch (failure) {
      console.error(failure)
      settle(FAILED)
      return
    }
    void sent.then(
      (outcome) => {
        settle(outcome.saved ? undefined : outcome.reason)
      },
      (failure: unknown) => {
        console.error(failure)
        settle(FAILED)
      },
    )
  }

  return (
    <div className='grid gap-2'>
      <div>
        <Button
          ref={opener}
          variant='danger'
          disabled={disabled}
          onClick={() => {
            setOpen(true)
          }}
        >
          Remove component type
        </Button>
      </div>
      {open && (
        <Callout variant='warning'>
          <div
            className='grid gap-2'
            onKeyDown={(event) => {
              if (event.key === 'Escape') {
                event.preventDefault()
                close()
              }
            }}
          >
            <p className='text-small break-words'>
              {used ?
                `${label} cannot be removed. ${countText(count)} a component of this type. Remove the components first.`
              : `Remove the component type ${label}? Its definition file is removed.`}
            </p>
            {error !== '' && (
              <p role='alert' className='text-small break-words text-danger-text'>
                {error}
              </p>
            )}
            <div className='flex flex-wrap justify-end gap-2'>
              {used ?
                <Button onClick={close}>Close</Button>
              : <>
                  <Button onClick={close}>Cancel</Button>
                  <Button
                    variant='danger'
                    loading={removing}
                    accessibleName={`Remove the component type ${label}`}
                    onClick={remove}
                  >
                    Remove
                  </Button>
                </>
              }
            </div>
          </div>
        </Callout>
      )}
    </div>
  )
}
