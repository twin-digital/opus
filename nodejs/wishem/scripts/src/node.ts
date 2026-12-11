import { checkScripts } from './check.js'
import { codeDigests, digestScriptFiles, readScriptDigests, readScriptFiles } from './digests.js'
import { nextLoadToken, readScriptSources, type ProductProcess } from './read-sources.js'
import { inScript } from './script-errors.js'
import type { LoadedScript, ScriptSet } from './types.js'

export { codeDigests, digestScriptFiles, readScriptDigests, readScriptSources }
export type { ProductProcess, ReadScriptSourcesOptions } from './read-sources.js'
export type { ScriptDigests } from './digests.js'
export {
  ensurePackageFolders,
  installedVersions,
  isStorePackageFolder,
  linkWarning,
  missingPackages,
  outsideLinks,
  packageFolderOf,
  packageNameOf,
  packageReadPaths,
  packagesStamp,
  linkedVersions,
  packagesForNewProcess,
  recordLinkedVersions,
  READ_PATHS_LIMIT,
  scriptPackages,
  sidePackageFolders,
} from './packages.js'
export type { PackageLink, ScriptPackages, ScriptSide, SideReadPaths } from './packages.js'
export { watchScripts } from './watch.js'
export type { ScriptsWatch, WatchScriptsOptions } from './watch.js'

/**
 * The digests are those of the content that the load read, also when a file changes during the load.
 * Takes the next token of the load counter, also when it fails. Rejects with a `ScriptError`.
 */
export const loadScriptSet = async (
  folder: string,
  options: { productProcess?: ProductProcess } = {},
): Promise<ScriptSet> => {
  const token = nextLoadToken()
  const files = await readScriptFiles(folder)
  const sources = await readScriptSources(folder, {
    token,
    productProcess: options.productProcess,
    onRead: (file, content) => {
      files[file] = content
    },
  })
  const scripts = checkScripts(sources, { inScript: (source, body) => inScript(source.scope ?? source, body) })
  return { scripts, ...digestScriptFiles(files) }
}

/**
 * `(await loadScriptSet(folder)).scripts`. Rejects with a `ScriptError`.
 */
export const loadScripts = async (
  folder: string,
  options: { productProcess?: ProductProcess } = {},
): Promise<readonly LoadedScript[]> => (await loadScriptSet(folder, options)).scripts
