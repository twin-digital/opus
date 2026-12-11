import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { parseArgs } from 'node:util'
import { formatSummary, listSessions, summarizeSession } from '@thrashplay/wishem-host-nodejs/session-log'
import { ProjectError, projectPaths } from './project-paths.js'
import { USAGE } from './usage.js'

/**
 * Runs `wishem actions [<folder>] [--session <id>] [--json]`. Prints the summary of a session log. Gives the exit code.
 */
export const runActions = (
  args: readonly string[],
  out: (line: string) => void = console.log,
  err: (line: string) => void = console.error,
): number => {
  let folder: string
  let session: string | undefined
  let json: boolean
  try {
    const { positionals, values } = parseArgs({
      args: [...args],
      allowPositionals: true,
      options: { session: { type: 'string' }, json: { type: 'boolean' } },
    })
    if (positionals.length > 1) {
      throw new Error('wishem actions takes one folder')
    }
    folder = positionals[0] ?? '.'
    session = values.session
    json = values.json === true
  } catch (error) {
    err(`wishem: ${error instanceof Error ? error.message : String(error)}`)
    err(USAGE)
    return 2
  }
  try {
    const sessions = join(projectPaths(folder).root, '.wishem', 'sessions')
    const ids = listSessions(sessions)
    if (session === undefined && ids.length === 0) {
      err(`wishem: ${sessions} has no session log. Start the workbench with: wishem workbench`)
      return 1
    }
    const id = session ?? ids.at(-1)
    if (id === undefined || !ids.includes(id)) {
      err(`wishem: no session ${id ?? ''} in ${sessions}`)
      return 1
    }
    const file = join(sessions, `${id}.jsonl`)
    const summary = summarizeSession(file, readFileSync(file, 'utf8'))
    if (summary.skipped > 0) {
      err(
        `wishem: ${String(summary.skipped)} ${summary.skipped === 1 ? 'line' : 'lines'} of the session log ${summary.skipped === 1 ? 'is' : 'are'} not correct and ${summary.skipped === 1 ? 'is' : 'are'} skipped`,
      )
    }
    out(json ? JSON.stringify(summary, null, 2) : formatSummary(summary))
    return 0
  } catch (error) {
    if (!(error instanceof ProjectError)) {
      throw error
    }
    err(`wishem: ${error.message}`)
    return 1
  }
}
