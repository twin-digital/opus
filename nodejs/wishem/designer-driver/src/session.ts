import { dirname, join } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { runBrowserServer } from '@thrashplay/wishem-browser-server/browser-server'

/**
 * The session process: runs the page host as the command of the browser server.
 * Usage: `node session.js <project> <options JSON>`.
 */
export const runSession = async (project: string, optionsJson: string): Promise<void> => {
  const here = dirname(fileURLToPath(import.meta.url))
  const { container } = JSON.parse(optionsJson) as { container: string }
  process.argv = [
    process.execPath,
    join(here, 'session.js'),
    process.execPath,
    join(here, 'page-host.js'),
    project,
    optionsJson,
  ]
  await runBrowserServer({ packageDir: join(here, '..'), container })
}

const entry = process.argv.at(1)
const project = process.argv.at(2)
const optionsJson = process.argv.at(3)

if (entry !== undefined && import.meta.url === pathToFileURL(entry).href) {
  if (project === undefined || optionsJson === undefined) {
    process.stderr.write('usage: session.js <project> <options JSON>\n')
    process.exit(1)
  }
  await runSession(project, optionsJson)
}
