import { useLayoutEffect, useRef, useState, type KeyboardEvent } from 'react'
import { FIELD_TYPES, type FieldType, type Id } from '@thrashplay/wishem-core'
import { Button, Callout, Field, Select, TextInput } from '@thrashplay/wishem-ui'
import type { EditOutcome, TypeEditProps } from './ComponentTypePanel.js'
import { countText, fieldFromDraft, type FieldDraft } from './type-edit.js'

/**
 * Runs one send. The key names the button that shows the loading state. `done` runs with the outcome in the same
 * render that ends the send. It returns false when a send is already running.
 */
export type RunSend = (key: string, send: () => Promise<EditOutcome>, done: (outcome: EditOutcome) => void) => boolean

export interface FieldEditorProps extends TypeEditProps {
  /**
   * The key of the send in flight, if any.
   */
  sending: string | undefined
  run: RunSend
}

type Mode = { kind: 'add' } | { kind: 'rename' | 'remove'; id: Id }

interface Problem {
  on: 'label' | 'accept'
  text: string
}

const NEW_DRAFT: FieldDraft = { label: '', type: 'string', accept: 'image/*', assetType: '' }
const TYPE_OPTIONS = FIELD_TYPES.map((type) => ({ value: type, label: type }))
const EMPTY_TYPE = { id: '', label: '', fields: [] }

const key = (kind: string, id?: Id) => (id === undefined ? kind : `${kind}:${id}`)

export const Refusal = ({ text }: { text: string | undefined }) =>
  text === undefined ? null : (
    <p role='alert' className='text-small break-words text-danger-text'>
      {text}
    </p>
  )

export interface FormProps {
  onSubmit: () => void
  onCancel: () => void
  sending: boolean
  children: React.ReactNode
}

export const Form = ({ onSubmit, onCancel, sending, children }: FormProps) => (
  <form
    noValidate
    data-field-form=''
    className='grid gap-2'
    onKeyDown={(event: KeyboardEvent<HTMLFormElement>) => {
      // A menu is drawn outside the form, and its keys bubble through the React tree.
      if (event.key === 'Escape' && !sending && event.currentTarget.contains(event.target as Node)) {
        event.preventDefault()
        onCancel()
      }
    }}
    onSubmit={(event) => {
      event.preventDefault()
      onSubmit()
    }}
  >
    {children}
  </form>
)

export const onEnter = (submit: () => void) => (event: KeyboardEvent<HTMLInputElement>) => {
  if (event.key === 'Enter' && !event.nativeEvent.isComposing) {
    event.preventDefault()
    submit()
  }
}

/**
 * The field rows of the row `Fields` and `Add field`, with the add form, the rename form, and the remove check.
 */
