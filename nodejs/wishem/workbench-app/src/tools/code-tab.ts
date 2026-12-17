import type { Id } from '@thrashplay/wishem-core'

export const CODE_TAB_KEY = 'wishem.codeTab'

/**
 * The write that a reload can cut short. The open page replaces it with `status`.
 */
export type CodeTabPending = { kind: 'view'; path: string } | { kind: 'props'; path: string; fields: readonly Id[] }

/**
 * The place of the tab `Code` of a component type panel, kept in the session storage through a reload.
 */
export interface CodeTab {
  target: 'product' | 'workbench'
  type: Id
  file?: string
  status?: string
  pending?: CodeTabPending
  /**
   * The path that gets the focus of the editor after the reload.
   */
  focus?: string
}

const isText = (value: unknown): value is string => typeof value === 'string'

const pendingOf = (value: unknown): CodeTabPending | undefined | false => {
  if (value === undefined) {
    return undefined
  }
  if (typeof value !== 'object' || value === null) {
    return false
  }
  const { kind, path, fields } = value as Record<string, unknown>
  if (!isText(path)) {
    return false
  }
  if (kind === 'view') {
    return { kind, path }
  }
  return kind === 'props' && Array.isArray(fields) && fields.every(isText) ? { kind, path, fields } : false
}

/**
 * Reads the key. A missing key, a value that is not correct, and a storage that throws give `undefined`.
 */
export const readCodeTab = (storage: Storage | undefined): CodeTab | undefined => {
  try {
    const text = storage?.getItem(CODE_TAB_KEY)
    if (text === null || text === undefined) {
      return undefined
    }
    const value: unknown = JSON.parse(text)
    if (typeof value !== 'object' || value === null || Array.isArray(value)) {
      return undefined
    }
    const { target, type, file, status, pending, focus } = value as Record<string, unknown>
    const made = pendingOf(pending)
    if (
      (target !== 'product' && target !== 'workbench') ||
      !isText(type) ||
      (file !== undefined && !isText(file)) ||
      (status !== undefined && !isText(status)) ||
      (focus !== undefined && !isText(focus)) ||
      made === false
    ) {
      return undefined
    }
    return {
      target,
      type,
      ...(file !== undefined && { file }),
      ...(status !== undefined && { status }),
      ...(made !== undefined && { pending: made }),
      ...(focus !== undefined && { focus }),
    }
  } catch {
    return undefined
  }
}

export const writeCodeTab = (storage: Storage | undefined, value: CodeTab): void => {
  try {
    storage?.setItem(CODE_TAB_KEY, JSON.stringify(value))
  } catch {
    // A storage that is full or closed keeps no place.
  }
}

export const clearCodeTab = (storage: Storage | undefined): void => {
  try {
    storage?.removeItem(CODE_TAB_KEY)
  } catch {
    // A storage that is closed keeps no place.
  }
}

/**
 * The session storage of the browser tab, or `undefined` when the browser refuses it.
 */
export const sessionStore = (): Storage | undefined => {
  try {
    return window.sessionStorage
  } catch {
    return undefined
  }
}
