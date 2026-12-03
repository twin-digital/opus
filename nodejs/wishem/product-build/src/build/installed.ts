import { existsSync, lstatSync, realpathSync } from 'node:fs'
import { join, sep } from 'node:path'
import { scriptPackages } from '@thrashplay/wishem-scripts/node'

/**
 * Tells if `folder` is a package that the workbench installed: its real path is a folder strictly below
 * `<real root>/node_modules/.pnpm/<slot>/node_modules/`, and it holds a `package.json`.
 */
export const isProductPackageFolder = (root: string, folder: string): boolean => {
  try {
    const real = realpathSync(folder)
    const store = join(realpathSync(root), 'node_modules', '.pnpm') + sep
    if (!real.startsWith(store)) {
      return false
    }
    const parts = real.slice(store.length).split(sep)
    return parts.length >= 3 && parts[1] === 'node_modules' && existsSync(join(real, 'package.json'))
  } catch {
    return false
  }
}

const isLink = (path: string): boolean => {
  try {
    return lstatSync(path).isSymbolicLink()
  } catch {
    return false
  }
}

/** The line of a package of `dependencies` that the workbench did not install. */
export const notInstalledLine = (name: string): string =>
  `wishem: the package ${name} of product/package.json is not installed. Start the workbench to install the packages, then build again.`

/**
 * The lines for the packages of `dependencies` of `product/package.json` that `product/node_modules` does not link
 * into the store of pnpm. Gives no line for a scripts folder outside a project or on the side `workbench`.
 */
export const notInstalledLines = (scriptsFolder: string): string[] => {
  const found = scriptPackages(scriptsFolder)
  if (found?.side !== 'product') {
    return []
  }
  return found.dependencies
    .filter((name) => {
      const link = join(found.root, 'product', 'node_modules', name)
      return !(isLink(link) && isProductPackageFolder(found.root, link))
    })
    .map(notInstalledLine)
}
