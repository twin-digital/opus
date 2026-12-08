import type { ScriptSet } from '@thrashplay/wishem-scripts'

/**
 * The script sets that a process loaded, by version. A library only grows.
 */
export interface ScriptLibrary {
  /**
   * The last version.
   */
  readonly latest: number
  get(version: number): ScriptSet | undefined
  /**
   * Adds a set and gives its version.
   */
  add(set: ScriptSet): number
  /**
   * The digests of an earlier version of a restart library.
   */
  digestsOf?(version: number): ScriptDigests | undefined
}

/**
 * The digests of a script set: the digest of the set and the digest of each script.
 */
export type ScriptDigests = Pick<ScriptSet, 'digest' | 'digests'>

const frozen = (set: ScriptSet): ScriptSet =>
  Object.freeze({
    scripts: Object.freeze([...set.scripts]),
    digests: Object.freeze({ ...set.digests }),
    digest: set.digest,
  })

const libraryOf = (kept: Map<number, ScriptSet>, last: number): ScriptLibrary => {
  let latest = last
  return {
    get latest() {
      return latest
    },
    get: (version) => kept.get(version),
    add: (set) => {
      latest += 1
      kept.set(latest, frozen(set))
      return latest
    },
  }
}

/**
 * A library of chosen versions. A version that the map does not hold has no set, also below `latest`.
 * The version 1 gets an empty set with the digest `""` when the map has no version 1.
 * An added set gets the version after `latest`.
 */
export const createVersionLibrary = (sets: ReadonlyMap<number, ScriptSet>): ScriptLibrary => {
  const kept = new Map<number, ScriptSet>([...sets].map(([version, set]) => [version, frozen(set)]))
  if (!kept.has(1)) {
    kept.set(1, frozen({ scripts: [], digests: {}, digest: '' }))
  }
  return libraryOf(kept, Math.max(...kept.keys()))
}

/**
 * The library of a process that starts again. It holds each earlier version only by its digests.
 * `set` gets the last earlier version with its digest, else the version after the last earlier version.
 * `latest` is the highest version, so `get(latest)` is `undefined` when `set` has a lower version.
 */
export const createRestartLibrary = (earlier: ReadonlyMap<number, ScriptDigests>, set: ScriptSet): ScriptLibrary => {
  const kept = new Map(earlier)
  const last = Math.max(0, ...kept.keys())
  const same = [...kept].filter(([, digests]) => digests.digest === set.digest).map(([version]) => version)
  const version = same.length === 0 ? last + 1 : Math.max(...same)
  const library = libraryOf(new Map([[version, frozen(set)]]), Math.max(last, version))
  // A spread copies the value of the getter `latest`.
  return Object.assign(library, { digestsOf: (wanted: number) => kept.get(wanted) })
}

/**
 * The first set gets the version 1.
 */
export const createScriptLibrary = (first: ScriptSet): ScriptLibrary => {
  const sets: ScriptSet[] = [frozen(first)]
  return {
    get latest() {
      return sets.length
    },
    get: (version) => sets[version - 1],
    add: (set) => sets.push(frozen(set)),
  }
}
