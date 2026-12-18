// Starts the construct of the workbench, the tool server of the agent, and the page server in one Node.js process.
// Usage: node start.ts [--model <folder>] [--product <folder>] [--product-scripts <folder>] [--port <number>] [--hub-port <number>]
//   [--product-views <folder>] [--product-tests <folder>] [--project <folder>] [--views <folder>] [--no-view-types] [--scripts <folder> | --no-scripts]
//   [--sessions <folder>]
import { existsSync, readdirSync, readFileSync, realpathSync, rmSync, statSync, watch, type FSWatcher } from 'node:fs'
import type { IncomingMessage } from 'node:http'
import { createRequire } from 'node:module'
import { connect, type AddressInfo, type Socket } from 'node:net'
import type { Duplex } from 'node:stream'
import { basename, dirname, isAbsolute, join, resolve, sep } from 'node:path'
import { parseArgs } from 'node:util'
import {
  AGENT_RUNNER_ID,
  attachAgent,
  attachChangeUndo,
  createChangeList,
  createClaudeAdapter,
  createCodeChecker,
  createWishList,
  isWishId,
  startToolServer,
  type AgentAdapter,
  type AgentRunner,
  type ChangeUndoRunner,
  type ClaudeAdapterOptions,
  type CodeChecker,
  type CodeCheckerOptions,
  type PackageView,
  type ToolServer,
} from '@thrashplay/wishem-agent'
import { createBuildState } from '@thrashplay/wishem-product-build/part'
import { attachBuildRunner, type BuildRunner, type BuildRunnerOptions } from './build-runner.ts'
import { createExportState, EXPORT_ID, type ExportPart } from '@thrashplay/wishem-windows-export/part'
import { exportPlugin } from './export-routes.ts'
import { guidePlugin } from './guide-routes.ts'
import { attachExportRunner, type ExportRunner } from './export-runner.ts'
import { createServer, type Plugin, type ViteDevServer } from 'vite'
import {
  attachConstructManager,
  childProcessLauncher,
  attachScriptHost,
  attachTaskStorage,
  startScriptHost,
  type AttachedScriptHost,
  type ConstructManager,
  type ProductScriptsCheck,
  type ModelHost,
  type ScriptHost,
  type TaskStorage,
  type TaskStorageOptions,
} from '@thrashplay/wishem-construct-manager/node'
import { createConstructList } from '@thrashplay/wishem-construct-manager'
import {
  isModelLoaded,
  ModelError,
  PRODUCT_LOAD_ID,
  PRODUCT_LOADER_ID,
  TASKS_ID,
  type CodePart,
  type InstalledVersions,
  type InstallState,
  type Model,
  type PackageRef,
} from '@thrashplay/wishem-core'
import {
  codeDigests,
  ensurePackageFolders,
  installedVersions,
  linkWarning,
  outsideLinks,
  scriptPackages,
  type PackageLink,
} from '@thrashplay/wishem-scripts/node'
import {
  CODE_ID,
  PRODUCT_BYTES_ID,
  PRODUCT_FILES_ID,
  PRODUCT_ID,
  repairCodeFolders,
  startConstruct,
  type Construct,
  type AssetScan,
  type AssetWrite,
  type CodeFolders,
  type CodeSync,
  type ConstructPackages,
  type PnpmRun,
} from '@thrashplay/wishem-host-nodejs'
import { createSecretStore, SecretStoreError, secretStoreFile } from '@thrashplay/wishem-host-nodejs/secret-store'
import { createByteStore } from '@thrashplay/wishem-host-nodejs/byte-store'
import { readPipeline } from '@thrashplay/wishem-image-pipeline'
import { attachPipelineHistory, stagesFolder, type PipelineHistory } from '@thrashplay/wishem-image-pipeline/node'
import { createSessionLog, type SessionLog } from '@thrashplay/wishem-host-nodejs/session-log'
import type { StoredBytes } from '@thrashplay/wishem-host-nodejs'
import type { TaskBytes } from '@thrashplay/wishem-scripts'
import { createTasks, createWritesStore } from '@thrashplay/wishem-update'
import { describeCounts, formatProblem } from '@thrashplay/wishem-host-nodejs/format'
import type { ByteIndexPart, ProblemList } from '@thrashplay/wishem-core'
import type { Hub } from '@thrashplay/wishem-hub'
import { startCodeCheckProblems } from './code-check-problems.ts'
import { startScriptProblems } from './script-problems.ts'
import { modelFolder, scriptsFolder } from '@thrashplay/wishem-workbench'
import { startModelService } from './model-service.ts'
import { packageServeFolders } from './serve-folders.ts'
import { attachSessionLog } from './session/attach.ts'
import type { SourceRoles } from './session/classify.ts'
import { generateViewTypes } from './view-types.ts'
import { VIEW_SCOPE, scopeCssText } from '../src/components/stage-scope.ts'
import { importPlugin } from './import-bytes.ts'
import { attachWorkbenchPipelines, isPerson, PAGE_INPUT_ID, type WorkbenchPipelines } from './pipelines.ts'
import { pipelineBytesPlugin } from './pipeline-bytes-routes.ts'
import { pipelineStatesPlugin } from './pipeline-states-routes.ts'
import { secretsPlugin } from './secret-routes.ts'
import { codePlugin } from './code-routes.ts'
import { sessionPlugin } from './session-routes.ts'
import { decodeConstructId, productBytesPlugin } from './product-bytes.ts'
import { wishTimesWriter } from './wish-times.ts'
import { viewTypesLines } from './view-types-report.ts'
import { logRefusedViewFiles, productViewPairs, viewFilesPlugin, workbenchViewList } from './view-files.ts'
import { createViewProblems, productViewsMiddleware, type ViewProblems } from './view-problems.ts'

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
   * Runs one install.
   */
  install: (options: { force: boolean; signal: AbortSignal }) => Promise<PnpmRun>
  /**
   * Reads the metadata of a package.
   */
  view: PackageView['view']
}

const LINK_STOP =
  'wishem: a package links out of the project after the install. The workbench stops. Remove the package, then start the workbench again.'

/**
 * The first install state of the part `packages`.
 */
const firstInstall = (first: PnpmRun): InstallState =>
  first.ok ? { status: 'installed' }
  : 'stopped' in first ? { status: 'failed', message: 'The install was stopped.', lines: [] }
  : { status: 'failed', message: first.message, lines: first.lines }

/**
 * The packages whose version is in both maps and differs.
 */
const changedVersions = (before: InstalledVersions, after: InstalledVersions): PackageRef[] =>
  (['workbench', 'product'] as const).flatMap((side) =>
    Object.entries(after[side])
      .filter(([name, version]) => Object.hasOwn(before[side], name) && before[side][name] !== version)
      .map(([name]) => ({ side, name })),
  )

