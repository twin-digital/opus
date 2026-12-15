import { readFile, realpath, stat } from 'node:fs/promises'
import { basename, dirname, join, posix, sep, win32 } from 'node:path'
import ignore from 'ignore'
import type { ProjectFolder } from './types.js'

export type ProjectPathResult =
  | { readonly ok: true; readonly real: string; readonly relative: string }
  | { readonly ok: false; readonly text: string }

const HIDDEN_FOLDERS = new Set(['.git', 'node_modules', '.wishem'])

const SECRET_NAMES = new Set([
  '.npmrc',
  '.netrc',
  '.pypirc',
  '.git-credentials',
  'credentials',
  'credentials.json',
  'secrets.json',
  'id_rsa',
  'id_dsa',
  'id_ecdsa',
  'id_ed25519',
])

const SECRET_ENDINGS = ['.pem', '.key', '.p12', '.pfx', '.jks', '.keystore']

/**
 * Whether a file or folder name can hold a secret. Case is ignored.
 */
export const isSecretName = (name: string): boolean => {
  const lower = name.toLowerCase()
  return (
    lower === '.env' ||
    lower.startsWith('.env.') ||
    SECRET_NAMES.has(lower) ||
    SECRET_ENDINGS.some((ending) => lower.endsWith(ending))
  )
}

const isHiddenFolder = (name: string): boolean => HIDDEN_FOLDERS.has(name.toLowerCase())

const message = (error: unknown): string => (error instanceof Error ? error.message : String(error))

const code = (error: unknown): string | undefined => (error as NodeJS.ErrnoException).code

const secretText = (path: string): string => `The file ${path} can hold a secret. The tool does not read it.`
const ignoredText = (path: string): string => `Git ignores the file ${path}. The tool does not read it.`

const refuse = (text: string): ProjectPathResult => ({ ok: false, text })

const isDirectory = async (path: string): Promise<boolean> => {
  try {
    return (await stat(path)).isDirectory()
  } catch {
    return false
  }
}

type Matcher = ReturnType<typeof ignore>

/**
 * Reads the `.gitignore` files of a root once for one call.
 */
const gitignoreReader = (root: string) => {
  const cache = new Map<string, Matcher | null>()
  return async (segments: readonly string[]): Promise<Matcher | null> => {
    const key = segments.join('/')
    const cached = cache.get(key)
    if (cached !== undefined) {
      return cached
    }
    const matcher = await readFile(join(root, ...segments, '.gitignore'), 'utf8').then(
      (text) => ignore().add(text),
      () => null,
    )
    cache.set(key, matcher)
    return matcher
  }
}

/**
 * Whether the rules of the `.gitignore` files ignore the path. The `.gitignore` file of the deepest folder that
 * has a rule for the path decides. A folder that is ignored ignores its content.
 */
const ignoredByRules = async (
  segments: readonly string[],
  isDir: boolean,
  read: (segments: readonly string[]) => Promise<Matcher | null>,
): Promise<boolean> => {
  for (let length = 1; length <= segments.length; length += 1) {
    const asDirectory = length < segments.length || isDir
    for (let depth = length - 1; depth >= 0; depth -= 1) {
      const matcher = await read(segments.slice(0, depth))
      if (matcher === null) {
        continue
      }
      const relative = `${segments.slice(depth, length).join('/')}${asDirectory ? '/' : ''}`
      const verdict = matcher.test(relative)
      if (verdict.ignored) {
        return true
      }
      if (verdict.unignored) {
        break
      }
    }
  }
  return false
}

const refusalOf = async (
  segments: readonly string[],
  isDir: boolean,
  shown: string,
  read: (segments: readonly string[]) => Promise<Matcher | null>,
): Promise<string | undefined> => {
  if (segments.some(isSecretName)) {
    return secretText(shown)
  }
  if (segments.some(isHiddenFolder)) {
    return ignoredText(shown)
  }
  if (await ignoredByRules(segments, isDir, read)) {
    return ignoredText(shown)
  }
  return undefined
}

const hiddenPathsOf = async (hidden: readonly string[]): Promise<{ folder: string; name: string; file?: string }[]> =>
  await Promise.all(
    hidden.map(async (path) => {
      const folder = await realpath(dirname(path)).catch(() => dirname(path))
      const file = await realpath(path).catch(() => undefined)
      return { folder, name: basename(path), ...(file === undefined ? {} : { file }) }
    }),
  )

const isHiddenFile = async (real: string, hidden: readonly string[]): Promise<boolean> => {
  const folder = dirname(real)
  const name = basename(real)
  for (const entry of await hiddenPathsOf(hidden)) {
    if (entry.file === real) {
      return true
    }
    const lowerName = name.toLowerCase()
    const lowerEntry = entry.name.toLowerCase()
    if (
      folder.toLowerCase() === entry.folder.toLowerCase() &&
      (lowerName === lowerEntry || lowerName.startsWith(`${lowerEntry}.`))
    ) {
      return true
    }
  }
  return false
}

const hasBadForm = (path: string): boolean =>
  path === '' ||
  posix.isAbsolute(path) ||
  win32.isAbsolute(path) ||
  path.includes('\\') ||
  path.includes('\0') ||
  path.split('/').includes('..')

/**
 * Checks a path of the agent against the project folder. The path is relative, with `/` as the separator.
 * `relative` of the result is the path as given, with each `.` segment and the final `/` removed.
 */
export const resolveProjectPath = async (project: ProjectFolder, path: string): Promise<ProjectPathResult> => {
  if (hasBadForm(path)) {
    return refuse(`The path ${path} is not in the project folder.`)
  }
  const segments = path.split('/').filter((segment) => segment !== '' && segment !== '.')
  const relative = segments.join('/')
  const read = gitignoreReader(project.root)

  const givenDirectory = await isDirectory(join(project.root, ...segments))
  const givenRefusal = await refusalOf(segments, givenDirectory, relative, read)
  if (givenRefusal !== undefined) {
    return refuse(givenRefusal)
  }

  let realRoot: string
  let real: string
  try {
    realRoot = await realpath(project.root)
    real = await realpath(join(project.root, ...segments))
  } catch (error) {
    if (code(error) === 'ENOENT') {
      return refuse(`The file ${relative} does not exist.`)
    }
    return refuse(`The file ${relative} cannot be read: ${message(error)}`)
  }
  if (real !== realRoot && !real.startsWith(realRoot + sep)) {
    return refuse(`The file ${relative} is a link to a file outside the project folder.`)
  }

  const realSegments = real === realRoot ? [] : real.slice(realRoot.length + 1).split(sep)
  const realRefusal = await refusalOf(realSegments, await isDirectory(real), relative, read)
  if (realRefusal !== undefined) {
    return refuse(realRefusal)
  }
  if (await isHiddenFile(real, project.hidden)) {
    return refuse(secretText(relative))
  }

  return { ok: true, real, relative }
}
