import { createWriteStream } from 'node:fs'
import { lstat, mkdir, readFile, readdir, rename, rm, stat } from 'node:fs/promises'
import { homedir } from 'node:os'
import { dirname, join } from 'node:path'
import type { Writable } from 'node:stream'
import { pipeline } from 'node:stream/promises'
import { buffer } from 'node:stream/consumers'
import { openPromise } from 'yauzl'
import { ZipFile } from 'yazl'
import { ELECTRON_RELEASE, ExportError, electronCacheFolder, getRelease } from './release.js'
import type { ElectronRelease } from './release.js'
import { setVersionText } from './version-text.js'
import { windowsNameProblem } from './windows-name.js'

export { ELECTRON_RELEASE, ExportError, electronCacheFolder, releaseFromEnv } from './release.js'
export type { ElectronRelease, ExportErrorReason } from './release.js'
export { windowsNameProblem } from './windows-name.js'

export type ExportStep = 'electron' | 'zip'

export interface ExportWindowsOptions {
  build: string
  out: string
  /**
   * Default: `name` of `product.json`.
   */
  name?: string | undefined
  replace?: boolean | undefined
  release?: ElectronRelease | undefined
  cacheFolder?: string | undefined
  onStep?: ((step: ExportStep) => void) | undefined
  /**
   * For tests. Default: global `fetch`.
   */
  fetch?: typeof fetch | undefined
  /**
   * For tests. Default: a write stream of the file.
   */
  createOutput?: ((file: string) => Writable) | undefined
}

const SHELL_FOLDER = join(import.meta.dirname, '..', 'shell')
const SHELL_FILES = ['main.cjs', 'shell.cjs', 'launch.mjs']
const BUILD_FILES = ['product.json', 'run.mjs', 'construct.mjs']

const exists = (file: string): Promise<boolean> =>
  stat(file).then(
    () => true,
    () => false,
  )

/**
 * Gives the product manifest of the build folder. It throws for a folder that is not a product build with a page.
 */
const readBuild = async (build: string): Promise<{ name: string }> => {
  const notABuild = new ExportError('build', [`wishem: ${build} is not a product build`])
  let manifest: { name?: unknown; page?: unknown }
  try {
    for (const file of BUILD_FILES) {
      if (!(await stat(join(build, file))).isFile()) {
        throw notABuild
      }
    }
    manifest = JSON.parse(await readFile(join(build, 'product.json'), 'utf8')) as typeof manifest
  } catch {
    throw notABuild
  }
  const { name, page } = manifest
  if (typeof name !== 'string') {
    throw notABuild
  }
  if (page !== true) {
    throw new ExportError('build', [
      'wishem: the build has no page; a Windows export needs a build with --product-views',
    ])
  }
  return { name }
}

/**
 * Gives the paths of the files below `folder`, with `/` between the parts.
 */
const buildFiles = async (folder: string, below = ''): Promise<string[]> => {
  const files: string[] = []
  for (const entry of (await readdir(join(folder, below))).sort()) {
    const relative = below === '' ? entry : `${below}/${entry}`
    const file = join(folder, relative)
    const stats = await lstat(file)
    if (stats.isDirectory()) {
      files.push(...(await buildFiles(folder, relative)))
    } else if (stats.isFile()) {
      files.push(relative)
    } else {
      throw new ExportError('build', [`wishem: ${file} is not a file or a folder; a Windows export takes no link`])
    }
  }
  return files
}

interface ZipOptions {
  releaseFile: string
  build: string
  name: string
  file: string
  createOutput: (file: string) => Writable
}

const writeZip = async ({ releaseFile, build, name, file, createOutput }: ZipOptions): Promise<void> => {
  const files = await buildFiles(build)
  const release = await openPromise(releaseFile, { autoClose: false })
  try {
    const zip = new ZipFile()
    zip.on('error', (error: Error) => {
      ;(zip.outputStream as unknown as Writable).destroy(error)
    })
    // an error can come before `pipeline` listens; `pipeline` then rejects with it
    zip.outputStream.on('error', () => undefined)
    for await (const entry of release.eachEntry()) {
      const { fileName } = entry
      if (fileName.endsWith('/') || fileName === 'resources/default_app.asar') {
        continue
      }
      if (fileName === 'electron.exe') {
        const exe = await buffer(await release.openReadStreamPromise(entry))
        zip.addBuffer(setVersionText(exe, name), `${name}/${name}.exe`)
        continue
      }
      zip.addReadStreamLazy(`${name}/${fileName}`, { size: entry.uncompressedSize }, (callback) => {
        release.openReadStream(entry, (error, stream) => {
          // yazl does not listen for an error of a lazy stream
          if (!error) {
            stream.on('error', (streamError) => zip.emit('error', streamError))
          }
          callback(error, stream)
        })
      })
    }
    const app = `${name}/resources/app`
    const manifest = {
      name: 'wishem-game',
      productName: name,
      version: '1.0.0',
      main: 'main.cjs',
      private: true,
    }
    zip.addBuffer(Buffer.from(`${JSON.stringify(manifest, null, 2)}\n`), `${app}/package.json`)
    for (const shellFile of SHELL_FILES) {
      zip.addFile(join(SHELL_FOLDER, shellFile), `${app}/${shellFile}`)
    }
    for (const buildFile of files) {
      zip.addFile(join(build, buildFile), `${app}/build/${buildFile}`)
    }
    zip.end()
    await pipeline(zip.outputStream, createOutput(file))
  } finally {
    release.close()
  }
}

/**
 * Makes the Windows export of a product build: one zip with the folder `<name>/` of the Electron release and the build.
 * A failure is an `ExportError`, and it does not change `out`.
 */
export const exportWindows = async (options: ExportWindowsOptions): Promise<{ file: string; bytes: number }> => {
  const { build, out, replace = false, onStep } = options
  if (!out.endsWith('.zip')) {
    throw new ExportError('out', [`wishem: ${out} does not end with .zip`])
  }
  if (!replace && (await exists(out))) {
    throw new ExportError('out', [`wishem: ${out} exists; use --replace`])
  }
  const partial = `${out}.partial`
  try {
    const manifest = await readBuild(build)
    const name = options.name ?? manifest.name
    const problem = windowsNameProblem(name)
    if (problem !== undefined) {
      throw new ExportError('name', [`wishem: the name "${name}" cannot be a Windows file name: ${problem}`])
    }
    const release = options.release ?? ELECTRON_RELEASE
    const cacheFolder = options.cacheFolder ?? electronCacheFolder(process.env, process.platform, homedir())
    onStep?.('electron')
    const releaseFile = await getRelease({ release, cacheFolder, fetch: options.fetch })
    onStep?.('zip')
    await mkdir(dirname(out), { recursive: true })
    await writeZip({ releaseFile, build, name, file: partial, createOutput: options.createOutput ?? createWriteStream })
    await rename(partial, out)
    return { file: out, bytes: (await stat(out)).size }
  } catch (error) {
    await rm(partial, { force: true })
    if (error instanceof ExportError) {
      throw error
    }
    throw new ExportError('zip', [`wishem: ${error instanceof Error ? error.message : String(error)}`])
  }
}