export interface WorkbenchOptions {
  /**
   * Default: the model folder of the base workbench.
   */
  model?: string
  /**
   * The folder of a product model to mount as the store `product`. Default: no product.
   */
  product?: string
  /**
   * The folder of the scripts of the product. Needs `product`. Default: no script.
   */
  productScripts?: string
  /**
   * The folder of the scripts of the workbench construct. Default: the scripts of the base workbench when `model` is
   * not given, and no script when it is.
   */
  scripts?: string
  /**
   * Runs no workbench script. Cannot be used with `scripts`.
   */
  noScripts?: boolean
  /**
   * The limit of a call to the script process. Default 5000. Only a test sets it.
   */
  callTimeoutMs?: number
  /**
   * The limit of the start of the script process. Default 20000. Only a test sets it.
   */
  startTimeoutMs?: number
  /**
   * The time between the close message and `SIGKILL` of the script process. Default 5000. Only a test sets it.
   */
  closeKillMs?: number
  /**
   * The start of the first script input waits for this promise. Only a test sets it.
   */
  holdScriptsStart?: Promise<void>
  /**
   * An abort of this signal stops the check of the product scripts at once, also during the first check.
   */
  stopSignal?: AbortSignal
  /**
   * The result of `outsideLinks` for the project of the scripts folders. Default: the start walks the folders once for each project.
   */
  links?: readonly PackageLink[]
  /**
   * The packages of the project. The workbench keeps the part `packages` with them. Default: no part `packages`.
   */
  packages?: ProjectPackages
  /**
   * The folder of the React views and sidecars of the product. Needs `product`. Default: no views.
   */
  productViews?: string
  /**
   * The folder of the kept play-tests of the product. Needs `product`. Default: no tests folder.
   */
  productTests?: string
  /**
   * The project root. Needs `product`. The workbench keeps the parts `build` and `export`, runs the build of the
   * product, and runs the export of a Windows application. Default: no part `build` and no part `export`.
   */
  project?: { root: string }
  /**
   * The build of the product, for the build runner and the export runner. Needs `project`. Only a test sets it.
   * Default: `buildProductInChild` of `@thrashplay/wishem-product-build`.
   */
  build?: BuildRunnerOptions['build']
  /**
   * Default 5173. Use 0 to let the system select a port.
   */
  port?: number
  /**
   * Default 4747. Use 0 to let the system select a port.
   */
  hubPort?: number
  /**
   * The port of the tool server. Default 0: the system selects a port. Only a test sets it.
   */
  toolPort?: number
  /**
   * The folder whose generated files follow the model. Default: `src/views` of the package.
   */
  views?: string
  /**
   * Default `true`.
   */
  viewTypes?: boolean
  /**
   * The cache folder of the page server. `close()` waits up to 15 s for writes in it. Default: the default of Vite.
   */
  cacheDir?: string
  /**
   * The folder of the session logs. The start writes one file `<session id>.jsonl` for the run. Default: no session log.
   */
  sessions?: string
  /**
   * More folders that the page server can serve. Default: none.
   */
  serveFolders?: readonly string[]
  /**
   * For tests: called when the queue of writes of a `state.json` is empty. `store` is `store` or `product`.
   */
  onStorageIdle?: (store: 'store' | 'product') => void
  /**
   * The absolute path of the secret store file. Default: `WISHEM_SECRETS_FILE`, else the file of the user.
   * With `VITEST` set, the start needs this option or `WISHEM_SECRETS_FILE`.
   */
  secretsFile?: string
  /**
   * More plugins of the page server. Only a test sets it.
   */
  plugins?: readonly Plugin[]
  /**
   * For tests: called after each scan of the asset files. `store` is `store` or `product`.
   */
  onAssetScan?: (store: string, scan: AssetScan) => void
  /**
   * For tests: called after each write of the asset files. `store` is `store` or `product`.
   */
  onAssetWrite?: (store: string, write: AssetWrite) => void
  /**
   * For tests: the options of the code checker of the tool server.
   */
  checker?: CodeCheckerOptions
  /**
   * The code check of the product files. Default: a new checker with the default limits.
   * `checker` is the checker of the problems source only, not the checker of the tool server.
   */
  codeCheck?: { checker?: CodeChecker; checkerOptions?: CodeCheckerOptions }
  /**
   * For tests: `onWrite` of the task storage. The next write and the close of the storage wait for the result.
   */
  onTaskWrite?: TaskStorageOptions['onWrite']
  /**
   * Default `true`. With `false`, the code storage only reads the views folder of the workbench: a rewind or an input
   * writes no view file.
   */
  writeViews?: boolean
  /**
   * For tests: called when each job of a code storage ends. `store` is `store` or `product`.
   */
  onCodeSync?: (store: 'store' | 'product', sync: CodeSync) => void
  /**
   * For tests: a job of a code storage waits for it one time, after it prepared its writes and before it writes.
   */
  holdCodeWrite?: (store: 'store' | 'product', paths: readonly string[]) => Promise<void>
  /**
   * The adapter of the agent subsystem. Default: the Claude adapter. Only a test sets it.
   */
  agent?: AgentAdapter
  /**
   * Replaces `claude`: the program and its first arguments. Only a test sets it.
   */
  claudeCommand?: readonly string[]
  /**
   * The model of the Claude adapter (`--model`). Default: `WISHEM_AGENT_MODEL`, else the model of the Claude command.
   */
  agentModel?: string
  /**
   * Default: write to the terminal.
   */
  log?: (line: string) => void
}

export interface Workbench {
  /**
   * For example `http://127.0.0.1:5173/`.
   */
  pageUrl: string
  /**
   * For example `ws://127.0.0.1:4747/link`.
   */
  linkUrl: string
  /**
   * The tool server of the agent.
   */
  tools: ToolServer
  /**
   * The hub of the workbench construct.
   */
  hub: Hub
  /**
   * The problem list of the construct: a source sets the rows of its key, and the part `problems` shows them.
   */
  problems?: ProblemList
  /**
   * Resolves with the stop line when an install made a link out of the project. Never resolves otherwise.
   */
  fatal: Promise<string>
  close(): Promise<void>
}

/**
 * The start failed and the script already wrote the reason.
 */
export class StartError extends Error {}

const DEFAULT_PAGE_PORT = 5173
const OPTIMIZER_WAIT_MS = 15_000
const OPTIMIZER_POLL_MS = 25

/**
 * The folders of the dependency optimizer runs that are not complete.
 */
const optimizerFolders = (server: ViteDevServer) => {
  try {
    return readdirSync(server.config.cacheDir).filter((name) => name.startsWith('deps_temp'))
  } catch {
    return []
  }
}

/**
 * Waits until the dependency optimizer of the server is idle, because `server.close()` does not wait for its bundle.
 * `leftovers` are the folders that an earlier process left in the cache folder.
 */
const waitForOptimizer = async (server: ViteDevServer, leftovers: ReadonlySet<string>) => {
  // The scan starts the bundle.
  await server.environments.client.depsOptimizer?.scanProcessing
  const running = () => optimizerFolders(server).some((name) => !leftovers.has(name))
  const end = Date.now() + OPTIMIZER_WAIT_MS
  while (running() && Date.now() < end) {
    await new Promise((resolvePromise) => setTimeout(resolvePromise, OPTIMIZER_POLL_MS))
  }
}
const DEFAULT_HUB_PORT = 4747
const PAGE_ADDRESS = '127.0.0.1'
const packageRoot = resolve(import.meta.dirname, '..')
const SIDECAR_SUFFIX = '.view.json'
const VIEW_SUFFIX = '.tsx'
const TEST_VIEW_SUFFIX = '.test.tsx'
const PRODUCT_LINK_PATH = /^\/constructs\/([^/]+)\/link$/

/**
 * The sources of the inputs: the input port of the page (`hub-client.ts`), the storage of the product folder, and the agent.
 */
const SESSION_ROLES: SourceRoles = {
  isPage: (source) => PAGE_INPUT_ID.test(source),
  isProductStorage: (source) => source === PRODUCT_FILES_ID || source === PRODUCT_LOADER_ID,
  isAgent: (source) => source === AGENT_RUNNER_ID || isWishId(source),
}

const STARTS_WITH_PROBLEM = 'wishem: the workbench starts with this problem; the problems panel shows it'
const HELD_READ_LIMIT_MS = 10_000

/**
 * Waits for the first read of the product loader: it sets the key `model` of the problems, or it loads the product.
 * Stops at the limit.
 */
const untilFirstRead = async (hub: Hub): Promise<void> => {
  const reader = hub.attach({ id: 'start-first-read', kind: 'output' })
  const done = () => {
    const state = hub.read()
    return (
      isModelLoaded(state[PRODUCT_LOAD_ID]) || (state.problems as { model?: unknown } | undefined)?.model !== undefined
    )
  }
  await new Promise<void>((resolve) => {
    const timer = setTimeout(resolve, HELD_READ_LIMIT_MS)
    const finish = () => {
      clearTimeout(timer)
      resolve()
    }
    const unsubscribe = reader.subscribe(() => {
      if (done()) {
        unsubscribe()
        finish()
      }
    })
    if (done()) {
      unsubscribe()
      finish()
    }
  })
  reader.close()
}

/**
 * Logs the reason when the first check of the product scripts fails, and then the line that the workbench starts.
 */
const logScriptsCheck = (folder: string, check: ProductScriptsCheck, log: (line: string) => void): boolean => {
  if (check.ok) {
    return false
  }
  log(
    check.reason === 'scripts' ?
      `wishem: the product scripts are not correct: ${check.message}`
    : `wishem: the product scripts ${folder} cannot be loaded: ${check.message}`,
  )
  log(STARTS_WITH_PROBLEM)
  return true
}

/**
 * The label of a component type in the part `product`.
 */
const labelOfProduct =
  (hub: Hub) =>
  (componentType: string): string | undefined =>
    (hub.read()[PRODUCT_ID] as Model | undefined)?.definitions.find((definition) => definition.id === componentType)
      ?.label

const isProductViewFile = (path: string) =>
  path.endsWith(SIDECAR_SUFFIX) || (path.endsWith(VIEW_SUFFIX) && !path.endsWith(TEST_VIEW_SUFFIX))

/**
 * Drops the cached transforms of the files in the folder, because the watcher can miss a quick change.
 */
const invalidateFolder = (server: ViteDevServer, folders: string[]) => {
  for (const module of server.environments.client.moduleGraph.idToModuleMap.values()) {
    if (module.file !== null && folders.includes(dirname(module.file))) {
      server.environments.client.moduleGraph.invalidateModule(module)
    }
  }
}

const VIEW_PACKAGE = '@thrashplay/wishem-ui'

/**
 * The real folder of each package that a workbench view imports, as `workbench-app` resolves it.
 */
const resolveViewPackages = (root: string): Record<string, string> => {
  const require = createRequire(join(root, 'package.json'))
  return { [VIEW_PACKAGE]: realpathSync(dirname(require.resolve(`${VIEW_PACKAGE}/package.json`))) }
}

const realOf = (path: string) => {
  try {
    return realpathSync(path)
  } catch {
    return resolve(path)
  }
}

/**
 * Gives a workbench view the module that the page has for each name of `packages`. A file in the project views folder
 * or in `src/views/` gets the map. Each other importer, each subpath, and each other bare name get no map.
 */
