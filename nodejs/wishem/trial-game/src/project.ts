import { cp, mkdir, mkdtemp, readdir } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { basename, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

/**
 * The absolute path of the Wishem project of the trial game.
 */
export const projectFolder = fileURLToPath(new URL('../project', import.meta.url))

/**
 * The files and folders that a run of the workbench or a build leaves in a project. A copy does not hold them.
 */
const LEFT_BY_A_RUN = new Set(['.wishem', 'node_modules', 'build', 'pnpm-lock.yaml'])

/**
 * Copies the project of the trial game to `target` and gives the absolute path of the copy. With no `target`, the copy
 * is a new folder in the temporary folder of the system. Rejects for a `target` that exists and is not empty.
 *
 * ```ts
 * const project = await freshCopy('/home/ana/trials/run-1')
 * ```
 */
export const freshCopy = async (target?: string, source: string = projectFolder): Promise<string> => {
  const root = target === undefined ? await mkdtemp(join(tmpdir(), 'wishem-trial-game-')) : resolve(target)
  const entries = await readdir(root).catch((error: unknown) => {
    if (error instanceof Error && (error as NodeJS.ErrnoException).code === 'ENOENT') {
      return []
    }
    throw error
  })
  if (entries.length > 0) {
    throw new Error(`${root} exists and is not empty`)
  }
  await mkdir(root, { recursive: true })
  await cp(source, root, { recursive: true, filter: (path) => !LEFT_BY_A_RUN.has(basename(path)) })
  return root
}
