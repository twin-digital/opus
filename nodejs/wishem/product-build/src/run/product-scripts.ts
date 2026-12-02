import type { ScriptScope, ScriptSource } from '@thrashplay/wishem-scripts'

/**
 * Loads the product scripts, one after the other in the order of the names. The builder replaces this module with the
 * scripts of the build. `run(scope, body)` runs the import of each script in the scope of that script.
 */
export const load = (
  _run: <T>(scope: ScriptScope, body: () => Promise<T>) => Promise<T>,
): Promise<readonly ScriptSource[]> => Promise.resolve([])
