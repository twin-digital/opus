import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react'
import type { Id } from '@thrashplay/wishem-core'
import { Button, Badge, Callout, Spinner, Tabs, type TabItem, ZeroState } from '@thrashplay/wishem-ui'
import type { ChangeOutcome } from './FieldRow.js'
import { FieldForm, type NewField } from './FieldForm.js'
import { LabelForm } from './LabelForm.js'
import { PromptBox } from './PromptBox.js'
import { RemoveFieldCheck } from './RemoveFieldCheck.js'
import { RemoveTypeControl } from './RemoveTypeControl.js'
import type { OwnerCount } from './remove-count.js'
import { SecretKeyForm } from './SecretKeyForm.js'
import { ScriptStatusBadge } from './ScriptStatusBadge.js'
import type { ScriptInfo } from './script-status.js'

/**
 * The state of the secret store, as the page reads it. It holds names, never a value.
 */
export interface StoredSecrets {
  status: 'loading' | 'ready' | 'error'
  names: readonly string[]
  /**
   * The error text of the store, for the status `error`.
   */
  error?: string
}

export type SaveKeyOutcome = { ok: true } | { ok: false; error: string }

export interface ComponentTypePanelProps {
  label: string
  target: 'product' | 'workbench'
  /**
   * Each field with its ID and the owners that have a value for it.
   */
  fields: readonly { id: Id; label: string; type: string; count: OwnerCount }[]
  /**
   * The labels of the other types of the model.
   */
  typeLabels: readonly string[]
  /**
   * Each type of the model, for `Required type`.
   */
  types: readonly { id: Id; label: string }[]
  /**
   * The owners with a component of the type.
   */
  typeCount: OwnerCount
  /**
   * With no value, each control of the definition is disabled.
   */
  edit?: {
    onAddField: (field: NewField) => Promise<ChangeOutcome>
    onRename: (label: string, field?: Id) => Promise<ChangeOutcome>
    onRemoveField: (field: Id) => Promise<ChangeOutcome>
    onRemoveType: () => Promise<ChangeOutcome>
  }
  info: ScriptInfo
  /**
   * The text of the fault. The panel shows it when the status is `error`.
   */
  faultText?: string
  entityCount: number
  /**
   * The names of the secrets that the script declares, in the order of its sidecar.
   */
  secrets: readonly string[]
  storedSecrets: StoredSecrets
  /**
   * Sends the key of a secret. The panel never keeps the text after the outcome.
   */
  onSaveKey: (name: string, value: string) => Promise<SaveKeyOutcome>
  tab: 'wish' | 'code'
  onTab: (tab: 'wish' | 'code') => void
  /**
   * A new `key` remounts the prompt box with `draft`.
   */
  box: { key: number; draft: string }
  working: boolean
  /**
   * Disables the box, for example `Not connected` or `A wish runs.`.
   */
  disabledReason?: string
  /**
   * The whole line of a refused send, for example `Not sent. The hub is not connected.`.
   */
  sendLine?: string
  /**
   * The model of the target no longer has the type.
   */
  gone: boolean
  onSend: (text: string) => void
  onStop: () => void
  onBack: () => void
}

const TABS: readonly TabItem[] = [
  { id: 'wish', label: 'Wish' },
  { id: 'code', label: 'Code' },
]

const PLACEHOLDER = 'Describe what this component type does.'

const entityText = (count: number): string =>
  count === 0 ? 'No entity'
  : count === 1 ? '1 entity'
  : `${count} entities`

const sectionClass = 'grid gap-3 bg-surface p-4'

interface RowProps {
  name: string
  children: ReactNode
}

const Row = ({ name, children }: RowProps) => (
  <div className='grid grid-cols-1 gap-x-3 gap-y-0.5 @min-[30rem]:grid-cols-[6rem_minmax(0,1fr)]'>
    <dt className='font-mono text-label text-fg-muted uppercase'>{name}</dt>
    <dd className='text-ui break-words text-fg'>{children}</dd>
  </div>
)

const List = ({ items }: { items: readonly string[] }) => (
  <ul className='grid gap-0.5'>
    {items.map((item, index) => (
      <li key={index} className='font-mono'>
        {item}
      </li>
    ))}
  </ul>
)

interface SecretsRowProps {
  secrets: readonly string[]
  problem: string | undefined
  stored: StoredSecrets
  onSaveKey: (name: string, value: string) => Promise<SaveKeyOutcome>
}

