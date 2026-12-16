import { nameOf, typeLabels } from '@thrashplay/wishem-core'
import type { Id } from '@thrashplay/wishem-core'

export { nameOf, typeLabels }

/**
 * The file name of the path with no folder and no last extension: `iron-ring` for `assets/iron-ring.png`.
 */
export const fileStem = (path: string): string | undefined => {
  const file = path.slice(path.lastIndexOf('/') + 1)
  const dot = file.lastIndexOf('.')
  const stem = dot > 0 ? file.slice(0, dot) : file
  return stem === '' ? undefined : stem
}

/**
 * The first 10 characters of the ID.
 */
export const shortId = (id: Id): string => id.slice(0, 10)
