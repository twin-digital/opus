import { cp, copyFile, mkdir, mkdtemp, readdir, readFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { basename, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { decode } from 'fast-png'

/**
 * The absolute path of the Wishem project of the trial game.
 */
export const projectFolder = fileURLToPath(new URL('../project', import.meta.url))

/**
 * The files and folders that a run of the workbench or a build leaves in a project. A copy does not hold them.
 */
const LEFT_BY_A_RUN = new Set(['.wishem', 'node_modules', 'build', 'pnpm-lock.yaml'])

/**
 * Checks the files of an art folder against the slots of the manifest of `source`. Gives the names of the files. Rejects
 * for a file that is not a slot, a file that is not a PNG file, and a file of the wrong size.
 */
const readArt = async (art: string, source: string): Promise<string[]> => {
  const entries = await readdir(art, { withFileTypes: true }).catch((error: unknown) => {
    const code = (error as NodeJS.ErrnoException).code
    throw code === 'ENOENT' || code === 'ENOTDIR' ? new Error(`${art} is not a folder`) : error
  })
  const manifest = JSON.parse(await readFile(join(source, 'asset-slots.json'), 'utf8')) as {
    slots: { name: string; width: number; height: number }[]
  }
  const names: string[] = []
  for (const entry of entries.sort((a, b) => a.name.localeCompare(b.name))) {
    const slot = manifest.slots.find(({ name }) => `${name}.png` === entry.name)
    if (slot === undefined || !entry.isFile()) {
      throw new Error(`${entry.name} is not an art slot`)
    }
    const image = await readFile(join(art, entry.name)).then((bytes) => {
      try {
        return decode(bytes)
      } catch {
        return undefined
      }
    })
    if (image === undefined) {
      throw new Error(`${entry.name} is not a PNG file`)
    }
    if (image.width !== slot.width || image.height !== slot.height) {
      throw new Error(
        `${entry.name} is ${String(image.width)} x ${String(image.height)} pixels, and the slot ${slot.name} is ${String(slot.width)} x ${String(slot.height)} pixels`,
      )
    }
    names.push(entry.name)
  }
  return names
}

/**
 * Copies the project of the trial game to `target` and gives the absolute path of the copy. With no `target`, the copy
 * is a new folder in the temporary folder of the system. Rejects for a `target` that exists and is not empty.
 *
 * With `art`, the PNG files of that folder replace the art of their slots in the copy. Each file must have the name of a
 * slot and the size of the slot. A file that is not correct stops the copy before it makes any file.
 *
 * ```ts
 * const project = await freshCopy('/home/ana/trials/run-1')
 * ```
 */
export const freshCopy = async (target?: string, source: string = projectFolder, art?: string): Promise<string> => {
  const files = art === undefined ? [] : await readArt(art, source)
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
  for (const file of files) {
    await copyFile(join(art ?? '', file), join(root, 'product', 'model', 'assets', file))
  }
  return root
}
