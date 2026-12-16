import { existsSync, mkdirSync, readFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { parseArgs } from 'node:util'
import { ensurePackageFolders, linkWarning, outsideLinks, type PackageLink } from '@thrashplay/wishem-scripts/node'
import type { ViewResult } from '@thrashplay/wishem-agent'
import type { PnpmRun } from '@thrashplay/wishem-host-nodejs'
import { ProjectError, projectPaths, type ProjectPaths } from './project-paths.js'
import { installMessage, installPackages, viewPackage, type InstallResult } from './pnpm.js'
import { USAGE } from './usage.js'
import { foreignLockfiles, upgradeProject, WORKSPACE_FILES } from './workspace.js'

/**
 * The packages of a project: the start install, and the install that the package storage runs.
 */
export interface ProjectPackages {
  root: string
  /**
   * The text of `pnpm-workspace.yaml` that the workbench writes.
   */
  workspaceText: string
  /**
   * The text of `.npmrc` of the root before the start install, or `undefined` for no file.
   */
  npmrcText: string | undefined
  /**
   * The result of the start install.
   */
  first: PnpmRun
  /**
   * Runs one install with the pinned pnpm.
   */
  install: (options: { force: boolean; signal: AbortSignal }) => Promise<PnpmRun>
  /**
   * Reads the metadata of a package with the pinned pnpm.
   */
  view: (request: { name: string; range: string; signal: AbortSignal }) => Promise<ViewResult>
}

/**
 * The options of `runWorkbench` that the launcher sets.
 */
export interface ProjectWorkbenchOptions {
  model: string
  /**
   * The views folder of the workbench of the project.
   */
  views: string
  product: string
  productScripts?: string
  productViews: string
  productTests: string
  /**
   * The folder of the scripts of the workbench construct. Absent: no script runs.
   */
  scripts?: string
  /**
   * The project root. The workbench keeps the build control of the project.
   */
  project: { root: string }
  port: number
  hubPort: number
  viewTypes: false
  /**
   * The agent writes the views of the project.
   */
  writeViews: true
  cacheDir: string
  /**
   * The folder of the session logs of the workbench.
   */
  sessions?: string
  serveFolders: readonly string[]
  /**
   * The links that give no package, from the walk of `prepareProject`. The processes of the start reuse them.
   */
  links?: readonly PackageLink[]
  /**
   * The packages of the project. The workbench keeps the part `packages` with them.
   */
  packages?: ProjectPackages
}

export interface WorkbenchArgs {
  folder: string | undefined
  port: number
  hubPort: number
}

const parsePort = (name: string, value: string | undefined, fallback: number) => {
  if (value === undefined) {
    return fallback
  }
  const number = Number(value)
  if (value === '' || !Number.isInteger(number) || number < 0 || number > 65535) {
    throw new Error(`${name} must be a number from 0 to 65535`)
  }
  return number
}

/**
 * Reads `[<folder>] [--port <number>] [--hub-port <number>]`.
 */
export const parseWorkbenchArgs = (args: readonly string[]): WorkbenchArgs => {
  const { values, positionals } = parseArgs({
    args: [...args],
    allowPositionals: true,
    options: { port: { type: 'string' }, 'hub-port': { type: 'string' } },
  })
  if (positionals.length > 1) {
    throw new Error('wishem workbench takes one folder')
  }
  return {
    folder: positionals[0],
    port: parsePort('--port', values.port, 5173),
    hubPort: parsePort('--hub-port', values['hub-port'], 4747),
  }
}

/**
 * The options of `runWorkbench` for a project in an installed workbench.
 */
export const workbenchOptions = (
  project: ProjectPaths,
  ports: { port: number; hubPort: number },
  installRoot: string,
): ProjectWorkbenchOptions => ({
  model: project.workbenchModel,
  views: project.workbenchViews,
  product: project.productModel,
  ...(project.productScripts === undefined ? {} : { productScripts: project.productScripts }),
  productViews: project.productViews,
  productTests: project.productTests,
  ...(project.workbenchScripts === undefined ? {} : { scripts: project.workbenchScripts }),
  project: { root: project.root },
  port: ports.port,
  hubPort: ports.hubPort,
  viewTypes: false,
  writeViews: true,
  cacheDir: join(project.root, '.wishem', 'vite'),
  sessions: join(project.root, '.wishem', 'sessions'),
  serveFolders: [installRoot, project.root],
})

interface StartModule {
  runWorkbench: (options: ProjectWorkbenchOptions) => Promise<void>
}

const APP_START = '@thrashplay/wishem-workbench-app/scripts/start'

/**
 * True for the error of a missing `start.js` file, not of a missing package that it imports.
 */
const isMissingStartFile = (error: unknown) =>
  error instanceof Error &&
  (error as NodeJS.ErrnoException).code === 'ERR_MODULE_NOT_FOUND' &&
  /Cannot find module '[^']*start\.js'/.test(error.message)

/**
 * An installed workbench has `start.js`. A checkout has `start.ts`.
 */
export const loadStartWith = async (load: (specifier: string) => Promise<unknown>): Promise<StartModule> => {
  try {
    return (await load(`${APP_START}.js`)) as StartModule
  } catch (error) {
    if (!isMissingStartFile(error)) {
      throw error
    }
    return (await load(`${APP_START}.ts`)) as StartModule
  }
}

