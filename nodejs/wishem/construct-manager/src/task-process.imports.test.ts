import { existsSync, readFileSync, realpathSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import ts from 'typescript'
import { describe, expect, it } from 'vitest'

const here = dirname(fileURLToPath(import.meta.url))

/**
 * The source file of a workspace package specifier, or undefined for an outside package.
 */
const workspaceFile = (specifier: string): string | undefined => {
  const match = /^(@thrashplay\/[^/]+)(?:\/(.+))?$/.exec(specifier)
  if (match === null) {
    return undefined
  }
  const [, name = '', subpath = 'index'] = match
  const folder = join(here, '..', 'node_modules', name)
  if (!existsSync(folder)) {
    return undefined
  }
  return join(realpathSync(folder), 'src', `${subpath}.ts`)
}

/**
 * The specifiers of the value imports and re-exports of a file.
 */
const valueImports = (file: string): string[] => {
  const source = ts.createSourceFile(file, readFileSync(file, 'utf8'), ts.ScriptTarget.Latest, true)
  const found: string[] = []
  for (const node of source.statements) {
    if (ts.isImportDeclaration(node)) {
      const clause = node.importClause
      const names = clause?.namedBindings
      const onlyTypes =
        clause !== undefined &&
        (clause.phaseModifier === ts.SyntaxKind.TypeKeyword ||
          (clause.name === undefined &&
            names !== undefined &&
            ts.isNamedImports(names) &&
            names.elements.length > 0 &&
            names.elements.every((element) => element.isTypeOnly)))
      if (!onlyTypes && ts.isStringLiteral(node.moduleSpecifier)) {
        found.push(node.moduleSpecifier.text)
      }
    } else if (ts.isExportDeclaration(node) && !node.isTypeOnly && node.moduleSpecifier !== undefined) {
      if (ts.isStringLiteral(node.moduleSpecifier)) {
        found.push(node.moduleSpecifier.text)
      }
    }
  }
  return found
}

/**
 * The packages that the value imports of an entry reach, through source files. The core package is a boundary.
 */
const reachedPackages = (entry: string): Set<string> => {
  const packages = new Set<string>()
  const seen = new Set<string>()
  const visit = (file: string): void => {
    if (seen.has(file)) {
      return
    }
    seen.add(file)
    for (const specifier of valueImports(file)) {
      if (specifier.startsWith('.')) {
        visit(resolve(dirname(file), specifier.replace(/\.js$/, '.ts')))
        continue
      }
      packages.add(/^(@[^/]+\/[^/]+|[^/]+)/.exec(specifier)?.[1] ?? specifier)
      const next = specifier.startsWith('@thrashplay/wishem-core') ? undefined : workspaceFile(specifier)
      if (next !== undefined) {
        visit(next)
      }
    }
  }
  visit(entry)
  return packages
}

describe('the value imports of the task process', () => {
  it.each(['task-process.ts', 'task-process-entry.ts'])('%s reaches no hub package at run time', (name) => {
    expect(reachedPackages(join(here, name)).has('@thrashplay/wishem-hub')).toBe(false)
  })

  it('the entry reaches the update package', () => {
    expect(reachedPackages(join(here, 'task-process-entry.ts')).has('@thrashplay/wishem-update')).toBe(true)
  })
})