export const FieldEditor = ({ fields, assetTypes, edit, sending, run }: FieldEditorProps) => {
  const rootRef = useRef<HTMLDivElement>(null)
  const pending = useRef<string | undefined>(undefined)
  const [mode, setMode] = useState<Mode>()
  const [draft, setDraft] = useState<FieldDraft>(NEW_DRAFT)
  const [text, setText] = useState('')
  const [problem, setProblem] = useState<Problem>()
  const [refusal, setRefusal] = useState<{ at: string; text: string }>()
  const [counts, setCounts] = useState('')

  // The focus moves after the render that shows its target.
  useLayoutEffect(() => {
    const target = pending.current
    if (target === undefined) {
      return
    }
    pending.current = undefined
    const root = rootRef.current
    const element =
      target === 'form' ?
        root?.querySelector<HTMLElement>('[data-field-form] input')
      : Array.from(root?.querySelectorAll<HTMLElement>('[data-focus]') ?? []).find(
          (item) => item.dataset.focus === target,
        )
    element?.focus()
  })

  const locked = edit === undefined || sending !== undefined
  const busyKey = (name: string) => sending === name

  const open = (next: Mode, current = '') => {
    setMode(next)
    setDraft(NEW_DRAFT)
    setText(current)
    setProblem(undefined)
    setRefusal(undefined)
    pending.current = next.kind === 'remove' ? undefined : 'form'
  }
  const close = (focus: string) => {
    setMode(undefined)
    setProblem(undefined)
    setRefusal(undefined)
    pending.current = focus
  }
  const settle = (name: string, focusOnOk: string, outcome: EditOutcome) => {
    if (outcome.ok) {
      close(focusOnOk)
    } else {
      setRefusal({ at: name, text: outcome.reason })
      pending.current = 'form'
    }
  }

  const submitAdd = () => {
    if (edit === undefined) {
      return
    }
    const labelError = edit.fieldLabelError(draft.label)
    if (labelError !== undefined) {
      setProblem({ on: 'label', text: labelError })
      return
    }
    const result = fieldFromDraft(draft, EMPTY_TYPE, '')
    if (!result.ok) {
      setProblem({ on: result.on, text: result.error })
      return
    }
    setProblem(undefined)
    setRefusal(undefined)
    run(
      key('add'),
      () => edit.addField({ ...draft, label: draft.label.trim() }),
      (outcome) => {
        settle(key('add'), 'add', outcome)
      },
    )
  }

  const submitRename = (id: Id, current: string) => {
    if (edit === undefined) {
      return
    }
    const label = text.trim()
    if (label === current) {
      close(key('rename', id))
      return
    }
    const error = edit.fieldLabelError(label, id)
    if (error !== undefined) {
      setProblem({ on: 'label', text: error })
      return
    }
    setProblem(undefined)
    setRefusal(undefined)
    run(
      key('rename', id),
      () => edit.renameField(id, label),
      (outcome) => {
        settle(key('rename', id), key('rename', id), outcome)
      },
    )
  }

  const sendRemove = (id: Id, next: string) => {
    if (edit === undefined) {
      return
    }
    setRefusal(undefined)
    run(
      key('remove', id),
      () => edit.removeField(id),
      (outcome) => {
        if (outcome.ok) {
          close(next)
        } else {
          setRefusal({ at: key('remove', id), text: outcome.reason })
        }
      },
    )
  }

  const startRemove = (id: Id, label: string, next: string) => {
    if (edit === undefined) {
      return
    }
    const count = edit.values(id)
    if (count.entities + count.assets === 0) {
      setMode(undefined)
      sendRemove(id, next)
      return
    }
    open({ kind: 'remove', id })
    setCounts(
      `${countText(count)} ${count.entities + count.assets === 1 ? 'has' : 'have'} a value for ${label}. The values are removed with the field.`,
    )
  }

  const assetOptions = [
    { value: '', label: 'Any asset' },
    ...assetTypes.map((type) => ({ value: type.id, label: type.label })),
  ]

  const addForm = (
    <Form
      onSubmit={submitAdd}
      onCancel={() => {
        close('add')
      }}
      sending={busyKey('add')}
    >
      <div className='grid grid-cols-[repeat(auto-fit,minmax(9rem,1fr))] gap-2'>
        <Field label='Label' error={problem?.on === 'label' ? problem.text : undefined}>
          <TextInput
            value={draft.label}
            disabled={locked}
            autoComplete='off'
            spellCheck={false}
            onKeyDown={onEnter(submitAdd)}
            onChange={(event) => {
              setDraft({ ...draft, label: event.target.value })
              setProblem(undefined)
            }}
          />
        </Field>
        <Field label='Type'>
          <Select
            options={TYPE_OPTIONS}
            value={draft.type}
            disabled={locked}
            onChange={(type) => {
              setDraft({ ...draft, type: type as FieldType })
              setProblem(undefined)
            }}
          />
        </Field>
        {draft.type === 'bytes' && (
          <Field label='Accepted media types' error={problem?.on === 'accept' ? problem.text : undefined}>
            <TextInput
              value={draft.accept}
              disabled={locked}
              autoComplete='off'
              spellCheck={false}
              onKeyDown={onEnter(submitAdd)}
              onChange={(event) => {
                setDraft({ ...draft, accept: event.target.value })
                setProblem(undefined)
              }}
            />
          </Field>
        )}
        {(draft.type === 'asset' || draft.type === 'asset-list') && (
          <Field label='Asset type'>
            <Select
              options={assetOptions}
              value={draft.assetType}
              disabled={locked}
              onChange={(assetType) => {
                setDraft({ ...draft, assetType })
              }}
            />
          </Field>
        )}
      </div>
      <Refusal text={refusal?.at === key('add') ? refusal.text : undefined} />
      <div className='flex flex-wrap items-center gap-2'>
        <Button type='submit' variant='maker' loading={busyKey('add')} disabled={locked}>
          Add
        </Button>
        <Button
          disabled={locked}
          onClick={() => {
            close('add')
          }}
        >
          Cancel
        </Button>
      </div>
    </Form>
  )

  const renameForm = (id: Id, current: string) => (
    <Form
      onSubmit={() => {
        submitRename(id, current)
      }}
      onCancel={() => {
        close(key('rename', id))
      }}
      sending={busyKey(key('rename', id))}
    >
      <Field label='Label' error={problem?.on === 'label' ? problem.text : undefined}>
        <TextInput
          value={text}
          disabled={locked}
          autoComplete='off'
          spellCheck={false}
          onKeyDown={onEnter(() => {
            submitRename(id, current)
          })}
          onChange={(event) => {
            setText(event.target.value)
            setProblem(undefined)
          }}
        />
      </Field>
      <Refusal text={refusal?.at === key('rename', id) ? refusal.text : undefined} />
      <div className='flex flex-wrap items-center gap-2'>
        <Button type='submit' variant='maker' loading={busyKey(key('rename', id))} disabled={locked}>
          Save
        </Button>
        <Button
          disabled={locked}
          onClick={() => {
            close(key('rename', id))
          }}
        >
          Cancel
        </Button>
      </div>
    </Form>
  )

  const removeCheck = (id: Id, label: string, next: string) => (
    <Callout variant='warning' title={`Remove the field ${label}?`}>
      <div className='mt-1 grid gap-2'>
        <p className='text-small break-words'>{counts}</p>
        <Refusal text={refusal?.at === key('remove', id) ? refusal.text : undefined} />
        <div className='flex flex-wrap justify-end gap-2'>
          <Button
            disabled={locked}
            onClick={() => {
              close(key('remove', id))
            }}
          >
            Cancel
          </Button>
          <Button
            variant='danger'
            loading={busyKey(key('remove', id))}
            disabled={locked}
            onClick={() => {
              sendRemove(id, next)
            }}
          >
            Remove
          </Button>
        </div>
      </div>
    </Callout>
  )

  return (
    <div ref={rootRef} className='grid gap-2'>
      {fields.length === 0 && 'No fields'}
      {fields.length > 0 && (
        <ul className='grid gap-1'>
          {fields.map((field, index) => {
            const next = fields.at(index + 1)
            const after = next === undefined ? 'add' : key('rename', next.id)
            return (
              <li key={field.id} className='grid gap-1'>
                {mode?.kind === 'rename' && mode.id === field.id ?
                  renameForm(field.id, field.label)
                : mode?.kind === 'remove' && mode.id === field.id ?
                  removeCheck(field.id, field.label, after)
                : <>
                    <div className='flex flex-wrap items-center justify-between gap-x-3 gap-y-1'>
                      <span className='font-mono break-all'>{`${field.label} · ${field.type}`}</span>
                      <span className='flex flex-wrap items-center gap-1'>
                        <Button
                          variant='quiet'
                          disabled={locked}
                          accessibleName={`Rename field ${field.label}`}
                          data-focus={key('rename', field.id)}
                          onClick={() => {
                            open({ kind: 'rename', id: field.id }, field.label)
                          }}
                        >
                          Rename
                        </Button>
                        <Button
                          variant='quiet'
                          loading={busyKey(key('remove', field.id))}
                          disabled={locked}
                          accessibleName={`Remove field ${field.label}`}
                          data-focus={key('remove', field.id)}
                          onClick={() => {
                            startRemove(field.id, field.label, after)
                          }}
                        >
                          Remove
                        </Button>
                      </span>
                    </div>
                    <Refusal text={refusal?.at === key('remove', field.id) ? refusal.text : undefined} />
                  </>
                }
              </li>
            )
          })}
        </ul>
      )}
      {mode?.kind === 'add' ?
        addForm
      : <div>
          <Button
            variant='maker'
            disabled={locked}
            data-focus='add'
            onClick={() => {
              open({ kind: 'add' })
            }}
          >
            Add field
          </Button>
        </div>
      }
    </div>
  )
}
