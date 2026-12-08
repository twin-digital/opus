import { lstatSync } from 'node:fs'
import { isBuiltin } from 'node:module'
import { join, posix, relative, sep } from 'node:path'
import { packageNameOf } from '@thrashplay/wishem-scripts/node'
import { importPath, isAbsoluteSpecifier, isRelativeSpecifier } from './resolve.js'

const MODULES = 'node_modules'

const isEntry = (path: string): boolean => {
  try {
    lstatSync(path)
    return true
  } catch {
    return false
  }
}

/**
 * The folder or file of a `node_modules` folder below the scripts folder that an import reaches, as a path in the scripts
 * folder.
 * `from` is the path of the importing file in the scripts folder.
 */
export const moduleFolderOf = (folder: string, from: string, specifier: string): string | undefined => {
  if (isAbsoluteSpecifier(specifier) || isBuiltin(specifier)) {
    return undefined
  }
  if (isRelativeSpecifier(specifier)) {
    const result = importPath(specifier, from)
    const segments = result.kind === 'path' ? result.path.split('/') : []
    const at = segments.indexOf(MODULES)
    if (at < 0) {
      return undefined
    }
    const length = segments[at + 1]?.startsWith('@') ? 3 : 2
    return segments.slice(0, at + length).join('/')
  }
  const name = packageNameOf(specifier)
  if (isBuiltin(name)) {
    return undefined
  }
  for (let current = join(folder, posix.dirname(from)); ; current = join(current, '..')) {
    const copy = join(current, MODULES, name)
    const shown = relative(folder, copy).split(sep).join('/')
    if (shown.startsWith('..')) {
      return undefined
    }
    // A `require` also loads a file of the package name.
    const ending = ['', '.js', '.json', '.node'].find((ending) => isEntry(`${copy}${ending}`))
    if (ending !== undefined) {
      return `${shown}${ending}`
    }
  }
}
