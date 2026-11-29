import { cp, mkdir, readdir, readFile, rm, stat, writeFile } from 'node:fs/promises'
import { dirname, join, resolve } from 'node:path'
import { checkProductScripts } from '@thrashplay/wishem-construct-manager/node'
import { validateModel } from '@thrashplay/wishem-core'
import { readModelFolder, withSource } from '@thrashplay/wishem-host-nodejs'
import { describeCounts, formatProblem } from '@thrashplay/wishem-host-nodejs/format'
import { createDockerCli, DOCKER_REQUIRED_MESSAGE, exportGodotPack } from '@thrashplay/wishem-renderer-godot'
import type { ExportGodotPackOptions } from '@thrashplay/wishem-renderer-godot'
import { build } from 'vite'
import type { Rolldown } from 'vite'
import { writeArchive } from './archive.js'
import { BuildError } from './build-error.js'
import { findWorkbenchModule, workbenchModuleLine } from './module-check.js'
import { writeNotices } from './notices.js'
import { pageConfig, reactViewNames } from './page-config.js'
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
  /** The folder to write. It must not exist or must be empty. `<out>.tar.gz` must not exist. */
  out: string
  log?: ((line: string) => void) | undefined
  /** The export of the Godot pack. Default: `exportGodotPack`. */
  exportPack?: ((options: ExportGodotPackOptions) => Promise<void>) | undefined
  /** Tells if Docker works. Default: `docker info` when `exportPack` is not set, else always true. */
  isDockerAvailable?: (() => boolean) | undefined
}

export interface ProductBuild {
  folder: string
  archive: string
  /** The module IDs of each bundle, for the check of the workbench and its tests. */
  modules: { page: readonly string[]; run: readonly string[]; construct: readonly string[] }
}

const errorText = (error: unknown) => (error instanceof Error ? error.message : String(error))

const isMissing = (error: unknown) => (error as NodeJS.ErrnoException).code === 'ENOENT'

const checkOutput = async (folder: string, archive: string): Promise<void> => {
  for (const path of [archive, folder]) {
    const info = await stat(path).catch((error: unknown) => {
      if (isMissing(error)) {
        return undefined
      }
      throw error
    })
    if (info === undefined || (path === folder && info.isDirectory() && (await readdir(path)).length === 0)) {
      continue
    }
    throw new BuildError('exists', `wishem: ${path} exists`)
  }
}

const checkModel = async (folder: string, log: (line: string) => void): Promise<string> => {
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
  return describeCounts(checked.model)
}

const checkScripts = async (folder: string): Promise<void> => {
  const check = await checkProductScripts(folder)
  if (check.ok) {
    return
  }
  throw new BuildError(
    'product-scripts',
    check.reason === 'scripts' ?
      `wishem: the product scripts are not correct: ${check.message}`
    : `wishem: the product scripts ${folder} cannot be loaded: ${check.message}`,
  )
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

  await checkOutput(folder, archive)
  const counts = await checkModel(options.product, log)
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
  log(`wishem: ${counts}`)

  // `checkOutput` made sure that the folder is missing or empty.
  const hadFolder = await stat(folder).then(
    () => true,
    () => false,
  )
  await mkdir(folder, { recursive: true })
  try {
    return await writeBuild(options, folder, archive, log)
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

const writeBuild = async (
  options: BuildProductOptions,
  folder: string,
  archive: string,
  log: (line: string) => void,
): Promise<ProductBuild> => {
  let pageModules: string[] = []
  if (options.productViews !== undefined) {
    pageModules = moduleIds(await build(pageConfig(options.productViews, join(folder, 'page'))))
  }
  const runModules = moduleIds(await build(runConfig({ entry: 'run', outDir: folder })))
  const constructModules = moduleIds(
    await build(runConfig({ entry: 'construct', productScripts: options.productScripts, outDir: folder })),
  )

  const offender = findWorkbenchModule([...pageModules, ...runModules, ...constructModules])
  if (offender !== undefined) {
    throw new BuildError('workbench-module', workbenchModuleLine(offender))
  }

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

  await cp(options.product, join(folder, 'model'), { recursive: true })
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
