import type { EditorState } from '@codemirror/state'
import { useLayoutEffect, useRef, useState, type KeyboardEvent, type ReactNode } from 'react'
import type { CodeProblem } from '@thrashplay/wishem-agent'
import type { Id, FieldType, ProblemSeverity } from '@thrashplay/wishem-core'
import {
  Button,
  Badge,
  Callout,
  Field,
  Select,
  Spinner,
  Tabs,
  TextInput,
  type TabItem,
  ZeroState,
} from '@thrashplay/wishem-ui'
import type { CodeDraft } from '../tools/code-drafts.js'
import { CodeEditor } from './CodeEditor.js'
import { FieldEditor, type RunSend } from './FieldEditor.js'
import { TypeHeader } from './TypeHeader.js'
import { PromptBox } from './PromptBox.js'
import { SecretKeyForm } from './SecretKeyForm.js'
import { ScriptStatusBadge } from './ScriptStatusBadge.js'
import type { MarkSeverity } from './problem-place.js'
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

/**
 * The edit of the tab `Code`. With no value, each file shows read-only.
 */
export interface CodeEditProps {
  /**
   * With a value, the shown file shows in the editor.
   */
  draft?: CodeDraft
  /**
   * The paths with text that is not saved.
   */
  dirty: readonly string[]
  saving: boolean
  /**
   * The status line of the last save.
   */
  status?: string
  /**
   * The path of the message of a change outside the editor.
   */
  outside?: string
  onChange: (state: EditorState) => void
  onSave: () => void
  onKeep: () => void
  onLoad: () => void
  /**
   * The paths that the check before a close names. With a value, the panel shows the check.
   */
  leaveCheck?: readonly string[]
  onLeave: () => void
  onStay: () => void
  /**
   * A value moves the focus into the editor, then the panel calls `onFocused`.
   */
  focusKey?: number
  onFocused?: () => void
}

/**
 * The controls `New script` and `New view` of the tab `Code`, for a type of the product.
 */
