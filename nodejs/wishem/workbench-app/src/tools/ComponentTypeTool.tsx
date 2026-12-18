import type { Reveal } from '../components/reveal.js'
import { agentInputs, lastTurns, type AgentPart, type WishEntry } from '@thrashplay/wishem-agent/wishes'
import { storeInputs, type CodePart, type Id, type Model, type ProductProblem } from '@thrashplay/wishem-core'
import type { Input } from '@thrashplay/wishem-hub'
import { sendInput, type InputPort } from '@thrashplay/wishem-renderer-react'
import type { UpdatePart } from '@thrashplay/wishem-update'
import type { EditorState } from '@codemirror/state'
import type { NewCodeOutcome, SaveCodeOutcome } from '@thrashplay/wishem-agent'
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { createEditorState } from '../components/CodeEditor.js'
import {
  ComponentTypePanel,
  type CodeEditProps,
  type EditOutcome,
  type NewCodeProps,
  type TypeEditProps,
} from '../components/ComponentTypePanel.js'
import { codeFiles, problemMarks } from '../components/problem-place.js'
import { scriptStatus } from '../components/script-status.js'
import {
  fieldFromDraft,
  fieldLabelError,
  typeLabelError,
  useCount as countUses,
  valueCount,
} from '../components/type-edit.js'
import { outcomeText } from '../outcome-text.js'
import { isDirty, isEditable, type CodeDraft } from './code-drafts.js'
import { clearCodeTab, sessionStore, writeCodeTab, type CodeTab, type CodeTabPending } from './code-tab.js'
import { codeName, missingProps, nameInUse, propNames, validName } from './new-code.js'
import type { PagePort } from './page-port.js'
import { addProps, newCode, saveCode } from './save-code.js'
import { newId } from './new-id.js'
import { faultText, useScriptFault } from './script-fault.js'
import { usePart } from './use-part.js'
import { useSecrets } from './use-secrets.js'
import type { StageState } from './use-stage-link.js'

export interface ComponentTypeToolProps {
  port: PagePort
  /**
   * With no value, the prompt box is disabled.
   */
  input: InputPort | undefined
  /**
   * The stage link of `play`. The fault of the product comes from it.
   */
  stage: StageState
  target: 'product' | 'workbench'
  type: Id
  /**
   * Each selected entity, as `<source>:<id>`.
   */
  selection: readonly string[]
  /**
   * The joined list of the problems of the page.
   */
  problems?: readonly ProductProblem[]
  /**
   * The last go-to of the page from a row of the Problems panel.
   */
  reveal?: Reveal
  /**
   * Closes the panel.
   */
  onClose: () => void
  /**
   * The panel registers `requestClose` here. A close from outside runs `current(next)`: `next` runs at once with no text
   * that is not saved, else after `Leave` of the check.
   */
  closeGuard: { current?: (next: () => void) => void }
  /**
   * The place that a reload of the page kept. The tool starts on the tab `Code` with its file and its status line.
   */
  restore?: CodeTab
  /**
   * A count. Each new value selects the tab `Code` and moves the focus to `New view`, or to the tab `Code`.
   */
  code?: number
}

const NO_PART: AgentPart = { wishes: [], used: [] }
const NO_CODE: CodePart = {}

const savedText = (outcome: Extract<SaveCodeOutcome, { status: 'saved' | 'unchanged' }>): string => {
  if (outcome.checkNote !== undefined) {
    return `Saved. The check did not run: ${outcome.checkNote}`
  }
  const count = outcome.problems.length + outcome.more
  return count === 0 ? 'Saved.' : `Saved. The check found ${count} problem${count === 1 ? '' : 's'}.`
}

const NO_NAME = 'The label gives no file name.'
const BAD_NAME = 'A name starts with a letter and has only letters and digits.'
const PROPS_DRAFT = 'Not added. Save each file first: a change of a view sidecar reloads the page.'
const VIEW_DRAFT = 'Not made. Save each file first: a new view reloads the page.'
const FOLDER = { script: 'scripts', view: 'views' } as const

