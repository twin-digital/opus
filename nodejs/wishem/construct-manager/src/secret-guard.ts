import { inspect } from 'node:util'

interface Entry {
  name: string
  forms: readonly string[]
  buffers: readonly Buffer[]
}

/**
 * The check of the text, the result, and the bytes of a task process against the values that it got.
 */
export interface SecretGuard {
  /**
   * Adds the values by name. A value stays in the guard for the life of the guard.
   */
  add(values: Readonly<Record<string, string>>): void
  /**
   * The name of the first value (sorted order of the names) that `text` holds in one of its forms, or `undefined`.
   */
  found(text: string): string | undefined
  /**
   * Replaces each form of each value in `text` with `[secret <name>]`, the longest form first.
   */
  mask(text: string): string
  /**
   * The name of the first value that a key, a string, or the text of a number of `result` holds. It never recurses.
   */
  resultHolds(result: unknown): string | undefined
  /**
   * The name of the first value whose UTF-8 bytes `data` holds.
   */
  bytesHold(data: Uint8Array): string | undefined
}

/**
 * The URL-encoded form of the value. A value with a lone surrogate has none.
 */
const urlFormsOf = (value: string): string[] => {
  try {
    return [encodeURIComponent(value)]
  } catch {
    return []
  }
}

/**
 * The value, its URL-encoded form, its JSON-escaped form, and its inspect form (the text of `util.inspect` with no
 * quote character at each end), with no copy of a form.
 */
const formsOf = (value: string): string[] => {
  const forms = [value]
  for (const form of [
    ...urlFormsOf(value),
    JSON.stringify(value).slice(1, -1),
    inspect(value, { maxStringLength: Infinity }).slice(1, -1),
  ]) {
    if (!forms.includes(form)) {
      forms.push(form)
    }
  }
  return forms
}

const escapeRegExp = (text: string): string => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')

const isPlain = (value: object): boolean => {
  const prototype = Object.getPrototypeOf(value) as unknown
  return prototype === Object.prototype || prototype === null
}

/**
 * Makes the guard of one task process. The guard keeps one entry for each value, with the name that comes first in the
 * sorted order of the names. For each value it also checks the URL-encoded form, the JSON-escaped form, and the inspect form. A hit on a
 * form names the secret of the value.
 */
export const createSecretGuard = (): SecretGuard => {
  const names = new Map<string, string>()
  let entries: Entry[] = []
  let masker: { pattern: RegExp; names: ReadonlyMap<string, string> } | undefined

  const rebuild = (): void => {
    entries = [...names.entries()]
      .sort(([, a], [, b]) =>
        a < b ? -1
        : a > b ? 1
        : 0,
      )
      .map(([value, name]) => {
        const forms = formsOf(value)
        return { name, forms, buffers: forms.map((form) => Buffer.from(form, 'utf8')) }
      })
    const byForm = new Map<string, string>()
    for (const entry of [...entries].reverse()) {
      for (const form of entry.forms) {
        byForm.set(form, entry.name)
      }
    }
    const longestFirst = [...byForm.keys()].sort((a, b) => b.length - a.length)
    masker =
      longestFirst.length === 0 ?
        undefined
      : { pattern: new RegExp(longestFirst.map(escapeRegExp).join('|'), 'g'), names: byForm }
  }

  const found = (text: string): string | undefined =>
    entries.find((entry) => entry.forms.some((form) => text.includes(form)))?.name

  return {
    add: (values) => {
      for (const [name, value] of Object.entries(values)) {
        if (typeof value !== 'string' || value.length === 0) {
          continue
        }
        const known = names.get(value)
        if (known === undefined || name < known) {
          names.set(value, name)
        }
      }
      rebuild()
    },
    found,
    mask: (text) => {
      const current = masker
      return current === undefined ? text : (
          text.replace(current.pattern, (form) => `[secret ${current.names.get(form) ?? ''}]`)
        )
    },
    resultHolds: (result) => {
      const stack: unknown[] = [result]
      const seen = new Set<object>()
      while (stack.length > 0) {
        const node = stack.pop()
        if (typeof node === 'string' || typeof node === 'number') {
          const name = found(String(node))
          if (name !== undefined) {
            return name
          }
        } else if (typeof node === 'object' && node !== null && !seen.has(node)) {
          seen.add(node)
          if (Array.isArray(node)) {
            for (const child of node as unknown[]) {
              stack.push(child)
            }
          } else if (isPlain(node)) {
            for (const [key, child] of Object.entries(node)) {
              const name = found(key)
              if (name !== undefined) {
                return name
              }
              stack.push(child)
            }
          }
        }
      }
      return undefined
    },
    bytesHold: (data) => {
      const bytes = Buffer.from(data.buffer, data.byteOffset, data.byteLength)
      return entries.find((entry) => entry.buffers.some((buffer) => bytes.includes(buffer)))?.name
    },
  }
}
