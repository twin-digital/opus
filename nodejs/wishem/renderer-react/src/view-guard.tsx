import { Component, createElement, isValidElement, type ComponentType, type ErrorInfo, type ReactNode } from 'react'
import type { CollectedView, ViewProps, ViewTable } from './collect-views.js'

export interface ViewErrorBoxProps {
  /**
   * The file name of the view, for example `Note.tsx`.
   */
  file: string
  message: string
}

const MAX_MESSAGE = 300

const firstLine = (message: string): string => {
  const line = message.split('\n', 1)[0] ?? ''
  return line.length > MAX_MESSAGE ? `${line.slice(0, MAX_MESSAGE)}…` : line
}

/**
 * The error box of a page with no toolkit. It uses the system colours of the browser.
 * It is positioned, so that it paints over a view with an absolute position.
 */
const PlainViewError = ({ file, message }: ViewErrorBoxProps) => {
  const title = `The view ${file} cannot be drawn.`
  return (
    <div
      role='group'
      aria-label={title}
      style={{
        position: 'relative',
        margin: 8,
        padding: 8,
        border: '2px solid CanvasText',
        background: 'Canvas',
        color: 'CanvasText',
        font: '1rem system-ui',
        overflowWrap: 'anywhere',
      }}
    >
      <strong>{title}</strong>
      <div>{firstLine(message)}</div>
    </div>
  )
}

type OnFailure = (file: string, message: string) => void

/**
 * The reports of one view: the messages that the guard wrote and the messages that `onFailure` got.
 */
interface Reports {
  file: string
  onFailure: OnFailure | undefined
  /**
   * Message → whether `onFailure` got it.
   */
  reported: Map<string, boolean>
}

const caught = new WeakSet<object>()

/**
 * Whether a boundary of the guard caught the error, so that the guard reported it.
 */
export const isGuardedError = (error: unknown): boolean =>
  typeof error === 'object' && error !== null && caught.has(error)

/**
 * The `onCaughtError` of a root that draws guarded views. It writes each error that no guard reported.
 */
export const reportUnguarded = (error: unknown, info: Pick<ErrorInfo, 'componentStack'>) => {
  if (!isGuardedError(error)) {
    console.error(error, info.componentStack)
  }
}

const fileOf = (sidecar: string): string => `${sidecar.replace(/\.view\.json$/, '')}.tsx`

const notify = (record: Reports) => {
  for (const [message, notified] of record.reported) {
    if (!notified && record.onFailure) {
      record.reported.set(message, true)
      record.onFailure(record.file, message)
    }
  }
}

const report = (record: Reports, message: string) => {
  if (record.reported.has(message)) {
    return
  }
  record.reported.set(message, false)
  console.error(`wishem: the view ${record.file} failed: ${message}`)
  notify(record)
}

const isPlain = (value: object): boolean => {
  const proto: unknown = Object.getPrototypeOf(value)
  return proto === Object.prototype || proto === null
}

/**
 * Whether two prop values stand for the same thing. Arrays, plain objects, and React elements
 * (type, key, props) compare by content, because the renderer makes new picture elements at each draw.
 */
const same = (a: unknown, b: unknown): boolean => {
  if (Object.is(a, b)) {
    return true
  }
  if (typeof a !== 'object' || typeof b !== 'object' || a === null || b === null) {
    return false
  }
  if (Array.isArray(a) || Array.isArray(b)) {
    return Array.isArray(a) && Array.isArray(b) && a.length === b.length && a.every((item, i) => same(item, b[i]))
  }
  if (isValidElement(a) || isValidElement(b)) {
    return isValidElement(a) && isValidElement(b) && a.type === b.type && a.key === b.key && same(a.props, b.props)
  }
  if (!isPlain(a) || !isPlain(b)) {
    return false
  }
  const keys = Object.keys(a)
  return (
    keys.length === Object.keys(b).length &&
    keys.every((key) => Object.hasOwn(b, key) && same((a as ViewProps)[key], (b as ViewProps)[key]))
  )
}

const sameFields = (a: ViewProps, b: ViewProps): boolean => {
  const keys = Object.keys(a).filter((key) => key !== 'wishem')
  const others = Object.keys(b).filter((key) => key !== 'wishem')
  return keys.length === others.length && keys.every((key) => same(a[key], b[key]))
}

interface BoundaryProps {
  record: Reports
  errorBox: ComponentType<ViewErrorBoxProps>
  view: ComponentType<ViewProps>
  fields: ViewProps
}

interface BoundaryState {
  error: unknown
  failed: boolean
  fields: ViewProps
  view: ComponentType<ViewProps>
}

/**
 * Draws the view, and the error box after a throw. It draws the view again when a field prop or the view changes.
 */
class Boundary extends Component<BoundaryProps, BoundaryState> {
  state: BoundaryState = { error: undefined, failed: false, fields: this.props.fields, view: this.props.view }

  static getDerivedStateFromError(error: unknown): Partial<BoundaryState> {
    if (typeof error === 'object' && error !== null) {
      caught.add(error)
    }
    return { error, failed: true }
  }

  static getDerivedStateFromProps(props: BoundaryProps, state: BoundaryState): Partial<BoundaryState> | null {
    if (state.failed && props.view === state.view && sameFields(props.fields, state.fields)) {
      return null
    }
    return { error: undefined, failed: false, fields: props.fields, view: props.view }
  }

  componentDidCatch(error: unknown) {
    report(this.props.record, error instanceof Error ? error.message : String(error))
  }

  render(): ReactNode {
    const { error, failed } = this.state
    if (failed) {
      const { record, errorBox: ErrorBox } = this.props
      return <ErrorBox file={record.file} message={error instanceof Error ? error.message : String(error)} />
    }
    return createElement(this.props.view, this.props.fields)
  }
}

interface Guarded {
  record: Reports
  /**
   * Error box → the entry with the wrapper that shows it.
   */
  entries: WeakMap<ComponentType<ViewErrorBoxProps>, CollectedView>
}

const guarded = new WeakMap<CollectedView, Guarded>()

const guardEntry = (entry: CollectedView, errorBox: ComponentType<ViewErrorBoxProps>) => {
  let known = guarded.get(entry)
  if (!known) {
    const record: Reports = { file: fileOf(entry.sidecar), onFailure: undefined, reported: new Map() }
    known = { record, entries: new WeakMap() }
    guarded.set(entry, known)
  }
  const { record, entries } = known
  let wrapped = entries.get(errorBox)
  if (!wrapped) {
    const Guarded = (props: ViewProps) => (
      <Boundary record={record} errorBox={errorBox} view={entry.view} fields={props} />
    )
    Guarded.displayName = `Guarded(${record.file})`
    wrapped = { ...entry, view: Guarded }
    entries.set(errorBox, wrapped)
  }
  return { record, entry: wrapped }
}

/**
 * Wraps each view of the table in an error boundary. A view that throws shows `errorBox`, and the guard writes
 * one console line for each pair of view file and message. An unchanged entry keeps its wrapper for each `errorBox`.
 * `onFailure` gets each new pair once, also a pair that an earlier call reported.
 */
export const guardViews = (
  table: ViewTable,
  onFailure?: OnFailure,
  errorBox: ComponentType<ViewErrorBoxProps> = PlainViewError,
): ViewTable => {
  const result = new Map<string, CollectedView>()
  for (const [id, entry] of table) {
    const { record, entry: wrapped } = guardEntry(entry, errorBox)
    if (onFailure) {
      record.onFailure = onFailure
      notify(record)
    }
    result.set(id, wrapped)
  }
  return result
}
