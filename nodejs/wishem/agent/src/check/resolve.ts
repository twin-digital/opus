import { posix } from 'node:path'
import ts from 'typescript'
import type { CodeKind } from './problems.js'

/** The answer of the parent for a path: a text, `true` (an asset), `null` (no file), or no value (not asked). */
export type Answer = string | true | null | undefined

export type Resolution = { kind: 'found'; path: string } | { kind: 'outside' } | { kind: 'missing' }

const ASSET_ENDINGS = ['.css', '.svg', '.png', '.jpg', '.jpeg', '.gif', '.webp', '.avif', '.woff', '.woff2']
const FILE_ENDINGS = ['.ts', '.tsx', '.mts', '.mjs', '.json']

export const isRelativeSpecifier = (specifier: string): boolean =>
  specifier === '.' || specifier === '..' || specifier.startsWith('./') || specifier.startsWith('../')

export const isAbsoluteSpecifier = (specifier: string): boolean =>
  specifier.startsWith('/') || specifier.startsWith('\\') || /^[A-Za-z]:[\\/]/.test(specifier)

/** True for a path of the source that the check reads as code (a file that can import). */
export const isCodePath = (path: string): boolean =>
  /\.(?:ts|tsx|mts|js|mjs|jsx)$/.test(path) && !path.endsWith('.d.ts')

/**
 * The paths below the root that a relative specifier can name, in the order of the resolution.
 * `from` is the path of the importing file below the root. No value: the specifier leaves the root.
 */
export const candidatesOf = (specifier: string, from: string, kind: CodeKind): string[] | undefined => {
  const joined = posix.normalize(posix.join(posix.dirname(from), specifier.replaceAll('\\', '/')))
  if (joined === '..' || joined.startsWith('../')) {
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

/** Finds the first candidate that exists. `lookup` gives the answer for a path. */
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

/** Each specifier of an import, an export from, a dynamic import, an import type, and a require of the text. */
export const importsOf = (fileName: string, text: string): string[] => [
  ...new Set(
    ts
      .preProcessFile(text, true, fileName.endsWith('.js') || fileName.endsWith('.mjs'))
      .importedFiles.map((file) => file.fileName),
  ),
]

/**
 * The paths that the check needs and has not asked for. It follows the imports from `entry` through the files that
 * the answers hold.
 */
export const findNeeds = (entry: string, kind: CodeKind, lookup: (path: string) => Answer): string[] => {
  const needs = new Set<string>()
  const seen = new Set<string>()
  const queue = [entry]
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