const loadStart = () => loadStartWith((specifier) => import(specifier))

const INSTALL_ROOT = resolve(import.meta.dirname, '..', '..')

/**
 * The limit of an install in milliseconds, from the variable that only tests set.
 */
const testInstallLimit = (): number | undefined => {
  const value = Number(process.env.WISHEM_TEST_INSTALL_LIMIT_MS)
  return Number.isFinite(value) && value > 0 ? value : undefined
}

/**
 * The run of pnpm that an install result gives.
 */
export const pnpmRun = (result: InstallResult, limitMs?: number): PnpmRun => {
  if (result.ok) {
    return { ok: true }
  }
  if (result.reason === 'signal') {
    return { ok: false, stopped: true }
  }
  return { ok: false, message: installMessage(result, limitMs), lines: result.lines }
}

/**
 * The packages of a project for the workbench: the install runs with `--force` when asked, and prints its own warning.
 */
export const projectPackages = (
  root: string,
  first: PnpmRun,
  npmrcText: string | undefined,
  log: (line: string) => void = (line) => {
    console.log(line)
  },
): ProjectPackages => ({
  root,
  workspaceText: WORKSPACE_FILES['pnpm-workspace.yaml'],
  npmrcText,
  first,
  install: async ({ force, signal }) => {
    const limitMs = testInstallLimit()
    const result = await installPackages({
      root,
      log,
      signal,
      force,
      phase: 'run',
      ...(limitMs === undefined ? {} : { limitMs }),
    })
    return pnpmRun(result, limitMs)
  },
  view: ({ name, range, signal }) => viewPackage({ root, name, range, signal }),
})

/**
 * Makes the project a workspace, warns about the lockfiles of a different package manager, and installs the packages.
 * After the install, makes the folders of the package read paths and warns about each link that leaves the project.
 * Gives `signal` when the signal stopped the install, and `ready` in each other case, also for a failed install.
 * Gives the links of the one walk to `onLinks`, so that the processes of the start need no second walk.
 * Gives the result of the start install to `onResult`.
 */
export const prepareProject = async (
  root: string,
  log: (line: string) => void,
  signal?: AbortSignal,
  onLinks?: (links: PackageLink[]) => void,
  onResult?: (result: PnpmRun) => void,
): Promise<'ready' | 'signal'> => {
  const written = await upgradeProject(root)
  if (written.length > 0) {
    log(`wishem: the project is a pnpm workspace now: wrote ${written.join(', ')}`)
  }
  for (const path of foreignLockfiles(root)) {
    log(`wishem: warning: the project has ${path}. Wishem installs the packages with pnpm and does not read this file.`)
  }
  const limitMs = testInstallLimit()
  const result = await installPackages({
    root,
    log,
    ...(signal === undefined ? {} : { signal }),
    ...(limitMs === undefined ? {} : { limitMs }),
  })
  if (!result.ok && result.reason === 'signal') {
    return 'signal'
  }
  onResult?.(pnpmRun(result, limitMs))
  ensurePackageFolders(root)
  const links = outsideLinks(root)
  for (const link of links) {
    log(linkWarning(link))
  }
  onLinks?.(links)
  return 'ready'
}

/**
 * Runs `wishem workbench`. Ends the process with exit code 2 and the usage for bad arguments and 1 for a folder that is not a project.
 */
export const runWorkbenchCommand = async (args: readonly string[]): Promise<void> => {
  let project: ProjectPaths
  let ports: { port: number; hubPort: number }
  try {
    const parsed = parseWorkbenchArgs(args)
    ports = parsed
    project = projectPaths(parsed.folder ?? '.')
  } catch (error) {
    console.error(`wishem: ${error instanceof Error ? error.message : String(error)}`)
    if (!(error instanceof ProjectError)) {
      console.error(USAGE)
    }
    process.exit(error instanceof ProjectError ? 1 : 2)
  }
  mkdirSync(project.productTests, { recursive: true })
  mkdirSync(project.workbenchViews, { recursive: true })
  const controller = new AbortController()
  const stop = () => {
    controller.abort()
  }
  process.on('SIGINT', stop)
  process.on('SIGTERM', stop)
  let outcome: 'ready' | 'signal'
  let links: PackageLink[] | undefined
  let first: PnpmRun = { ok: true }
  const npmrc = join(project.root, '.npmrc')
  const npmrcText = existsSync(npmrc) ? readFileSync(npmrc, 'utf8') : undefined
  try {
    outcome = await prepareProject(
      project.root,
      (line) => {
        console.log(line)
      },
      controller.signal,
      (found) => {
        links = found
      },
      (result) => {
        first = result
      },
    )
  } finally {
    process.off('SIGINT', stop)
    process.off('SIGTERM', stop)
  }
  if (outcome === 'signal') {
    process.exit(0)
  }
  const { runWorkbench } = await loadStart()
  await runWorkbench({
    ...workbenchOptions(project, ports, INSTALL_ROOT),
    ...(links === undefined ? {} : { links }),
    packages: projectPackages(project.root, first, npmrcText),
  })
}