export const viewPackagesPlugin = (
  packages: Record<string, string>,
  root: string,
  projectViews: string | undefined,
): Plugin => {
  const folders = [join(root, 'src', 'views'), ...(projectViews === undefined ? [] : [projectViews])].map(realOf)
  const entry = join(root, 'src', 'main.tsx')
  return {
    name: 'wishem-view-packages',
    enforce: 'pre',
    async resolveId(source, importer, options) {
      if (importer === undefined || !Object.hasOwn(packages, source)) {
        return undefined
      }
      const file = realOf(importer.split('?')[0] ?? '')
      if (!folders.some((folder) => file.startsWith(folder + sep))) {
        return undefined
      }
      return this.resolve(source, entry, { ...options, skipSelf: true })
    },
  }
}

const themeFileOf = (root: string) =>
  realOf(createRequire(join(root, 'package.json')).resolve(`${VIEW_PACKAGE}/theme.css`))

/**
 * Adds the project views folder to the sources of `theme.css`, so that the CSS holds each class of a project view.
 */
const projectStylesPlugin = (folder: string | undefined): Plugin => {
  const theme = themeFileOf(packageRoot)
  return {
    name: 'wishem-project-styles',
    enforce: 'pre',
    load(id) {
      if (folder === undefined || realOf(id.split('?')[0] ?? '') !== theme) {
        return undefined
      }
      return `${readFileSync(theme, 'utf8')}\n@source ${JSON.stringify(realOf(folder))};\n`
    },
  }
}

/**
 * Puts each CSS file of the product views folder in the view scope, so that its rules apply only to the picture.
 */
export const viewScopePlugin = (folder: string | undefined): Plugin => {
  const folders = folder === undefined ? [] : [...new Set([realOf(folder), resolve(folder)])]
  return {
    name: 'wishem-view-scope',
    transform(code, id) {
      const [file = '', query = ''] = id.split('?')
      if (!file.endsWith('.css') || /(?:^|&)(?:raw|url)(?:&|=|$)/.test(query)) {
        return undefined
      }
      const real = realOf(file)
      if (!folders.some((root) => file.startsWith(root + sep) || real.startsWith(root + sep))) {
        return undefined
      }
      return { code: scopeCssText(code, VIEW_SCOPE), map: null }
    },
  }
}

/**
 * Drops the cached modules of `theme.css` and of the files that import it, so that Tailwind scans the sources again.
 */
const invalidateTheme = (server: ViteDevServer) => {
  const graph = server.environments.client.moduleGraph
  const theme = themeFileOf(packageRoot)
  for (const module of graph.getModulesByFile(theme) ?? []) {
    graph.invalidateModule(module)
    for (const importer of module.importers) {
      graph.invalidateModule(importer)
    }
  }
}

interface ViewsListOptions {
  path: '/@wishem/product-views.json' | '/@wishem/workbench-views.json'
  folder: string | undefined
  list: (folder: string) => Promise<unknown[]>
  /**
   * Checks that each saved view file of the folder can be transformed.
   */
  checkTransform: boolean
  /**
   * The process source of the problems of the product views. With it, the plugin scans at each request of the list,
   * marks a pair that cannot be transformed with `failed`, and answers a request of a failed file with `500`.
   */
  problems?: ViewProblems
  /**
   * Called before the reload for an added or a removed file of the folder; the reload then covers each file.
   */
  beforeReload?: (server: ViteDevServer) => void
}

/**
 * Answers a list of the views of a folder and reloads the page when a sidecar or a view file appears or goes, or when a
 * sidecar changes. A request of the list also clears the cached transforms of the files of the folder.
 *
 * With `checkTransform`, a saved view file that the page server cannot transform reloads the page, and the next correct
 * save of that file reloads it too. The check runs in the `hotUpdate` hook, after Vite invalidates the module.
 */
const viewsListPlugin = ({ path, folder, list, checkTransform, problems, beforeReload }: ViewsListOptions): Plugin => {
  const folders = folder === undefined ? [] : [folder, realpathSync(folder)]
  const failed = new Set<string>()
  const isViewFile = (file: string) => file.endsWith(VIEW_SUFFIX) && !file.endsWith(TEST_VIEW_SUFFIX)
  const transformFails = async (server: ViteDevServer, file: string) => {
    try {
      await server.environments.client.transformRequest(`/@fs${file}`)
      return false
    } catch {
      return true
    }
  }
  return {
    name: `wishem-views-list${path}`,
    configureServer: (server) => {
      if (folder !== undefined && problems !== undefined) {
        const absolute = resolve(folder)
        const real = realpathSync(absolute)
        server.middlewares.use(
          productViewsMiddleware(absolute === real ? [absolute] : [absolute, real], (url) =>
            server.environments.client.transformRequest(url),
          ),
        )
      }
      server.middlewares.use(path, (request, response, next) => {
        if (request.method !== 'GET') {
          next()
          return
        }
        if (folder === undefined) {
          response.setHeader('Content-Type', 'application/json')
          response.setHeader('Cache-Control', 'no-store')
          response.end(JSON.stringify({ views: [] }))
          return
        }
        invalidateFolder(server, folders)
        const scanned = problems?.scan() ?? Promise.resolve()
        scanned
          .then(() => list(folder))
          .then(async (views) => {
            if (checkTransform) {
              for (const entry of views as { sidecar: string; view?: string | null; failed?: true }[]) {
                const file = entry.view?.slice('/@fs'.length)
                const viewFails = file !== undefined && (await transformFails(server, file))
                if (file !== undefined) {
                  if (viewFails) {
                    failed.add(basename(file))
                  } else {
                    failed.delete(basename(file))
                  }
                }
                if (
                  problems !== undefined &&
                  (viewFails || (await transformFails(server, entry.sidecar.slice('/@fs'.length))))
                ) {
                  entry.failed = true
                }
              }
            }
            response.setHeader('Content-Type', 'application/json')
            response.setHeader('Cache-Control', 'no-store')
            response.end(JSON.stringify({ views }))
          })
          .catch(next)
      })
      if (folder === undefined) {
        return
      }
      const reload = (file: string) => {
        if (folders.includes(dirname(file)) && isProductViewFile(file)) {
          server.ws.send({ type: 'full-reload' })
        }
      }
      const reloadSidecar = (file: string) => {
        if (file.endsWith(SIDECAR_SUFFIX)) {
          reload(file)
        }
      }
      server.watcher.add(folder)
      // With `beforeReload`, a file of the folder that is no view file also drops the styles and reloads the page.
      const reloadAfterStyles = (file: string) => {
        if (beforeReload !== undefined && folders.includes(dirname(file))) {
          beforeReload(server)
          server.ws.send({ type: 'full-reload' })
          return
        }
        reload(file)
      }
      server.watcher.on('add', reloadAfterStyles).on('unlink', reloadAfterStyles).on('change', reloadSidecar)
    },
    hotUpdate: async function ({ type, file, modules, server }) {
      if (!checkTransform || this.environment.name !== 'client' || type !== 'update') {
        return undefined
      }
      if (!folders.includes(dirname(file))) {
        return undefined
      }
      // A file that only the problems scan transformed has no importer; its change needs no reload.
      if (
        problems !== undefined &&
        !isViewFile(file) &&
        !file.endsWith(SIDECAR_SUFFIX) &&
        modules.every((module) => module.importers.size === 0)
      ) {
        return []
      }
      if (!isViewFile(file)) {
        return undefined
      }
      const fails = await transformFails(server, file)
      const wasFailed = failed.has(basename(file))
      if (fails) {
        failed.add(basename(file))
      } else {
        failed.delete(basename(file))
      }
      if (!fails && !wasFailed) {
        return undefined
      }
      server.ws.send({ type: 'full-reload' })
      return []
    },
  }
}

const NOT_FOUND = 'HTTP/1.1 404 Not Found\r\nConnection: close\r\nContent-Length: 0\r\n\r\n'

/**
 * Passes the WebSocket at `/constructs/<id>/link` to the link of the running product construct `<id>`.
 */
const passProductLinks = (server: ViteDevServer, manager: ConstructManager | undefined) => {
  const open = new Set<Socket>()
  const idOf = (request: IncomingMessage) => {
    const path = (request.url ?? '').split('?')[0] ?? ''
    const encoded = PRODUCT_LINK_PATH.exec(path)?.[1]
    return encoded === undefined ? undefined : decodeConstructId(encoded)
  }

  server.httpServer?.on('upgrade', (request: IncomingMessage, socket: Duplex, head: Buffer) => {
    const id = idOf(request)
    if (id === undefined) {
      return
    }
    const construct = manager?.running.get(id)
    if (construct === undefined) {
      socket.end(NOT_FOUND)
      return
    }
    const target = connect({ host: PAGE_ADDRESS, port: Number(new URL(construct.linkUrl).port) })
    open.add(target)
    target.once('close', () => open.delete(target))
    target.once('connect', () => {
      const headers = request.rawHeaders.reduce(
        (text, value, index) => `${text}${index % 2 === 0 ? `${value}: ` : `${value}\r\n`}`,
        '',
      )
      target.write(`GET /link HTTP/1.1\r\n${headers}\r\n`)
      target.write(head)
      target.pipe(socket)
      socket.pipe(target)
    })
    target.on('error', () => socket.destroy())
    socket.on('error', () => target.destroy())
    target.once('close', () => socket.destroy())
    socket.once('close', () => target.destroy())
  })

  return {
    close: () => {
      open.forEach((target) => target.destroy())
    },
  }
}

