import { posix } from 'node:path'
import ts from 'typescript'
import { isInModules } from './problems.js'
import { candidatesOf, importPath, isRelativeSpecifier, type Answer } from './resolve.js'
import { isDeclarationPath, sitesOf, type Site } from './rules.js'

export interface NodeLoads {
  /**
   * The files below the root that Node.js loads as code, without the entry.
   */
  files: string[]
  /**
   * The paths that the answers do not have yet.
   */
  needs: string[]
  /**
   * The problems that only the load of Node.js shows. `path` is the importing file below the root.
   */
  problems: { path: string; message: string; line: number; column: number }[]
}

type Target = { kind: 'file' | 'need'; path: string } | { kind: 'outside' } | { kind: 'none' }

const isOutside = (path: string): boolean => path === '..' || path.startsWith('../')

const REQUIRE_ENDINGS = ['.js', '.json', '.node']

const mainOf = (text: string): string | undefined => {
  try {
    const { main } = JSON.parse(text) as { main?: unknown }
    return typeof main === 'string' && main !== '' ? main : undefined
  } catch {
    return undefined
  }
}

/**
 * The paths that a relative `require` tries, in the order of Node.js. It ends after a `package.json` that has no answer.
 */
function* requirePaths(specifier: string, from: string, lookup: (path: string) => Answer) {
  const joined = posix.join(posix.dirname(from), specifier)
  const withEndings = (path: string) => [path, ...REQUIRE_ENDINGS.map((ending) => `${path}${ending}`)]
  const indexes = (folder: string) => REQUIRE_ENDINGS.map((ending) => posix.join(folder, `index${ending}`))
  // A specifier that ends with `/`, `.`, or `..` names a folder only.
  if (!/(?:^|\/)\.{0,2}$/.test(specifier)) {
    yield* withEndings(joined)
  }
  const manifest = posix.join(joined, 'package.json')
  const text = isOutside(manifest) ? null : lookup(manifest)
  if (text === undefined) {
    yield manifest
    return
  }
  const main = typeof text === 'string' ? mainOf(text) : undefined
  if (main !== undefined) {
    const path = posix.join(joined, main)
    yield* withEndings(path)
    yield* indexes(path)
  }
  yield* indexes(joined)
}

/**
 * The file that Node.js loads for a site with a relative specifier.
 */
export const targetOf = (
  site: Pick<Site, 'specifier' | 'isRequire'>,
  from: string,
  lookup: (path: string) => Answer,
): Target => {
  let paths: Iterable<string>
  if (site.isRequire) {
    paths = requirePaths(site.specifier, from, lookup)
  } else {
    const result = importPath(site.specifier, from)
    if (result.kind !== 'path') {
      return { kind: result.kind === 'outside' ? 'outside' : 'none' }
    }
    paths = result.path === '' || result.path.endsWith('/') ? [] : [result.path]
  }
  for (const path of paths) {
    if (isOutside(path)) {
      return { kind: 'outside' }
    }
    const answer = lookup(path)
    if (answer === undefined) {
      return { kind: 'need', path }
    }
    if (answer !== null) {
      return { kind: 'file', path }
    }
  }
  return { kind: 'none' }
}

/**
 * True for a file that Node.js runs. A `require` runs a file of an unknown extension as JavaScript.
 */
const isCode = (path: string, isRequire: boolean): boolean =>
  isRequire ? !path.endsWith('.json') : /\.[cm]?[jt]s$/.test(path) || posix.extname(path) === ''

/**
 * Follows the value imports from `entry` to the files that Node.js loads. The resolution of TypeScript can name another
 * file for the same specifier.
 */
export const findNodeLoads = (entry: string, lookup: (path: string) => Answer): NodeLoads => {
  const files = new Set([entry])
  const needs = new Set<string>()
  const problems: NodeLoads['problems'] = []
  // The loop also visits the files that it adds.
  for (const from of files) {
    const text = lookup(from)
    if (typeof text !== 'string') {
      continue
    }
    const file = ts.createSourceFile(from, text, ts.ScriptTarget.ESNext, false)
    for (const site of sitesOf(file)) {
      const { specifier, isRequire = false } = site
      if (!site.isValue || !isRelativeSpecifier(specifier)) {
        continue
      }
      const report = (message: string) => {
        const { line, character } = file.getLineAndCharacterOfPosition(site.literal.getStart(file))
        problems.push({ path: from, message, line: line + 1, column: character + 1 })
      }
      const target = targetOf(site, from, lookup)
      const candidates = candidatesOf(specifier, from, 'script')
      if (target.kind === 'need') {
        needs.add(target.path)
      } else if (target.kind === 'outside') {
        // The rules of the specifier report the other cases.
        if (candidates !== undefined) {
          report(`The file "${specifier}" is out of the folder.`)
        }
      } else if (target.kind === 'file') {
        if (isInModules(target.path)) {
          report(
            `The file "${specifier}" is in a node_modules folder. A script imports a package only from the package.json of its side.`,
          )
        } else if (/\.(?:wasm|node)$/.test(target.path)) {
          report(`The check cannot read the file "${specifier}" that Node.js loads.`)
        } else if (isDeclarationPath(target.path)) {
          // `hiddenTypeProblems` reports a specifier that names the declaration file.
          if (!candidates?.includes(target.path)) {
            report(`The declaration file "${specifier}" cannot be imported.`)
          }
        } else if (isCode(target.path, isRequire)) {
          files.add(target.path)
        }
      }
    }
  }
  files.delete(entry)
  return { files: [...files], needs: [...needs], problems }
}
