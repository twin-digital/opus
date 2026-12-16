import { realpathSync } from 'node:fs'
import { basename, dirname } from 'node:path'
import { searchForWorkspaceRoot } from 'vite'

/**
 * Each `node_modules` folder that holds `folder`, the nearest first.
 */
const enclosingNodeModules = (folder: string): string[] => {
  const found: string[] = []
  for (let current = dirname(folder); current !== dirname(current); current = dirname(current)) {
    if (basename(current) === 'node_modules') {
      found.push(current)
    }
  }
  return found
}

/**
 * The folders that the page server may read for the package at `packageRoot`: the workspace root, and each enclosing
 * `node_modules` folder of the real path of the package, so a hoisted dependency of a pinned install is readable.
 */
export const packageServeFolders = (packageRoot: string): string[] => [
  searchForWorkspaceRoot(packageRoot),
  ...enclosingNodeModules(realpathSync(packageRoot)),
]
