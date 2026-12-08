/**
 * The end of a server that a test started in its own process group.
 */
import type { ChildProcess } from 'node:child_process'
import { rmSync } from 'node:fs'
import { basename } from 'node:path'

/**
 * The start of the line that `scripts/e2e-server.ts` prints for each folder that it makes and removes.
 */
export const FOLDER_LINE = 'e2e-server: new folder '

const KILL_MS = 5000

export const signalGroup = (child: ChildProcess, signal: NodeJS.Signals) => {
  try {
    if (child.pid !== undefined) {
      process.kill(-child.pid, signal)
    }
  } catch {
    // The group is gone.
  }
}

/**
 * Runs each step, also after a step that throws. Then it throws the errors.
 */
export const runEach = async (steps: (() => unknown)[]) => {
  const errors: unknown[] = []
  for (const step of steps) {
    try {
      await step()
    } catch (error) {
      errors.push(error)
    }
  }
  if (errors.length > 0) {
    throw new AggregateError(errors, `A cleanup step failed: ${errors.map(String).join('; ')}`)
  }
}

const closesIn = (child: ChildProcess, ms: number) =>
  new Promise<boolean>((resolve) => {
    const onClose = () => {
      clearTimeout(timer)
      resolve(true)
    }
    const timer = setTimeout(() => {
      child.off('close', onClose)
      resolve(false)
    }, ms)
    child.once('close', onClose)
  })

/**
 * Sends SIGTERM to the group, waits at most `stopMs`, and sends SIGKILL. Then removes each folder of the output that
 * the server did not remove.
 */
export const endServer = async (child: ChildProcess, output: () => string, stopMs: number) => {
  if (child.exitCode === null && child.signalCode === null) {
    const stopped = closesIn(child, stopMs)
    signalGroup(child, 'SIGTERM')
    if (!(await stopped)) {
      const killed = closesIn(child, KILL_MS)
      signalGroup(child, 'SIGKILL')
      await killed
    }
  }
  // A process of the group can stay after its leader.
  signalGroup(child, 'SIGKILL')
  const folders = output()
    .split('\n')
    .filter((line) => line.startsWith(FOLDER_LINE))
    .map((line) => line.slice(FOLDER_LINE.length))
    .filter((folder) => basename(folder).startsWith('.e2e-'))
  await runEach(
    folders.map((folder) => () => {
      rmSync(folder, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 })
    }),
  )
}
