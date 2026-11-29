/// <reference types="node" />
import { registerHooks } from 'node:module'
import { dirname } from 'node:path'
import { fileURLToPath } from 'node:url'

let registered = false

const folderOf = (url: string): string | undefined => {
  try {
    return url.startsWith('file:') ? dirname(fileURLToPath(url)) : undefined
  } catch {
    return undefined
  }
}

/**
 * Registers, once for the process, a resolve hook that gives a file in the folder of its parent the query `load`
 * of the parent. Thus the helper files of a code file that a load imports are new modules for that load.
 */
export const registerVersionHook = (): void => {
  if (registered) {
    return
  }
  registered = true
  registerHooks({
    resolve: (specifier, context, next) => {
      const resolved = next(specifier, context)
      const parent = context.parentURL
      if (parent?.includes('?load=') !== true) {
        return resolved
      }
      const query = new URL(parent).search
      if (!/^\?load=\d+$/.test(query) || resolved.url.includes('?') || folderOf(resolved.url) !== folderOf(parent)) {
        return resolved
      }
      return { ...resolved, url: `${resolved.url}${query}` }
    },
  })
}
