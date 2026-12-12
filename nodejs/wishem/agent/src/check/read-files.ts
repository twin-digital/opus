import { lstat, readdir, stat } from 'node:fs/promises'
import { isAbsolute, join, posix, relative, sep } from 'node:path'
import { isCodeFileName, type Id } from '@thrashplay/wishem-core'
import { parseScriptSidecar } from '@thrashplay/wishem-scripts'
import { FolderError, codeFileExists, isCodeName, parseViewSidecar, readCodeFile } from '../tools/folders.js'
import { isAssetPath } from './assets.js'
import type { CodeFiles } from './checker.js'
import { isInModules, type CodeKind, type FileAnswer } from './problems.js'

/**
 * The limits of the files that a check reads, in files and bytes.
 */
export const FILE_LIMITS = {
  files: 200,
  fileBytes: 262144,
  totalBytes: 4194304,
  sidecarBytes: 65536,
} as const

export type { FileAnswer }

export interface FileReaderInput {
  readonly kind: CodeKind
  readonly name: string
  readonly code: string
  readonly sidecar: string
  readonly files: CodeFiles
  /**
   * True: `name` is the file name of a helper file, and there is no sidecar.
   */
  readonly helper?: boolean
}

export interface FileReader {
  /**
   * Answers the paths below the root with `/`. Throws `FolderError` for a limit or a file that cannot be read.
   */
  answer(paths: readonly string[]): Promise<Record<string, FileAnswer>>
}

/**
 * The folder whose files a check can read.
 */
export const rootOf = (files: CodeFiles): string => files.importRoot ?? files.folder

const isNotFound = (error: unknown): boolean => (error as NodeJS.ErrnoException).code === 'ENOENT'

const message = (error: unknown): string => (error instanceof Error ? error.message : String(error))

const isRefused = (path: string): boolean =>
  isAbsolute(path) ||
  path.startsWith('/') ||
  path.startsWith('\\') ||
  /^[A-Za-z]:/.test(path) ||
  path.split(/[\\/]/).includes('..')

const exists = async (folder: string): Promise<boolean> => {
  try {
    await stat(folder)
    return true
  } catch (error) {
    if (isNotFound(error)) {
      return false
    }
    throw new FolderError(`The folder ${folder} cannot be read: ${message(error)}`)
  }
}

/**
 * True for a folder, and for a path below a file. A `require` can name each of them.
 */
const isFolderPath = async (path: string): Promise<boolean> => {
  try {
    return (await stat(path)).isDirectory()
  } catch (error) {
    return (error as NodeJS.ErrnoException).code === 'ENOTDIR'
  }
}

const isLink = async (path: string): Promise<boolean> => {
  try {
    return (await lstat(path)).isSymbolicLink()
  } catch {
    return false
  }
}

const isFile = async (path: string): Promise<boolean> => {
  try {
    return (await stat(path)).isFile()
  } catch {
    return false
  }
}

/**
 * The first part of `path`, from `root` down, that is a link.
 */
const linkOn = async (root: string, path: string): Promise<string | undefined> => {
  const segments = path.split('/')
  for (let length = 1; length <= segments.length; length += 1) {
    const part = segments.slice(0, length).join('/')
    if (await isLink(join(root, part))) {
      return part
    }
  }
  return undefined
}

/**
 * Reads the files of one check for the process: the arguments, then the texts, then the disk.
 */
