import { changedScripts } from '@thrashplay/wishem-scripts'
import type { LoadedScript } from '@thrashplay/wishem-scripts'
import type { ScriptDigests } from '@thrashplay/wishem-update'

/**
 * The names of the scripts that differ between two versions that are known by their digests.
 */
export const changedDigests = (previous: ScriptDigests | undefined, next: ScriptDigests): readonly string[] => {
  // `changedScripts` reads only the names and the digests.
  const set = ({ digest, digests }: ScriptDigests) => ({
    digest,
    digests,
    scripts: Object.keys(digests).map((name) => ({ name }) as LoadedScript),
  })
  return changedScripts(set(previous ?? { digest: '', digests: {} }), set(next))
}
