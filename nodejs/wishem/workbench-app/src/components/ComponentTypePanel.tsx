import { useLayoutEffect, useRef, useState, type ReactNode } from 'react'
import type { Id, FieldType } from '@thrashplay/wishem-core'
import { Button, Badge, Callout, Spinner, Tabs, type TabItem, ZeroState } from '@thrashplay/wishem-ui'
import { FieldEditor, type RunSend } from './FieldEditor.js'
import { TypeHeader } from './TypeHeader.js'
import { PromptBox } from './PromptBox.js'
import { SecretKeyForm } from './SecretKeyForm.js'
import { ScriptStatusBadge } from './ScriptStatusBadge.js'
import type { ScriptInfo } from './script-status.js'
import type { FieldDraft, OwnerCount } from './type-edit.js'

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

export type EditOutcome = { ok: true } | { ok: false; reason: string }

export interface TypeEditProps {
  fields: readonly { id: Id; label: string; type: FieldType }[]
  /**
   * The component types of the model, for the select `Asset type`.
   */
  assetTypes: readonly { id: Id; label: string }[]
  /**
   * With no value, each edit control is disabled.
   */
  edit?: {
    rename: (label: string) => Promise<EditOutcome>
    remove: () => Promise<EditOutcome>
    /**
     * The check of a type label against the other types of the model.
     */
    labelError: (label: string) => string | undefined
    /**
     * The entities and assets with a component of the type, from the model of the target.
     */
    uses: OwnerCount
    addField: (draft: FieldDraft) => Promise<EditOutcome>
    renameField: (field: Id, label: string) => Promise<EditOutcome>
    removeField: (field: Id) => Promise<EditOutcome>
    /**
     * The check of a field label against the fields of the type. `self` is the field that gets the label.
     */
    fieldLabelError: (label: string, self?: Id) => string | undefined
    /**
     * The entities and assets with a value for the field, from the model of the target.
     */
    values: (field: Id) => OwnerCount
  }
}

export interface ComponentTypePanelProps extends TypeEditProps {
  label: string
  target: 'product' | 'workbench'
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
      {problem !== undefined && (
        <p data-shown-error='' className='text-small break-words text-danger-text'>
          {problem}
        </p>
      )}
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
  assetTypes,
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
  const [sending, setSending] = useState<string>()
  const sendLock = useRef(false)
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

  // One send runs at a time. `done` and the end of the send share one render.
  const run: RunSend = (key, send, done) => {
    if (sendLock.current) {
      return false
    }
    sendLock.current = true
    setSending(key)
    void send().then((outcome) => {
      sendLock.current = false
      done(outcome)
      setSending(undefined)
    })
    return true
  }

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
      <TypeHeader
        label={label}
        codePath={info.codePath}
        edit={edit}
        sending={sending}
        run={run}
        badges={
          <>
            <Badge>Component type</Badge>
            {needsKey && <Badge variant='warning'>Needs a key</Badge>}
          </>
        }
      />
      <dl className='@container grid gap-2'>
        <Row name='Fields'>
          <FieldEditor fields={fields} assetTypes={assetTypes} edit={edit} sending={sending} run={run} />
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
              <p data-shown-error='' className='text-small break-words text-danger-text'>
                {info.storedProblem}
              </p>
            )}
            {sendLine !== undefined && (
              <p data-shown-error='' className='text-small break-words text-danger-text'>
                {sendLine}
              </p>
            )}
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
    </section>
  )
}
