import { checkScripts } from './check.js'
import { codeHash } from './code-hash.js'
import {
  clashProblem,
  codeDigests,
  digestLoadFiles,
  digestScriptFiles,
  readScriptDigests,
  readScriptFiles,
} from './digests.js'
import { nextLoadToken, readScriptSources, type ProductProcess, type ReadScriptSourcesOptions } from './read-sources.js'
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

export interface LoadScriptsOptions {
  productProcess?: ProductProcess
  /**
   * A second folder of scripts that loads with the folder. Its scripts keep out a script of the folder with the same
   * name or component type.
   */
  builtInScripts?: string | undefined
}

/**
 * The sources of one folder, and the content of each of its files.
 */
const readFolder = async (folder: string, options: ReadScriptSourcesOptions) => {
  const files = await readScriptFiles(folder)
  const sources = await readScriptSources(folder, {
    ...options,
    onRead: (file, content) => {
      files[file] = content
    },
  })
  return { files, sources }
}

const textsOf = (files: Readonly<Record<string, string | Uint8Array>>): Record<string, string> =>
  Object.fromEntries(
    Object.entries(files).map(([file, content]) => [
      file,
      typeof content === 'string' ? content : new TextDecoder('utf-8', { ignoreBOM: true }).decode(content),
    ]),
  )

const componentTypeOf = (sidecar: unknown): string | undefined => {
  const componentType = (sidecar as { componentType?: unknown } | null)?.componentType
  return typeof componentType === 'string' ? componentType : undefined
}

/**
 * The digests are those of the content that the load read, also when a file changes during the load.
 * Takes the next token of the load counter, also when it fails. Rejects with a `ScriptError`.
 */
export const loadScriptSet = async (folder: string, options: LoadScriptsOptions = {}): Promise<ScriptSet> => {
  const token = nextLoadToken()
  const { builtInScripts, productProcess } = options
  const builtIn = builtInScripts === undefined ? undefined : await readFolder(builtInScripts, { token, productProcess })
  const builtIns = (builtIn?.sources ?? []).map(({ name, sidecar }) => ({
    name,
    componentType: componentTypeOf(sidecar),
  }))
  const problems: string[] = []
  const own = await readFolder(folder, {
    token,
    productProcess,
    accept: (name, sidecar) => {
      const problem = clashProblem(builtIns, name, componentTypeOf(sidecar))
      if (problem !== undefined) {
        problems.push(problem)
      }
      return problem === undefined
    },
  })
  const sources = [...(builtIn?.sources ?? []), ...own.sources].sort((left, right) =>
    left.name < right.name ? -1
    : left.name > right.name ? 1
    : 0,
  )
  const ownTexts = textsOf(own.files)
  const builtInTexts = textsOf(builtIn?.files ?? {})
  const scripts = checkScripts(sources, { inScript: (source, body) => inScript(source.scope ?? source, body) }).map(
    (script) => ({
      ...script,
      code: codeHash(builtIns.some(({ name }) => name === script.name) ? builtInTexts : ownTexts, script.name),
    }),
  )
  return {
    scripts,
    ...digestLoadFiles(own.files, builtIn?.files),
    ...(problems.length === 0 ? {} : { problems }),
  }
}

/**
 * `(await loadScriptSet(folder)).scripts`. Rejects with a `ScriptError`.
 */
export const loadScripts = async (folder: string, options: LoadScriptsOptions = {}): Promise<readonly LoadedScript[]> =>
  (await loadScriptSet(folder, options)).scripts
