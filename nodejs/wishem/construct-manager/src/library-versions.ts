import type { ScriptDigests, ScriptLibrary } from '@thrashplay/wishem-update'

/**
 * The digests of each version of the library.
 */
export const versionsOf = (library: ScriptLibrary): [number, ScriptDigests][] =>
  Array.from({ length: library.latest }, (_, index) => index + 1).flatMap((version) => {
    const held = library.digestsOf?.(version) ?? library.get(version)
    return held === undefined ? [] : [[version, { digest: held.digest, digests: held.digests }]]
  })