export interface NewCodeProps {
  /**
   * Shows `New script`.
   */
  script: boolean
  /**
   * Shows `New view`.
   */
  view: boolean
  /**
   * The kind of the call that runs. Its button is busy, and both buttons are disabled.
   */
  making?: 'script' | 'view'
  /**
   * The question for a name. A new question takes the focus in `Name`.
   */
  question?: { kind: 'script' | 'view'; name: string; error?: string }
  /**
   * The status line of the controls.
   */
  status?: string
  /**
   * The sidecar and the labels of the fields with no prop. The panel shows the callout `Add to the prop map`.
   */
  missing?: { sidecar: string; labels: readonly string[] }
  /**
   * The add runs. The button of the callout is busy and disabled.
   */
  adding: boolean
  onNew: (kind: 'script' | 'view') => void
  onName: (name: string) => void
  onCreate: () => void
  onCancel: () => void
  onAdd: () => void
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
  /**
   * The code files of the type, path to text, in the order of the select `File`. The tab `Code` reads them.
   */
  files: readonly { path: string; text: string }[]
  /**
   * The path of the shown file. A path that is not in `files` shows the first file.
   */
  file: string | undefined
  onFile: (path: string) => void
  codeEdit?: CodeEditProps
  /**
   * The controls `New script` and `New view`. A type of the workbench has none.
   */
  newCode?: NewCodeProps
  /**
   * The line to mark in the shown file, with the text `Line <n>: <message>` below the code.
   */
  markedLine?: {
    line: number
    severity: ProblemSeverity
    message: string
    /**
     * With `false`, the line does not scroll into view. The style guide uses it, so the page does not jump.
     */
    scroll?: boolean
  }
  /**
   * The badge in the tab `Code`.
   */
  codeMark?: MarkSeverity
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

const WISH_TAB: TabItem = { id: 'wish', label: 'Wish' }

const codeTab = (mark: MarkSeverity | undefined): TabItem => ({
  id: 'code',
  label: 'Code',
  ...(mark !== undefined && {
    after: <Badge variant={mark === 'error' ? 'danger' : 'warning'}>{mark === 'error' ? 'Error' : 'Warning'}</Badge>,
  }),
})

const LINE_BORDER: Readonly<Record<ProblemSeverity, string>> = {
  error: 'border-danger-text',
  warning: 'border-warning-text',
  message: 'border-info-text',
}

/**
 * The lines of a text. A final newline ends the last line and starts none.
 */
const linesOf = (text: string): string[] => {
  const lines = text.split('\n')
  return lines.length > 1 && lines.at(-1) === '' ? lines.slice(0, -1) : lines
}

const KIND_LABEL = { script: 'New script', view: 'New view' } as const

const NewCodeControls = ({ newCode }: { newCode: NewCodeProps }) => {
  const root = useRef<HTMLDivElement>(null)
  const { question, making, status, missing, adding } = newCode
  const asked = question !== undefined
  const error = question?.error

  // A new question, and a new error line, take the focus in `Name`.
  useLayoutEffect(() => {
    if (asked) {
      root.current?.querySelector<HTMLInputElement>('[data-new-name]')?.focus({ preventScroll: true })
    }
  }, [asked, question?.kind, error])

  const cancel = () => {
    const kind = question?.kind
    newCode.onCancel()
    if (kind !== undefined) {
      root.current?.querySelector<HTMLElement>(`[data-new-kind="${kind}"]`)?.focus()
    }
  }

  const buttons = (['script', 'view'] as const).filter((kind) => newCode[kind])
  if (buttons.length === 0 && !asked && status === undefined && missing === undefined) {
    return null
  }
  return (
    <div ref={root} className='grid gap-2'>
      {buttons.length > 0 && (
        <div className='flex flex-wrap gap-2'>
          {buttons.map((kind) => (
            <Button
              key={kind}
              variant='maker'
              data-new-kind={kind}
              data-new-view={kind === 'view' ? '' : undefined}
              loading={making === kind}
              disabled={making !== undefined}
              onClick={() => {
                newCode.onNew(kind)
              }}
            >
              {making === kind ? 'Making…' : KIND_LABEL[kind]}
            </Button>
          ))}
        </div>
      )}
      {question !== undefined && (
        <div
          className='grid gap-2'
          onKeyDown={(event) => {
            if (event.key === 'Escape') {
              event.preventDefault()
              event.stopPropagation()
              cancel()
            }
          }}
        >
          <Field label='Name' {...(error !== undefined && { error })}>
            <TextInput
              data-new-name=''
              value={question.name}
              autoComplete='off'
              spellCheck={false}
              onChange={(event) => {
                newCode.onName(event.target.value)
              }}
              onKeyDown={(event) => {
                if (event.key === 'Enter') {
                  event.preventDefault()
                  newCode.onCreate()
                }
              }}
            />
          </Field>
          <div className='flex flex-wrap gap-2'>
            <Button variant='maker' onClick={newCode.onCreate}>
              Create
            </Button>
            <Button onClick={cancel}>Cancel</Button>
          </div>
        </div>
      )}
      <p role='status' data-new-status='' className='text-small break-words text-fg empty:hidden'>
        {status}
      </p>
      {missing !== undefined && (
        <div data-new-props=''>
          <Callout variant='info'>
            <p className='mb-2'>
              The prop map of {missing.sidecar} has no prop for {missing.labels.join(', ')}.
            </p>
            <Button variant='maker' loading={adding} disabled={adding} onClick={newCode.onAdd}>
              Add to the prop map
            </Button>
          </Callout>
        </div>
      )}
    </div>
  )
}

interface CodeFileProps {
  files: readonly { path: string; text: string }[]
  file: string | undefined
  onFile: (path: string) => void
  markedLine: ComponentTypePanelProps['markedLine']
  codeEdit: CodeEditProps | undefined
  newCode: NewCodeProps | undefined
}

const problemText = (problem: CodeProblem): string => {
  const place =
    problem.line === undefined ? ''
    : problem.column === undefined ? `Line ${problem.line}: `
    : `Line ${problem.line}, column ${problem.column}: `
  return `${place}${problem.code === undefined ? '' : `${problem.code} `}${problem.message}`
}

const moreText = (count: number): string => `${count} more problem${count === 1 ? '' : 's'}`

const NOT_SAVED = ' (not saved)'

const CodeFile = ({ files, file, onFile, markedLine, codeEdit, newCode }: CodeFileProps) => {
  const shown = files.find((candidate) => candidate.path === file) ?? files[0]
  const lines = linesOf(shown.text)
  const marked = markedLine !== undefined && markedLine.line >= 1 && markedLine.line <= lines.length
  const markRef = useRef<HTMLElement>(null)
  const draft = codeEdit?.draft
  const dirty = codeEdit?.dirty ?? []
  const editing = codeEdit !== undefined && draft !== undefined

  // The marked line scrolls into view when the mark, or the shown file, changes.
  useLayoutEffect(() => {
    const mark = markRef.current
    if (mark && markedLine?.scroll !== false && 'scrollIntoView' in mark) {
      mark.scrollIntoView({ block: 'center' })
    }
  }, [markedLine, shown.path, marked])

  // Ctrl+S or Cmd+S never opens the save dialog of the browser; the editor handles its own key.
  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if (!(event.ctrlKey || event.metaKey) || event.altKey || event.key.toLowerCase() !== 's') {
      return
    }
    const handled = event.defaultPrevented
    event.preventDefault()
    if (!handled && editing && !codeEdit.saving) {
      codeEdit.onSave()
    }
  }

