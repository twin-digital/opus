import type { ScriptSet } from '@thrashplay/wishem-scripts'

/** The script sets that a process loaded, by version. A library only grows. */
export interface ScriptLibrary {
  /** The last version. */
  readonly latest: number
  get(version: number): ScriptSet | undefined
  /** Adds a set and gives its version. */
  add(set: ScriptSet): number
}

const frozen = (set: ScriptSet): ScriptSet =>
  Object.freeze({
    scripts: Object.freeze(set.scripts.map((script) => script)),
    digests: Object.freeze({ ...set.digests }),
    digest: set.digest,
  })

/** The first set gets the version 1. */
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
