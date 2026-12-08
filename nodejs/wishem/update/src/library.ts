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
}

const frozen = (set: ScriptSet): ScriptSet =>
  Object.freeze({
    scripts: Object.freeze([...set.scripts]),
    digests: Object.freeze({ ...set.digests }),
    digest: set.digest,
  })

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
  let latest = Math.max(...kept.keys())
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
