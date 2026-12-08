import { readdirSync, readFileSync } from 'node:fs'

/**
 * The ways to wait while processes end. A test sets short waits.
 */
export interface EndOptions {
  /**
   * Milliseconds to wait for the processes to end after SIGTERM (default 5000).
   */
  termWaitMs?: number
  /**
   * Milliseconds to wait for the processes to end after SIGKILL (default 3000).
   */
  killWaitMs?: number
}

/**
 * The process IDs of the processes with `entry` (`NAME=value`) in their environment, not this process. A child
 * process inherits the environment, so a process of a run keeps its mark also after it leaves the process group of
 * the run. Needs `/proc` (Linux); gives no process where `/proc` is not readable.
 */
export const findMarkedProcesses = (entry: string): number[] => {
  let names: string[]
  try {
    names = readdirSync('/proc')
  } catch {
    return []
  }
  const found: number[] = []
  for (const name of names) {
    const pid = Number(name)
    if (!Number.isInteger(pid) || pid === process.pid) {
      continue
    }
    try {
      if (readFileSync(`/proc/${name}/environ`, 'latin1').split('\0').includes(entry)) {
        found.push(pid)
      }
    } catch {
      // The process ended, or it belongs to another user.
    }
  }
  return found
}

const signalAll = (pids: number[], signal: NodeJS.Signals) => {
  for (const pid of pids) {
    try {
      process.kill(pid, signal)
    } catch {
      // The process ended.
    }
  }
}

const delay = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms))

/**
 * Ends each process with `entry` in its environment: SIGTERM first, SIGKILL for each process that stays. Gives the
 * number of processes that got SIGKILL.
 */
export const endMarkedProcesses = async (entry: string, options: EndOptions = {}): Promise<number> => {
  const { termWaitMs = 5000, killWaitMs = 3000 } = options
  let killed = 0
  for (const [signal, waitMs] of [
    ['SIGTERM', termWaitMs],
    ['SIGKILL', killWaitMs],
  ] as const) {
    const pids = findMarkedProcesses(entry)
    if (pids.length === 0) {
      break
    }
    signalAll(pids, signal)
    if (signal === 'SIGKILL') {
      killed = pids.length
    }
    const end = Date.now() + waitMs
    while (Date.now() < end && findMarkedProcesses(entry).length > 0) {
      await delay(50)
    }
  }
  return killed
}
