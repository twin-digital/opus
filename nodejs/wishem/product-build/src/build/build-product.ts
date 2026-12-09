import { realpathSync } from 'node:fs'
import { cp, lstat, mkdir, readdir, readFile, rename, rm, stat, writeFile } from 'node:fs/promises'
import { basename, dirname, isAbsolute, join, relative, resolve, sep } from 'node:path'
import { checkProductScripts } from '@thrashplay/wishem-construct-manager/node'
import { validateModel } from '@thrashplay/wishem-core'
import type { ByteIndexPart, Model } from '@thrashplay/wishem-core'
import { readModelFolder, withSource } from '@thrashplay/wishem-host-nodejs'
import { createByteStore } from '@thrashplay/wishem-host-nodejs/byte-store'
import { describeCounts, formatProblem } from '@thrashplay/wishem-host-nodejs/format'
import { createModelBytesReader, readByteFile, readVerified } from '@thrashplay/wishem-host-nodejs/model-files'
import { readModelBytes } from '@thrashplay/wishem-host-nodejs/model-bytes'
import { createDockerCli, DOCKER_REQUIRED_MESSAGE, exportGodotPack } from '@thrashplay/wishem-renderer-godot'
import type { ExportGodotPackOptions } from '@thrashplay/wishem-renderer-godot'
import { collectInputMaps } from '@thrashplay/wishem-renderer-react/input-map'
import { list } from 'tar'
import { build } from 'vite'
import type { Rolldown } from 'vite'
import { writeArchive } from './archive.js'
import { BuildError } from './build-error.js'
import { notInstalledLines, outsideLinkLines } from './installed.js'
import { checkLoad, loadCheckLine } from './load-check.js'
import { findProjectModule, findWorkbenchModule, workbenchModuleLine } from './module-check.js'
import { writeNotices } from './notices.js'
import { inputMapFiles, pageConfig, reactViewNames } from './page-config.js'
import { bundleErrorPackage, packageLine, printable, reasonLine, stackPackage } from './package-line.js'
import { notProjectLine, productSources, refusalLine, viewRefusalLine } from './product-sources.js'
import type { ImportRefusal, ProductSources } from './product-sources.js'
import { runConfig } from './run-config.js'

export { BuildError } from './build-error.js'
export type { BuildErrorReason } from './build-error.js'

const README_FILE = resolve(import.meta.dirname, '..', '..', 'src', 'build', 'readme.txt')

export interface BuildProductOptions {
  /**
   * The model folder of the product.
   */
  product: string
  /**
   * The absolute path of the folder of the product scripts.
   */
  productScripts?: string | undefined
  productViews?: string | undefined
  godotViews?: string | undefined
  name: string
  stepMs: number
  /**
   * The folder to write. It must not exist or must be empty. `<out>.tar.gz` must not exist, unless `replace` is set.
   */
  out: string
  /**
   * Replaces an earlier build: `<out>.tar.gz`, and the files of `out` when `out` is a Wishem build.
   * The build runs in `<out>.building`. The earlier build stays until the new build passes every step.
   * A build removes `<out>.building` and `<out>.earlier` of an earlier run only when they are its own files.
   */
  replace?: boolean | undefined
  log?: ((line: string) => void) | undefined
  /**
   * The export of the Godot pack. Default: `exportGodotPack`.
   */
  exportPack?: ((options: ExportGodotPackOptions) => Promise<void>) | undefined
  /**
   * Tells if Docker works. Default: `docker info` when `exportPack` is not set, else always true.
   */
  isDockerAvailable?: (() => boolean) | undefined
  /**
   * The limit of the load check in milliseconds. Default: 20 seconds. Only a test sets it.
   */
  loadCheckMs?: number | undefined
  /**
   * The absolute path of a preload for the load check. Only a test sets it.
   */
  loadCheckPreload?: string | undefined
  /**
   * The rename of a path. Default: `rename` of `node:fs/promises`. Only a test sets it.
   */
  renamePath?: ((from: string, to: string) => Promise<void>) | undefined
}