/**
 * The digest of the scripts of the part `code`. It is computed again only when the part object changes.
 */
const digestOf = (hub: Hub) => {
  let last: { part: CodePart; digest: string } | undefined
  return () => {
    const part = hub.read()[CODE_ID] as CodePart | undefined
    if (part === undefined) {
      return undefined
    }
    if (last?.part !== part) {
      last = { part, digest: codeDigests(part).digest }
    }
    return last.digest
  }
}

const errorMessage = (error: unknown) => (error instanceof Error ? error.message : String(error))

/**
 * The byte services of a task: a put goes to each store of the construct, and a get reads the stores in order.
 */
const taskBytesOf = (stores: readonly StoredBytes[]): TaskBytes => ({
  put: async (data, mediaType) => {
    let hash = ''
    for (const store of stores) {
      const result = await store.put(data, { mediaType })
      if (!result.ok) {
        throw new Error(result.problems.map((problem) => problem.message).join(' ') || result.reason)
      }
      hash = result.hash
    }
    return hash
  },
  get: async (hash) => {
    for (const store of stores) {
      const bytes = await store.read(hash)
      if (bytes !== undefined) {
        return bytes
      }
    }
    return undefined
  },
})

const isPortInUse = (error: unknown) =>
  error instanceof Error &&
  ((error as { code?: string }).code === 'EADDRINUSE' || error.message.includes('already in use'))

const FREE_PORT_TRIES = 5

/**
 * Starts the listen of the page server. With port 0, Vite probes a free port and binds it in a second step, so another
 * process can take the port between the steps. In that case the listen tries again with a new probe.
 */
const listenOnFreePort = async (server: ViteDevServer, port: number): Promise<void> => {
  for (let attempt = 1; ; attempt++) {
    try {
      await server.listen()
      return
    } catch (error) {
      if (port !== 0 || !isPortInUse(error) || attempt >= FREE_PORT_TRIES) {
        throw error
      }
    }
  }
}

interface KeeperOptions {
  hub: Hub
  server: ViteDevServer
  views: string
  log: (line: string) => void
  part: 'store' | 'product'
  types: boolean
}

/**
 * Runs the generator at the start, after a change to the definitions, and after a change to a sidecar.
 * The definitions come from `part` of the hub: the storage subsystem writes each change of them to the files.
 * With `types: false`, the generator writes only the prop maps of the sidecars.
 */
const keepViewTypesCurrent = ({ hub, server, views, log, part, types }: KeeperOptions) => {
  const state: { running?: Promise<void>; again: boolean } = { again: false }
  const port = hub.attach({ id: part === 'store' ? 'view-types' : 'product-view-types', kind: 'output' })
  const definitionsOf = () => (port.read()[part] as Partial<Model> | undefined)?.definitions
  let lastArray = definitionsOf()
  let lastDefinitions = JSON.stringify(lastArray)

  const hasRequest = () => state.again

  const runOnce = async () => {
    const definitions = definitionsOf()
    if (!Array.isArray(definitions)) {
      return
    }
    try {
      const result = await generateViewTypes({ definitions, views, types })
      viewTypesLines(result).forEach(log)
    } catch (error) {
      log(`wishem: error: the generator failed (${error instanceof Error ? error.message : String(error)})`)
    }
  }

  // One run is active at a time. A request during a run starts one more run after it.
  const request = () => {
    if (state.running !== undefined) {
      state.again = true
      return
    }
    state.running = (async () => {
      do {
        state.again = false
        await runOnce()
      } while (hasRequest())
      state.running = undefined
    })()
  }

  const unsubscribe = port.subscribe((event) => {
    if (event.type !== 'applied') {
      return
    }
    const array = definitionsOf()
    if (array === lastArray) {
      return
    }
    lastArray = array
    const definitions = JSON.stringify(array)
    if (definitions !== lastDefinitions) {
      lastDefinitions = definitions
      request()
    }
  })

  const onSidecar = (path: string) => {
    if (dirname(path) === views && path.endsWith(SIDECAR_SUFFIX)) {
      request()
    }
  }
  server.watcher.add(views)
  server.watcher.on('add', onSidecar).on('change', onSidecar).on('unlink', onSidecar)

  // The watcher of Vite gives no event for a file that arrives during its scan. This watch exists before the first run.
  let startWatch: FSWatcher | undefined
  const watchFailed = (error: unknown) => {
    log(`wishem: error: the watch of the sidecars failed (${errorMessage(error)})`)
  }
  try {
    startWatch = watch(views, (_event, name) => {
      if (name?.endsWith(SIDECAR_SUFFIX) === true) {
        request()
      }
    })
    startWatch.on('error', watchFailed)
  } catch (error) {
    watchFailed(error)
  }

  request()

  return {
    stop: async () => {
      unsubscribe()
      port.close()
      startWatch?.close()
      server.watcher.off('add', onSidecar).off('change', onSidecar).off('unlink', onSidecar)
      server.watcher.unwatch(views)
      await state.running
    },
  }
}

const HELD_LINE = 'wishem: the start is held'
const SCRIPT_HOST_HELD_LINE = 'wishem: the script host start is held'

/**
 * With `WISHEM_TEST_HOLD_START=1`, holds the start until SIGINT or SIGTERM arrives. Only the tests set it.
 */
const holdForTest = async (log: (line: string) => void) => {
  if (process.env.WISHEM_TEST_HOLD_START !== '1') {
    return
  }
  const arrived = new Promise<void>((resolve) => {
    const release = () => {
      resolve()
    }
    process.once('SIGTERM', release)
    process.once('SIGINT', release)
  })
  log(HELD_LINE)
  await arrived
}

/**
 * With `WISHEM_TEST_HOLD_SCRIPT_HOST=1`, gives a promise that settles at SIGINT or SIGTERM. Only the tests set it.
 */
const scriptHostHold = (log: (line: string) => void): Promise<void> | undefined => {
  if (process.env.WISHEM_TEST_HOLD_SCRIPT_HOST !== '1') {
    return undefined
  }
  const arrived = new Promise<void>((resolve) => {
    const release = () => {
      resolve()
    }
    process.once('SIGTERM', release)
    process.once('SIGINT', release)
  })
  log(SCRIPT_HOST_HELD_LINE)
  return arrived
}

/**
 * The limit of the start of the script process, from `WISHEM_TEST_SCRIPT_HOST_START_LIMIT_MS`. Only the tests set it.
 */
const scriptHostStartLimit = (): number | undefined => {
  const value = Number(process.env.WISHEM_TEST_SCRIPT_HOST_START_LIMIT_MS)
  return Number.isInteger(value) && value > 0 ? value : undefined
}

/**
 * The call limit of the script host, from `WISHEM_TEST_SCRIPT_HOST_CALL_LIMIT_MS`. Only the tests set it.
 */
const scriptHostCallLimit = (): number | undefined => {
  const value = Number(process.env.WISHEM_TEST_SCRIPT_HOST_CALL_LIMIT_MS)
  return Number.isInteger(value) && value > 0 ? value : undefined
}

/**
 * The limit of a package call of the agent, from `WISHEM_TEST_CALL_LIMIT_MS`. Only the tests set it.
 */
const agentCallLimit = (): number | undefined => {
  const value = Number(process.env.WISHEM_TEST_CALL_LIMIT_MS)
  return Number.isInteger(value) && value > 0 ? value : undefined
}

/**
 * The limit of a package request, from `WISHEM_TEST_APPROVAL_LIMIT_MS`. Only the tests set it.
 */
const agentApprovalLimit = (): number | undefined => {
  const value = Number(process.env.WISHEM_TEST_APPROVAL_LIMIT_MS)
  return Number.isInteger(value) && value > 0 ? value : undefined
}

/**
 * Runs the callback and removes the SIGTERM listeners that it adds, so that a signal does not end the process at once.
 */
const withoutAddedExitHandlers = async <T>(create: () => Promise<T>): Promise<T> => {
  const before = new Set(process.listeners('SIGTERM'))
  const result = await create()
  for (const added of process.listeners('SIGTERM')) {
    if (!before.has(added)) {
      process.removeListener('SIGTERM', added)
    }
  }
  return result
}

/**
 * Gives the file of the secret store. A test start (`VITEST` set) with no option and no `WISHEM_SECRETS_FILE` throws,
 * so that no test reads the store of the user. A file that is not correct logs its reason and throws a `StartError`.
 */
