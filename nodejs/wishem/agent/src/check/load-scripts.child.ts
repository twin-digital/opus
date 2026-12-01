// Loads the scripts of a folder with the loader of Wishem and prints the result as JSON.
import { loadScripts } from '@thrashplay/wishem-scripts/node'

if (process.argv.length < 3) {
  throw new Error('The argument folder is missing.')
}
const folder = process.argv[2]

try {
  const scripts = await loadScripts(folder)
  console.log(JSON.stringify({ ok: true, names: scripts.map((script) => script.name) }))
} catch (error) {
  console.log(JSON.stringify({ ok: false, message: error instanceof Error ? error.message : String(error) }))
}
