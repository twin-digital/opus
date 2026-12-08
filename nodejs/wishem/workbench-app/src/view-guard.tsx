import type { CollectedView, ViewProps, ViewTable } from '@thrashplay/wishem-renderer-react'
import { Component, createElement, isValidElement, type ComponentType, type ReactNode } from 'react'
import { ViewError } from './components/ViewError.js'

/**
 * A view that throws `message` at each draw. The guard shows `ViewError` for it.
 * The `file` is the view file of the failed entry.
 */
export const failedView = (file: string, message: string): ComponentType<ViewProps> => {
  const FailedView = (): never => {
    throw new Error(message)
  }
  FailedView.displayName = `FailedView(${file})`
  return FailedView
}

/**
 * The table of the page: each view of `project` replaces the view of `builtIn` for its component type.
 */
export const mergeViews = (builtIn: ViewTable, project: ViewTable): ViewTable => new Map([...builtIn, ...project])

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
 * Draws the view, and `ViewError` after a throw. It draws the view again when a field prop or the view changes.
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
      return (
        <ViewError file={this.props.record.file} message={error instanceof Error ? error.message : String(error)} />
      )
    }
    return createElement(this.props.view, this.props.fields)
  }
}

interface Guarded {
  record: Reports
  entry: CollectedView
}

const guarded = new WeakMap<CollectedView, Guarded>()

const guardEntry = (entry: CollectedView): Guarded => {
  const known = guarded.get(entry)
  if (known) {
    return known
  }
  const record: Reports = { file: fileOf(entry.sidecar), onFailure: undefined, reported: new Map() }
  const Guarded = (props: ViewProps) => <Boundary record={record} view={entry.view} fields={props} />
  Guarded.displayName = `Guarded(${record.file})`
  const made = { record, entry: { ...entry, view: Guarded } }
  guarded.set(entry, made)
  return made
}

/**
 * Wraps each view of the table in an error boundary. A view that throws shows `ViewError`, and the guard writes
 * one console line for each pair of view file and message. An entry that did not change keeps its wrapper.
 * `onFailure` gets each new pair once, also a pair that an earlier call reported.
 */
export const guardViews = (table: ViewTable, onFailure?: OnFailure): ViewTable => {
  const result = new Map<string, CollectedView>()
  for (const [id, entry] of table) {
    const { record, entry: wrapped } = guardEntry(entry)
    if (onFailure) {
      record.onFailure = onFailure
      notify(record)
    }
    result.set(id, wrapped)
  }
  return result
}