const secretsFileOf = (option: string | undefined, log: (line: string) => void): string => {
  if (option === undefined && process.env.VITEST !== undefined && (process.env.WISHEM_SECRETS_FILE ?? '') === '') {
    throw new Error('A test start must set WISHEM_SECRETS_FILE.')
  }
  try {
    if (option === undefined) {
      return secretStoreFile()
    }
    if (!isAbsolute(option)) {
      throw new SecretStoreError('The option secretsFile must be an absolute path.')
    }
    return option
  } catch (error) {
    if (error instanceof SecretStoreError) {
      log(`wishem: ${error.message}`)
      throw new StartError('the secret store file is not correct')
    }
    throw error
  }
}

export const startWorkbench = async (options: WorkbenchOptions = {}): Promise<Workbench> => {
  const {
    model = modelFolder,
    product,
    productScripts,
    productViews,
    productTests,
    project,
    noScripts = false,
    port = DEFAULT_PAGE_PORT,
    hubPort = DEFAULT_HUB_PORT,
    toolPort = 0,
    views = resolve(packageRoot, 'src', 'views'),
    viewTypes = true,
    cacheDir,
    serveFolders = [],
    writeViews = true,
  } = options
  const log =
    options.log ??
    ((line: string) => {
      console.log(line)
    })
  const secretStore = createSecretStore({ file: secretsFileOf(options.secretsFile, log) })
  const walks = new Map<string, readonly PackageLink[]>()
  /**
   * The links of the project of a scripts folder: one walk for each start and project.
   */
  const linksOf = (folder: string | undefined): readonly PackageLink[] | undefined => {
    const packages = folder === undefined ? undefined : scriptPackages(folder)
    if (packages === undefined) {
      return undefined
    }
    const found = options.links ?? walks.get(packages.root) ?? outsideLinks(packages.root)
    walks.set(packages.root, found)
    return found
  }

  if (options.scripts !== undefined && noScripts) {
    log('wishem: --scripts and --no-scripts cannot be used together')
    throw new StartError('--scripts and --no-scripts cannot be used together')
  }

  if (productScripts !== undefined && product === undefined) {
    log('wishem: --product-scripts needs --product')
    throw new StartError('--product-scripts needs --product')
  }

  if (productViews !== undefined && product === undefined) {
    log('wishem: --product-views needs --product')
    throw new StartError('--product-views needs --product')
  }

  if (productTests !== undefined && product === undefined) {
    log('wishem: --product-tests needs --product')
    throw new StartError('--product-tests needs --product')
  }

  if (project !== undefined && product === undefined) {
    log('wishem: --project needs --product')
    throw new StartError('--project needs --product')
  }

  const scripts = noScripts ? undefined : (options.scripts ?? (options.model === undefined ? scriptsFolder : undefined))

  const storeCode: CodeFolders = {
    ...(scripts === undefined ? {} : { scripts: resolve(scripts) }),
    views,
    ...(writeViews ? {} : { readOnly: ['views'] as const }),
  }
  const productCode: CodeFolders | undefined =
    (
      product === undefined ||
      (productScripts === undefined && productViews === undefined && productTests === undefined)
    ) ?
      undefined
    : {
        ...(productScripts === undefined ? {} : { scripts: resolve(productScripts) }),
        ...(productViews === undefined ? {} : { views: resolve(productViews) }),
        ...(productTests === undefined ? {} : { tests: resolve(productTests) }),
      }
  const productLog = (line: string) => {
    log(line.replace(/^wishem: /, 'wishem: product: '))
  }

  const viewPackages = resolveViewPackages(packageRoot)
  const defaultViews = resolve(packageRoot, 'src', 'views')
  const viewsExist = existsSync(views) && statSync(views).isDirectory()
  const isProjectViews =
    options.views !== undefined &&
    (viewsExist ? realpathSync(views) !== realpathSync(defaultViews) : resolve(views) !== defaultViews)
  const projectViews = isProjectViews && viewsExist ? views : undefined

  log(`wishem: model ${model}`)
  if (scripts !== undefined) {
    if (!existsSync(scripts) || !statSync(scripts).isDirectory()) {
      log(`wishem: the scripts folder ${scripts} does not exist`)
      throw new StartError('the scripts folder does not exist')
    }
    log(`wishem: scripts ${scripts}`)
  }
  if (isProjectViews) {
    log(viewsExist ? `wishem: workbench views ${views}` : `wishem: the workbench views folder ${views} does not exist`)
  }
  if (product !== undefined) {
    log(`wishem: product ${product}`)
  }
  if (productScripts !== undefined) {
    if (!existsSync(productScripts) || !statSync(productScripts).isDirectory()) {
      log(`wishem: the product scripts folder ${productScripts} does not exist`)
      throw new StartError('the product scripts folder does not exist')
    }
    log(`wishem: product scripts ${productScripts}`)
  }
  if (productViews !== undefined) {
    if (!existsSync(productViews) || !statSync(productViews).isDirectory()) {
      log(`wishem: the product views folder ${productViews} does not exist`)
      throw new StartError('the product views folder does not exist')
    }
    log(`wishem: product views ${productViews}`)
  }
  if (productTests !== undefined) {
    if (!existsSync(productTests) || !statSync(productTests).isDirectory()) {
      log(`wishem: the product tests folder ${productTests} does not exist`)
      throw new StartError('the product tests folder does not exist')
    }
    log(`wishem: product tests ${productTests}`)
  }

  // A script with no code file stops the start, so the repair comes before the check and the script process.
  await repairCodeFolders({ folders: storeCode, modelFolder: model, log })
  if (productCode !== undefined && product !== undefined) {
    await repairCodeFolders({ folders: productCode, modelFolder: product, log: productLog })
  }
  if (existsSync(views)) {
    await logRefusedViewFiles(views, log)
  }
  if (productViews !== undefined) {
    await logRefusedViewFiles(productViews, productLog)
  }
  const checkLinks = linksOf(productScripts)
  const scriptProblems =
    productScripts === undefined ? undefined : (
      startScriptProblems({
        folder: productScripts,
        ...(checkLinks === undefined ? {} : { links: checkLinks }),
        onLine: (line) => {
          log(`wishem: check: ${line}`)
        },
        onWatchError: (message) => {
          log(`wishem: the watch of the product scripts stopped: ${message}`)
        },
      })
    )
  const { stopSignal } = options
  if (scriptProblems !== undefined && stopSignal !== undefined) {
    const abortCheck = () => {
      scriptProblems.close().catch(() => undefined)
    }
    if (stopSignal.aborted) {
      abortCheck()
    } else {
      stopSignal.addEventListener('abort', abortCheck, { once: true })
    }
  }
  let startsPrinted = false
  if (scriptProblems !== undefined && productScripts !== undefined) {
    const firstCheck = await scriptProblems.first
    if (stopSignal?.aborted !== true) {
      startsPrinted = logScriptsCheck(productScripts, firstCheck, log)
    }
  }
  const closeProblems = async () => {
    await scriptProblems?.close()
  }

  let host: ScriptHost | undefined
  let modelService: ModelHost | undefined
  if (scripts !== undefined) {
    try {
      modelService = await startModelService({ log })
    } catch (error) {
      log(`wishem: the model service cannot start: ${errorMessage(error)}`)
      throw new StartError('the model service cannot start')
    }
    const startTimeoutMs = options.startTimeoutMs ?? scriptHostStartLimit()
    const callTimeoutMs = options.callTimeoutMs ?? scriptHostCallLimit()
    try {
      const hostLinks = linksOf(resolve(scripts))
      host = await startScriptHost({
        folder: resolve(scripts),
        builtInScripts: stagesFolder,
        ...(hostLinks === undefined ? {} : { links: hostLinks }),
        byteIndex: 'bytes',
        isPerson,
        taskBytes: () => taskBytes,
        readSecrets: (names) => secretStore.get(names),
        model: modelService,
        ...(product === undefined ? {} : { targets: [PRODUCT_ID] }),
        ...(callTimeoutMs === undefined ? {} : { callTimeoutMs }),
        ...(startTimeoutMs === undefined ? {} : { startTimeoutMs }),
        ...(options.closeKillMs === undefined ? {} : { closeKillMs: options.closeKillMs }),
        onLine: (text) => {
          log(`wishem: scripts: ${text}`)
        },
        onWarning: log,
        holdStart: scriptHostHold(log),
      })
    } catch (error) {
      log(`wishem: the workbench scripts are not correct: ${errorMessage(error)}`)
      await closeProblems()
      throw new StartError('the workbench scripts are not correct')
    }
    log(`wishem: workbench scripts run in the process ${String(host.pid)}`)
  }
  const scriptHost = host
  let resolveTaskBytes: (bytes: TaskBytes) => void = () => undefined
  const taskBytes = new Promise<TaskBytes>((resolve) => {
    resolveTaskBytes = resolve
  })
  let attached: AttachedScriptHost | undefined
  let taskStorage: TaskStorage | undefined
  const closeScripts = async () => {
    attached?.close()
    await scriptHost?.close()
    await modelService?.stop()
  }

  let resolveFatal: (line: string) => void = () => undefined
  const fatal = new Promise<string>((resolve) => {
    resolveFatal = resolve
  })
  const projectPackages = options.packages
  const startLinks = projectPackages === undefined ? [] : (options.links ?? outsideLinks(projectPackages.root))
  const constructPackages: ConstructPackages | undefined =
    projectPackages === undefined ? undefined : (
      {
        root: projectPackages.root,
        workspaceText: projectPackages.workspaceText,
        npmrcText: projectPackages.npmrcText,
        first: { install: firstInstall(projectPackages.first), installed: installedVersions(projectPackages.root) },
        install: async ({ force, signal }) => {
          const { root } = projectPackages
          const before = installedVersions(root)
          const run = await projectPackages.install({ force, signal })
          if (!run.ok && 'stopped' in run) {
            return { run, installed: before, restart: [] }
          }
          ensurePackageFolders(root)
          const known = new Set(startLinks.map((link) => link.path))
          const added = outsideLinks(root).filter((link) => !known.has(link.path))
          if (added.length > 0) {
            added.forEach((link) => {
              log(linkWarning(link))
            })
            log(LINK_STOP)
            resolveFatal(LINK_STOP)
          }
          const installed = installedVersions(root)
          return { run, installed, restart: changedVersions(before, installed) }
        },
      }
    )

  // The session log attaches after `workbench at` and the first asset scan of each mounted store.
  const mountedStores = product === undefined ? ['store'] : ['store', 'product']
  const firstScans = new Set<string>()
  const sessionState: { log?: SessionLog; printed: boolean; detach?: () => void } = { printed: false }
  const attachSessionWhenReady = () => {
    const sessionLog = sessionState.log
    if (
      sessionLog === undefined ||
      !sessionState.printed ||
      sessionState.detach !== undefined ||
      !mountedStores.every((store) => firstScans.has(store))
    ) {
      return
    }
    sessionState.detach = attachSessionLog(
      construct.hub.attach({ id: 'session-log', kind: 'output' }),
      sessionLog,
      SESSION_ROLES,
      log,
    )
  }
  const onAssetScan = (store: string, scan: AssetScan) => {
    firstScans.add(store)
    attachSessionWhenReady()
    options.onAssetScan?.(store, scan)
  }

  const started: { packageStorage?: Construct['packageStorage'] } = {}
  let construct: Construct
  try {
    construct = await startConstruct({
      folder: model,
      ...(constructPackages === undefined ? {} : { packages: constructPackages }),
      product,
      port: hubPort,
      log,
      problems: true,
      ...(product === undefined ? {} : { holdProduct: true }),
      code: { store: storeCode, ...(productCode === undefined ? {} : { product: productCode }) },
      ...(options.onCodeSync === undefined ? {} : { onCodeSync: options.onCodeSync }),
      ...(options.holdCodeWrite === undefined ? {} : { holdCodeWrite: options.holdCodeWrite }),
      subsystems: [
        ...(product === undefined ? [] : [createConstructList({ load: PRODUCT_LOAD_ID })]),
        createWishList(),
        ...(project === undefined ? [] : [createBuildState({ project: basename(project.root) }), createExportState()]),
        createChangeList(),
        ...(scriptHost === undefined ? [] : [createTasks({ inputs: scriptHost.update.inputs })]),
      ],
      ...(options.onStorageIdle === undefined ? {} : { onStorageIdle: options.onStorageIdle }),
      onAssetScan,
      ...(options.onAssetWrite === undefined ? {} : { onAssetWrite: options.onAssetWrite }),
      ...(scriptHost === undefined ?
        {}
      : {
          wrapStore: (store) => [scriptHost.update, createWritesStore(store)],
          wrapProduct: (store) => createWritesStore(store, { owner: 'store', inputs: scriptHost.update.inputs }),
          onStart: async (hub: Hub) => {
            // The restore of the facts comes before `update/start`.
            taskStorage = await attachTaskStorage(hub, {
              folder: model,
              onLine: log,
              ...(options.onTaskWrite === undefined ? {} : { onWrite: options.onTaskWrite }),
            })
            attached = await attachScriptHost(hub, scriptHost, {
              onLine: log,
              ...(scripts === undefined ? {} : { codeDigest: digestOf(hub) }),
              ...(options.holdScriptsStart === undefined ? {} : { holdScriptsStart: options.holdScriptsStart }),
              onRestart: () => {
                void started.packageStorage?.loaded('workbench')
              },
              onLoaded: () => {
                void started.packageStorage?.loaded('workbench')
              },
            })
          },
        }),
    })
  } catch (error) {
    await taskStorage?.close()
    await closeScripts().catch(() => undefined)
    await closeProblems().catch(() => undefined)
    if (error instanceof ModelError) {
      error.problems.forEach((problem) => {
        log(formatProblem(problem))
      })
      log('wishem: the model is not correct, so the workbench did not start')
      throw new StartError('the model is not correct')
    }
    if (isPortInUse(error)) {
      log(`wishem: port ${hubPort} is in use`)
      throw new StartError('the port of the hub is in use')
    }
    throw error
  }

  started.packageStorage = construct.packageStorage
  if (construct.problems !== undefined) {
    scriptProblems?.attach(construct.problems, labelOfProduct(construct.hub))
  }
  resolveTaskBytes(taskBytesOf(Object.values(construct.bytes)))

  let changeUndo: ChangeUndoRunner | undefined
  let pipelines: WorkbenchPipelines | undefined
  let history: PipelineHistory | undefined
  // The history, the reconciler, and the change runner end first, then the task storage, then the hub.
  const closeConstruct = async () => {
    try {
      try {
        history?.close()
        await history?.idle()
        await pipelines?.close()
        await changeUndo?.close()
      } finally {
        await taskStorage?.close()
      }
    } finally {
      await construct.close()
    }
  }
  try {
    changeUndo = attachChangeUndo({ hub: construct.hub, log })
    // A pipeline needs the image assets of a product and the scripts that run its stages.
    if (product !== undefined && scriptHost !== undefined) {
      pipelines = await attachWorkbenchPipelines({
        hub: construct.hub,
        bytes: { workbench: construct.bytes.store, product: construct.bytes.product },
        log,
      })
      const stored = [construct.bytes.store, construct.bytes.product]
      history = attachPipelineHistory({
        reader: construct.hub.attach({ id: 'pipeline-history', kind: 'output' }),
        folder: model,
        stageTypes: pipelines.stageTypes,
        ensure: async (hash) => {
          for (const bytes of stored) {
            const entry = await bytes.ensure(hash)
            if (entry !== undefined) {
              return entry
            }
          }
          return undefined
        },
        log,
      })
    }
  } catch (error) {
    await closeConstruct()
    await closeScripts().catch(() => undefined)
    throw error
  }

  if (product !== undefined && construct.productHeld === true) {
    await untilFirstRead(construct.hub)
    log('wishem: product: the model is not correct, so the product is empty until its files are correct')
    if (!startsPrinted) {
      log(STARTS_WITH_PROBLEM)
    }
  } else if (product !== undefined) {
    log(`wishem: product: ${describeCounts(construct.hub.read()[PRODUCT_ID] as Model)}`)
  }

  let manager: ConstructManager | undefined
  const productLinks = linksOf(productScripts)
  const launch =
    product === undefined ? undefined : (
      childProcessLauncher({
        productScripts,
        ...(productLinks === undefined ? {} : { links: productLinks }),
        readBytes: (hash) => construct.bytes.product.read(hash),
        writeBytes: (data) => createByteStore({ folder: product }).write(data),
        readSecrets: (names) => secretStore.get(names),
      })
    )
  try {
    const productLoaded = () => {
      void construct.packageStorage?.loaded('product')
    }
    manager =
      launch === undefined ? undefined : (
        attachConstructManager({ hub: construct.hub, launch, log, onRestart: productLoaded, onLoaded: productLoaded })
      )
  } catch (error) {
    await closeProblems().catch(() => undefined)
    await closeConstruct()
    await closeScripts().catch(() => undefined)
    throw error
  }

  let runner: BuildRunner | undefined
  let exportRunner: ExportRunner | undefined
  // A runner waits for a build or an export that runs. It touches no construct.
  const closeRunners = async () => {
    try {
      await runner?.close()
    } finally {
      await exportRunner?.close()
    }
  }
  try {
    if (project !== undefined && product !== undefined) {
      const runnerOptions = {
        hub: construct.hub,
        root: project.root,
        project: basename(project.root),
        product,
        productScripts,
        productViews,
        ...(options.build === undefined ? {} : { build: options.build }),
      }
      runner = attachBuildRunner(runnerOptions)
      exportRunner = attachExportRunner(runnerOptions)
    }
  } catch (error) {
    await closeRunners().catch(() => undefined)
    await manager?.close().catch(() => undefined)
    await closeConstruct()
    await closeScripts().catch(() => undefined)
    throw error
  }

  const closeManager = async () => {
    try {
      await closeRunners()
    } finally {
      await manager?.close()
    }
  }

  const constructs = manager
  const callLimitMs = agentCallLimit()
  const approvalLimitMs = agentApprovalLimit()
  let tools: ToolServer
  try {
    tools = await startToolServer({
      hub: construct.hub,
      onImageCall: (call) => {
        sessionState.log?.append({ kind: 'image-call', ...call })
      },
      bytes: {
        workbench: construct.bytes.store,
        ...(product === undefined ? {} : { product: construct.bytes.product }),
      },
      port: toolPort,
      ...(callLimitMs === undefined ? {} : { callLimitMs }),
      ...(projectPackages === undefined ?
        {}
      : { packages: { root: projectPackages.root, view: projectPackages.view } }),
      ...(projectPackages === undefined ? {} : { project: { root: projectPackages.root, hidden: [secretStore.file] } }),
      ...(options.checker === undefined ? {} : { checker: options.checker }),
      ...(pipelines === undefined ? {} : { stageTypes: pipelines.stageTypes }),
      ...(history === undefined ? {} : { history }),
      ...(constructs === undefined ? {} : { game: { read: () => constructs.running.get('play')?.reader.read() } }),
      ...(launch === undefined ?
        {}
      : {
          playTest: {
            launch,
            onLine: (id, line) => {
              log(`wishem: construct ${id}: ${line}`)
            },
          },
        }),
      folders: {
        workbench: {
          views,
          ...(scripts === undefined ? {} : { scripts: resolve(scripts) }),
          ...(options.views === undefined ? { viewsImportRoot: resolve(packageRoot, 'src') } : {}),
          viewPackages,
          ...(writeViews ? {} : { readOnly: ['views'] as const }),
        },
        ...(product === undefined ?
          {}
        : {
            product: {
              ...(productViews === undefined ? {} : { views: productViews }),
              ...(productScripts === undefined ? {} : { scripts: productScripts }),
              ...(productTests === undefined ? {} : { tests: productTests }),
            },
          }),
      },
    })
  } catch (error) {
    await closeManager().catch(() => undefined)
    await closeProblems().catch(() => undefined)
    await closeConstruct()
    await closeScripts().catch(() => undefined)
    log(
      `wishem: the tool server cannot start${toolPort === 0 ? '' : ` on 127.0.0.1:${String(toolPort)}`}: ${errorMessage(error)}`,
    )
    throw new StartError('the tool server cannot start')
  }

  let agent: AgentRunner
  try {
    agent = attachAgent({
      hub: construct.hub,
      tools,
      adapter: options.agent ?? createClaudeAdapter(claudeAdapterOptions(options, process.env)),
      ...(approvalLimitMs === undefined ? {} : { approvalLimitMs }),
      onTimes: wishTimesWriter({ folder: model, log }),
      log,
    })
  } catch (error) {
    await tools.close().catch(() => undefined)
    await closeManager().catch(() => undefined)
    await closeProblems().catch(() => undefined)
    await closeConstruct()
    await closeScripts().catch(() => undefined)
    throw error
  }

  if (options.sessions !== undefined) {
    try {
      sessionState.log = createSessionLog({ folder: resolve(options.sessions), log })
    } catch (error) {
      log(
        `wishem: the session log cannot be written (${errorMessage(error)}). The workbench goes on with no session log.`,
      )
    }
  }

  const allowedFolders = [
    ...packageServeFolders(packageRoot),
    ...(productViews === undefined ? [] : [productViews]),
    ...(projectViews === undefined ? [] : [projectViews, realpathSync(projectViews)]),
    ...serveFolders,
  ]
  const proxy = { target: construct.url, ws: true, changeOrigin: false }
  let server: ViteDevServer | undefined
  let links: { close: () => void } | undefined
  const problemList = construct.problems
  const viewProblems =
    productViews === undefined || problemList === undefined ?
      undefined
    : createViewProblems({
        folder: productViews,
        set: (rows) => problemList.set('views', rows),
        invalidate: () => {
          if (server !== undefined) {
            invalidateFolder(server, [resolve(productViews), realOf(productViews)])
          }
        },
        transform: (url) => {
          if (server === undefined) {
            return Promise.reject(new Error('the page server is not started'))
          }
          return server.environments.client.transformRequest(url)
        },
        watch: (listener) => {
          const watcher = server?.watcher
          watcher?.on('add', listener).on('change', listener).on('unlink', listener)
          return () => {
            watcher?.off('add', listener).off('change', listener).off('unlink', listener)
          }
        },
        log,
      })
  let leftovers: ReadonlySet<string> = new Set()
  try {
    server = await withoutAddedExitHandlers(() =>
      createServer({
        root: packageRoot,
        // The runner loads the config with no temporary file in a node_modules folder.
        configLoader: 'runner',
        ...(cacheDir === undefined ? {} : { cacheDir }),
        logLevel: 'warn',
        plugins: [
          ...(options.plugins ?? []),
          viewPackagesPlugin(viewPackages, packageRoot, projectViews),
          projectStylesPlugin(projectViews),
          viewScopePlugin(productViews),
          viewFilesPlugin([views, ...(productViews === undefined ? [] : [productViews])], log),
          viewsListPlugin({
            path: '/@wishem/product-views.json',
            folder: productViews,
            list: productViewPairs,
            checkTransform: true,
            ...(viewProblems === undefined ? {} : { problems: viewProblems }),
          }),
          viewsListPlugin({
            path: '/@wishem/workbench-views.json',
            folder: projectViews,
            list: workbenchViewList,
            checkTransform: true,
            beforeReload: invalidateTheme,
          }),
          productBytesPlugin(() => manager, {
            entries: () => construct.hub.read()[PRODUCT_BYTES_ID] as ByteIndexPart | undefined,
            read: (hash) => construct.bytes.product.read(hash),
          }),
          pipelineStatesPlugin({
            pageOrigin: () => `http://${PAGE_ADDRESS}:${String((server?.httpServer?.address() as AddressInfo).port)}`,
            history: () => history,
            isImageAsset: (asset) => {
              const joined = construct.hub.read()
              return (
                pipelines !== undefined &&
                readPipeline(
                  {
                    product: joined[PRODUCT_ID] as Model,
                    workbench: joined.store as Model,
                    tasks: joined[TASKS_ID],
                    digest: '',
                    files: {},
                    stageTypes: pipelines.stageTypes(),
                  },
                  asset,
                ) !== undefined
              )
            },
          }),
          importPlugin(() => (product === undefined ? undefined : construct.bytes.product), {
            workbench: () => construct.bytes.store,
            log,
          }),
          pipelineBytesPlugin({
            pageOrigin: () => `http://${PAGE_ADDRESS}:${String((server?.httpServer?.address() as AddressInfo).port)}`,
            product: () => (product === undefined ? undefined : construct.bytes.product),
            workbench: () => construct.bytes.store,
          }),
          ...(project === undefined ?
            []
          : [
              exportPlugin({
                root: project.root,
                pageHost: () => `${PAGE_ADDRESS}:${String((server?.httpServer?.address() as AddressInfo).port)}`,
                readPart: () => construct.hub.read()[EXPORT_ID] as ExportPart | undefined,
              }),
            ]),
          guidePlugin({ file: () => (project === undefined ? undefined : join(project.root, 'PROJECT-GUIDE.md')) }),
          secretsPlugin(secretStore, {
            pageOrigin: () => `http://${PAGE_ADDRESS}:${String((server?.httpServer?.address() as AddressInfo).port)}`,
          }),
          codePlugin(
            {
              save: (args) => tools.saveCode(args),
              newCode: (args) => tools.newCode(args),
              addProps: (args) => tools.addProps(args),
            },
            {
              pageOrigin: () => `http://${PAGE_ADDRESS}:${String((server?.httpServer?.address() as AddressInfo).port)}`,
            },
          ),
          ...(sessionState.log === undefined ?
            []
          : [
              sessionPlugin(sessionState.log, {
                pageOrigin: () =>
                  `http://${PAGE_ADDRESS}:${String((server?.httpServer?.address() as AddressInfo).port)}`,
              }),
            ]),
        ],
        ...(productViews === undefined && projectViews === undefined ?
          {}
        : { resolve: { dedupe: ['react', 'react-dom'] } }),
        server: {
          ...(projectViews === undefined ? {} : { hmr: { overlay: false } }),
          fs: { allow: allowedFolders },
          host: PAGE_ADDRESS,
          port,
          strictPort: true,
          proxy: { '^/(?:link$|bytes/)': proxy },
        },
      }),
    )
    leftovers = new Set(optimizerFolders(server))
    await holdForTest(log)
    await listenOnFreePort(server, port)
    links = passProductLinks(server, manager)
    await viewProblems?.start()
  } catch (error) {
    // Each part closes. The start error below is the one to report.
    viewProblems?.close()
    if (server !== undefined && cacheDir !== undefined) {
      await waitForOptimizer(server, leftovers).catch(() => undefined)
    }
    await server?.close().catch(() => undefined)
    await agent.close().catch(() => undefined)
    await tools.close().catch(() => undefined)
    await closeManager().catch(() => undefined)
    await closeProblems().catch(() => undefined)
    await closeConstruct()
    await closeScripts().catch(() => undefined)
    if (sessionState.log !== undefined) {
      rmSync(sessionState.log.file, { force: true })
    }
    if (isPortInUse(error)) {
      log(`wishem: port ${port} is in use`)
      throw new StartError('the port of the page is in use')
    }
    throw error
  }

  const pageUrl = `http://${PAGE_ADDRESS}:${String((server.httpServer?.address() as AddressInfo).port)}/`
  log(`wishem: link at ${construct.linkUrl}`)
  log(`wishem: tool server at ${tools.url}`)
  log(`wishem: secret store at ${secretStore.file}`)
  log(`wishem: workbench at ${pageUrl}`)
  sessionState.printed = true
  const codeCheckFolders = {
    ...(productScripts === undefined ? {} : { scripts: resolve(productScripts) }),
    ...(productViews === undefined ? {} : { views: resolve(productViews) }),
  }
  const codeCheck =
    product !== undefined && construct.problems !== undefined && Object.keys(codeCheckFolders).length > 0 ?
      startCodeCheckProblems({
        hub: construct.hub,
        list: construct.problems,
        checker: options.codeCheck?.checker ?? createCodeChecker(options.codeCheck?.checkerOptions),
        folders: codeCheckFolders,
        log: (line: string) => {
          log(`wishem: check: ${line}`)
        },
        ...(process.env.WISHEM_TEST_CODE_CHECK_LOG === '1' ?
          {
            testLog: (line: string) => {
              log(line)
            },
          }
        : {}),
      })
    : undefined
  if (codeCheck !== undefined) {
    if (stopSignal?.aborted === true) {
      codeCheck.close().catch(() => undefined)
    } else {
      stopSignal?.addEventListener(
        'abort',
        () => {
          codeCheck.close().catch(() => undefined)
        },
        { once: true },
      )
    }
    codeCheck.start()
  }
  attachSessionWhenReady()

  const keeper =
    viewTypes ? keepViewTypesCurrent({ hub: construct.hub, server, views, log, part: 'store', types: true }) : undefined
  const productKeeper =
    product !== undefined && productViews !== undefined ?
      keepViewTypesCurrent({
        hub: construct.hub,
        server,
        views: resolve(productViews),
        log: productLog,
        part: 'product',
        types: false,
      })
    : undefined

  return {
    pageUrl,
    linkUrl: construct.linkUrl,
    tools,
    hub: construct.hub,
    ...(construct.problems === undefined ? {} : { problems: construct.problems }),
    fatal,
    close: async () => {
      await codeCheck?.close()
      viewProblems?.close()
      sessionState.detach?.()
      try {
        try {
          try {
            await productKeeper?.stop()
          } finally {
            await keeper?.stop()
          }
        } finally {
          try {
            await agent.close()
          } finally {
            try {
              await tools.close()
            } finally {
              await closeManager()
            }
          }
        }
      } finally {
        try {
          links.close()
          if (cacheDir !== undefined) {
            await waitForOptimizer(server, leftovers)
          }
          await server.close()
        } finally {
          try {
            await closeProblems()
            await closeConstruct()
          } finally {
            await closeScripts()
          }
        }
      }
    },
  }
}

