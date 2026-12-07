import { checkScripts } from './check.js'
import { codeDigests, digestScriptFiles, readScriptDigests } from './digests.js'
import { nextLoadToken, readScriptSources } from './read-sources.js'
import { inScript } from './script-errors.js'
import type { LoadedScript, ScriptSet } from './types.js'

export { codeDigests, digestScriptFiles, readScriptDigests, readScriptSources }
export type { ReadScriptSourcesOptions } from './read-sources.js'
export type { ScriptDigests } from './digests.js'
export {
  ensurePackageFolders,
  installedVersions,
  isStorePackageFolder,
  linkWarning,
  outsideLinks,
  packageFolderOf,
  packageNameOf,
  packageReadPaths,
  packagesStamp,
  scriptPackages,
  sidePackageFolders,
} from './packages.js'
export type { PackageLink, ScriptPackages, ScriptSide } from './packages.js'
export { watchScripts } from './watch.js'
export type { ScriptsWatch, WatchScriptsOptions } from './watch.js'

/**
 * Takes the next token of the load counter, also when it fails. Rejects with a `ScriptError`.
 */
export const loadScriptSet = async (folder: string): Promise<ScriptSet> => {
  const token = nextLoadToken()
  const { digests, digest } = await readScriptDigests(folder)
  const scripts = checkScripts(await readScriptSources(folder, { token }), {
    inScript: (source, body) => inScript(source.scope ?? source, body),
  })
  return { scripts, digests, digest }
}

/**
 * `(await loadScriptSet(folder)).scripts`. Rejects with a `ScriptError`.
 */
export const loadScripts = async (folder: string): Promise<readonly LoadedScript[]> =>
  (await loadScriptSet(folder)).scripts
