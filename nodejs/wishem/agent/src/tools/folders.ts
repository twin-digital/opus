import { lstat, readFile, readdir, realpath, stat } from 'node:fs/promises'
import { join, sep } from 'node:path'
import { isPropName } from '@thrashplay/wishem-core'
import type { Id, PropMap } from '@thrashplay/wishem-core'
import { parseScriptSidecar } from '@thrashplay/wishem-scripts'
import type { TargetFolders } from './types.js'

/**
 * A file or a folder that a tool cannot read. The text names the file.
 */
export class FolderError extends Error {
  constructor(message: string) {
    super(message)
    this.name = 'FolderError'
  }
}

/**
 * A file that is larger than the limit of the read.
 */
export class FileLimitError extends FolderError {
  constructor(message: string) {
    super(message)
    this.name = 'FileLimitError'
  }
}

export interface ScriptEntry {
  readonly name: string
  readonly componentType: Id
  readonly props: PropMap
}

export interface ViewEntry extends ScriptEntry {
  readonly kind: string
}

export interface FolderContents {
  readonly scripts: ScriptEntry[]
  readonly views: ViewEntry[]
  /**
   * One line for each sidecar that does not parse.
   */
  readonly warnings: string[]
}

const NAME_RULE = /^[A-Za-z][A-Za-z0-9]*$/

/**
 * A name of a script or a view: letters and digits, starting with a letter.
 */
export const isCodeName = (name: string): boolean => NAME_RULE.test(name)

const isObject = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value)

const isNotFound = (error: unknown): boolean => (error as NodeJS.ErrnoException).code === 'ENOENT'

const message = (error: unknown): string => (error instanceof Error ? error.message : String(error))

/**
 * The real path of `file` in `folder`. No value when the file does not exist. Throws `FolderError` for a link out of the folder.
 */
const resolveCodeFile = async (folder: string, file: string): Promise<string | undefined> => {
  let base: string
  let real: string
  try {
    base = await realpath(folder)
  } catch (error) {
    throw new FolderError(`The folder ${folder} cannot be read: ${message(error)}`)
  }
  try {
    real = await realpath(join(folder, file))
  } catch (error) {
    if (isNotFound(error)) {
      return undefined
    }
    throw new FolderError(`The file ${file} cannot be read: ${message(error)}`)
  }
  if (!real.startsWith(base + sep)) {
    throw new FolderError(`The file ${file} is a link to a file out of its folder.`)
  }
  return real
}

/**
 * The size of the regular file at `real`. Throws `FolderError` for any other kind of file.
 */
const regularSize = async (real: string, file: string): Promise<number> => {
  try {
    const stats = await stat(real)
    if (!stats.isFile()) {
      throw new FolderError(`The file ${file} is not a regular file.`)
    }
    return stats.size
  } catch (error) {
    if (error instanceof FolderError) {
      throw error
    }
    throw new FolderError(`The file ${file} cannot be read: ${message(error)}`)
  }
}

/**
 * The text of `file` in `folder`. No value when the file does not exist. Throws `FolderError` for a link out of the
 * folder. With `limit` (bytes), the file must be a regular file and must have at most `limit` bytes. Else the call
 * throws `FolderError` or `FileLimitError` with no read.
 */
export const readCodeFile = async (folder: string, file: string, limit?: number): Promise<string | undefined> => {
  const real = await resolveCodeFile(folder, file)
  if (real === undefined) {
    return undefined
  }
  if (limit !== undefined && (await regularSize(real, file)) > limit) {
    throw new FileLimitError(`The file ${file} has more than ${String(limit)} bytes.`)
  }
  try {
    return await readFile(real, 'utf8')
  } catch (error) {
    throw new FolderError(`The file ${file} cannot be read: ${message(error)}`)
  }
}

/**
 * True when `file` in `folder` is a regular file. It reads no text. Throws `FolderError` for a link out of the folder.
 */
export const codeFileExists = async (folder: string, file: string): Promise<boolean> => {
  const real = await resolveCodeFile(folder, file)
  if (real === undefined) {
    return false
  }
  try {
    return (await stat(real)).isFile()
  } catch {
    return false
  }
}

/**
 * True when `lstat` finds any entry at `file` in `folder`: a file, a link (also a broken link), a folder, a FIFO, or
 * a socket. It follows no link and reads no text.
 */
export const codeEntryExists = async (folder: string, file: string): Promise<boolean> => {
  try {
    await lstat(join(folder, file))
    return true
  } catch (error) {
    return (error as NodeJS.ErrnoException).code !== 'ENOENT'
  }
}

/**
 * Parses a view sidecar. `file` is the name of the sidecar file, for the error text.
 */
export const parseViewSidecar = (file: string, value: unknown): Omit<ViewEntry, 'name'> => {
  if (!isObject(value) || typeof value.kind !== 'string' || typeof value.componentType !== 'string') {
    throw new Error(`${file}: the sidecar is not an object with a text "kind" and a text "componentType"`)
  }
  const props = value.props ?? {}
  if (
    !isObject(props) ||
    !Object.entries(props).every(([name, field]) => isPropName(name) && typeof field === 'string')
  ) {
    throw new Error(`${file}: the entry "props" is not a map from names to field IDs`)
  }
  return { kind: value.kind, componentType: value.componentType, props: { ...props } as PropMap }
}

const readSidecars = async <T>(
  folder: string,
  suffix: string,
  parse: (file: string, value: unknown) => T,
  warnings: string[],
): Promise<(T & { name: string })[]> => {
  let names: string[]
  try {
    names = await readdir(folder)
  } catch (error) {
    throw new FolderError(`The folder ${folder} cannot be read: ${message(error)}`)
  }
  const found: (T & { name: string })[] = []
  for (const file of names.filter((entry) => entry.endsWith(suffix)).sort()) {
    const name = file.slice(0, -suffix.length)
    if (!isCodeName(name)) {
      continue
    }
    const text = await readCodeFile(folder, file)
    if (text === undefined) {
      continue
    }
    try {
      found.push({ name, ...parse(file, JSON.parse(text) as unknown) })
    } catch (error) {
      warnings.push(`The sidecar ${file} is skipped: ${message(error)}`)
    }
  }
  return found
}

/**
 * The scripts and the views of the folders of a target, from their sidecars.
 */
export const readTargetFolders = async (folders: TargetFolders | undefined): Promise<FolderContents> => {
  const warnings: string[] = []
  const scripts =
    folders?.scripts === undefined ?
      []
    : await readSidecars(folders.scripts, '.script.json', parseScriptSidecar, warnings)
  const views =
    folders?.views === undefined ? [] : await readSidecars(folders.views, '.view.json', parseViewSidecar, warnings)
  return { scripts, views, warnings }
}