export interface ProductBuild {
  folder: string
  archive: string
  /**
   * The module IDs of each bundle, for the check of the workbench and its tests.
   */
  modules: { page: readonly string[]; run: readonly string[]; construct: readonly string[] }
}

const errorText = (error: unknown) => (error instanceof Error ? error.message : String(error))

const isMissing = (error: unknown) => (error as NodeJS.ErrnoException).code === 'ENOENT'

const missingInfo = (path: string) =>
  lstat(path).catch((error: unknown) => {
    if (isMissing(error)) {
      return undefined
    }
    throw error
  })

/**
 * Tells if a path is a regular file, and not a link.
 */
const isFile = async (path: string): Promise<boolean> => (await missingInfo(path))?.isFile() === true

/**
 * Tells if a folder is a Wishem product build. `checkOutput` has refused a link before this call.
 */
const isBuild = async (folder: string): Promise<boolean> =>
  (await isFile(join(folder, 'product.json'))) && (await isFile(join(folder, 'run.mjs')))

const checkOutput = async (folder: string, archive: string, replace: boolean): Promise<boolean> => {
  const folderInfo = await missingInfo(folder)
  if (folderInfo?.isSymbolicLink() === true) {
    throw new BuildError('not-build', `wishem: ${folder} is a link. Select a folder for --out.`)
  }
  let found = false
  for (const path of [archive, folder]) {
    const info = await missingInfo(path)
    if (info === undefined) {
      continue
    }
    if (path === folder && info.isDirectory() && (await readdir(path)).length === 0) {
      found = true
      continue
    }
    if (!replace) {
      throw new BuildError(
        'exists',
        `wishem: ${path} exists. Add --replace to replace an earlier build, or select another --out.`,
      )
    }
    if (path === folder && !(info.isDirectory() && (await isBuild(folder)))) {
      throw new BuildError('not-build', `wishem: ${folder} is not a Wishem build, so --replace does not remove it`)
    }
    if (path === archive && !info.isFile() && !info.isSymbolicLink()) {
      throw new BuildError('not-build', `wishem: ${archive} is not an archive, so --replace does not remove it`)
    }
    found = true
  }
  return found
}

/**
 * Tells if `path` is `outer` or is in `outer`. Both are real paths.
 */
const isWithin = (outer: string, path: string): boolean => {
  const way = relative(outer, path)
  return way === '' || (way !== '..' && !way.startsWith(`..${sep}`) && !isAbsolute(way))
}

/**
 * The real path of `path`. When `path` does not exist, the real path of its first folder that exists, and the rest.
 */
const realpathBelow = (path: string): string => {
  let current = path
  let rest = ''
  for (;;) {
    try {
      return join(realpathSync(current), rest)
    } catch {
      const parent = dirname(current)
      if (parent === current) {
        return path
      }
      rest = join(basename(current), rest)
      current = parent
    }
  }
}

/**
 * Refuses an output folder that is an input folder or is in it, and an input folder that is the staging folder or the
 * earlier folder of the output, or is in one of them.
 */
const checkOutsideInputs = (folder: string, inputs: readonly (string | undefined)[]): void => {
  const out = realpathBelow(folder)
  const kept = [stagingOf(folder).folder, asideOf(folder).folder].map((path) => ({ path, real: realpathBelow(path) }))
  for (const input of inputs) {
    if (input === undefined) {
      continue
    }
    const real = realpathBelow(input)
    if (isWithin(real, out)) {
      throw new BuildError(
        'output',
        `wishem: ${folder} is in ${input}, so a build cannot write it. Select another --out.`,
      )
    }
    const held = kept.find((one) => isWithin(one.real, real))
    if (held !== undefined) {
      throw new BuildError(
        'output',
        `wishem: ${input} is in ${held.path}, so a build cannot remove it. Select another --out.`,
      )
    }
  }
}

/**
 * Refuses an input folder that is the output folder or is in it.
 */
const checkInputsOutside = async (folder: string, inputs: readonly (string | undefined)[]): Promise<void> => {
  if ((await missingInfo(folder)) === undefined) {
    return
  }
  const out = realpathSync(folder)
  for (const input of inputs) {
    if (input === undefined) {
      continue
    }
    if (isWithin(out, realpathSync(input))) {
      throw new BuildError('not-build', `wishem: ${input} is in ${folder}, so --replace does not remove it`)
    }
  }
}

