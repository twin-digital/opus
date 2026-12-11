import { chmodSync, mkdirSync, readFileSync, realpathSync, writeFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import type { SessionFile } from './index.js'

export const sessionFolder = (project: string) => join(project, '.wishem', 'driver')

const sessionPath = (project: string) => join(sessionFolder(project), 'session.json')

export const writeSession = (session: SessionFile): void => {
  const folder = sessionFolder(session.project)
  mkdirSync(folder, { recursive: true, mode: 0o700 })
  chmodSync(folder, 0o700)
  writeFileSync(sessionPath(session.project), JSON.stringify(session, null, 2), { mode: 0o600 })
  chmodSync(sessionPath(session.project), 0o600)
}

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
