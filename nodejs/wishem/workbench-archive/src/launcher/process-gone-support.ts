import { readdir, readFile } from 'node:fs/promises'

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

/**
 * The parent and the process group of each process.
 */
const processTable = async (): Promise<{ pid: number; parent: number; group: number }[]> => {
  const names = (await readdir('/proc')).filter((name) => /^\d+$/.test(name))
  const rows = await Promise.all(
    names.map(async (name) => {
      try {
        const stat = await readFile(`/proc/${name}/stat`, 'utf8')
        const [, parent, group] = stat.slice(stat.lastIndexOf(')') + 2).split(' ')
        return { pid: Number(name), parent: Number(parent), group: Number(group) }
      } catch {
        return undefined
      }
    }),
  )
  return rows.filter((row) => row !== undefined)
}

/**
 * Kills each root, its descendants, and the members of the group that it leads. Waits until all are gone.
 */
export const killTrees = async (roots: readonly number[]): Promise<void> => {
  const table = await processTable()
  const tree = new Set(roots)
  let size = 0
  while (tree.size > size) {
    size = tree.size
    for (const { pid, parent, group } of table) {
      if (tree.has(parent) || roots.includes(group)) {
        tree.add(pid)
      }
    }
  }
  for (const pid of tree) {
    try {
      process.kill(pid, 'SIGKILL')
    } catch {
      // The process has ended.
    }
  }
  await Promise.all([...tree].map((pid) => untilGone(pid)))
}