/**
 * The marker file in `<out>.building`. The build removes it from the build, and writes it in no archive.
 */
const STAGING_MARKER = '.wishem-staging'

/**
 * The paths of a build in progress, next to the final paths.
 */
const stagingOf = (folder: string) => ({ folder: `${folder}.building`, archive: `${folder}.building.tar.gz` })
const asideOf = (folder: string) => ({ folder: `${folder}.earlier`, archive: `${folder}.earlier.tar.gz` })

/**
 * Removes the paths. `rm` does not follow a link.
 */
const removeAll = async (...paths: string[]): Promise<void> => {
  for (const path of paths) {
    await rm(path, { recursive: true, force: true })
  }
}

/**
 * Tells if a folder has no entry.
 */
const isEmptyFolder = async (path: string): Promise<boolean> => (await readdir(path)).length === 0

/**
 * Tells if an archive holds only the folder `name`.
 */
const isOwnArchive = async (path: string, name: string): Promise<boolean> => {
  const state = { count: 0, own: true }
  try {
    await list({
      file: path,
      onReadEntry: (entry) => {
        state.count += 1
        state.own &&= entry.path === name || entry.path.startsWith(`${name}/`)
      },
    })
  } catch {
    return false
  }
  return state.own && state.count > 0
}

/**
 * Gives the first path of a pair that the build cannot remove, or undefined. The build can remove a staging folder
 * with the marker, an earlier build whose primary folder holds files, an empty folder, an empty file, and an archive
 * that holds only the build or has a folder that the build can remove.
 */
const foreignPath = async (
  pair: { folder: string; archive: string },
  kind: 'staging' | 'aside',
  primary: string,
): Promise<string | undefined> => {
  const folderInfo = await missingInfo(pair.folder)
  let held = false
  if (folderInfo !== undefined) {
    if (!folderInfo.isDirectory()) {
      return pair.folder
    }
    held =
      kind === 'staging' ?
        await isFile(join(pair.folder, STAGING_MARKER))
      : (await isBuild(pair.folder)) && (await missingInfo(primary)) !== undefined
    if (!held && !(await isEmptyFolder(pair.folder))) {
      return pair.folder
    }
  }
  const archiveInfo = await missingInfo(pair.archive)
  if (archiveInfo === undefined) {
    return undefined
  }
  const own =
    archiveInfo.isFile() && (archiveInfo.size === 0 || held || (await isOwnArchive(pair.archive, basename(primary))))
  return own ? undefined : pair.archive
}

/**
 * Refuses a path of the build that the build did not make.
 */
const checkLeft = async (folder: string): Promise<void> => {
  const checks = [
    [stagingOf(folder), 'staging', folder],
    [asideOf(folder), 'aside', folder],
  ] as const
  for (const [pair, kind, primary] of checks) {
    const path = await foreignPath(pair, kind, primary)
    if (path !== undefined) {
      throw new BuildError('exists', `wishem: ${path} exists, so the build cannot use it. Select another --out.`)
    }
  }
}

/**
 * Moves an earlier build back from `<out>.earlier` when a stop left it there and `out` is missing. The next build
 * does this before each other step, so a stop in the swap loses no build.
 */
const recoverEarlier = async (folder: string, archive: string): Promise<void> => {
  const aside = asideOf(folder)
  if ((await missingInfo(folder)) === undefined) {
    const info = await missingInfo(aside.folder)
    if (info?.isDirectory() === true && (await isBuild(aside.folder))) {
      await rename(aside.folder, folder)
    }
  }
  if ((await missingInfo(archive)) === undefined) {
    const info = await missingInfo(aside.archive)
    if (info?.isFile() === true && (await isOwnArchive(aside.archive, basename(folder)))) {
      await rename(aside.archive, archive)
    }
  }
}

/**
 * Puts the staged build in the place of the earlier build. Moves the earlier build aside, moves the staged build in,
 * and removes the earlier build. When a rename fails, it moves each path back and removes the staged build.
 */