const parsePort = (name: string, value: string | undefined, fallback: number) => {
  if (value === undefined) {
    return fallback
  }
  const number = Number(value)
  if (!Number.isInteger(number) || number < 0 || number > 65535) {
    throw new Error(`${name} must be a number from 0 to 65535`)
  }
  return number
}

const exitAfter = (error: unknown): never => {
  if (!(error instanceof StartError)) {
    console.error(error instanceof Error ? `wishem: ${error.message}` : error)
  }
  process.exit(1)
}

/**
 * Starts the workbench and keeps it until SIGINT or SIGTERM. The signal handlers are in place before the start.
 * Ends the process: exit code 0 after a stop, 1 after a start that failed.
 * `afterStart` runs once the workbench runs; an error of it is printed and the workbench keeps running.
 */
export const runWorkbench = async (
  options: WorkbenchOptions,
  afterStart?: (workbench: Workbench) => Promise<void>,
): Promise<void> => {
  try {
    // The handler is in place before the start prints the addresses.
    const stopState: { requested: boolean; run?: () => void } = { requested: false }
    const stopController = new AbortController()
    const stop = () => {
      if (stopState.requested) {
        return
      }
      process.exitCode = 0 // Vite keeps an exit code that is set
      stopState.requested = true
      stopController.abort()
      stopState.run?.()
    }
    process.on('SIGINT', stop)
    process.on('SIGTERM', stop)
    const workbench = await startWorkbench({ ...options, stopSignal: stopController.signal })
    const stopWorkbench = (code = 0) => {
      workbench.close().then(
        () => process.exit(code),
        (error: unknown) => {
          console.error(`wishem: cannot stop: ${String(error)}`)
          process.exit(1)
        },
      )
    }
    // Removes the exit handler of Vite, so that one handler stops both parts.
    for (const other of process.listeners('SIGTERM')) {
      if (other !== stop) {
        process.removeListener('SIGTERM', other)
      }
    }
    stopState.run = () => {
      stopWorkbench()
    }
    void workbench.fatal.then(() => {
      stopWorkbench(1)
    })
    if (stopState.requested) {
      stopWorkbench()
    } else if (afterStart !== undefined) {
      afterStart(workbench).catch((error: unknown) => {
        console.error(`wishem: error: ${errorMessage(error)}`)
      })
    }
  } catch (error) {
    exitAfter(error)
  }
}

