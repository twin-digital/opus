/**
 * The entry of a task process. `startTaskProcess` forks this file under the permission model with the scripts folder
 * as its argument. The messages on the IPC channel are in `task-process.ts`.
 */
import { loadScriptSet } from '@thrashplay/wishem-scripts/node'
import { handleScriptErrors } from '@thrashplay/wishem-scripts/script-errors'
import { serveTasks } from './task-process-child.js'

const folder = process.argv.at(2)
if (folder === undefined) {
  process.stderr.write('The task process needs the scripts folder as its argument.\n')
  process.exit(1)
}

handleScriptErrors((line) => {
  console.error(line)
})

serveTasks(() => loadScriptSet(folder))
