import { execFileSync } from 'node:child_process'
import { containerName, isLive, readSession, removeSession } from './session-file.js'

const sleep = (ms: number) =>
  new Promise<void>((resolve) => {
    setTimeout(resolve, ms)
  })

const waitForEnd = async (pid: number | undefined, limitMs: number): Promise<boolean> => {
  const end = Date.now() + limitMs
  while (isLive(pid)) {
    if (Date.now() >= end) {
      return false
    }
    await sleep(100)
  }
  return true
}

const signal = (pid: number, name: NodeJS.Signals, group = false) => {
  try {
    process.kill(group ? -pid : pid, name)
  } catch {
    // The process has ended.
  }
}

const containerExists = (name: string): boolean => {
  try {
    return execFileSync('docker', ['ps', '-a', '-q', '--filter', `name=^${name}$`], { encoding: 'utf8' }).trim() !== ''
  } catch {
    // Docker is not there.
    return false
  }
}

/**
 * Removes a container and waits until Docker lists it no more (a removal that is already in progress fails the first call).
 */
const removeContainer = async (name: string, limitMs = 15_000): Promise<void> => {
  const end = Date.now() + limitMs
  do {
    try {
      execFileSync('docker', ['rm', '-f', name], { stdio: 'ignore' })
    } catch {
      // Docker has no such container, or the removal is in progress.
    }
    if (!containerExists(name)) {
      return
    }
    await sleep(250)
  } while (Date.now() < end)
}

export interface CleanupOptions {
  /**
   * Milliseconds that a live process of the session can take to end after SIGTERM. Default 20 000.
   */
  graceMs?: number
}

/**
 * Removes what a session leaves: the processes that are live, the browser container, and the session file.
 * Does nothing wrong when nothing is left.
 */
export const cleanupSession = async (project: string, { graceMs = 20_000 }: CleanupOptions = {}): Promise<void> => {
  const session = readSession(project)
  if (session !== undefined) {
    const { sessionPid, pageHostPid, workbenchPid } = session
    for (const pid of [sessionPid, pageHostPid]) {
      if (pid !== undefined && isLive(pid)) {
        signal(pid, 'SIGTERM')
      }
    }
    if (!(await waitForEnd(sessionPid, graceMs))) {
      signal(sessionPid, 'SIGKILL')
    }
    if (pageHostPid !== undefined && !(await waitForEnd(pageHostPid, 2000))) {
      signal(pageHostPid, 'SIGKILL')
    }
    if (workbenchPid !== undefined) {
      signal(workbenchPid, 'SIGTERM', true)
      await sleep(100)
      signal(workbenchPid, 'SIGKILL', true)
    }
  }
  await removeContainer(session?.container ?? containerName(project))
  removeSession(project)
}