export const createFileReader = (input: FileReaderInput): FileReader => {
  const { kind, name, code, sidecar, files } = input
  const isHelper = input.helper === true
  const root = rootOf(files)
  const folderRel = relative(root, files.folder).split(sep).join('/')
  const extension = kind === 'view' ? 'tsx' : 'ts'
  const codeFile = isHelper ? name : `${name}.${extension}`
  const sidecarFile = isHelper ? undefined : `${name}.${kind}.json`
  const generated = isHelper ? undefined : `${name}.${kind}.gen.ts`
  const counted = new Set<string>()
  let totalBytes = 0
  let isRootMissing: boolean | undefined

  const inFolder = (path: string): string | undefined => {
    if (folderRel === '') {
      return path
    }
    return path.startsWith(`${folderRel}/`) ? path.slice(folderRel.length + 1) : undefined
  }

  const count = (path: string, bytes: number): void => {
    counted.add(path)
    if (counted.size > FILE_LIMITS.files) {
      throw new FolderError(`The code imports more than ${String(FILE_LIMITS.files)} files.`)
    }
    totalBytes += bytes
    if (totalBytes > FILE_LIMITS.totalBytes) {
      throw new FolderError(`The files that the code imports have more than ${String(FILE_LIMITS.totalBytes)} bytes.`)
    }
  }

  const read = async (path: string): Promise<FileAnswer> => {
    const local = inFolder(path)
    if (local === codeFile) {
      return code
    }
    if (local === sidecarFile) {
      return sidecar
    }
    const texts = files.texts
    if (local !== undefined && local !== generated && texts !== undefined && Object.hasOwn(texts, local)) {
      const text = texts[local] ?? null
      if (text === null) {
        return null
      }
      if (Buffer.byteLength(text) > FILE_LIMITS.fileBytes) {
        throw new FolderError(`The file ${path} has more than ${String(FILE_LIMITS.fileBytes)} bytes.`)
      }
      count(path, Buffer.byteLength(text))
      return text
    }
    isRootMissing ??= !(await exists(root))
    if (isRootMissing) {
      return null
    }
    if (kind === 'view' && isAssetPath(path)) {
      if (!(await codeFileExists(root, path))) {
        return null
      }
      count(path, 0)
      return true
    }
    if (await isFolderPath(join(root, path))) {
      return null
    }
    if (kind === 'script') {
      if (isInModules(path)) {
        return (await isFile(join(root, path))) ? true : null
      }
      const link = await linkOn(root, path)
      if (link !== undefined) {
        // `codeFileExists` throws for a link out of the folder.
        return (await codeFileExists(root, path)) || link === path ? { link } : null
      }
    }
    const text = await readCodeFile(root, path, FILE_LIMITS.fileBytes)
    if (text === undefined) {
      return null
    }
    count(path, Buffer.byteLength(text))
    return text
  }

  return {
    answer: async (paths) => {
      const answers: Record<string, FileAnswer> = {}
      for (const path of paths) {
        answers[path] = isRefused(path) ? null : await read(posix.normalize(path))
      }
      return answers
    },
  }
}

const listNames = async (folder: string): Promise<string[]> => {
  try {
    return await readdir(folder)
  } catch (error) {
    if (isNotFound(error)) {
      return []
    }
    throw new FolderError(`The folder ${folder} cannot be read: ${message(error)}`)
  }
}

/**
 * The code files of a scripts folder that are links, except the files that the arguments and the texts replace.
 */
export const listLinks = async (
  kind: CodeKind,
  name: string,
  files: CodeFiles,
  isHelper = false,
): Promise<string[]> => {
  if (kind !== 'script') {
    return []
  }
  const own = isHelper ? [name] : [`${name}.ts`, `${name}.script.json`]
  const replaced = new Set([...own, ...Object.keys(files.texts ?? {})])
  const links: string[] = []
  for (const file of (await listNames(files.folder)).sort()) {
    if (isCodeFileName('scripts', file) && !replaced.has(file) && (await isLink(join(files.folder, file)))) {
      links.push(file)
    }
  }
  return links
}

/**
 * The sidecars of the folder, with the texts over them, except the sidecar of `name`. A sidecar that does not parse,
 * a script sidecar with no `props`, and a view sidecar of another kind than `react` are left out.
 */
export const listOthers = async (
  kind: CodeKind,
  name: string,
  files: CodeFiles,
): Promise<readonly { name: string; componentType: Id }[]> => {
  const suffix = `.${kind}.json`
  const texts = files.texts ?? {}
  const fromTexts = Object.keys(texts).filter((file) => !file.includes('/'))
  const names = new Set([...(await listNames(files.folder)), ...fromTexts].filter((file) => file.endsWith(suffix)))
  const found: { name: string; componentType: Id }[] = []
  for (const file of [...names].sort()) {
    const other = file.slice(0, -suffix.length)
    if (!isCodeName(other) || other === name) {
      continue
    }
    let text: string | null | undefined
    if (Object.hasOwn(texts, file)) {
      text = texts[file] ?? null
      if (text !== null && Buffer.byteLength(text) > FILE_LIMITS.sidecarBytes) {
        throw new FolderError(`The file ${file} has more than ${String(FILE_LIMITS.sidecarBytes)} bytes.`)
      }
    } else if (kind !== 'script' || !(await isLink(join(files.folder, file)))) {
      text = await readCodeFile(files.folder, file, FILE_LIMITS.sidecarBytes)
    }
    if (text === null || text === undefined) {
      continue
    }
    try {
      const value = JSON.parse(text) as unknown
      if (kind === 'script') {
        found.push({ name: other, componentType: parseScriptSidecar(file, value).componentType })
      } else {
        const view = parseViewSidecar(file, value)
        if (view.kind === 'react') {
          found.push({ name: other, componentType: view.componentType })
        }
      }
    } catch {
      continue
    }
  }
  return found
}
