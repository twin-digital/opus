/**
 * The changes of one object or array of a part. A reader applies `n`, then `d`, then `p`, then `s`.
 */
export interface Patch {
  /**
   * Array only: the new length.
   */
  n?: number
  /**
   * Object only: the keys to remove.
   */
  d?: string[]
  /**
   * A patch for each child that is an object or an array.
   */
  p?: Record<string, Patch>
  /**
   * The new value of each key or index.
   */
  s?: Record<string, unknown>
}

/**
 * A patch that does not apply to its target.
 */
export class PatchError extends Error {
  override readonly name = 'PatchError'
}

type Fields = Record<string, unknown>

type Entry<Value> = [string, Value]

interface Changes {
  readonly n: number | undefined
  readonly d: ReadonlySet<string> | undefined
  readonly p: ReadonlyMap<string, unknown>
  readonly s: ReadonlyMap<string, unknown>
}

const PATCH_KEYS: readonly string[] = ['n', 'd', 'p', 's']
const INDEX = /^(0|[1-9]\d*)$/
const DIGITS = /^\d+$/

const isFields = (value: unknown): value is Fields =>
  typeof value === 'object' && value !== null && !Array.isArray(value)

const isNotFinite = (value: unknown) => typeof value === 'number' && !Number.isFinite(value)

const keysOf = (value: Fields) => Object.keys(value).filter((key) => value[key] !== undefined)

const toPatch = (n: number | undefined, d: string[], p: Entry<Patch>[], s: Entry<unknown>[]): Patch | undefined => {
  const patch: Patch = {
    ...(n !== undefined && { n }),
    ...(d.length > 0 && { d }),
    ...(p.length > 0 && { p: Object.fromEntries(p) }),
    ...(s.length > 0 && { s: Object.fromEntries(s) }),
  }
  return Object.keys(patch).length > 0 ? patch : undefined
}

const compareChild = (key: string, before: unknown, after: unknown, p: Entry<Patch>[], s: Entry<unknown>[]) => {
  const change = diffValue(before, after)
  if (change === 'whole') {
    s.push([key, after])
  } else if (change !== undefined) {
    p.push([key, change])
  }
}

const diffArrays = (before: readonly unknown[], after: readonly unknown[]) => {
  const p: Entry<Patch>[] = []
  const s: Entry<unknown>[] = []
  after.forEach((value, index) => {
    if (index < before.length) {
      compareChild(String(index), before[index], value, p, s)
    } else {
      s.push([String(index), value])
    }
  })
  return toPatch(before.length === after.length ? undefined : after.length, [], p, s)
}

const diffFields = (before: Fields, after: Fields) => {
  const oldKeys = keysOf(before)
  const newKeys = keysOf(after)
  const inOld = new Set(oldKeys)
  const inNew = new Set(newKeys)
  const kept = oldKeys.filter((key) => inNew.has(key))
  const added = newKeys.filter((key) => !inOld.has(key))
  // A patch keeps the order of the old keys and puts each new key at the end.
  if ([...kept, ...added].some((key, index) => key !== newKeys[index]) || added.some((key) => DIGITS.test(key))) {
    return 'whole'
  }
  const p: Entry<Patch>[] = []
  const s: Entry<unknown>[] = []
  for (const key of kept) {
    compareChild(key, before[key], after[key], p, s)
  }
  for (const key of added) {
    s.push([key, after[key]])
  }
  return toPatch(
    undefined,
    oldKeys.filter((key) => !inNew.has(key)),
    p,
    s,
  )
}

/**
 * Compares two values of a part.
 * Gives `undefined` for equal values, and `'whole'` when a patch cannot give `after`.
 *
 * ```ts
 * diffValue({ x: 1, y: 2 }, { x: 5, y: 2 }) // { s: { x: 5 } }
 * ```
 */
export const diffValue = (before: unknown, after: unknown): Patch | 'whole' | undefined => {
  if (before === after || (isNotFinite(before) && isNotFinite(after))) {
    return undefined
  }
  if (Array.isArray(before) && Array.isArray(after)) {
    return diffArrays(before, after)
  }
  if (isFields(before) && isFields(after)) {
    return diffFields(before, after)
  }
  return 'whole'
}

const readEntries = (patch: Fields, key: 'p' | 's') => {
  if (!Object.hasOwn(patch, key)) {
    return new Map<string, unknown>()
  }
  const value = patch[key]
  if (!isFields(value)) {
    throw new PatchError(`The key "${key}" of a patch is not an object.`)
  }
  return new Map(Object.entries(value))
}

