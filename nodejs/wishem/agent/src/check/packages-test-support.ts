import { mkdirSync, mkdtempSync, symlinkSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'

export type Side = 'product' | 'workbench'

/**
 * The kind of an installed package: types in the package, JavaScript only, or types in `@types/<name>`.
 */
export type PackageKind = 'typed' | 'plain' | 'types-package'

const write = (path: string, text: string): void => {
  mkdirSync(dirname(path), { recursive: true })
  writeFileSync(path, text)
}

/**
 * A project folder with `pnpm-workspace.yaml` and one `package.json` for each side.
 */
export const makeProject = (
  lists: Partial<Record<Side, { dependencies?: string[]; devDependencies?: string[] }>>,
  parent: string = tmpdir(),
): string => {
  const root = mkdtempSync(join(parent, 'wishem-check-packages-'))
  write(join(root, 'pnpm-workspace.yaml'), 'packages:\n  - product\n  - workbench\n')
  const names = (list: string[] = []) => Object.fromEntries(list.map((name) => [name, '1.0.0']))
  for (const side of ['product', 'workbench'] as const) {
    write(
      join(root, side, 'package.json'),
      JSON.stringify({
        name: side,
        private: true,
        dependencies: names(lists[side]?.dependencies),
        devDependencies: names(lists[side]?.devDependencies),
      }),
    )
    mkdirSync(join(root, side, 'scripts'), { recursive: true })
  }
  write(join(root, 'node_modules', '.pnpm', 'lock.yaml'), 'lockfileVersion: 9\n')
  return root
}

const storeFolder = (root: string, name: string): string =>
  join(root, 'node_modules', '.pnpm', `${name.replace('/', '+')}@1.0.0`, 'node_modules', name)

const linkPackage = (root: string, side: Side, name: string): void => {
  const link = join(root, side, 'node_modules', name)
  mkdirSync(dirname(link), { recursive: true })
  symlinkSync(storeFolder(root, name), link, 'dir')
}

/**
 * Installs a package in the layout of pnpm: a folder in the virtual store and a link in `<side>/node_modules`.
 */
export const installPackage = (
  root: string,
  side: Side,
  name: string,
  kind: PackageKind = 'typed',
  declaration = 'export declare function noise(seed: number): number\n',
): void => {
  if (kind === 'types-package') {
    const typesName = `@types/${name}`
    const folder = storeFolder(root, typesName)
    write(join(folder, 'package.json'), JSON.stringify({ name: typesName, version: '1.0.0', types: 'index.d.ts' }))
    write(join(folder, 'index.d.ts'), declaration)
    linkPackage(root, side, typesName)
    return
  }
  const folder = storeFolder(root, name)
  write(
    join(folder, 'package.json'),
    JSON.stringify({
      name,
      version: '1.0.0',
      main: 'index.js',
      ...(kind === 'typed' ? { types: 'index.d.ts' } : {}),
    }),
  )
  write(join(folder, 'index.js'), 'exports.noise = () => 1\n')
  if (kind === 'typed') {
    write(join(folder, 'index.d.ts'), declaration)
  }
  linkPackage(root, side, name)
}

/**
 * Changes `node_modules/.pnpm/lock.yaml` as an install does.
 */
export const touchLock = (root: string, text: string): void => {
  write(join(root, 'node_modules', '.pnpm', 'lock.yaml'), text)
}