const swapIn = async (
  options: BuildProductOptions,
  folder: string,
  archive: string,
  log: (line: string) => void,
): Promise<void> => {
  const move = options.renamePath ?? rename
  const staging = stagingOf(folder)
  const aside = asideOf(folder)
  const done: [string, string][] = []
  const step = async (from: string, to: string) => {
    await move(from, to)
    done.push([from, to])
  }
  let hadEarlier = false
  try {
    await checkLeft(folder)
  } catch (error) {
    await removeAll(staging.archive, staging.folder)
    throw error
  }
  try {
    await removeAll(aside.archive, aside.folder)
    hadEarlier = (await missingInfo(folder)) !== undefined || (await missingInfo(archive)) !== undefined
    if ((await missingInfo(folder)) !== undefined) {
      await step(folder, aside.folder)
    }
    if ((await missingInfo(archive)) !== undefined) {
      await step(archive, aside.archive)
    }
    await step(staging.archive, archive)
    await step(staging.folder, folder)
  } catch (error) {
    const stuck: string[] = []
    for (const [from, to] of done.reverse()) {
      await move(to, from).catch(() => stuck.push(to))
    }
    await removeAll(staging.archive, staging.folder).catch(() => undefined)
    throw new BuildError(
      'replace',
      `wishem: the build did not replace ${folder}: ${errorText(error)}`,
      ...(stuck.length > 0 ? [`wishem: the earlier build is at ${stuck.join(' and ')}`]
      : hadEarlier ? ['wishem: the earlier build is in place']
      : []),
    )
  }
  await rm(join(folder, STAGING_MARKER), { force: true }).catch((error: unknown) => {
    log(`wishem: cannot remove the marker of ${folder}: ${errorText(error)}`)
  })
  await removeAll(aside.archive, aside.folder).catch((error: unknown) => {
    log(`wishem: cannot remove ${aside.folder}: ${errorText(error)}`)
  })
}

const checkModel = async (folder: string, log: (line: string) => void): Promise<Model> => {
  const read = await readModelFolder(folder)
  const checked = read.data === undefined ? undefined : validateModel(read.data)
  if (checked?.ok !== true) {
    const problems = checked === undefined ? read.problems : withSource(checked.problems, read)
    throw new BuildError(
      'model',
      ...problems.map(formatProblem),
      'wishem: the model is not correct, so nothing was built',
    )
  }
  withSource(checked.warnings, read).forEach((warning) => {
    log(formatProblem(warning))
  })
  return checked.model
}

interface CheckedBytes {
  /**
   * The entries of the hashes of the model. None when the model has no `bytes` value.
   */
  entries: ByteIndexPart
  /**
   * The hash of each asset file of the product, by path.
   */
  files: ReadonlyMap<string, string>
}

const checkBytes = async (folder: string, model: Model, log: (line: string) => void): Promise<CheckedBytes> => {
  const read = await readModelBytes(folder, model)
  read.warnings.forEach((warning) => {
    log(formatProblem(warning))
  })
  const lines = [
    ...read.edits.map(
      (edit) =>
        `wishem: problem in ${edit.path}: the asset file holds bytes that state.json does not name; start a construct for the product folder to send the edit`,
    ),
    ...read.restores.map(
      (entry) =>
        `wishem: problem in ${entry.path}: the asset file does not exist; start a construct for the product folder to write it`,
    ),
    ...read.problems.map(formatProblem),
  ]
  if (lines.length > 0) {
    throw new BuildError('model', ...lines, 'wishem: the bytes of the model are not correct, so nothing was built')
  }
  return { entries: read.entries, files: read.files }
}

const realpathOf = (path: string): string => {
  try {
    return realpathSync(path)
  } catch {
    return path
  }
}

const LOAD_ERROR = ': the code file cannot be loaded: '

