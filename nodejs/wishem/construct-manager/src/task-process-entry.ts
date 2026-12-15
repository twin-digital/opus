/**
 * The entry of a task process. `startTaskProcess` forks this file under the permission model with the scripts folder
 * as its argument, and then
 * the built-in scripts folder, when there is one. The messages on the IPC channel are in `task-process.ts`.
 */
import { loadScriptSet } from '@thrashplay/wishem-scripts/node'
import { handleScriptErrors } from '@thrashplay/wishem-scripts/script-errors'
import { createSecretGuard } from './secret-guard.js'
import { serveTasks } from './task-process-child.js'

const folder = process.argv.at(2)
const builtInScripts = process.argv.at(3)
if (folder === undefined) {
  process.stderr.write('The task process needs the scripts folder as its argument.\n')
  process.exit(1)
}

const guard = createSecretGuard()

handleScriptErrors(
  (line) => {
    console.error(line)
  },
  (text) => guard.mask(text),
)

serveTasks(() => loadScriptSet(folder, { builtInScripts }), guard)