const readLength = (patch: Fields) => {
  if (!Object.hasOwn(patch, 'n')) {
    return undefined
  }
  const { n } = patch
  if (typeof n !== 'number' || !Number.isSafeInteger(n) || n < 0) {
    throw new PatchError('The key "n" of a patch is not an integer from 0 to 2^53 - 1.')
  }
  return n
}

const readRemoved = (patch: Fields) => {
  if (!Object.hasOwn(patch, 'd')) {
    return undefined
  }
  const { d } = patch
  if (!Array.isArray(d) || !d.every((key) => typeof key === 'string')) {
    throw new PatchError('The key "d" of a patch is not a list of texts.')
  }
  const removed = new Set(d)
  if (removed.size !== d.length) {
    throw new PatchError('The key "d" of a patch repeats a key.')
  }
  return removed
}

const readPatch = (patch: unknown): Changes => {
  if (!isFields(patch)) {
    throw new PatchError('A patch is not an object.')
  }
  const keys = Object.keys(patch)
  if (keys.length === 0 || !keys.every((key) => PATCH_KEYS.includes(key))) {
    throw new PatchError('A patch is empty or has an unknown key.')
  }
  const changes = {
    n: readLength(patch),
    d: readRemoved(patch),
    p: readEntries(patch, 'p'),
    s: readEntries(patch, 's'),
  }
  const named = [...(changes.d ?? []), ...changes.p.keys(), ...changes.s.keys()]
  if (new Set(named).size !== named.length) {
    throw new PatchError('A patch has one key in two of "d", "p", and "s".')
  }
  return changes
}

const deepFreeze = <T>(value: T): T => {
  if (typeof value === 'object' && value !== null && !Object.isFrozen(value)) {
    Object.freeze(value)
    Object.values(value).forEach(deepFreeze)
  }
  return value
}

const applyToArray = (target: readonly unknown[], { n, d, p, s }: Changes) => {
  if (d !== undefined) {
    throw new PatchError('A patch removes keys of an array.')
  }
  const length = n ?? target.length
  const toIndex = (key: string, limit: number) => {
    if (!INDEX.test(key) || Number(key) >= limit) {
      throw new PatchError(`A patch has the index "${key}" that the array does not have.`)
    }
    return Number(key)
  }
  // The count finds a hole with no loop to `n`, which can be very large.
  const filled = [...s.keys()].filter((key) => toIndex(key, length) >= target.length).length
  if (filled !== Math.max(0, length - target.length)) {
    throw new PatchError('A patch leaves a hole in an array.')
  }
  const next = target.slice(0, length)
  for (const [key, patch] of p) {
    const index = toIndex(key, Math.min(length, target.length))
    next[index] = applyPatch(next[index], patch)
  }
  for (const [key, value] of s) {
    next[toIndex(key, length)] = deepFreeze(value)
  }
  return Object.freeze(next)
}

const applyToFields = (target: Fields, { n, d = new Set<string>(), p, s }: Changes) => {
  if (n !== undefined) {
    throw new PatchError('A patch gives a length to an object.')
  }
  for (const key of [...d, ...p.keys()]) {
    if (!Object.hasOwn(target, key)) {
      throw new PatchError(`A patch has the key "${key}" that the object does not have.`)
    }
  }
  const change = ([key, value]: Entry<unknown>): Entry<unknown> => {
    if (p.has(key)) {
      return [key, applyPatch(value, p.get(key))]
    }
    return [key, s.has(key) ? deepFreeze(s.get(key)) : value]
  }
  const kept = Object.entries(target)
    .filter(([key]) => !d.has(key))
    .map(change)
  const added = [...s].filter(([key]) => !Object.hasOwn(target, key)).map(change)
  // An assignment to the key `__proto__` sets the prototype, so the object comes from its entries.
  return Object.freeze(Object.fromEntries([...kept, ...added]))
}

/**
 * Gives a new frozen value with the changes of a patch. Does not change `value`.
 * Each object and array with no change stays the same object.
 * Throws a `PatchError` for a patch that does not apply to `value`.
 *
 * ```ts
 * applyPatch({ x: 1, y: 2 }, { s: { x: 5 } }) // { x: 5, y: 2 }
 * ```
 */
export const applyPatch = (value: unknown, patch: unknown): unknown => {
  const changes = readPatch(patch)
  if (Array.isArray(value)) {
    return applyToArray(value, changes)
  }
  if (isFields(value)) {
    return applyToFields(value, changes)
  }
  throw new PatchError('The target of a patch is not an object or an array.')
}