const madeText = (outcome: Extract<NewCodeOutcome, { status: 'made' }>): string => {
  if (outcome.checkNote !== undefined) {
    return `Made ${outcome.path}. The check did not run: ${outcome.checkNote}`
  }
  const count = outcome.problems.length + outcome.more
  return count === 0 ?
      `Made ${outcome.path}.`
    : `Made ${outcome.path}. The check found ${count} problem${count === 1 ? '' : 's'}.`
}

const isRunning = (entry: WishEntry): boolean => entry.status === 'running' || entry.status === 'stopping'

/**
 * The tool of the component type panel. It reads the parts of its target, sends the wishes and the stops, and keeps
 * the state of the page only: the tab, the send in flight, the refusal line, and the prompt box.
 */
export const ComponentTypeTool = ({
  port,
  input,
  stage,
  target,
  type,
  selection,
  problems,
  reveal,
  onClose,
  closeGuard,
  restore,
  code: codeRequest,
}: ComponentTypeToolProps) => {
  const model = usePart(port, target === 'product' ? 'product' : 'store') as Model | undefined
  const code = (usePart(port, target === 'product' ? 'product-code' : 'code') as CodePart | undefined) ?? NO_CODE
  const part = (usePart(port, 'agent') as AgentPart | undefined) ?? NO_PART
  const secrets = useSecrets()
  const stageFault = useScriptFault(stage)
  const updatePart = usePart(port, 'update') as UpdatePart | undefined
  const fault = target === 'product' ? stageFault : (updatePart?.fault ?? undefined)
  const goTo =
    reveal?.place.kind === 'code' && reveal.place.componentType === type ?
      {
        n: reveal.n,
        file: reveal.place.file,
        line: reveal.place.line,
        severity: reveal.severity,
        message: reveal.message,
      }
    : undefined
  const [tab, setTab] = useState<'wish' | 'code'>(
    goTo === undefined && restore === undefined && codeRequest === undefined ? 'wish' : 'code',
  )
  const [file, setFile] = useState(goTo?.file ?? restore?.file)
  const [focusHeading] = useState(
    () =>
      restore === undefined &&
      codeRequest === undefined &&
      !(
        reveal !== undefined &&
        (reveal.place.kind === 'code' || reveal.place.kind === 'type') &&
        reveal.place.componentType === type
      ),
  )
  const [seenReveal, setSeenReveal] = useState(goTo?.n)
  const [seenCode, setSeenCode] = useState(codeRequest)
  const [sending, setSending] = useState<string>()
  const [sendLine, setSendLine] = useState<string>()
  const [ownWish, setOwnWish] = useState<string>()
  const [sentText, setSentText] = useState('')
  const [box, setBox] = useState<{ key: number; draft: string } | undefined>()
  const [seen, setSeen] = useState<{ working: boolean; stored: string | undefined }>()
  const [making, setMaking] = useState<'script' | 'view'>()
  const [adding, setAdding] = useState(false)
  const [question, setQuestion] = useState<NewCodeProps['question']>()
  const [newStatus, setNewStatus] = useState(restore?.status)
  const [pending, setPending] = useState(restore?.pending)
  const [opened, setOpened] = useState<string>()
  const [focus, setFocus] = useState(restore?.focus)
  const [fromFocus] = useState(restore?.focus !== undefined)
  const [focusKey, setFocusKey] = useState<number>()
  const [focusFile, setFocusFile] = useState(false)
  const calling = useRef(false)
  const busy = useRef(false)
  const wrapper = useRef<HTMLDivElement>(null)

  // The drafts of the open panel: path to draft. `version` makes a render after a change of a draft.
  const drafts = useRef(new Map<string, CodeDraft>())
  const [, setVersion] = useState(0)
  const touch = () => {
    setVersion((value) => value + 1)
  }
  const [outside, setOutside] = useState<string>()
  const [saving, setSaving] = useState(false)
  const [leaving, setLeaving] = useState<readonly string[]>()
  const leavingRef = useRef(leaving)
  leavingRef.current = leaving
  const pendingClose = useRef<() => void>(undefined)
  const savingPath = useRef<string>(undefined)
  const skipped = useRef(new Map<string, string>())

  const info = scriptStatus({ part: code, componentType: type, fault })
  const definition = model?.definitions.find((candidate) => candidate.id === type)
  const stored = info.stored?.text

  // A new go-to of this type shows its tab and its file.
  if (goTo !== undefined && goTo.n !== seenReveal) {
    setSeenReveal(goTo.n)
    setTab('code')
    setFile(goTo.file)
  }

  // A new request of the stage shows the tab `Code`.
  if (codeRequest !== undefined && codeRequest !== seenCode) {
    setSeenCode(codeRequest)
    setTab('code')
  }

  const files = useMemo(() => codeFiles(code, type).map((path) => ({ path, text: code[path] })), [code, type])
  const shownFile = files.some((candidate) => candidate.path === file) ? file : files.at(0)?.path
  if (shownFile !== undefined && !drafts.current.has(shownFile) && isEditable(target, shownFile, code)) {
    drafts.current.set(shownFile, { base: code[shownFile], state: createEditorState(shownFile, code[shownFile]) })
  }

  // A new text of a file with a draft: a clean draft shows it; a dirty draft keeps its text and asks.
  const compareText = (path: string, current: Record<string, string>): boolean => {
    const draft = drafts.current.get(path)
    const text = Object.hasOwn(current, path) ? current[path] : undefined
    if (draft === undefined || text === undefined || text === draft.base) {
      return false
    }
    if (savingPath.current === path) {
      skipped.current.set(path, text)
      return false
    }
    if (draft.state.doc.toString() === text) {
      drafts.current.set(path, { ...draft, base: text })
    } else if (isDirty(draft)) {
      setOutside(path)
    } else {
      drafts.current.set(path, { base: text, state: createEditorState(path, text) })
    }
    return true
  }

  useEffect(() => {
    let changed = false
    // A file that leaves the code part leaves with its draft.
    for (const path of Array.from(drafts.current.keys())) {
      if (!Object.hasOwn(code, path)) {
        drafts.current.delete(path)
        changed = true
      }
    }
    setOutside((previous) => (previous !== undefined && !Object.hasOwn(code, previous) ? undefined : previous))
    const before = leavingRef.current
    const remaining = before?.filter((path) => Object.hasOwn(code, path))
    if (before !== undefined && remaining !== undefined && remaining.length !== before.length) {
      if (remaining.length === 0) {
        const next = pendingClose.current
        pendingClose.current = undefined
        setLeaving(undefined)
        next?.()
      } else {
        setLeaving(remaining)
      }
    }
    for (const path of Array.from(drafts.current.keys())) {
      changed = compareText(path, code) || changed
    }
    if (changed) {
      touch()
    }
  }, [code])

  // The file of a new script or view shows, with the focus in the editor, when the code part holds it.
  useEffect(() => {
    if (opened !== undefined && Object.hasOwn(code, opened)) {
      setOpened(undefined)
      setFocusKey((key) => (key ?? 0) + 1)
    }
  }, [code, opened])

  // A pending view that the part holds is made, also after a reload.
  useEffect(() => {
    if (pending?.kind === 'view' && Object.hasOwn(code, pending.path)) {
      setPending(undefined)
      setNewStatus(`Made ${pending.path}.`)
      setFocus(pending.path)
      setFocusKey((key) => (key ?? 0) + 1)
    }
  }, [code, pending])

  // A panel that starts from a key with `focus` gives the focus to the file after the reload.
  useEffect(() => {
    if (fromFocus && focus !== undefined && Object.hasOwn(code, focus)) {
      setFocus(undefined)
      setFile(focus)
      setFocusKey((key) => (key ?? 0) + 1)
    }
  }, [code, focus, fromFocus])

  // After an add to the prop map, the focus goes to the select `File`, because the callout with the button is gone.
  useEffect(() => {
    if (focusFile && tab === 'code') {
      setFocusFile(false)
      wrapper.current?.querySelector<HTMLElement>('[role="combobox"]')?.focus()
    }
  }, [focusFile, tab])

  // A pending add that the part holds is done, also after a reload.
  useEffect(() => {
    if (pending?.kind !== 'props') {
      return
    }
    const names = propNames(code[pending.path], pending.fields)
    if (names !== undefined) {
      setPending(undefined)
      setNewStatus(`Added to the prop map: ${names.join(', ')}.`)
      setFocusFile(true)
    }
  }, [code, pending])

  const n = goTo?.n
  const markedLine = useMemo(
    () =>
      goTo?.line === undefined || goTo.file !== shownFile ?
        undefined
      : { line: goTo.line, severity: goTo.severity, message: goTo.message },
    // The mark follows the go-to, not the object.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [n, shownFile],
  )
  const codeMark =
    target === 'product' && problems !== undefined ?
      problemMarks(problems, { product: model, code }).types.get(type)
    : undefined

  const shownDraft = shownFile === undefined ? undefined : drafts.current.get(shownFile)
  const setDraft = (path: string, draft: CodeDraft) => {
    drafts.current.set(path, draft)
    touch()
  }
  const saveShown = async () => {
    const draft = shownDraft
    if (shownFile === undefined || draft === undefined || savingPath.current !== undefined) {
      return
    }
    const path = shownFile
    const text = draft.state.doc.toString()
    savingPath.current = path
    skipped.current.delete(path)
    setSaving(true)
    const outcome = await saveCode({ target, path, code: text, base: draft.base })
    savingPath.current = undefined
    setSaving(false)
    const current = drafts.current.get(path)
    if (current === undefined) {
      return
    }
    if (outcome.status === 'changed') {
      setOutside(path)
    } else if (outcome.status === 'refused') {
      setDraft(path, { ...current, note: `Not saved. ${outcome.text}` })
    } else {
      setOutside((previous) => (previous === path ? undefined : previous))
      setDraft(path, {
        ...current,
        base: text,
        problems: outcome.problems,
        more: outcome.more,
        note: savedText(outcome),
      })
      // A text that landed during the save is compared again.
      const landed = skipped.current.get(path)
      if (landed !== undefined && compareText(path, { [path]: landed })) {
        touch()
      }
    }
  }
  const takeText = (path: string, keep: boolean) => {
    const draft = drafts.current.get(path)
    const text = Object.hasOwn(code, path) ? code[path] : undefined
    setOutside(undefined)
    if (draft === undefined || text === undefined) {
      return
    }
    setDraft(path, keep ? { ...draft, base: text } : { base: text, state: createEditorState(path, text) })
  }
  const dirtyPaths = Array.from(drafts.current)
    .filter(([, draft]) => isDirty(draft))
    .map(([path]) => path)

  // The key `wishem.codeTab` keeps the place of the tab `Code` through a reload of the page.
  const placeFile = pending?.kind === 'view' ? pending.path : shownFile
  const place: CodeTab = {
    target,
    type,
    ...(placeFile !== undefined && { file: placeFile }),
    ...(newStatus !== undefined && { status: newStatus }),
    ...(pending !== undefined && { pending }),
    ...(focus !== undefined && { focus }),
  }
  useEffect(() => {
    if (tab === 'code') {
      writeCodeTab(sessionStore(), place)
    } else {
      clearCodeTab(sessionStore())
    }
    // `place` is made of the listed values.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tab, shownFile, newStatus, pending, focus, target, type])
  useEffect(
    () => () => {
      clearCodeTab(sessionStore())
    },
    [],
  )

  const call = async (kind: 'script' | 'view', name: string) => {
    if (calling.current) {
      return
    }
    if (kind === 'view' && dirtyPaths.length > 0) {
      setNewStatus(VIEW_DRAFT)
      return
    }
    calling.current = true
    setMaking(kind)
    setQuestion(undefined)
    setNewStatus(undefined)
    if (kind === 'view') {
      const wait: CodeTabPending = { kind: 'view', path: `views/${name}.tsx` }
      writeCodeTab(sessionStore(), { target, type, file: wait.path, pending: wait })
      setPending(wait)
    }
    const outcome = await newCode({ kind, componentType: type, name })
    calling.current = false
    setMaking(undefined)
    setPending(undefined)
    if (outcome.status === 'made') {
      setNewStatus(madeText(outcome))
      setFile(outcome.path)
      setOpened(outcome.path)
      if (kind === 'view') {
        setFocus(outcome.path)
      }
    } else if (outcome.status === 'name-used') {
      setQuestion({ kind, name, error: outcome.text })
    } else {
      setNewStatus(`Not made. ${outcome.text}`)
    }
  }
  const startNew = (kind: 'script' | 'view') => {
    if (making !== undefined || adding || definition === undefined) {
      return
    }
    const name = codeName(definition.label)
    if (name === undefined) {
      setQuestion({ kind, name: '', error: NO_NAME })
    } else if (nameInUse(code, FOLDER[kind], name)) {
      setQuestion({ kind, name, error: `The name ${name} is in use in the ${FOLDER[kind]} folder.` })
    } else {
      void call(kind, name)
    }
  }
  const add = async () => {
    const missing = target === 'product' ? missingProps(code, shownFile, definition) : undefined
    if (calling.current || missing === undefined) {
      return
    }
    const { sidecar } = missing
    if (sidecar.startsWith('views/') && dirtyPaths.length > 0) {
      setNewStatus(PROPS_DRAFT)
      return
    }
    const fields = missing.fields.map((field) => field.id)
    calling.current = true
    setAdding(true)
    setNewStatus(undefined)
    if (sidecar.startsWith('views/')) {
      const wait: CodeTabPending = { kind: 'props', path: sidecar, fields }
      writeCodeTab(sessionStore(), {
        target,
        type,
        ...(shownFile !== undefined && { file: shownFile }),
        pending: wait,
      })
      setPending(wait)
    }
    const outcome = await addProps({ path: sidecar, fields })
    calling.current = false
    setAdding(false)
    setPending(undefined)
    if (outcome.status === 'added') {
      setNewStatus(`Added to the prop map: ${outcome.names.join(', ')}.`)
    } else if (outcome.status === 'refused') {
      setNewStatus(`Not added. ${outcome.text}`)
    }
  }
  const create = () => {
    if (question === undefined) {
      return
    }
    const { kind, name } = question
    if (!validName(name)) {
      setQuestion({ kind, name, error: BAD_NAME })
    } else if (nameInUse(code, FOLDER[kind], name)) {
      setQuestion({ kind, name, error: `The name ${name} is in use in the ${FOLDER[kind]} folder.` })
    } else {
      void call(kind, name)
    }
  }
  const missing = target === 'product' ? missingProps(code, shownFile, definition) : undefined
  const newCodeProps: NewCodeProps | undefined =
    target === 'product' && definition !== undefined ?
      {
        adding,
        ...(missing !== undefined && {
          missing: { sidecar: missing.sidecar, labels: missing.fields.map((field) => field.label) },
        }),
        onAdd: () => {
          void add()
        },
        script: info.status === 'none',
        view: info.views.length === 0,
        ...(making !== undefined && { making }),
        ...(question !== undefined && { question }),
        ...(newStatus !== undefined && { status: newStatus }),
        onNew: startNew,
        onName: (name) => {
          setQuestion((current) => current && { kind: current.kind, name })
        },
        onCreate: create,
        onCancel: () => {
          setQuestion(undefined)
        },
      }
    : undefined
  const requestClose = (next: () => void) => {
    if (dirtyPaths.length === 0) {
      next()
      return
    }
    pendingClose.current = next
    setLeaving(dirtyPaths)
  }
  const requestRef = useRef(requestClose)
  requestRef.current = requestClose
  const hasDirty = dirtyPaths.length > 0

  // Page closes the panel through this ref.
  useEffect(() => {
    closeGuard.current = (next) => {
      requestRef.current(next)
    }
    return () => {
      closeGuard.current = undefined
    }
  }, [closeGuard])

  // A reload or a close of the page asks while a file has text that is not saved.
  useEffect(() => {
    if (!hasDirty) {
      return
    }
    const ask = (event: BeforeUnloadEvent) => {
      event.preventDefault()
    }
    window.addEventListener('beforeunload', ask)
    return () => {
      window.removeEventListener('beforeunload', ask)
    }
  }, [hasDirty])

  const codeEdit: CodeEditProps = {
    ...(shownDraft !== undefined && { draft: shownDraft }),
    dirty: dirtyPaths,
    saving,
    ...(shownDraft?.note !== undefined && { status: shownDraft.note }),
    ...(outside !== undefined && { outside }),
    onChange: (state: EditorState) => {
      if (shownFile !== undefined && shownDraft !== undefined) {
        setDraft(shownFile, { ...shownDraft, state })
      }
    },
    onSave: () => {
      void saveShown()
    },
    onKeep: () => {
      if (outside !== undefined) {
        takeText(outside, true)
      }
    },
    onLoad: () => {
      if (outside !== undefined) {
        takeText(outside, false)
      }
    },
    ...(focusKey !== undefined && { focusKey }),
    onFocused: () => {
      setFocusKey(undefined)
    },
    ...(leaving !== undefined && { leaveCheck: leaving }),
    onLeave: () => {
      const next = pendingClose.current
      pendingClose.current = undefined
      setLeaving(undefined)
      next?.()
    },
    onStay: () => {
      pendingClose.current = undefined
      setLeaving(undefined)
    },
  }

  const isHere = (entry: WishEntry): boolean =>
    entry.place.kind === 'component-type' && entry.place.target === target && entry.place.componentType === type
  // After the panel opens again, a running wish of this panel is the own wish.
  const own =
    part.wishes.find((entry) => entry.wish === ownWish) ??
    part.wishes.find((entry) => isRunning(entry) && isHere(entry))
  const sentInPart = sending !== undefined && part.wishes.some((entry) => entry.wish === sending)
  const inFlight = sending !== undefined && !sentInPart
  const working = inFlight || (own !== undefined && isRunning(own))
  const other = !working && part.wishes.some(isRunning)

  // The send ends when the part holds its entry.
  if (sentInPart) {
    setSending(undefined)
  }

  // The box shows the stored wish at the end of an own wish and at each change of the stored wish while idle.
  const current = box ?? { key: 0, draft: stored ?? '' }
  if (seen === undefined) {
    setSeen({ working, stored })
  } else if (seen.working !== working || seen.stored !== stored) {
    setSeen({ working, stored })
    if (!working && (seen.working || seen.stored !== stored)) {
      setBox({ key: current.key + 1, draft: stored ?? sentText })
    }
  }

  // A request of the stage moves the focus to `New view`, or to the tab `Code`.
  useLayoutEffect(() => {
    if (codeRequest !== undefined) {
      const root = wrapper.current
      const target =
        root?.querySelector<HTMLElement>('[data-new-view]') ??
        Array.from(root?.querySelectorAll<HTMLElement>('[role="tab"]') ?? []).find(
          (candidate) => candidate.textContent === 'Code',
        )
      target?.focus()
    }
  }, [codeRequest])

  // The heading of the panel takes the focus when the panel opens, but not for a go-to.
  useLayoutEffect(() => {
    if (focusHeading) {
      const root = wrapper.current
      ;(root?.querySelector<HTMLElement>('h2') ?? root?.querySelector<HTMLElement>('button'))?.focus()
    }
  }, [focusHeading])

  const send = async (text: string) => {
    if (busy.current) {
      return
    }
    busy.current = true
    const wish = `wish-${crypto.randomUUID()}`
    setSending(wish)
    setOwnWish(wish)
    setSentText(text)
    setSendLine(undefined)
    const outcome = await sendInput(
      input,
      agentInputs.wish({
        wish,
        text,
        place: { kind: 'component-type', target, componentType: type },
        selection: [...selection],
        turns: lastTurns(part),
      }),
    )
    busy.current = false
    if (!outcome.ok) {
      setSending(undefined)
      setSendLine(`Not sent. ${outcomeText(outcome, 'the wishes')}`)
      setBox({ key: current.key + 1, draft: text })
      setSeen((previous) => previous && { ...previous, working: false })
    }
  }

  const stop = () => {
    if (own !== undefined) {
      void sendInput(input, agentInputs.stop(own.wish))
    }
  }

  const inputs = storeInputs(target === 'product' ? 'product' : 'store')
  const sendEdit = async (message: Input): Promise<EditOutcome> => {
    const outcome = await sendInput(input, message)
    return outcome.ok ? { ok: true } : { ok: false, reason: outcomeText(outcome, 'the fields') }
  }
  const edit: TypeEditProps['edit'] =
    input === undefined || definition === undefined ?
      undefined
    : {
        rename: (label) => sendEdit(inputs.setComponentTypeLabel({ componentType: type, label })),
        remove: async () => {
          const outcome = await sendEdit(inputs.removeComponentType({ componentType: type }))
          if (outcome.ok) {
            onClose()
          }
          return outcome
        },
        labelError: (label) => (model === undefined ? undefined : typeLabelError(label, model, type)),
        uses: model === undefined ? { entities: 0, assets: 0 } : countUses(model, type),
        addField: (draft) => {
          const made = fieldFromDraft(draft, definition, newId('fld'))
          return made.ok ?
              sendEdit(inputs.addField({ componentType: type, field: made.field }))
            : Promise.resolve({ ok: false, reason: made.error })
        },
        renameField: (field, label) => sendEdit(inputs.setFieldLabel({ componentType: type, field, label })),
        removeField: (field) => sendEdit(inputs.removeField({ componentType: type, field })),
        fieldLabelError: (label, self) => fieldLabelError(label, definition, self),
        values: (field) => (model === undefined ? { entities: 0, assets: 0 } : valueCount(model, type, field)),
      }

  const disabledReason =
    input === undefined ? 'Not connected'
    : other ? 'A wish runs.'
    : undefined

  return (
    <div ref={wrapper} className='flex h-full min-h-0 flex-col'>
      <ComponentTypePanel
        label={definition?.label ?? type}
        target={target}
        fields={(definition?.fields ?? []).map((field) => ({ id: field.id, label: field.label, type: field.type }))}
        assetTypes={(model?.definitions ?? []).map((candidate) => ({ id: candidate.id, label: candidate.label }))}
        {...(edit !== undefined && { edit })}
        info={info}
        {...(info.status === 'error' && fault !== undefined && { faultText: faultText(fault) })}
        entityCount={
          model?.entities.filter((entity) => entity.components.some((component) => component.type === type)).length ?? 0
        }
        secrets={info.secrets}
        storedSecrets={{
          status: secrets.status,
          names: secrets.names,
          ...(secrets.error !== undefined && { error: secrets.error }),
        }}
        onSaveKey={secrets.save}
        files={files}
        file={shownFile}
        onFile={setFile}
        codeEdit={codeEdit}
        {...(newCodeProps !== undefined && { newCode: newCodeProps })}
        {...(markedLine !== undefined && { markedLine })}
        {...(codeMark !== undefined && { codeMark })}
        tab={tab}
        onTab={setTab}
        box={current}
        working={working}
        {...(disabledReason !== undefined && { disabledReason })}
        {...(sendLine !== undefined && { sendLine })}
        gone={definition === undefined}
        onSend={(text) => {
          void send(text)
        }}
        onStop={stop}
        onBack={() => {
          requestClose(onClose)
        }}
      />
    </div>
  )
}
