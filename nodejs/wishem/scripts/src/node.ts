import { checkScripts } from './check.js'
import { readScriptSources } from './read-sources.js'
import type { LoadedScript } from './types.js'

export { readScriptSources }

/** `checkScripts(await readScriptSources(folder))`. Rejects with a `ScriptError`. */
export const loadScripts = async (folder: string): Promise<readonly LoadedScript[]> =>
  checkScripts(await readScriptSources(folder))
