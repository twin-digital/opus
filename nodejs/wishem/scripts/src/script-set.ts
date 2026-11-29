import type { ScriptSet } from './types.js'

/** The names of the scripts of `next` whose digest differs from `previous`, or that are new, in the order of the names. */
export const changedScripts = (previous: ScriptSet, next: ScriptSet): readonly string[] =>
  next.scripts
    .map(({ name }) => name)
    .filter((name) => !Object.hasOwn(next.digests, name) || previous.digests[name] !== next.digests[name])
    .sort()
