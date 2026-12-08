import { mkdirSync, symlinkSync, writeFileSync } from 'node:fs'
import { dirname, join, relative } from 'node:path'

/**
 * A package of a hand-made layout of the tests of `scripts`.
 */
export interface TestPackage {
  name: string
  /**
   * The side whose `node_modules` links the package. No side: only another package reaches it.
   */
  side?: 'product' | 'workbench'
  /**
   * The names of packages that the slot of this package links, as pnpm does.
   */
  imports?: readonly string[]
  /**
   * Default `1.0.0`.
   */
  version?: string
}

const slotOf = (name: string, version: string) => `${name.replace('/', '+')}@${version}`

/**
 * The folder of a package inside its slot.
 */
export const slotFolder = (root: string, entry: Pick<TestPackage, 'name' | 'version'>): string =>
  join(root, 'node_modules', '.pnpm', slotOf(entry.name, entry.version ?? '1.0.0'), 'node_modules', entry.name)

/**
 * Writes a relative link, as pnpm does.
 */
export const link = (path: string, target: string): void => {
  mkdirSync(dirname(path), { recursive: true })
  symlinkSync(relative(dirname(path), target), path)
}

/**
 * Makes a pnpm workspace in `root` by hand: the workspace file, two `package.json` files, and the packages.
 */
export const makeTestLayout = (root: string, packages: readonly TestPackage[]): void => {
  writeFileSync(join(root, 'pnpm-workspace.yaml'), 'packages:\n  - workbench\n  - product\n')
  for (const side of ['product', 'workbench'] as const) {
    mkdirSync(join(root, side, 'scripts'), { recursive: true })
    const dependencies = Object.fromEntries(packages.filter((p) => p.side === side).map((p) => [p.name, '1.0.0']))
    writeFileSync(join(root, side, 'package.json'), JSON.stringify({ dependencies }))
  }
  for (const entry of packages) {
    const folder = slotFolder(root, entry)
    mkdirSync(folder, { recursive: true })
    writeFileSync(join(folder, 'package.json'), JSON.stringify({ name: entry.name, version: entry.version ?? '1.0.0' }))
  }
  for (const entry of packages) {
    const slotModules = join(
      root,
      'node_modules',
      '.pnpm',
      slotOf(entry.name, entry.version ?? '1.0.0'),
      'node_modules',
    )
    for (const name of entry.imports ?? []) {
      const found = packages.find((p) => p.name === name)
      link(join(slotModules, name), slotFolder(root, { name, version: found?.version }))
    }
    if (entry.side !== undefined) {
      link(join(root, entry.side, 'node_modules', entry.name), slotFolder(root, entry))
    }
  }
}