const SecretsRow = ({ secrets, problem, stored, onSaveKey }: SecretsRowProps) => {
  const rootRef = useRef<HTMLDivElement>(null)
  const [values, setValues] = useState<Record<string, string>>({})
  const [saving, setSaving] = useState<string>()
  const [errors, setErrors] = useState<Record<string, string>>({})
  const [saved, setSaved] = useState<string>()
  const busy = useRef(false)

  const save = async (name: string) => {
    if (busy.current) {
      return
    }
    busy.current = true
    setSaving(name)
    setSaved(undefined)
    const outcome = await onSaveKey(name, values[name] ?? '')
    busy.current = false
    setSaving(undefined)
    if (outcome.ok) {
      setValues(({ [name]: _gone, ...rest }) => rest)
      setErrors(({ [name]: _gone, ...rest }) => rest)
      setSaved(`The key of ${name} is saved.`)
      Array.from(rootRef.current?.querySelectorAll<HTMLElement>('[data-secret-name]') ?? [])
        .find((element) => element.dataset.secretName === name)
        ?.focus()
    } else {
      setErrors((current) => ({ ...current, [name]: outcome.error }))
    }
  }

  const empty = secrets.length === 0
  return (
    <div ref={rootRef} className='grid gap-2'>
      {problem !== undefined && <p className='text-small break-words text-danger-text'>{problem}</p>}
      {empty && problem === undefined && 'None'}
      {stored.status === 'error' && !empty && <Callout variant='danger'>{stored.error}</Callout>}
      {!empty && (
        <ul className='grid gap-2'>
          {secrets.map((name) => {
            const missing = stored.status === 'ready' && !stored.names.includes(name)
            return (
              <li key={name} className='grid gap-1.5'>
                <span className='flex flex-wrap items-center gap-x-2 gap-y-1'>
                  <span
                    tabIndex={-1}
                    data-secret-name={name}
                    className='rounded-sm font-mono break-all st-focus-visible:outline-2 st-focus-visible:outline-offset-2 st-focus-visible:outline-maker-text'
                  >
                    {name}
                  </span>
                  {stored.status === 'ready' &&
                    (missing ? <Badge variant='warning'>Needs a key</Badge> : <Badge variant='success'>Stored</Badge>)}
                  {stored.status === 'loading' && (
                    <span className='flex items-center text-small text-fg-muted'>
                      <Spinner />
                      Reading the secret store
                    </span>
                  )}
                </span>
                {missing && (
                  <SecretKeyForm
                    name={name}
                    label={`Key of ${name}`}
                    value={values[name] ?? ''}
                    saving={saving === name}
                    error={errors[name]}
                    onChange={(value) => {
                      setValues((current) => ({ ...current, [name]: value }))
                      setErrors(({ [name]: _gone, ...rest }) => rest)
                    }}
                    onSubmit={() => {
                      void save(name)
                    }}
                  />
                )}
              </li>
            )
          })}
        </ul>
      )}
      <div role='status' className='text-small text-fg-muted empty:sr-only'>
        {saved}
      </div>
    </div>
  )
}

const FAILED = 'The workbench failed to apply the change.'

type Edit = NonNullable<ComponentTypePanelProps['edit']>

/**
 * Gives the focus to the element with `data-focus` of this key after the next render.
 */
const useRestoreFocus = () => {
  const root = useRef<HTMLDivElement>(null)
  const pending = useRef<string>(undefined)
  useLayoutEffect(() => {
    const key = pending.current
    if (key === undefined) {
      return
    }
    pending.current = undefined
    Array.from(root.current?.querySelectorAll<HTMLElement>('[data-focus]') ?? [])
      .find((element) => element.dataset.focus === key)
      ?.focus()
  })
  return [
    root,
    (key: string) => {
      pending.current = key
    },
  ] as const
}

interface HeadingLineProps {
  label: string
  typeLabels: readonly string[]
  needsKey: boolean
  edit: Edit | undefined
}

const HeadingLine = ({ label, typeLabels, needsKey, edit }: HeadingLineProps) => {
  const [root, restore] = useRestoreFocus()
  const [renaming, setRenaming] = useState(false)
  return (
    <div ref={root} className='flex flex-wrap items-center justify-between gap-x-3 gap-y-1'>
      {renaming && edit !== undefined ?
        <div className='min-w-0 flex-1'>
          <LabelForm
            label={label}
            takenLabels={typeLabels}
            takenText={(taken) => `A component type has the label "${taken}".`}
            onSave={async (next) => {
              const outcome = await edit.onRename(next)
              if (outcome.saved) {
                setRenaming(false)
                restore('rename-type')
              }
              return outcome
            }}
            onCancel={() => {
              setRenaming(false)
              restore('rename-type')
            }}
          />
        </div>
      : <span className='flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1'>
          <h2 tabIndex={-1} className='min-w-0 text-ui font-semibold break-words text-fg'>
            {label}
          </h2>
          <Button
            variant='quiet'
            data-focus='rename-type'
            disabled={edit === undefined}
            accessibleName={`Rename the component type ${label}`}
            onClick={() => {
              setRenaming(true)
            }}
          >
            Rename
          </Button>
        </span>
      }
      <span className='flex flex-wrap items-center gap-1.5'>
        <Badge>Component type</Badge>
        {needsKey && <Badge variant='warning'>Needs a key</Badge>}
      </span>
    </div>
  )
}