const checkScripts = async (folder: string): Promise<void> => {
  const outside = outsideLinkLines(folder)
  if (outside.length > 0) {
    throw new BuildError('packages', ...outside)
  }
  const missing = notInstalledLines(folder)
  if (missing.length > 0) {
    throw new BuildError('packages', ...missing)
  }
  const check = await checkProductScripts(folder)
  if (check.ok) {
    return
  }
  const line =
    check.reason === 'scripts' ?
      `wishem: the product scripts are not correct: ${check.message}`
    : `wishem: the product scripts ${folder} cannot be loaded: ${check.message}`
  const sources = productSources(folder)
  if (
    check.reason === 'scripts' &&
    check.packageFolder !== undefined &&
    sources?.packages.has(realpathOf(check.packageFolder)) === true
  ) {
    const at = check.message.indexOf(LOAD_ERROR)
    const reason = reasonLine(at < 0 ? check.message : check.message.slice(at + LOAD_ERROR.length))
    throw new BuildError('packages', packageLine(check.packageFolder, reason), line)
  }
  throw new BuildError('product-scripts', line)
}

const checkViews = async (folder: string, needsReact: boolean): Promise<void> => {
  const info = await stat(folder).catch(() => undefined)
  if (info?.isDirectory() !== true) {
    throw new BuildError('views', `wishem: the folder ${folder} does not exist`)
  }
  if (needsReact) {
    await reactViewNames(folder).catch((error: unknown) => {
      throw new BuildError('views', errorText(error))
    })
  }
}

/**
 * Refuses an input map of the views folder that is not correct, or whose component type the model does not have.
 */
const checkInputMaps = async (folder: string, model: Model): Promise<void> => {
  const files: Record<string, string> = {}
  for (const name of await inputMapFiles(folder)) {
    files[name] = await readFile(join(folder, name), 'utf8')
  }
  const { maps, problems } = collectInputMaps(files)
  const types = new Set<string>(model.definitions.map(({ id }) => id))
  const found = [
    ...problems.map(({ name, problem }) => ({ name, message: problem.message })),
    ...maps
      .filter(({ map }) => !types.has(map.componentType))
      .map(({ name, map }) => ({ name, message: `The component type ${map.componentType} does not exist.` })),
  ]
  if (found.length > 0) {
    const lines = found.map(({ name, message }) => `wishem: the input map ${name} is not correct: ${message}`)
    throw new BuildError('views', ...lines.map(printable))
  }
}

/**
 * The IDs of the modules that put code into a chunk.
 */
const renderedModules = (chunk: Rolldown.OutputChunk): string[] =>
  Object.entries(chunk.modules)
    .filter(([, module]) => module.renderedLength > 0)
    .map(([id]) => id)

const moduleIds = (output: Awaited<ReturnType<typeof build>>): string[] => {
  const results = Array.isArray(output) ? output : [output]
  return results.flatMap((result) =>
    'output' in result ? result.output.flatMap((item) => (item.type === 'chunk' ? renderedModules(item) : [])) : [],
  )
}

/**
 * Runs a bundle. When the guard refused an import, gives a `BuildError` with the line of the first refusal.
 */
const refusable = async <T>(
  refusals: readonly ImportRefusal[],
  line: (refusal: ImportRefusal) => string,
  run: () => Promise<T>,
): Promise<T> => {
  try {
    return await run()
  } catch (error) {
    const first = refusals.at(0)
    throw first === undefined ? error : new BuildError('packages', line(first))
  }
}

/**
 * Runs a bundle. A rejection that names a product package gives a `BuildError` with the package line.
 */
const packageable = async <T>(sources: ProductSources | undefined, run: () => Promise<T>): Promise<T> => {
  try {
    return await run()
  } catch (error) {
    const folder = sources === undefined ? undefined : bundleErrorPackage(error, sources)
    if (folder === undefined || error instanceof BuildError) {
      throw error
    }
    throw new BuildError('packages', packageLine(folder, reasonLine(errorText(error))))
  }
}

/**
 * Runs a bundle. A script import that fails because the folder is not a project gives a `BuildError` with that line.
 */
const projectable = async <T>(scriptsFolder: string | undefined, run: () => Promise<T>): Promise<T> => {
  try {
    return await run()
  } catch (error) {
    const line = scriptsFolder === undefined ? undefined : notProjectLine(scriptsFolder, error)
    throw line === undefined ? error : new BuildError('product-scripts', line)
  }
}

