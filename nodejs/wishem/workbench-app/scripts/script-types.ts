// Binds the generator of the scripts to the command of the workbench.
import {
  generateScriptTypes as generate,
  type ScriptTypesFile,
  type ScriptTypesOptions,
  type ScriptTypesResult,
} from '@thrashplay/wishem-scripts/script-types'

export const SCRIPT_TYPES_COMMAND = 'pnpm --filter @thrashplay/wishem-workbench-app generate'

/**
 * Writes the types of the props of each script, with the command of the workbench in the header.
 */
export const generateScriptTypes = (options: Omit<ScriptTypesOptions, 'command'>): Promise<ScriptTypesResult> =>
  generate({ ...options, command: SCRIPT_TYPES_COMMAND })

export type { ScriptTypesFile, ScriptTypesResult }
