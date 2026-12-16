import {
  appendFileSync,
  chmodSync,
  mkdirSync,
  readFileSync,
  realpathSync,
  renameSync,
  rmSync,
  writeFileSync,
} from 'node:fs'
import { createHash } from 'node:crypto'
import { join, resolve } from 'node:path'
import type { SessionFile } from './index.js'

export const sessionFolder = (project: string) => join(project, '.wishem', 'driver')

const sessionPath = (project: string) => join(sessionFolder(project), 'session.json')

export const writeSession = (session: SessionFile): void => {
  const folder = sessionFolder(session.project)
  mkdirSync(folder, { recursive: true, mode: 0o700 })
  chmodSync(folder, 0o700)
  const temporary = `${sessionPath(session.project)}.${String(process.pid)}.tmp`
  writeFileSync(temporary, JSON.stringify(session, null, 2), { mode: 0o600 })
  chmodSync(temporary, 0o600)
  renameSync(temporary, sessionPath(session.project))
}

export const removeSession = (project: string): void => {
  rmSync(sessionPath(project), { force: true })
}

/**
 * The name of the browser container of a project (the project is an absolute real path).
 */
export const containerName = (project: string): string =>
  `wishem-playwright-driver-${createHash('sha1').update(project).digest('hex').slice(0, 12)}`

export const readSession = (project: string): SessionFile | undefined => {
  try {
    return JSON.parse(readFileSync(sessionPath(project), 'utf8')) as SessionFile
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT') {
      return undefined
    }
    throw error
  }
}

export const isLive = (pid: number | undefined): boolean => {
  if (pid === undefined) {
    return false
  }
  try {
    process.kill(pid, 0)
    return true
  } catch (error) {
    return (error as NodeJS.ErrnoException).code === 'EPERM'
  }
}

export interface FindProjectOptions {
  project?: string
  env: Record<string, string | undefined>
  cwd: string
}

export const findProject = ({ project, env, cwd }: FindProjectOptions): string => {
  const given = project ?? (env.WISHEM_DRIVER_PROJECT === '' ? undefined : env.WISHEM_DRIVER_PROJECT)
  return realpathSync(resolve(cwd, given ?? '.'))
}

/**
 * One line of `commands.jsonl`. It holds no text of a wish and no token.
 */
export interface CommandLine {
  at: string
  command: string
  label?: string
  key?: string
  words?: number
  exitCode: number
}

/**
 * Adds one line to `<project>/.wishem/driver/commands.jsonl`.
 */
export const appendCommand = (project: string, line: CommandLine): void => {
  const folder = sessionFolder(project)
  mkdirSync(folder, { recursive: true, mode: 0o700 })
  appendFileSync(join(folder, 'commands.jsonl'), `${JSON.stringify(line)}\n`)
}
