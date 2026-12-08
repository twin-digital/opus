import { randomUUID } from 'node:crypto'
import { mkdir, readFile, rename, writeFile } from 'node:fs/promises'
import { join } from 'node:path'

const writeFolder = join(import.meta.dirname, '..', '.e2e-run-write')

/**
 * Writes a file in one step: a temporary file outside the watched folder on the same file system, and a rename.
 */
export const writeOnce = async (path: string, content: string): Promise<void> => {
  await mkdir(writeFolder, { recursive: true })
  const temporary = join(writeFolder, randomUUID())
  await writeFile(temporary, content)
  await rename(temporary, path)
}

/**
 * Copies a file in one step.
 */
export const copyOnce = async (from: string, to: string): Promise<void> => {
  await writeOnce(to, await readFile(from, 'utf8'))
}
