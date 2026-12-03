import { mkdir, symlink, writeFile } from 'node:fs/promises'
import { join } from 'node:path'

export type Side = 'product' | 'workbench'

/** A package of a hand-made layout. `code` is the text of `index.js`. */
export interface LayoutPackage {
  name: string
  side: Side
  code: string
}

/** The text of a `package.json` of a side. */
const sideManifest = (side: Side, packages: readonly LayoutPackage[]) =>
  JSON.stringify({
    name: side,
    private: true,
    type: 'module',
    dependencies: Object.fromEntries(packages.filter((p) => p.side === side).map((p) => [p.name, '1.0.0'])),
  })

/**
 * Writes the package `name` in the virtual store (`node_modules/.pnpm/<name>@1.0.0/node_modules/<name>`) and the
 * relative link `<side>/node_modules/<name>` to it, as pnpm does. Makes no network call.
 */
export const addPackage = async (root: string, { name, side, code }: LayoutPackage): Promise<void> => {
  const store = join(root, 'node_modules', '.pnpm', `${name}@1.0.0`, 'node_modules', name)
  await mkdir(store, { recursive: true })
  await writeFile(
    join(store, 'package.json'),
    JSON.stringify({ name, version: '1.0.0', type: 'module', main: 'index.js' }),
  )
  await writeFile(join(store, 'index.js'), code)
  await mkdir(join(root, side, 'node_modules'), { recursive: true })
  await symlink(
    join('..', '..', 'node_modules', '.pnpm', `${name}@1.0.0`, 'node_modules', name),
    join(root, side, 'node_modules', name),
  )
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
    await addPackage(root, entry)
  }
}

/** The packages `noise` (product) and `png` (workbench). */
export const NOISE: LayoutPackage = { name: 'noise', side: 'product', code: 'export const noise = () => 42\n' }
export const PNG: LayoutPackage = { name: 'png', side: 'workbench', code: 'export const bonus = () => 7\n' }