interface FieldsRowProps {
  fields: ComponentTypePanelProps['fields']
  types: ComponentTypePanelProps['types']
  edit: Edit | undefined
}

const FieldsRow = ({ fields, types, edit }: FieldsRowProps) => {
  const [root, restore] = useRestoreFocus()
  const [renaming, setRenaming] = useState<Id>()
  const [adding, setAdding] = useState(false)
  const [checking, setChecking] = useState<Id>()
  const [removing, setRemoving] = useState<Id>()
  const [problem, setProblem] = useState<{ id: Id; text: string }>()
  const busy = useRef(false)
  const mounted = useRef(true)

  useEffect(() => {
    mounted.current = true
    return () => {
      mounted.current = false
    }
  }, [])

  const taken = (text: string) => `The type has a field with the label "${text}".`

  const remove = async (id: Id) => {
    if (busy.current || edit === undefined) {
      return
    }
    busy.current = true
    setRemoving(id)
    setProblem(undefined)
    let outcome: ChangeOutcome
    try {
      outcome = await edit.onRemoveField(id)
    } catch (failure) {
      console.error(failure)
      outcome = { saved: false, reason: FAILED }
    }
    busy.current = false
    if (!mounted.current) {
      return
    }
    setRemoving(undefined)
    if (outcome.saved) {
      setChecking(undefined)
      restore('add')
    } else {
      setProblem({ id, text: outcome.reason })
    }
  }

  return (
    <div ref={root} className='grid gap-2'>
      {fields.length === 0 ?
        'No fields'
      : <ul className='grid gap-2'>
          {fields.map((field) => (
            <li key={field.id} className='grid gap-1.5'>
              {renaming === field.id && edit !== undefined ?
                <LabelForm
                  label={field.label}
                  takenLabels={fields.filter((other) => other.id !== field.id).map((other) => other.label)}
                  takenText={taken}
                  onSave={async (next) => {
                    const outcome = await edit.onRename(next, field.id)
                    if (outcome.saved) {
                      setRenaming(undefined)
                      restore(`rename:${field.id}`)
                    }
                    return outcome
                  }}
                  onCancel={() => {
                    setRenaming(undefined)
                    restore(`rename:${field.id}`)
                  }}
                />
              : <>
                  <span className='font-mono break-words'>{`${field.label} · ${field.type}`}</span>
                  <span className='flex flex-wrap gap-1.5'>
                    <Button
                      variant='quiet'
                      data-focus={`rename:${field.id}`}
                      disabled={edit === undefined}
                      accessibleName={`Rename the field ${field.label}`}
                      onClick={() => {
                        setRenaming(field.id)
                      }}
                    >
                      Rename
                    </Button>
                    <Button
                      variant='quiet'
                      data-focus={`remove:${field.id}`}
                      disabled={edit === undefined}
                      loading={removing === field.id && checking !== field.id}
                      accessibleName={`Remove the field ${field.label}`}
                      onClick={() => {
                        if (field.count.entities + field.count.assets === 0) {
                          void remove(field.id)
                        } else {
                          setProblem(undefined)
                          setChecking(field.id)
                        }
                      }}
                    >
                      Remove
                    </Button>
                  </span>
                </>
              }
              {checking === field.id && (
                <RemoveFieldCheck
                  label={field.label}
                  count={field.count}
                  removing={removing === field.id}
                  {...(problem?.id === field.id && { error: problem.text })}
                  onCancel={() => {
                    setChecking(undefined)
                    setProblem(undefined)
                    restore(`remove:${field.id}`)
                  }}
                  onRemove={() => {
                    void remove(field.id)
                  }}
                />
              )}
              {checking !== field.id && problem?.id === field.id && (
                <p role='alert' className='text-small break-words text-danger-text'>
                  {problem.text}
                </p>
              )}
            </li>
          ))}
        </ul>
      }
      <div>
        <Button
          variant='quiet'
          data-focus='add'
          disabled={edit === undefined}
          onClick={() => {
            setAdding(true)
          }}
        >
          Add field
        </Button>
      </div>
      {adding && edit !== undefined && (
        <FieldForm
          takenLabels={fields.map((field) => field.label)}
          types={types}
          onAdd={async (field) => {
            const outcome = await edit.onAddField(field)
            if (outcome.saved) {
              setAdding(false)
              restore('add')
            }
            return outcome
          }}
          onCancel={() => {
            setAdding(false)
            restore('add')
          }}
        />
      )}
    </div>
  )
}