  const pathLine = (
    <p className='flex flex-wrap items-center gap-x-2 gap-y-1 font-mono text-small break-words text-fg-muted'>
      {shown.path}
      {dirty.includes(shown.path) && <Badge variant='warning'>Not saved</Badge>}
    </p>
  )

  return (
    <div className='flex min-h-0 flex-1 flex-col gap-2' onKeyDown={onKeyDown}>
      {newCode !== undefined && <NewCodeControls newCode={newCode} />}
      {files.length >= 2 && (
        <Field label='File'>
          <Select
            options={files.map(({ path }) => ({
              value: path,
              label: dirty.includes(path) ? `${path}${NOT_SAVED}` : path,
            }))}
            value={shown.path}
            onChange={onFile}
          />
        </Field>
      )}
      {(files.length < 2 || editing) && pathLine}
      {editing ?
        <div className='min-h-[calc(15*1.225rem+1rem)] flex-1 overflow-hidden rounded-md border border-line'>
          <CodeEditor
            path={shown.path}
            state={draft.state}
            onChange={codeEdit.onChange}
            onSave={codeEdit.onSave}
            {...(codeEdit.focusKey !== undefined && { focusKey: codeEdit.focusKey })}
            {...(codeEdit.onFocused !== undefined && { onFocused: codeEdit.onFocused })}
            {...(draft.problems !== undefined && { problems: draft.problems })}
            {...(marked && { markedLine: { line: markedLine.line, severity: markedLine.severity } })}
          />
        </div>
      : <pre
          tabIndex={0}
          aria-label={`Code of ${shown.path}`}
          className='max-h-80 overflow-auto rounded-md border border-line bg-ground py-3 font-mono text-small text-fg'
        >
          <span className='block w-max min-w-full'>
            {lines.map((text, index) => {
              const number = index + 1
              const isMarked = marked && markedLine.line === number
              const Line = isMarked ? 'mark' : 'span'
              return (
                <Line
                  key={number}
                  data-line={number}
                  {...(isMarked && { ref: markRef })}
                  className={
                    isMarked ?
                      `flex border-s-2 bg-surface text-fg ${LINE_BORDER[markedLine.severity]}`
                    : 'flex border-s-2 border-transparent'
                  }
                >
                  <span aria-hidden='true' className='w-12 shrink-0 pe-3 text-end text-fg-muted select-none'>
                    {number}
                  </span>
                  <span className='pe-3 whitespace-pre'>{text}</span>
                </Line>
              )
            })}
          </span>
        </pre>
      }
      {markedLine !== undefined && (
        <p data-line-note='' className='text-small break-words text-fg'>
          {marked ?
            `Line ${markedLine.line}: ${markedLine.message}`
          : `Line ${markedLine.line} is not in the file now.`}
        </p>
      )}
      {editing && (
        <>
          <p className='text-small text-fg-muted'>Ctrl+S saves. Esc, then Tab, leaves the editor.</p>
          <div className='flex flex-wrap items-center gap-x-3 gap-y-2'>
            <Button variant='maker' disabled={codeEdit.saving} onClick={codeEdit.onSave}>
              Save
            </Button>
            <p role='status' data-code-status='' className='text-small break-words text-fg'>
              {codeEdit.status}
            </p>
          </div>
          {draft.problems !== undefined && (draft.problems.length > 0 || (draft.more ?? 0) > 0) && (
            <div className='grid gap-1'>
              <p className='text-small font-medium text-fg'>Problems of the last save</p>
              <ul data-code-problems='' className='grid gap-1 text-small break-words text-fg'>
                {draft.problems.map((problem, index) => (
                  <li key={index}>{problemText(problem)}</li>
                ))}
                {(draft.more ?? 0) > 0 && <li>{moreText(draft.more ?? 0)}</li>}
              </ul>
            </div>
          )}
          {codeEdit.outside !== undefined && (
            <Callout variant='warning'>
              <p className='break-words'>{codeEdit.outside} changed outside the editor.</p>
              <div className='mt-2 flex flex-wrap gap-2'>
                <Button onClick={codeEdit.onKeep}>Keep my text</Button>
                <Button onClick={codeEdit.onLoad}>Load the file</Button>
              </div>
            </Callout>
          )}
        </>
      )}
    </div>
  )
}

