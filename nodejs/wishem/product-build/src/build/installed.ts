import { lstatSync } from 'node:fs'
import { join } from 'node:path'
import { isStorePackageFolder, outsideLinks, scriptPackages } from '@thrashplay/wishem-scripts/node'

/**
 * Tells if `folder` is a package that the workbench installed: its real path is a folder strictly below
 * `<real root>/node_modules/.pnpm/<slot>/node_modules/`, and it holds a `package.json`.
 */
export const isProductPackageFolder = (root: string, folder: string): boolean => isStorePackageFolder(root, folder)

const isLink = (path: string): boolean => {
  try {
    return lstatSync(path).isSymbolicLink()
  } catch {
    return false
  }
}

/**
 * The line of a package of `dependencies` that the workbench did not install.
 */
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

/**
 * The line of a link that leads out of the project.
 */
export const outsideLinkLine = (path: string, target: string): string =>
  `wishem: the link ${path} leads to ${target}, which is outside the project. A build bundles no file outside the project.`

/**
 * The lines for the links of the side `product` and the links with no side that `outsideLinks` lists.
 * Gives no line for a scripts folder outside a project and on the side `workbench`.
 */
export const outsideLinkLines = (scriptsFolder: string): string[] => {
  const found = scriptPackages(scriptsFolder)
  if (found?.side !== 'product') {
    return []
  }
  return outsideLinks(found.root)
    .filter((link) => link.side === 'product' || link.side === undefined)
    .map((link) => outsideLinkLine(link.path, link.target))
}
