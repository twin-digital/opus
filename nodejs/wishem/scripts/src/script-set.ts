import type { ScriptSet } from './types.js'

/**
 * The names of the scripts of `next` whose digest differs from `previous`, or that are new,
 * and the names of the scripts of `previous` that `next` lacks, in the order of the names.
 */
export const changedScripts = (previous: ScriptSet, next: ScriptSet): readonly string[] => {
  const kept = new Set(next.scripts.map(({ name }) => name))
  const changed = next.scripts
    .map(({ name }) => name)
    .filter((name) => !Object.hasOwn(next.digests, name) || previous.digests[name] !== next.digests[name])
  const removed = previous.scripts.map(({ name }) => name).filter((name) => !kept.has(name))
  return [...new Set([...changed, ...removed])].sort()
}
