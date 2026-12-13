import { guardViews as guardWith, type ViewProps, type ViewTable } from '@thrashplay/wishem-renderer-react'
import type { CollectedView } from '@thrashplay/wishem-renderer-react'
import { useEffect, useRef, type ComponentType } from 'react'
import { ViewError, type ViewErrorProps } from './components/ViewError.js'
import type { ViewFailures } from './view-failures.js'

export { isGuardedError, reportUnguarded } from '@thrashplay/wishem-renderer-react'

const made = new WeakSet<object>()

/**
 * A view that throws `message` at each draw. The guard shows `ViewError` for it.
 * The `file` is the view file of the failed entry.
 */
export const failedView = (file: string, message: string): ComponentType<ViewProps> => {
  const FailedView = (): never => {
    throw new Error(message)
  }
  FailedView.displayName = `FailedView(${file})`
  made.add(FailedView)
  return FailedView
}

/**
 * Whether `failedView` made the view.
 */
export const isFailedView = (view: unknown): boolean => typeof view === 'function' && made.has(view)

/**
 * The table of the page: each view of `project` replaces the view of `builtIn` for its component type.
 */
export const mergeViews = (builtIn: ViewTable, project: ViewTable): ViewTable => new Map([...builtIn, ...project])

type OnFailure = (file: string, message: string) => void

const firstLine = (message: string): string => message.split('\n', 1)[0] ?? ''

/**
 * The error box of one component type. While it shows, its boundary is in the error state, and the list holds the
 * failure of the boundary.
 */
const failureBox = (failures: ViewFailures, componentType: string): ComponentType<ViewErrorProps> => {
  const FailureBox = (props: ViewErrorProps) => {
    const owner = useRef({})
    const { file, message } = props
    useEffect(() => {
      failures.add(owner.current, { file, componentType, message: firstLine(message) })
    }, [file, message])
    useEffect(
      () => () => {
        failures.remove(owner.current)
      },
      [],
    )
    return <ViewError {...props} />
  }
  FailureBox.displayName = `FailureBox(${componentType})`
  return FailureBox
}

const boxes = new WeakMap<ViewFailures, Map<string, ComponentType<ViewErrorProps>>>()

const boxOf = (failures: ViewFailures, componentType: string): ComponentType<ViewErrorProps> => {
  let known = boxes.get(failures)
  if (!known) {
    known = new Map()
    boxes.set(failures, known)
  }
  let box = known.get(componentType)
  if (!box) {
    box = failureBox(failures, componentType)
    known.set(componentType, box)
  }
  return box
}

/**
 * `guardViews` of the renderer, with `ViewError` of the catalog. With `failures`, each boundary that shows
 * `ViewError` holds one failure in the list, except the view of a `failedView`.
 */
export const guardViews = (table: ViewTable, onFailure?: OnFailure, failures?: ViewFailures): ViewTable => {
  if (!failures) {
    return guardWith(table, onFailure, ViewError)
  }
  const result = new Map<string, CollectedView>()
  for (const [id, entry] of table) {
    const box = isFailedView(entry.view) ? ViewError : boxOf(failures, entry.componentType)
    const guarded = guardWith(new Map([[id, entry]]), onFailure, box).get(id)
    if (guarded) {
      result.set(id, guarded)
    }
  }
  return result
}