/**
 * Runs `construct.mjs --check` of the build, and gives a `BuildError` when the scripts do not load.
 */
const checkConstructLoad = async (options: BuildProductOptions, folder: string, sources?: ProductSources) => {
  const map = join(folder, 'construct.mjs.map')
  try {
    const check = await checkLoad({
      folder,
      ...(options.loadCheckMs === undefined ? {} : { limitMs: options.loadCheckMs }),
      ...(options.loadCheckPreload === undefined ? {} : { preload: options.loadCheckPreload }),
    })
    if (check.ok) {
      return
    }
    if (check.reason !== 'failed') {
      throw new BuildError('product-scripts', loadCheckLine(check))
    }
    const reason = reasonLine(check.text)
    const packageFolder = sources === undefined ? undefined : stackPackage(check.stack, folder, sources)
    throw packageFolder === undefined ?
        new BuildError('product-scripts', `wishem: the product scripts cannot be loaded in the build: ${reason}`)
      : new BuildError('packages', packageLine(packageFolder, reason))
  } finally {
    await rm(map, { force: true })
  }
}

const checkDocker = (options: BuildProductOptions): void => {
  const available =
    options.isDockerAvailable ??
    (options.exportPack === undefined ? () => createDockerCli().run(['info']) !== undefined : () => true)
  if (!available()) {
    throw new BuildError('godot', DOCKER_REQUIRED_MESSAGE)
  }
}

/**
 * Writes the product build and its archive. Each check runs before the first file is written.
 * The build runs in `<out>.building`. When a step fails, it removes that folder, and the files at `out` do not change.
 * When all steps pass, it moves the staged build into place, and removes the earlier build.
 */
export const buildProduct = async (options: BuildProductOptions): Promise<ProductBuild> => {
  const log = options.log ?? (() => undefined)
  const folder = resolve(options.out)
  const archive = `${folder}.tar.gz`

  const inputs = [options.product, options.productScripts, options.productViews, options.godotViews]
  checkOutsideInputs(folder, inputs)
  await recoverEarlier(folder, archive)
  await checkLeft(folder)
  const earlier = await checkOutput(folder, archive, options.replace === true)
  const model = await checkModel(options.product, log)
  const bytes = await checkBytes(options.product, model, log)
  if (options.productScripts !== undefined) {
    await checkScripts(options.productScripts)
  }
  if (options.productViews !== undefined) {
    // A folder with only a wrong input map gives the line of the map.
    await checkViews(options.productViews, false)
    await checkInputMaps(options.productViews, model)
    await checkViews(options.productViews, true)
  }
  if (options.godotViews !== undefined) {
    await checkViews(options.godotViews, false)
    checkDocker(options)
  }
  log(`wishem: ${describeCounts(model)}`)

  if (earlier) {
    await checkInputsOutside(folder, inputs)
  }
  const staging = stagingOf(folder)
  await removeAll(staging.archive, staging.folder)
  await mkdir(dirname(folder), { recursive: true })
  await mkdir(staging.folder)
  await writeFile(join(staging.folder, STAGING_MARKER), '')
  let built: ProductBuild
  try {
    built = await writeBuild(options, staging.folder, staging.archive, folder, bytes, model, log)
  } catch (error) {
    await removeAll(staging.archive, staging.folder)
    throw error
  }
  await swapIn(options, folder, archive, log)
  return { ...built, folder, archive }
}

/**
 * The folders at the top of the product that `model/` does not hold.
 */
const LEFT_OUT: ReadonlySet<string> = new Set(['.wishem', 'bytes'])

/**
 * Writes `bytes/<hash>` for each hash that the asset files of the copied model do not give.
 */
