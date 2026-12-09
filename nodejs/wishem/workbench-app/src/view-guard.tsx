import { guardViews as guardWith, type ViewProps, type ViewTable } from '@thrashplay/wishem-renderer-react'
import type { ComponentType } from 'react'
import { ViewError } from './components/ViewError.js'

export { isGuardedError, reportUnguarded } from '@thrashplay/wishem-renderer-react'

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

/**
 * `guardViews` of the renderer, with `ViewError` of the catalog.
 */
export const guardViews = (table: ViewTable, onFailure?: (file: string, message: string) => void): ViewTable =>
  guardWith(table, onFailure, ViewError)