/**
 * The command-line options of the workbench, for `parseArgs`.
 */
export const OPTION_SPEC = {
  model: { type: 'string' },
  product: { type: 'string' },
  'product-scripts': { type: 'string' },
  'product-views': { type: 'string' },
  'product-tests': { type: 'string' },
  project: { type: 'string' },
  port: { type: 'string' },
  'hub-port': { type: 'string' },
  views: { type: 'string' },
  'no-view-types': { type: 'boolean' },
  scripts: { type: 'string' },
  'no-scripts': { type: 'boolean' },
  sessions: { type: 'string' },
} as const

type OptionValues = Partial<Record<keyof typeof OPTION_SPEC, string | boolean>>

/**
 * Turns parsed command-line values into options. Throws an `Error` for a value that is not correct.
 */
export const optionsFromValues = (values: OptionValues): WorkbenchOptions => {
  const text = (
    name:
      | 'model'
      | 'product'
      | 'product-scripts'
      | 'product-views'
      | 'product-tests'
      | 'project'
      | 'views'
      | 'scripts'
      | 'sessions',
  ) => {
    const value = values[name]
    return typeof value === 'string' ? value : undefined
  }
  for (const name of [
    'product',
    'product-views',
    'product-scripts',
    'product-tests',
    'project',
    'scripts',
    'sessions',
  ] as const) {
    if (text(name) === '') {
      throw new Error(`--${name} must be a folder`)
    }
  }
  const base = process.env.INIT_CWD ?? process.cwd()
  const path = (
    name:
      | 'model'
      | 'product'
      | 'product-scripts'
      | 'product-views'
      | 'product-tests'
      | 'project'
      | 'views'
      | 'scripts'
      | 'sessions',
  ) => {
    const value = text(name)
    // pnpm runs the script in the package folder and sets INIT_CWD to the folder of the person.
    return value === undefined ? undefined : resolve(base, value)
  }
  const portText = (name: 'port' | 'hub-port') => {
    const value = values[name]
    return typeof value === 'string' ? value : undefined
  }
  const projectRoot = path('project')
  return {
    model: path('model'),
    product: path('product'),
    productScripts: path('product-scripts'),
    productViews: path('product-views'),
    productTests: path('product-tests'),
    ...(projectRoot === undefined ? {} : { project: { root: projectRoot } }),
    port: parsePort('--port', portText('port'), DEFAULT_PAGE_PORT),
    hubPort: parsePort('--hub-port', portText('hub-port'), DEFAULT_HUB_PORT),
    views: path('views'),
    viewTypes: values['no-view-types'] !== true,
    scripts: path('scripts'),
    noScripts: values['no-scripts'] === true,
    sessions: path('sessions'),
  }
}

/**
 * Parses the command-line arguments into options. Throws an `Error` for an argument that is not correct.
 */
export const optionsFromArgs = (args: readonly string[]): WorkbenchOptions =>
  optionsFromValues(parseArgs({ args: [...args], options: OPTION_SPEC }).values)

/**
 * The options of the Claude adapter: the command, and the model from `agentModel`, else from `WISHEM_AGENT_MODEL`.
 */
export const claudeAdapterOptions = (
  options: Pick<WorkbenchOptions, 'claudeCommand' | 'agentModel'>,
  env: NodeJS.ProcessEnv,
): ClaudeAdapterOptions => {
  const model = options.agentModel ?? (env.WISHEM_AGENT_MODEL === '' ? undefined : env.WISHEM_AGENT_MODEL)
  return {
    ...(options.claudeCommand === undefined ? {} : { command: options.claudeCommand }),
    ...(model === undefined ? {} : { model }),
  }
}

const main = async () => {
  let options: WorkbenchOptions
  try {
    options = optionsFromArgs(process.argv.slice(2))
  } catch (error) {
    return exitAfter(error)
  }
  await runWorkbench(options)
}

if (import.meta.filename === process.argv[1]) {
  void main()
}