const writeByteFiles = async (product: string, folder: string, model: Model, bytes: CheckedBytes): Promise<void> => {
  const copy = join(folder, 'model')
  const read = await createModelBytesReader({ folder: copy, model })
  const hidden = createByteStore({ folder: product })
  const find = async (hash: string) => {
    for (const [file, held] of bytes.files) {
      const data = held === hash ? await readVerified(join(copy, file), hash) : undefined
      if (data !== undefined) {
        return data
      }
    }
    return (await readByteFile(product, hash))?.data ?? hidden.read(hash)
  }
  for (const hash of Object.keys(bytes.entries)) {
    const unreadable = () => new BuildError('model', `wishem: the bytes of ${hash} cannot be read`)
    let data: Uint8Array | undefined
    try {
      if ((await read(hash)) !== undefined) {
        continue
      }
      data = await find(hash)
    } catch {
      throw unreadable()
    }
    if (data === undefined) {
      throw unreadable()
    }
    await mkdir(join(folder, 'bytes'), { recursive: true })
    await writeFile(join(folder, 'bytes', hash), data)
  }
}

const writeBuild = async (
  options: BuildProductOptions,
  folder: string,
  archive: string,
  final: string,
  bytes: CheckedBytes,
  model: Model,
  log: (line: string) => void,
): Promise<ProductBuild> => {
  const sources = options.productScripts === undefined ? undefined : productSources(options.productScripts)
  const scriptRefusals: ImportRefusal[] = []
  const viewRefusals: ImportRefusal[] = []
  let pageModules: string[] = []
  if (options.productViews !== undefined) {
    const views = options.productViews
    const guard = sources === undefined ? undefined : { sources, views, refusals: viewRefusals }
    pageModules = moduleIds(
      await refusable(
        viewRefusals,
        (refusal) => viewRefusalLine(refusal, views),
        () => build(pageConfig(views, join(folder, 'page'), guard)),
      ),
    )
  }
  const runModules = moduleIds(await build(runConfig({ entry: 'run', outDir: folder })))
  const constructModules = moduleIds(
    await refusable(
      scriptRefusals,
      (refusal) => (sources === undefined ? refusal.specifier : refusalLine(refusal, sources)),
      () =>
        packageable(sources, () =>
          projectable(options.productScripts, () =>
            build(
              runConfig({
                entry: 'construct',
                productScripts: options.productScripts,
                outDir: folder,
                sources,
                refusals: scriptRefusals,
              }),
            ),
          ),
        ),
    ),
  )

  const offender =
    findWorkbenchModule([...pageModules, ...runModules, ...constructModules]) ??
    (sources === undefined ? undefined : (
      (findProjectModule([...runModules, ...constructModules], sources, { views: options.productViews }) ??
      findProjectModule(pageModules, sources, { views: options.productViews, page: true }))
    ))
  if (offender !== undefined) {
    throw new BuildError('workbench-module', workbenchModuleLine(offender))
  }

  await checkConstructLoad(options, folder, sources)

  if (options.godotViews !== undefined) {
    const pack = join(folder, 'godot', 'product.pck')
    await mkdir(dirname(pack), { recursive: true })
    try {
      await (options.exportPack ?? exportGodotPack)({
        viewsDir: resolve(options.godotViews),
        outFile: pack,
        log,
      })
    } catch (error) {
      throw new BuildError('godot', ...errorText(error).split('\n'))
    }
    log(`wishem: Godot pack at ${join(final, 'godot', 'product.pck')}`)
  }

  await cp(options.product, join(folder, 'model'), {
    recursive: true,
    filter: (source) => !(LEFT_OUT.has(basename(source)) && dirname(resolve(source)) === resolve(options.product)),
  })
  if (Object.keys(bytes.entries).length > 0) {
    await writeByteFiles(options.product, folder, model, bytes)
    await writeFile(join(folder, 'bytes.json'), `${JSON.stringify(bytes.entries, null, 2)}\n`)
  }
  await writeFile(
    join(folder, 'product.json'),
    `${JSON.stringify({
      name: options.name,
      stepMs: options.stepMs,
      page: options.productViews !== undefined,
      godot: options.godotViews !== undefined,
    })}\n`,
  )
  await writeFile(join(folder, 'README.txt'), await readFile(README_FILE, 'utf8'))
  await writeNotices(folder, [...pageModules, ...runModules, ...constructModules])
  await writeArchive(folder, archive, basename(final), [STAGING_MARKER])

  return { folder, archive, modules: { page: pageModules, run: runModules, construct: constructModules } }
}
