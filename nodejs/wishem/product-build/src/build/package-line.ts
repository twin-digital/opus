import { readFileSync, realpathSync } from 'node:fs'
import { SourceMap } from 'node:module'
import { isAbsolute, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { packageFolderOf } from '@thrashplay/wishem-scripts/node'
import { folderName } from './notices.js'
import type { ProductSources } from './product-sources.js'

const REASON_LIMIT = 500
const CAUSED_BY = 'Caused by:'
const BUILD_FAILED = 'Build failed with'
// A CSI sequence, or an OSC sequence that ends with BEL or ESC and a backslash.
// eslint-disable-next-line no-control-regex
const ESCAPE_SEQUENCE = /\u001b(?:\[[0-?]*[ -/]*[@-~]|\][^\u0007\u001b]*(?:\u0007|\u001b\\))/g
// eslint-disable-next-line no-control-regex
const CONTROL = /[\u0000-\u001f\u007f-\u009f]/g
const PATH_WITH_MODULES = /[^\s'"`<>()[\]{}|,;]*node_modules[^\s'"`<>()[\]{}|,;]*/g
const STACK_FRAME = /construct\.mjs:(\d+):(\d+)/g

const real = (path: string): string => {
  try {
    return realpathSync(path)
  } catch {
    return path
  }
}

/**
 * Removes each ESC sequence, and writes each other control character as `\u{<hex>}`.
 */
export const printable = (text: string): string =>
  text
    .replace(ESCAPE_SEQUENCE, '')
    .replace(CONTROL, (character) => `\\u{${(character.codePointAt(0) ?? 0).toString(16)}}`)

/**
 * The reason of the package line: one line of at most 500 characters and `...`, with no ESC sequence and no control
 * character. The line is the first line that is not empty after a line `Caused by:`, else the first line that is not
 * empty and does not start with `Build failed with`.
 */
export const reasonLine = (text: string): string => {
  const lines = text
    .replace(ESCAPE_SEQUENCE, '')
    .split('\n')
    .map((line) => line.trim())
  const cause = lines.indexOf(CAUSED_BY)
  const line =
    (cause < 0 ? undefined : lines.slice(cause + 1).find((candidate) => candidate !== '')) ??
    lines.find((candidate) => candidate !== '' && !candidate.startsWith(BUILD_FAILED)) ??
    lines.find((candidate) => candidate !== '') ??
    ''
  const escaped = printable(line)
  if (escaped.length <= REASON_LIMIT) {
    return escaped
  }
  const high = escaped.charCodeAt(REASON_LIMIT - 1)
  const end = high >= 0xd800 && high <= 0xdbff ? REASON_LIMIT - 1 : REASON_LIMIT
  return `${escaped.slice(0, end)}...`
}

/**
 * The package line of the spec. `reason` comes from `reasonLine`.
 */
export const packageLine = (folder: string, reason: string): string => {
  let manifest: { name?: unknown; version?: unknown } = {}
  try {
    manifest = JSON.parse(readFileSync(join(folder, 'package.json'), 'utf8')) as typeof manifest
  } catch {
    // The base name of the folder names the package.
  }
  const name = typeof manifest.name === 'string' ? manifest.name : folderName(folder)
  const version = typeof manifest.version === 'string' ? manifest.version : '(no version)'
  return `wishem: the package ${printable(name)} ${printable(version)} cannot run in the product construct: ${reason}`
}

/**
 * The real folder of the package of `path` when a side of the product links it, else `undefined`.
 */
const productPackageOf = (path: string, sources: ProductSources): string | undefined => {
  for (const candidate of [path, real(path)]) {
    const folder = packageFolderOf(candidate)
    if (folder !== undefined && sources.packages.has(real(folder))) {
      return real(folder)
    }
  }
  return undefined
}

const textsOf = (error: unknown): string[] => {
  if (typeof error !== 'object' || error === null) {
    return [String(error)]
  }
  const { message, id, errors } = error as { message?: unknown; id?: unknown; errors?: unknown }
  const entries = Array.isArray(errors) ? (errors as unknown[]) : []
  return [
    message,
    id,
    ...entries.flatMap((entry) => [(entry as { id?: unknown }).id, (entry as { message?: unknown }).message]),
  ].filter((value): value is string => typeof value === 'string')
}

/**
 * The folder of the first product package whose path is in the text of a bundle error, in an `errors[].id`, or in
 * an `errors[].message`. A relative path resolves against the working directory, the base of Rolldown.
 */
export const bundleErrorPackage = (error: unknown, sources: ProductSources): string | undefined => {
  for (const text of textsOf(error)) {
    for (const [token] of text.matchAll(PATH_WITH_MODULES)) {
      const plain = token.replace(/[.:]+$/, '')
      const path = plain.startsWith('file://') ? fileURLToPath(plain) : resolve(process.cwd(), plain)
      const found = productPackageOf(isAbsolute(plain) ? plain : path, sources)
      if (found !== undefined) {
        return found
      }
    }
  }
  return undefined
}

/**
 * The folder of the first product package that a frame of `stack` in `construct.mjs` maps to, through the source map
 * `<folder>/construct.mjs.map`. Gives `undefined` for no frame, no map, or no package.
 */
export const stackPackage = (stack: string, folder: string, sources: ProductSources): string | undefined => {
  let map: SourceMap
  try {
    map = new SourceMap(
      JSON.parse(readFileSync(join(folder, 'construct.mjs.map'), 'utf8')) as ConstructorParameters<typeof SourceMap>[0],
    )
  } catch {
    return undefined
  }
  for (const [, line, column] of stack.matchAll(STACK_FRAME)) {
    const origin = map.findOrigin(Number(line), Number(column)) as { fileName?: unknown }
    if (typeof origin.fileName !== 'string') {
      continue
    }
    const path =
      origin.fileName.startsWith('file://') ? fileURLToPath(origin.fileName) : resolve(folder, origin.fileName)
    const found = productPackageOf(path, sources)
    if (found !== undefined) {
      return found
    }
  }
  return undefined
}
