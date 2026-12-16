import { useLayoutEffect, useRef, useState, type ReactNode } from 'react'
import { Button, Callout, Field, TextInput } from '@thrashplay/wishem-ui'
import type { EditOutcome, TypeEditProps } from './ComponentTypePanel.js'
import { Form, onEnter, Refusal, type RunSend } from './FieldEditor.js'
import { countText } from './type-edit.js'

export interface TypeHeaderProps {
  label: string
  /**
   * The path of the script of the type, if it has one.
   */
  codePath: string | undefined
  edit: TypeEditProps['edit']
  sending: string | undefined
  run: RunSend
  /**
   * The badges after the heading.
   */
  badges: ReactNode
}

const RENAME = 'rename-type'
const REMOVE = 'remove-type'

/**
 * The heading of the component type panel with `Rename` and `Remove component type`, the rename form in the place of
 * the heading, and the check of the removal.
 */
export const TypeHeader = ({ label, codePath, edit, sending, run, badges }: TypeHeaderProps) => {
  const rootRef = useRef<HTMLDivElement>(null)
  const pending = useRef<string | undefined>(undefined)
  const [mode, setMode] = useState<'rename' | 'remove'>()
  const [text, setText] = useState('')
  const [problem, setProblem] = useState<string>()
  const [refusal, setRefusal] = useState<string>()

  // The focus moves after the render that shows its target.
  useLayoutEffect(() => {
    const target = pending.current
    if (target === undefined) {
      return
    }
    pending.current = undefined
    const root = rootRef.current
    ;(target === 'form' ?
      root?.querySelector<HTMLElement>('[data-field-form] input')
    : root?.querySelector<HTMLElement>(`[data-focus="${target}"]`)
    )?.focus()
  })

  const locked = edit === undefined || sending !== undefined
  const close = (focus: string) => {
    setMode(undefined)
    setProblem(undefined)
    setRefusal(undefined)
    pending.current = focus
  }
  const settle = (outcome: EditOutcome, focus: string) => {
    if (outcome.ok) {
      close(focus)
    } else {
      setRefusal(outcome.reason)
      pending.current = mode === 'rename' ? 'form' : undefined
    }
  }

  const openRename = () => {
    setMode('rename')
    setText(label)
    setProblem(undefined)
    setRefusal(undefined)
    pending.current = 'form'
  }
  const toggleRemove = () => {
    if (mode === 'remove') {
      close(REMOVE)
      return
    }
    setMode('remove')
    setRefusal(undefined)
  }

  const submitRename = () => {
    if (edit === undefined) {
      return
    }
    const next = text.trim()
    if (next === label) {
      close(RENAME)
      return
    }
    const error = edit.labelError(next)
    if (error !== undefined) {
      setProblem(error)
      return
    }
    setProblem(undefined)
    setRefusal(undefined)
    run(
      RENAME,
      () => edit.rename(next),
      (outcome) => {
        settle(outcome, RENAME)
      },
    )
  }

  const sendRemove = () => {
    if (edit === undefined) {
      return
    }
    setRefusal(undefined)
    run(
      REMOVE,
      () => edit.remove(),
      (outcome) => {
        settle(outcome, REMOVE)
      },
    )
  }

  const uses = edit?.uses
  const inUse = uses !== undefined && uses.entities + uses.assets > 0
  const renaming = mode === 'rename'

  return (
    <div ref={rootRef} className='grid gap-2'>
      <div className='flex flex-wrap items-center justify-between gap-x-3 gap-y-1'>
        {renaming ?
          <div className='min-w-0 flex-1'>
            <Form
              onSubmit={submitRename}
              onCancel={() => {
                close(RENAME)
              }}
              sending={sending === RENAME}
            >
              <Field label='Label' error={problem}>
                <TextInput
                  value={text}
                  disabled={locked}
                  autoComplete='off'
                  spellCheck={false}
                  onKeyDown={onEnter(submitRename)}
                  onChange={(event) => {
                    setText(event.target.value)
                    setProblem(undefined)
                  }}
                />
              </Field>
              <Refusal text={refusal} />
              <div className='flex flex-wrap items-center gap-2'>
                <Button type='submit' variant='maker' loading={sending === RENAME} disabled={locked}>
                  Save
                </Button>
                <Button
                  disabled={locked}
                  onClick={() => {
                    close(RENAME)
                  }}
                >
                  Cancel
                </Button>
              </div>
            </Form>
          </div>
        : <h2 tabIndex={-1} className='min-w-0 text-ui font-semibold break-words text-fg'>
            {label}
          </h2>
        }
        <span className='flex flex-wrap items-center gap-1.5'>{badges}</span>
      </div>
      {
        <div className='flex flex-wrap items-center gap-2'>
          <Button disabled={locked || renaming} data-focus={RENAME} onClick={openRename}>
            Rename
          </Button>
          <Button disabled={locked} data-focus={REMOVE} onClick={toggleRemove}>
            Remove component type
          </Button>
        </div>
      }
      {mode === 'remove' &&
        uses !== undefined &&
        (inUse ?
          <Callout variant='danger'>
            <p className='text-small break-words'>
              {`${label} cannot be removed. ${countText(uses)} ${uses.entities + uses.assets === 1 ? 'has' : 'have'} a ${label} component. Remove these components first.`}
            </p>
          </Callout>
        : <Callout variant='warning' title={`Remove the component type ${label}?`}>
            <div className='mt-1 grid gap-2'>
              <p className='text-small break-words'>Its definition file is removed.</p>
              {codePath !== undefined && (
                <p className='text-small break-words'>{`The script ${codePath} stays, and runs on no entity.`}</p>
              )}
              <Refusal text={refusal} />
              <div className='flex flex-wrap justify-end gap-2'>
                <Button
                  disabled={locked}
                  onClick={() => {
                    close(REMOVE)
                  }}
                >
                  Cancel
                </Button>
                <Button variant='danger' loading={sending === REMOVE} disabled={locked} onClick={sendRemove}>
                  Remove
                </Button>
              </div>
            </div>
          </Callout>)}
    </div>
  )
}
