import { createHash } from 'node:crypto'
import { readdirSync, readFileSync } from 'node:fs'
import { join, relative } from 'node:path'

/**
 * The SHA-256 of each file of a folder, with the names relative to the root, hidden folders included.
 */
export const folderHashes = (root: string, folder = root): Record<string, string> => {
  const result: Record<string, string> = {}
  for (const entry of readdirSync(folder, { withFileTypes: true })) {
    const path = join(folder, entry.name)
    if (entry.isDirectory()) {
      Object.assign(result, folderHashes(root, path))
    } else {
      result[relative(root, path)] = createHash('sha256').update(readFileSync(path)).digest('hex')
    }
  }
  return result
}
