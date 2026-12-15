import type { Id } from '@thrashplay/wishem-core'
import type { ToolTab } from './workbench-tabs.js'

export const SEEN_TOOLS_KEY = 'wishem.workbench.tools'

/**
 * The seen IDs of the session. Never throws: a storage that throws, or a value that is not an array of strings, gives
 * `undefined`.
 */
export const readSeenTools = (storage: Pick<Storage, 'getItem'> | undefined): readonly Id[] | undefined => {
  try {
    const value: unknown = JSON.parse(storage?.getItem(SEEN_TOOLS_KEY) ?? 'null')
    return Array.isArray(value) && value.every((id) => typeof id === 'string') ? value : undefined
  } catch {
    return undefined
  }
}

/**
 * Never throws.
 */
export const writeSeenTools = (storage: Pick<Storage, 'setItem'> | undefined, ids: readonly Id[]): void => {
  try {
    storage?.setItem(SEEN_TOOLS_KEY, JSON.stringify(ids))
  } catch {
    // The storage refuses (quota, security).
  }
}

/**
 * The seen list after a change of the tool tabs, and the new tab to select.
 * With no `seen` (the first load of the session), each entity of the model is seen.
 */
export const nextSeenTools = (
  tools: readonly ToolTab[],
  seen: readonly Id[] | undefined,
  entityIds: readonly Id[],
): { seen: readonly Id[]; select: Id | undefined } => {
  if (seen === undefined) {
    return { seen: entityIds, select: undefined }
  }
  const known = new Set(seen)
  const present = new Set(entityIds)
  const added = tools.map((tool) => tool.id).filter((id) => !known.has(id))
  return { seen: [...seen.filter((id) => present.has(id)), ...added], select: added.at(-1) }
}
