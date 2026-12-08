import { posix } from 'node:path'
import ts from 'typescript'
import { ASSET_ENDINGS } from './assets.js'
import type { CodeKind } from './problems.js'

/**
 * The answer of the parent for a path: a text, `true` (an asset), `null` (no file), or no value (not asked).
 */
export type Answer = string | true | null | undefined

export type Resolution = { kind: 'found'; path: string } | { kind: 'outside' } | { kind: 'missing' }

const FILE_ENDINGS = ['.ts', '.tsx', '.mts', '.mjs', '.json']

export const isRelativeSpecifier = (specifier: string): boolean =>
  specifier === '.' || specifier === '..' || specifier.startsWith('./') || specifier.startsWith('../')

export const isAbsoluteSpecifier = (specifier: string): boolean =>
  specifier.startsWith('/') || specifier.startsWith('\\') || /^[A-Za-z]:[\\/]/.test(specifier)

const URL_ROOT = '/__wishem_root__/'

export type ImportPath = { kind: 'path'; path: string } | { kind: 'outside' } | { kind: 'refused' }

/**
 * The path below the root that Node.js loads for a relative `import`. Node.js reads the specifier as a URL.
 * `refused`: Node.js loads no file for the specifier.
 */
export const importPath = (specifier: string, from: string): ImportPath => {
  const base = `file://${URL_ROOT}${from.split('/').map(encodeURIComponent).join('/')}`
  const { pathname } = new URL(specifier, base)
  if (!pathname.startsWith(URL_ROOT)) {
    return { kind: 'outside' }
  }
  if (/%(?:2f|5c|00)/i.test(pathname)) {
    return { kind: 'refused' }
  }
  try {
    return { kind: 'path', path: decodeURIComponent(pathname.slice(URL_ROOT.length)) }
  } catch {
    return { kind: 'refused' }
  }
}

/**
 * True for a path of the source that the check reads as code (a file that can import).
 */
export const isCodePath = (path: string): boolean =>
  /\.(?:ts|tsx|mts|cts|js|mjs|cjs|jsx)$/.test(path) && !path.endsWith('.d.ts')

/**
 * The paths below the root that a relative specifier can name, in the order of the resolution.
 * `from` is the path of the importing file below the root. No value: the specifier leaves the root.
 */
export const candidatesOf = (specifier: string, from: string, kind: CodeKind): string[] | undefined => {
  const joined = posix.normalize(posix.join(posix.dirname(from), specifier.replaceAll('\\', '/')))
  if (joined === '..' || joined.startsWith('../')) {
    return undefined
  }
  if (kind === 'script' && importPath(specifier, from).kind === 'outside') {
    return undefined
  }
  const stem = (ending: string) => joined.slice(0, -ending.length)
  const base = joined === '.' ? '' : joined
  if (specifier === '.' || specifier === '..' || specifier.endsWith('/')) {
    const folder = joined === '.' ? '' : joined.replace(/\/$/, '')
    return [posix.join(folder, 'index.ts'), posix.join(folder, 'index.tsx')]
  }
  if (joined.endsWith('.js')) {
    return [`${stem('.js')}.ts`, `${stem('.js')}.tsx`, joined]
  }
  if (joined.endsWith('.jsx')) {
    return [`${stem('.jsx')}.tsx`]
  }
  if (FILE_ENDINGS.some((ending) => joined.endsWith(ending))) {
    return [joined]
  }
  if (kind === 'view' && ASSET_ENDINGS.some((ending) => joined.endsWith(ending))) {
    return [joined]
  }
  return [`${base}.ts`, `${base}.tsx`, `${base}/index.ts`, `${base}/index.tsx`]
}

/**
 * Finds the first candidate that exists. `lookup` gives the answer for a path.
 */
export const resolveRelative = (
  specifier: string,
  from: string,
  kind: CodeKind,
  lookup: (path: string) => Answer,
): Resolution => {
  const candidates = candidatesOf(specifier, from, kind)
  if (candidates === undefined) {
    return { kind: 'outside' }
  }
  const path = candidates.find((candidate) => {
    const answer = lookup(candidate)
    return typeof answer === 'string' || answer === true
  })
  return path === undefined ? { kind: 'missing' } : { kind: 'found', path }
}

/**
 * Each specifier of an import, an export from, a dynamic import, an import type, and a require of the text.
 */
export const importsOf = (fileName: string, text: string): string[] => [
  ...new Set(ts.preProcessFile(text, true, /\.[cm]?js$/.test(fileName)).importedFiles.map((file) => file.fileName)),
]

/**
 * The paths that the check needs and has not asked for. It follows the imports from `entry` and from each file of
 * `more` through the files that the answers hold.
 */
export const findNeeds = (
  entry: string,
  kind: CodeKind,
  lookup: (path: string) => Answer,
  more: readonly string[] = [],
): string[] => {
  const needs = new Set<string>()
  const seen = new Set<string>()
  const queue = [entry, ...more]
  while (queue.length > 0) {
    const file = queue.shift() as string
    if (seen.has(file)) {
      continue
    }
    seen.add(file)
    const text = lookup(file)
    if (typeof text !== 'string' || !isCodePath(file)) {
      continue
    }
    for (const specifier of importsOf(file, text)) {
      if (!isRelativeSpecifier(specifier)) {
        continue
      }
      const candidates = candidatesOf(specifier, file, kind)
      if (candidates === undefined) {
        continue
      }
      if (kind === 'script' && specifier.endsWith('.jsx')) {
        const twin = posix.join(posix.dirname(file), `${specifier.slice(0, -'.jsx'.length)}.ts`)
        if (lookup(twin) === undefined) {
          needs.add(twin)
        }
      }
      let blocked = false
      let found: string | undefined
      for (const candidate of candidates) {
        const answer = lookup(candidate)
        if (answer === undefined) {
          needs.add(candidate)
          blocked = true
        } else if (!blocked && found === undefined && answer !== null) {
          found = candidate
        }
      }
      if (found !== undefined && !blocked) {
        queue.push(found)
      }
    }
  }
  return [...needs]
}
