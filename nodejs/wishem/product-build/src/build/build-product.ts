import { realpathSync } from 'node:fs'
import { cp, lstat, mkdir, readdir, readFile, rm, stat, writeFile } from 'node:fs/promises'
import { basename, dirname, isAbsolute, join, relative, resolve, sep } from 'node:path'
import { checkProductScripts } from '@thrashplay/wishem-construct-manager/node'
import { validateModel } from '@thrashplay/wishem-core'
import type { ByteIndexPart, Model } from '@thrashplay/wishem-core'
import { readModelFolder, withSource } from '@thrashplay/wishem-host-nodejs'
import { createByteStore } from '@thrashplay/wishem-host-nodejs/byte-store'
import { describeCounts, formatProblem } from '@thrashplay/wishem-host-nodejs/format'
import { createModelBytesReader, readVerified } from '@thrashplay/wishem-host-nodejs/model-files'
import { readModelBytes } from '@thrashplay/wishem-host-nodejs/model-bytes'
import { createDockerCli, DOCKER_REQUIRED_MESSAGE, exportGodotPack } from '@thrashplay/wishem-renderer-godot'
import type { ExportGodotPackOptions } from '@thrashplay/wishem-renderer-godot'
import { build } from 'vite'
import type { Rolldown } from 'vite'
import { writeArchive } from './archive.js'
import { BuildError } from './build-error.js'
import { notInstalledLines, outsideLinkLines } from './installed.js'
import { checkLoad, loadCheckLine } from './load-check.js'
import { findProjectModule, findWorkbenchModule, workbenchModuleLine } from './module-check.js'
import { writeNotices } from './notices.js'
import { pageConfig, reactViewNames } from './page-config.js'
import { bundleErrorPackage, packageLine, reasonLine, stackPackage } from './package-line.js'
import { productSources, refusalLine, viewRefusalLine } from './product-sources.js'
import type { ImportRefusal, ProductSources } from './product-sources.js'
import { runConfig } from './run-config.js'

export { BuildError } from './build-error.js'
export type { BuildErrorReason } from './build-error.js'

const README_FILE = resolve(import.meta.dirname, '..', '..', 'src', 'build', 'readme.txt')

export interface BuildProductOptions {
  /** The model folder of the product. */
  product: string
  /** The absolute path of the folder of the product scripts. */
  productScripts?: string | undefined
  productViews?: string | undefined
  godotViews?: string | undefined
  name: string
  stepMs: number
  /** The folder to write. It must not exist or must be empty. `<out>.tar.gz` must not exist, unless `replace` is set. */
  out: string
  /**
   * Replaces an earlier build. It removes `<out>.tar.gz`, and the files of `out` when `out` is a Wishem build.
   * It removes them after the checks of the model and the product pass.
   */
  replace?: boolean | undefined
  log?: ((line: string) => void) | undefined
  /** The export of the Godot pack. Default: `exportGodotPack`. */
  exportPack?: ((options: ExportGodotPackOptions) => Promise<void>) | undefined
  /** Tells if Docker works. Default: `docker info` when `exportPack` is not set, else always true. */
  isDockerAvailable?: (() => boolean) | undefined
  /**
   * The limit of the load check in milliseconds. Default: 20 seconds. Only a test sets it.
   */
  loadCheckMs?: number | undefined
  /**
   * The absolute path of a preload for the load check. Only a test sets it.
   */
  loadCheckPreload?: string | undefined
}

export interface ProductBuild {
  folder: string
  archive: string
  /** The module IDs of each bundle, for the check of the workbench and its tests. */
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

/** Tells if a path is a regular file, and not a link. */
const isFile = async (path: string): Promise<boolean> => (await missingInfo(path))?.isFile() === true

/** Tells if a folder is a Wishem product build. `checkOutput` has refused a link before this call. */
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

/** Refuses an input folder that is the output folder or is in it. */
const checkInputsOutside = async (folder: string, inputs: readonly (string | undefined)[]): Promise<void> => {
  if ((await missingInfo(folder)) === undefined) {
    return
  }
  const out = realpathSync(folder)
  for (const input of inputs) {
    if (input === undefined) {
      continue
    }
    const path = realpathSync(input)
    const way = relative(out, path)
    if (way === '' || (way !== '..' && !way.startsWith(`..${sep}`) && !isAbsolute(way))) {
      throw new BuildError('not-build', `wishem: ${input} is in ${folder}, so --replace does not remove it`)
    }
  }
}

/** Removes the archive and the files of the earlier build. `rm` does not follow a link. */
const removeEarlierBuild = async (folder: string, archive: string): Promise<void> => {
  await rm(archive, { force: true })
  if ((await missingInfo(folder)) === undefined) {
    return
  }
  for (const name of await readdir(folder)) {
    await rm(join(folder, name), { recursive: true, force: true })
  }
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
  /** The entries of the hashes of the model. None when the model has no `bytes` value. */
  entries: ByteIndexPart
  /** The hash of each asset file of the product, by path. */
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

/** The IDs of the modules that put code into a chunk. */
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

/** Runs a bundle. When the guard refused an import, gives a `BuildError` with the line of the first refusal. */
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
 * When a later step fails, it removes the files that this run made.
 */
export const buildProduct = async (options: BuildProductOptions): Promise<ProductBuild> => {
  const log = options.log ?? (() => undefined)
  const folder = resolve(options.out)
  const archive = `${folder}.tar.gz`

  const earlier = await checkOutput(folder, archive, options.replace === true)
  const model = await checkModel(options.product, log)
  const bytes = await checkBytes(options.product, model, log)
  if (options.productScripts !== undefined) {
    await checkScripts(options.productScripts)
  }
  if (options.productViews !== undefined) {
    await checkViews(options.productViews, true)
  }
  if (options.godotViews !== undefined) {
    await checkViews(options.godotViews, false)
    checkDocker(options)
  }
  log(`wishem: ${describeCounts(model)}`)

  if (earlier) {
    await checkInputsOutside(folder, [
      options.product,
      options.productScripts,
      options.productViews,
      options.godotViews,
    ])
    await removeEarlierBuild(folder, archive)
  }
  // The folder is missing or empty here.
  const hadFolder = await stat(folder).then(
    () => true,
    () => false,
  )
  await mkdir(folder, { recursive: true })
  try {
    return await writeBuild(options, folder, archive, bytes, model, log)
  } catch (error) {
    await rm(archive, { force: true })
    if (hadFolder) {
      for (const name of await readdir(folder)) {
        await rm(join(folder, name), { recursive: true, force: true })
      }
    } else {
      await rm(folder, { recursive: true, force: true })
    }
    throw error
  }
}

/** Writes `bytes/<hash>` for each hash that the asset files of the copied model do not give. */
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
    return hidden.read(hash)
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
  bytes: CheckedBytes,
  model: Model,
  log: (line: string) => void,
): Promise<ProductBuild> => {
  const sources = options.productScripts === undefined ? undefined : productSources(options.productScripts)
  const scriptRefusals: ImportRefusal[] = []
  const viewRefusals: ImportRefusal[] = []
  let pageModules: string[] = []
  await rm(join(folder, 'construct.mjs.map'), { force: true })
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
    log(`wishem: Godot pack at ${pack}`)
  }

  await cp(options.product, join(folder, 'model'), {
    recursive: true,
    filter: (source) => !(basename(source) === '.wishem' && dirname(resolve(source)) === resolve(options.product)),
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
  await writeArchive(folder, archive)

  return { folder, archive, modules: { page: pageModules, run: runModules, construct: constructModules } }
}
