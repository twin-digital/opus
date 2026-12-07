import { mkdir, symlink, writeFile } from 'node:fs/promises'
import { dirname, join, relative } from 'node:path'

export type Side = 'product' | 'workbench'

/**
 * A package of a hand-made layout. `code` is the text of `index.js`.
 *
 * - `side`: the `dependencies` of this side list the package, and a link in `<side>/node_modules` leads to it.
 *   A package with no `side` is only reachable through another package.
 * - `imports`: the names of other packages of the layout that this package links in its slot, as pnpm does.
 * - `version`: the version in `package.json` and in the name of the slot. Default `1.0.0`.
 *   `null` writes no `version` field.
 * - `license`: the text of the file `LICENSE`. Default `LICENSE of <name>`. `false` writes no file.
 */
export interface LayoutPackage {
  name: string
  side?: Side | undefined
  code: string
  imports?: readonly string[]
  version?: string | null
  license?: string | false
}

const versionOf = (entry: { version?: string | null | undefined } | undefined) => entry?.version ?? '1.0.0'

/**
 * The folder name of the slot of a package in `node_modules/.pnpm`.
 */
const slotName = (name: string, version: string) => `${name.replace('/', '+')}@${version}`

/**
 * The text of a `package.json` of a side.
 */
const sideManifest = (side: Side, packages: readonly LayoutPackage[]) =>
  JSON.stringify({
    name: side,
    private: true,
    type: 'module',
    dependencies: Object.fromEntries(packages.filter((p) => p.side === side).map((p) => [p.name, '1.0.0'])),
  })

/**
 * The folder of a package inside its slot.
 */
const slotFolder = (root: string, name: string, version: string) =>
  join(root, 'node_modules', '.pnpm', slotName(name, version), 'node_modules', name)

/**
 * Writes the relative link `link` to `target`, as pnpm does.
 */
const relativeLink = async (link: string, target: string) => {
  await mkdir(dirname(link), { recursive: true })
  await symlink(relative(dirname(link), target), link)
}

/**
 * Writes the package `name` in the virtual store (`node_modules/.pnpm/<slot>/node_modules/<name>`), a `LICENSE`, the
 * relative links of `imports` in its slot, and the relative link `<side>/node_modules/<name>` to it, as pnpm does.
 * Makes no network call. The packages of `imports` must be in `all`.
 */
export const addPackage = async (
  root: string,
  entry: LayoutPackage,
  all: readonly LayoutPackage[] = [],
): Promise<void> => {
  const { name, side, code, imports = [], license } = entry
  const version = versionOf(entry)
  const store = slotFolder(root, name, version)
  await mkdir(store, { recursive: true })
  const manifest: Record<string, unknown> = { name, type: 'module', main: 'index.js' }
  if (entry.version !== null) {
    manifest.version = version
  }
  await writeFile(join(store, 'package.json'), JSON.stringify(manifest))
  await writeFile(join(store, 'index.js'), code)
  if (license !== false) {
    await writeFile(join(store, 'LICENSE'), license ?? `LICENSE of ${name}`)
  }
  for (const imported of imports) {
    const target = slotFolder(root, imported, versionOf(all.find((p) => p.name === imported)))
    await relativeLink(join(root, 'node_modules', '.pnpm', slotName(name, version), 'node_modules', imported), target)
  }
  if (side !== undefined) {
    await relativeLink(join(root, side, 'node_modules', name), store)
  }
}

/**
 * Makes the layout of a pnpm workspace by hand in `root`: the workspace file, the two `package.json` files, the two
 * scripts folders, `product/model/state.json` with `modelText`, and the packages.
 */
export const makeLayout = async (
  root: string,
  packages: readonly LayoutPackage[],
  modelText = 'model',
): Promise<void> => {
  await writeFile(join(root, 'pnpm-workspace.yaml'), 'packages:\n  - workbench\n  - product\n')
  for (const side of ['product', 'workbench'] as const) {
    await mkdir(join(root, side, 'scripts'), { recursive: true })
    await writeFile(join(root, side, 'package.json'), sideManifest(side, packages))
  }
  await mkdir(join(root, 'product', 'model'), { recursive: true })
  await writeFile(join(root, 'product', 'model', 'state.json'), modelText)
  await mkdir(join(root, 'node_modules', '.pnpm'), { recursive: true })
  for (const entry of packages) {
    await addPackage(root, entry, packages)
  }
}

/**
 * The packages `noise` (product) and `png` (workbench).
 */
export const NOISE: LayoutPackage = { name: 'noise', side: 'product', code: 'export const noise = () => 42\n' }
export const PNG: LayoutPackage = { name: 'png', side: 'workbench', code: 'export const bonus = () => 7\n' }
