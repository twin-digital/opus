import { existsSync } from 'node:fs'
import { appendFile, mkdir, readFile, writeFile } from 'node:fs/promises'
import { dirname, join } from 'node:path'

const packageFile = (name: string) =>
  `{ "name": "${name}", "private": true, "type": "module", "dependencies": {}, "devDependencies": {} }\n`

/**
 * The files of the pnpm workspace of a project, by path below the root.
 * `hoistWorkspacePackages: false` keeps pnpm from linking `product` and `workbench` into `node_modules/.pnpm`.
 */
export const WORKSPACE_FILES: Readonly<
  Record<'pnpm-workspace.yaml' | 'workbench/package.json' | 'product/package.json', string>
> = {
  'pnpm-workspace.yaml':
    'packages:\n  - workbench\n  - product\nallowBuilds: {}\nstrictDepBuilds: false\nhoistWorkspacePackages: false\n',
  'workbench/package.json': packageFile('workbench'),
  'product/package.json': packageFile('product'),
}

/**
 * The order of the writes: the workspace file is last, so an interrupted upgrade runs again.
 */
const WRITE_ORDER = ['workbench/package.json', 'product/package.json', 'pnpm-workspace.yaml'] as const

const errorCode = (error: unknown) => (error instanceof Error ? (error as NodeJS.ErrnoException).code : undefined)

/**
 * Writes `text` to `path` when the file does not exist. Gives true when it wrote.
 */
const writeNew = async (path: string, text: string): Promise<boolean> => {
  await mkdir(dirname(path), { recursive: true })
  try {
    await writeFile(path, text, { flag: 'wx' })
    return true
  } catch (error) {
    if (errorCode(error) === 'EEXIST') {
      return false
    }
    throw error
  }
}

/**
 * Writes `workbench/package.json`, `product/package.json`, and `pnpm-workspace.yaml` in `folder`.
 * Replaces no file.
 */
export const writeWorkspace = async (folder: string): Promise<void> => {
  for (const path of WRITE_ORDER) {
    await writeNew(join(folder, path), WORKSPACE_FILES[path])
  }
}

const IGNORE_LINES = new Set(['node_modules', 'node_modules/', '/node_modules', '/node_modules/'])

/**
 * Adds the line `node_modules/` to `.gitignore` when the file exists and has none of the equal lines.
 */
const ignoreNodeModules = async (root: string): Promise<boolean> => {
  const path = join(root, '.gitignore')
  if (!existsSync(path)) {
    return false
  }
  const text = await readFile(path, 'utf8')
  if (text.split(/\r?\n/).some((line) => IGNORE_LINES.has(line.trim()))) {
    return false
  }
  await appendFile(path, `${text === '' || text.endsWith('\n') ? '' : '\n'}node_modules/\n`)
  return true
}

/**
 * Makes an earlier project a workspace. Does nothing when the root has `pnpm-workspace.yaml`.
 * Gives the paths that it wrote or changed, in the order `pnpm-workspace.yaml`, `workbench/package.json`,
 * `product/package.json`, `.gitignore`.
 */
export const upgradeProject = async (root: string): Promise<string[]> => {
  if (existsSync(join(root, 'pnpm-workspace.yaml'))) {
    return []
  }
  const written = new Set<string>()
  for (const path of WRITE_ORDER.slice(0, 2)) {
    if (await writeNew(join(root, path), WORKSPACE_FILES[path])) {
      written.add(path)
    }
  }
  if (await ignoreNodeModules(root)) {
    written.add('.gitignore')
  }
  if (await writeNew(join(root, 'pnpm-workspace.yaml'), WORKSPACE_FILES['pnpm-workspace.yaml'])) {
    written.add('pnpm-workspace.yaml')
  }
  return ['pnpm-workspace.yaml', 'workbench/package.json', 'product/package.json', '.gitignore'].filter((path) =>
    written.has(path),
  )
}

/**
 * The lockfiles of a different package manager: `package-lock.json` and `yarn.lock` in the root, `workbench/`, and `product/`.
 */
export const foreignLockfiles = (root: string): string[] =>
  ['', 'workbench/', 'product/'].flatMap((folder) =>
    ['package-lock.json', 'yarn.lock'].map((name) => `${folder}${name}`).filter((path) => existsSync(join(root, path))),
  )