const BackButton = ({ onBack }: { onBack: () => void }) => (
  <div>
    <Button variant='quiet' onClick={onBack}>
      <span aria-hidden='true' className='mr-1'>
        ‹
      </span>
      Back to the product panel
    </Button>
  </div>
)

/**
 * The panel of a component type: its fields, script, views, and entities, and the tabs for its stored wish and its
 * code. Every text shows as plain text.
 */
export const ComponentTypePanel = ({
  label,
  target,
  fields,
  typeLabels,
  types,
  typeCount,
  edit,
  info,
  faultText,
  entityCount,
  secrets,
  storedSecrets,
  onSaveKey,
  tab,
  onTab,
  box,
  working,
  disabledReason,
  sendLine,
  gone,
  onSend,
  onStop,
  onBack,
}: ComponentTypePanelProps) => {
  const boxRef = useRef<HTMLDivElement>(null)
  const boxHadFocus = useRef(false)
  const previousKey = useRef(box.key)
  const needsKey = storedSecrets.status === 'ready' && secrets.some((name) => !storedSecrets.names.includes(name))

  // The text keeps the focus through a remount of the box.
  useLayoutEffect(() => {
    if (previousKey.current === box.key) {
      return
    }
    previousKey.current = box.key
    if (boxHadFocus.current) {
      boxRef.current?.querySelector('textarea')?.focus()
    }
  }, [box.key])

  if (gone) {
    return (
      <section aria-label={`Component type ${label}`} className={sectionClass}>
        <BackButton onBack={onBack} />
        <ZeroState label='Component type' message={`This component type is not in the ${target}.`} />
      </section>
    )
  }

  return (
    <section aria-label={`Component type ${label}`} className={sectionClass}>
      <BackButton onBack={onBack} />
      <HeadingLine label={label} typeLabels={typeLabels} needsKey={needsKey} edit={edit} />
      <dl className='@container grid gap-2'>
        <Row name='Fields'>
          <FieldsRow fields={fields} types={types} edit={edit} />
        </Row>
        <Row name='Script'>
          <span className='flex flex-wrap items-center gap-x-2 gap-y-1'>
            {info.codePath !== undefined && <span className='font-mono'>{info.codePath}</span>}
            <ScriptStatusBadge status={info.status} />
          </span>
        </Row>
        <Row name='Secrets'>
          <SecretsRow secrets={secrets} problem={info.secretsProblem} stored={storedSecrets} onSaveKey={onSaveKey} />
        </Row>
        <Row name='Views'>
          {info.views.length === 0 ?
            'No views'
          : <List items={info.views.map((entry) => `${entry.name} · ${entry.kind}`)} />}
        </Row>
        <Row name='Used by'>{entityText(entityCount)}</Row>
      </dl>
      {info.status === 'error' && (
        <Callout variant='danger' title='Script error'>
          {faultText}
        </Callout>
      )}
      <Tabs
        label='Component type views'
        items={TABS}
        selected={tab}
        onSelect={(id) => {
          onTab(id as 'wish' | 'code')
        }}
      >
        {tab === 'wish' ?
          <div
            ref={boxRef}
            className='grid gap-2'
            onFocus={() => {
              boxHadFocus.current = true
            }}
            onBlur={(event) => {
              // A removed element gives no real blur.
              if (event.target.isConnected) {
                boxHadFocus.current = false
              }
            }}
          >
            <PromptBox
              key={box.key}
              label='Stored wish'
              placeholder={PLACEHOLDER}
              minLines={2}
              maxLines={8}
              defaultValue={box.draft}
              working={working}
              disabled={disabledReason !== undefined}
              disabledReason={disabledReason}
              onSend={onSend}
              onStop={onStop}
            />
            {info.stored?.by === 'agent' && <p className='text-small text-fg-muted'>The agent wrote this wish.</p>}
            {info.storedProblem !== undefined && (
              <p className='text-small break-words text-danger-text'>{info.storedProblem}</p>
            )}
            {sendLine !== undefined && <p className='text-small break-words text-danger-text'>{sendLine}</p>}
          </div>
        : info.codePath === undefined ?
          <ZeroState label='Code' message='This type has no script. Make a wish in the tab Wish to make one.' />
        : <div className='grid gap-2'>
            <p className='font-mono text-small break-words text-fg-muted'>{info.codePath}</p>
            <pre
              tabIndex={0}
              aria-label={`Code of ${info.codePath}`}
              className='max-h-80 overflow-auto rounded-md border border-line bg-ground p-3 font-mono text-small whitespace-pre text-fg'
            >
              {info.code ?? ''}
            </pre>
          </div>
        }
      </Tabs>
      <RemoveTypeControl
        label={label}
        count={typeCount}
        disabled={edit === undefined}
        onRemove={() => edit?.onRemoveType() ?? Promise.resolve({ saved: false, reason: FAILED })}
      />
    </section>
  )
}