const PLACEHOLDER = 'Describe what this component type does.'

const entityText = (count: number): string =>
  count === 0 ? 'No entity'
  : count === 1 ? '1 entity'
  : `${count} entities`

const sectionClass = 'flex min-h-0 flex-1 flex-col gap-3 bg-surface p-4'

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

const BackButton = ({ onBack, codeEdit }: { onBack: () => void; codeEdit: CodeEditProps | undefined }) => {
  const root = useRef<HTMLDivElement>(null)
  const checking = codeEdit?.leaveCheck !== undefined
  const wasChecking = useRef(false)

  // The check takes the focus when it shows. At its end, the focus goes back to `Back`.
  useLayoutEffect(() => {
    if (checking && !wasChecking.current) {
      root.current?.querySelector<HTMLElement>('[data-leave-stay]')?.focus()
    } else if (!checking && wasChecking.current) {
      root.current?.querySelector<HTMLElement>('[data-back]')?.focus()
    }
    wasChecking.current = checking
  }, [checking])

  return (
    <div ref={root} className='grid gap-2'>
      <div>
        <Button variant='quiet' data-back='' onClick={onBack}>
          <span aria-hidden='true' className='mr-1'>
            ‹
          </span>
          Back to the product panel
        </Button>
      </div>
      {codeEdit?.leaveCheck !== undefined && (
        <div data-leave-check=''>
          <Callout variant='warning' title='Leave with text that is not saved?'>
            <div className='mt-1 grid gap-2'>
              <p className='text-small break-words'>
                {codeEdit.leaveCheck.join(', ')} {codeEdit.leaveCheck.length === 1 ? 'has' : 'have'} text that is not
                saved.
              </p>
              <div className='flex flex-wrap justify-end gap-2'>
                <Button variant='danger' onClick={codeEdit.onLeave}>
                  Leave
                </Button>
                <Button data-leave-stay='' onClick={codeEdit.onStay}>
                  Cancel
                </Button>
              </div>
            </div>
          </Callout>
        </div>
      )}
    </div>
  )
}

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
  files,
  file,
  onFile,
  codeEdit,
  newCode,
  markedLine,
  codeMark,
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
        <BackButton onBack={onBack} codeEdit={codeEdit} />
        <ZeroState label='Component type' message={`This component type is not in the ${target}.`} />
      </section>
    )
  }

  return (
    <section aria-label={`Component type ${label}`} className={sectionClass}>
      <BackButton onBack={onBack} codeEdit={codeEdit} />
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
      <dl className='@container grid shrink-0 gap-2'>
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
        items={[WISH_TAB, codeTab(codeMark)]}
        selected={tab}
        fill
        onSelect={(id) => {
          onTab(id as 'wish' | 'code')
        }}
        panels={{
          wish:
            tab === 'wish' ?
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
            : null,
          code:
            tab !== 'code' ? null
            : files.length === 0 ?
              <div className='grid gap-3'>
                <ZeroState label='Code' message='This type has no script and no view.' />
                {target === 'product' && (
                  <p className='text-center text-small text-fg-muted'>
                    Select New script or New view to make one, or make a wish in the tab Wish.
                  </p>
                )}
                {newCode !== undefined && <NewCodeControls newCode={newCode} />}
              </div>
            : <CodeFile
                files={files}
                file={file}
                onFile={onFile}
                markedLine={markedLine}
                codeEdit={codeEdit}
                newCode={newCode}
              />,
        }}
      />
    </section>
  )
}
