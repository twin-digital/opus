import { readFile } from 'node:fs/promises'

const POLL_MS = 25

/**
 * Tells if a process runs. A process that is a zombie is gone.
 */
export const isRunning = async (pid: number): Promise<boolean> => {
  try {
    const stat = await readFile(`/proc/${String(pid)}/stat`, 'utf8')
    return !stat.slice(stat.lastIndexOf(')') + 2).startsWith('Z')
  } catch {
    return false
  }
}

/**
 * Waits until a process is gone. Use it for a process that is not a child of the test: it gives no exit event, and a
 * process that ends closes its files before it becomes a zombie.
 */
export const untilGone = async (pid: number, limitMs = 15_000): Promise<void> => {
  const deadline = Date.now() + limitMs
  while (await isRunning(pid)) {
    if (Date.now() >= deadline) {
      throw new Error(`The process ${String(pid)} is still running after ${String(limitMs)} ms.`)
    }
    await new Promise((resolve) => setTimeout(resolve, POLL_MS))
  }
}
