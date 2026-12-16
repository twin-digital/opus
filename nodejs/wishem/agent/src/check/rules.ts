import { isBuiltin } from 'node:module'
import { posix } from 'node:path'
import { packageNameOf, type ScriptPackages } from '@thrashplay/wishem-scripts/node'
import ts from 'typescript'
import { isAssetPath } from './assets.js'
import { findNoCheck, PERMITTED_PACKAGES } from './host.js'
import { targetOf } from './node-load.js'
import type { CodeKind, CodeProblem } from './problems.js'
import { isAbsoluteSpecifier, isRelativeSpecifier, resolveRelative, type Answer } from './resolve.js'

export interface RulesInput {
  kind: CodeKind
  name: string
  /**
   * The path of the checked code below the root.
   */
  fileName: string
  text: string
  /**
   * The answer for a path below the root.
   */
  lookup: (path: string) => Answer
  /**
   * For example `Color.script.json`.
   */
  sidecarFile: string
  /**
   * The component type of the checked sidecar. No value: the sidecar gives none.
   */
  componentType?: string
  others: readonly { name: string; componentType: string }[]
  /**
   * The packages of the side of a script in a project. No value: the code has no packages.
   */
  packages?: ScriptPackages
  /**
   * The names that a view imports as values from the folders of the map (a workbench view).
   */
  viewPackages?: readonly string[]
}

export interface RulesResult {
  problems: CodeProblem[]
  /**
   * The spans of the statements whose resolution diagnostics the check drops.
   */
  dropped: { start: number; end: number }[]
}

export interface Site {
  specifier: string
  literal: ts.Node
  statement: ts.Node
  /**
   * The import declaration, for a site that is one.
   */
  declaration?: ts.ImportDeclaration
  /**
   * False for a type-only form, which Node.js strips.
   */
  isValue: boolean
  /**
   * True for a `require`, which Node.js resolves as a CommonJS path.
   */
  isRequire?: boolean
  hasJsonAttribute: boolean
}

const TYPE_PACKAGES = ['@thrashplay/wishem-scripts', '@thrashplay/wishem-renderer-react']
const SCRIPTS_PACKAGE = '@thrashplay/wishem-scripts'

/**
 * The values that a script imports from the scripts package.
 */
const SCRIPT_VALUES = ['task', 'stage']

/**
 * True for a declaration with only named items that are type-only or a value of `SCRIPT_VALUES`.
 */
const importsOnlyTask = (declaration: ts.ImportDeclaration | undefined): boolean => {
  const clause = declaration?.importClause
  const bindings = clause?.namedBindings
  return (
    clause !== undefined &&
    clause.name === undefined &&
    bindings !== undefined &&
    ts.isNamedImports(bindings) &&
    bindings.elements.length > 0 &&
    bindings.elements.every((item) => item.isTypeOnly || SCRIPT_VALUES.includes((item.propertyName ?? item.name).text))
  )
}

/**
 * True when the subpath of a bare specifier can leave its package folder.
 */
const leavesPackage = (specifier: string, name: string): boolean => {
  if (specifier.includes('\\')) {
    return true
  }
  if (specifier === name) {
    return false
  }
  return specifier
    .slice(name.length + 1)
    .split('/')
    .some((segment) => segment === '' || segment === '.' || segment === '..' || /^[a-zA-Z]:$/.test(segment))
}

const hasJsonType = (attributes: ts.ImportAttributes | undefined): boolean =>
  attributes?.elements.some(
    (element) =>
      (ts.isIdentifier(element.name) ? element.name.text
      : ts.isStringLiteral(element.name) ? element.name.text
      : '') === 'type' &&
      ts.isStringLiteral(element.value) &&
      element.value.text === 'json',
  ) ?? false

const dynamicJson = (call: ts.CallExpression): boolean => {
  if (call.arguments.length < 2) {
    return false
  }
  const options = call.arguments[1]
  if (!ts.isObjectLiteralExpression(options)) {
    return false
  }
  return options.properties.some((property) => {
    if (!ts.isPropertyAssignment(property) || !ts.isObjectLiteralExpression(property.initializer)) {
      return false
    }
    const key = ts.isIdentifier(property.name) || ts.isStringLiteral(property.name) ? property.name.text : ''
    if (key !== 'with' && key !== 'assert') {
      return false
    }
    return property.initializer.properties.some(
      (inner) =>
        ts.isPropertyAssignment(inner) &&
        (ts.isIdentifier(inner.name) || ts.isStringLiteral(inner.name)) &&
        inner.name.text === 'type' &&
        ts.isStringLiteral(inner.initializer) &&
        inner.initializer.text === 'json',
    )
  })
}

/**
 * Each import, export from, require, dynamic import, and import type of the file.
 */
export const sitesOf = (file: ts.SourceFile): Site[] => {
  const sites: Site[] = []
  const visit = (node: ts.Node): void => {
    if (ts.isImportDeclaration(node) && ts.isStringLiteral(node.moduleSpecifier)) {
      sites.push({
        specifier: node.moduleSpecifier.text,
        literal: node.moduleSpecifier,
        statement: node,
        declaration: node,
        isValue: node.importClause?.phaseModifier !== ts.SyntaxKind.TypeKeyword,
        hasJsonAttribute: hasJsonType(node.attributes),
      })
    } else if (ts.isExportDeclaration(node) && node.moduleSpecifier && ts.isStringLiteral(node.moduleSpecifier)) {
      sites.push({
        specifier: node.moduleSpecifier.text,
        literal: node.moduleSpecifier,
        statement: node,
        isValue: !node.isTypeOnly,
        hasJsonAttribute: hasJsonType(node.attributes),
      })
    } else if (
      ts.isImportEqualsDeclaration(node) &&
      ts.isExternalModuleReference(node.moduleReference) &&
      ts.isStringLiteral(node.moduleReference.expression)
    ) {
      sites.push({
        specifier: node.moduleReference.expression.text,
        literal: node.moduleReference.expression,
        statement: node,
        isValue: !node.isTypeOnly,
        isRequire: true,
        hasJsonAttribute: false,
      })
    } else if (
      ts.isCallExpression(node) &&
      node.expression.kind === ts.SyntaxKind.ImportKeyword &&
      node.arguments.length > 0 &&
      ts.isStringLiteralLike(node.arguments[0])
    ) {
      sites.push({
        specifier: node.arguments[0].text,
        literal: node.arguments[0],
        statement: node,
        isValue: true,
        hasJsonAttribute: dynamicJson(node),
      })
    } else if (
      !/\.(?:ts|tsx|mts)$/.test(file.fileName) &&
      ts.isCallExpression(node) &&
      ts.isIdentifier(node.expression) &&
      node.expression.text === 'require' &&
      node.arguments.length > 0 &&
      ts.isStringLiteralLike(node.arguments[0])
    ) {
      sites.push({
        specifier: node.arguments[0].text,
        literal: node.arguments[0],
        statement: node,
        isValue: true,
        isRequire: true,
        hasJsonAttribute: false,
      })
    } else if (
      ts.isImportTypeNode(node) &&
      ts.isLiteralTypeNode(node.argument) &&
      ts.isStringLiteral(node.argument.literal)
    ) {
      sites.push({
        specifier: node.argument.literal.text,
        literal: node.argument.literal,
        statement: node,
        isValue: false,
        hasJsonAttribute: false,
      })
    }
    ts.forEachChild(node, visit)
  }
  visit(file)
  return sites
}

const relativeSpecifier = (from: string, path: string): string => {
  const relative = posix.relative(posix.dirname(from), path)
  return relative.startsWith('.') ? relative : `./${relative}`
}

/**
 * True for a path that TypeScript reads as a declaration file.
 */
export const isDeclarationPath = (path: string): boolean => /\.d\.(?:[cm]ts|(?:[^/]*\.)?ts)$/.test(path)

const exists = (path: string, lookup: (path: string) => Answer): boolean => {
  const answer = lookup(path)
  return typeof answer === 'string' || answer === true
}

const twinOf = (stem: string, lookup: (path: string) => Answer): string | undefined =>
  [`${stem}.ts`, `${stem}.tsx`].find((path) => exists(path, lookup))

/**
 * The text for a value import of a `.js` or `.jsx` file that has a `.ts` or `.tsx` file beside it.
 */
const twinMessage = (specifier: string, from: string, lookup: (path: string) => Answer): string | undefined => {
  const named = posix.normalize(posix.join(posix.dirname(from), specifier))
  const stem = /^(.*)\.jsx?$/.exec(named)?.[1]
  const twin = stem !== undefined && exists(named, lookup) ? twinOf(stem, lookup) : undefined
  if (twin === undefined) {
    return undefined
  }
  const other = relativeSpecifier(from, twin)
  return `"${specifier}" has the file "${other}" beside it: Node.js loads "${specifier}", and the check reads the types of "${other}". Import "${other}", or remove one of the two files.`
}

/**
 * The text for a value import of a helper file that Node.js does not load as the check reads it.
 */
const helperMessage = (
  { specifier, isRequire, hasJsonAttribute }: Site,
  from: string,
  lookup: (path: string) => Answer,
): string | undefined => {
  const twin = twinMessage(specifier, from, lookup)
  if (twin !== undefined) {
    return twin
  }
  const read = resolveRelative(specifier, from, 'script', lookup)
  if (read.kind !== 'found' || isDeclarationPath(read.path)) {
    return undefined
  }
  const target = targetOf({ specifier, isRequire }, from, lookup)
  // An `import` names one file, so only a `require` can load another one.
  if (target.kind === 'none' || (!isRequire && target.kind === 'file')) {
    return loadMessage(specifier, from, read.path, lookup, hasJsonAttribute)
  }
  if (target.kind !== 'file' || target.path === read.path) {
    return undefined
  }
  const loaded = relativeSpecifier(from, target.path)
  const other = relativeSpecifier(from, read.path)
  return `"${specifier}" loads "${loaded}", and the check reads the types of "${other}". Import "${other}", or remove one of the two files.`
}

/**
 * The problems of the value imports of a helper file of a script for the load of Node.js.
 */
export const helperLoadProblems = (
  lookup: (path: string) => Answer,
  path: string,
  shown: string,
  text: string,
): CodeProblem[] => {
  const file = ts.createSourceFile(path, text, ts.ScriptTarget.ESNext, false)
  return sitesOf(file).flatMap((site) => {
    if (!site.isValue || !isRelativeSpecifier(site.specifier)) {
      return []
    }
    const message = helperMessage(site, path, lookup)
    if (message === undefined) {
      return []
    }
    const { line, character } = file.getLineAndCharacterOfPosition(site.literal.getStart(file))
    return [{ file: shown, message, line: line + 1, column: character + 1 }]
  })
}

/**
 * The comments that TypeScript obeys as `@ts-ignore` or `@ts-expect-error` (`commentDirectives` is not in the public
 * types).
 */
const commentDirectivesOf = (file: ts.SourceFile): readonly { range: ts.TextRange }[] =>
  (file as { commentDirectives?: { range: ts.TextRange }[] }).commentDirectives ?? []

/**
 * The problems of one file that can hide the missing types of an import. `path` is below the root. `shown` is the file
 * name in each problem.
 */
export const hiddenTypeProblems = (
  { kind, lookup }: Pick<RulesInput, 'kind' | 'lookup'>,
  path: string,
  shown: string,
  text: string,
): CodeProblem[] => {
  const file = ts.createSourceFile(path, text, ts.ScriptTarget.ESNext, false)
  const at = (position: number, message: string): CodeProblem => {
    const { line, character } = file.getLineAndCharacterOfPosition(position)
    return { file: shown, message, line: line + 1, column: character + 1 }
  }
  const imports = sitesOf(file).flatMap(({ specifier, literal }) => {
    if (!isRelativeSpecifier(specifier)) {
      return []
    }
    const result = resolveRelative(specifier, path, kind, lookup)
    return result.kind === 'found' && isDeclarationPath(result.path) ?
        [at(literal.getStart(file), `The declaration file "${specifier}" cannot be imported.`)]
      : []
  })
  const comments = commentDirectivesOf(file).map(({ range }) => {
    const name = /@ts-(?:ignore|expect-error)/.exec(text.slice(range.pos, range.end))?.[0] ?? '@ts-ignore'
    return at(range.pos, `${name} is not permitted.`)
  })
  return [...imports, ...comments]
}

interface ImportProblem {
  /**
   * `module`: the specifier cannot be imported. `value`: only another form of the import is permitted.
   */
  type: 'module' | 'value'
  message: string
}

/**
 * The permitted bare specifiers, and the rule of one site with a bare specifier.
 */
const bareImportRule = (input: Pick<RulesInput, 'kind' | 'packages' | 'viewPackages'>) => {
  const { kind } = input
  const packages = kind === 'script' ? input.packages : undefined
  const toolkit = kind === 'view' ? (input.viewPackages ?? []) : []
  const permitted = [...PERMITTED_PACKAGES[kind], ...toolkit]
  const sideFile = packages ? `${packages.side}/package.json` : ''
  const allowed =
    kind === 'script' ?
      packages ?
        `A script imports only files of its folder, the types and the values "task" and "stage" of @thrashplay/wishem-scripts, and the packages of ${sideFile}.`
      : 'A script imports only files of its folder, and the types and the values "task" and "stage" of @thrashplay/wishem-scripts.'
    : toolkit.length > 0 ?
      `A view imports only react, react-dom, files of its folder, types of @thrashplay/wishem-renderer-react, and the components of ${toolkit.join(', ')}.`
    : 'A view imports only react, react-dom, files of its folder, and types of @thrashplay/wishem-renderer-react.'

  const problemOf = ({ specifier, declaration, isValue }: Site): ImportProblem | undefined => {
    if (permitted.includes(specifier)) {
      if (kind === 'script' && specifier === SCRIPTS_PACKAGE) {
        return isValue && !importsOnlyTask(declaration) ?
            { type: 'value', message: `Import only types and the values "task" and "stage" of "${SCRIPTS_PACKAGE}".` }
          : undefined
      }
      return isValue && TYPE_PACKAGES.includes(specifier) ?
          { type: 'value', message: `Import only types of "${specifier}": use import type.` }
        : undefined
    }
    const name = packageNameOf(specifier)
    const isModule = isBuiltin(specifier) || isBuiltin(name)
    const isLeaving = packages !== undefined && leavesPackage(specifier, name)
    if (packages && !isModule && !isLeaving) {
      if (packages.dependencies.includes(name)) {
        return undefined
      }
      if (packages.devDependencies.includes(name)) {
        return isValue ?
            {
              type: 'value',
              message: `Import only types of "${name}": it is in devDependencies of ${sideFile}. Move it to dependencies to import a value.`,
            }
          : undefined
      }
      if (packages.other.includes(name)) {
        return {
          type: 'module',
          message: `The package "${name}" belongs to the ${packages.otherSide}. A ${packages.side} script imports only the packages of ${sideFile}.`,
        }
      }
    }
    return { type: 'module', message: `The module "${specifier}" cannot be imported. ${allowed}` }
  }

  return { permitted, problemOf }
}

/**
 * The import problems of one JavaScript file of a script, for which TypeScript reports none. `resolve` gives the
 * resolved file of a bare specifier.
 */
export const javaScriptProblems = (
  input: Pick<RulesInput, 'kind' | 'lookup' | 'packages'>,
  path: string,
  shown: string,
  text: string,
  resolve: (specifier: string) => string | undefined,
): CodeProblem[] => {
  const file = ts.createSourceFile(path, text, ts.ScriptTarget.ESNext, false)
  const rule = bareImportRule(input)
  return sitesOf(file).flatMap((site): CodeProblem[] => {
    const { specifier } = site
    const { line, character } = file.getLineAndCharacterOfPosition(site.literal.getStart(file))
    const problem = (message: string, code?: string): CodeProblem[] => [
      { file: shown, message, line: line + 1, column: character + 1, ...(code ? { code } : {}) },
    ]
    const notFound = () =>
      problem(`Cannot find module '${specifier}' or its corresponding type declarations.`, 'TS2307')
    const isRelative = isRelativeSpecifier(specifier)
    const result = isRelative ? resolveRelative(specifier, path, input.kind, input.lookup) : undefined
    if (isAbsoluteSpecifier(specifier) || result?.kind === 'outside') {
      return problem(`The file "${specifier}" is out of the folder.`)
    }
    if (isRelative) {
      // Node.js can load a file that has no types.
      const target = targetOf(site, path, input.lookup)
      const isLoaded = target.kind === 'file' && (site.isRequire === true || /\.[cm]?js$/.test(target.path))
      return result?.kind === 'missing' && !isLoaded ? notFound() : []
    }
    const broken = rule.problemOf(site)
    if (broken) {
      return problem(broken.message)
    }
    if (rule.permitted.includes(specifier)) {
      return []
    }
    const resolved = resolve(specifier)
    if (resolved === undefined) {
      return notFound()
    }
    return /\.(?:[cm]?js|jsx)$/.test(resolved) ?
        problem(`Could not find a declaration file for module '${specifier}'.`, 'TS7016')
      : []
  })
}

/**
 * The rules of D6 for the checked code. Each problem has a position and no TypeScript code.
 */
export const checkRules = (input: RulesInput): RulesResult => {
  const { kind, fileName, text, lookup, sidecarFile, componentType, others } = input
  const file = ts.createSourceFile(fileName, text, ts.ScriptTarget.ESNext, false)
  const at = (position: number, message: string): CodeProblem => {
    const { line, character } = file.getLineAndCharacterOfPosition(position)
    return { file: posix.basename(fileName), message, line: line + 1, column: character + 1 }
  }
  const rule = bareImportRule(input)
  const dropped: { start: number; end: number }[] = []

  const packageProblems: CodeProblem[] = []
  const valueProblems: CodeProblem[] = []
  const outProblems: CodeProblem[] = []
  const loadProblems: CodeProblem[] = []
  const assetProblems: CodeProblem[] = []
  const directiveProblems: CodeProblem[] = []

  for (const site of sitesOf(file)) {
    const { specifier } = site
    const position = site.literal.getStart(file)
    const drop = () => dropped.push({ start: site.statement.getStart(file), end: site.statement.getEnd() })
    if (isAbsoluteSpecifier(specifier)) {
      outProblems.push(at(position, `The file "${specifier}" is out of the folder.`))
      drop()
    } else if (isRelativeSpecifier(specifier)) {
      const result = resolveRelative(specifier, fileName, kind, lookup)
      if (result.kind === 'outside') {
        outProblems.push(at(position, `The file "${specifier}" is out of the folder.`))
        drop()
      } else if (kind === 'view' && result.kind === 'missing' && isAssetPath(specifier)) {
        assetProblems.push({ ...at(position, `The file "${specifier}" does not exist.`), code: 'TS2307' })
      } else if (kind === 'script' && site.isValue && result.kind === 'found' && !isDeclarationPath(result.path)) {
        const message = loadMessage(specifier, fileName, result.path, lookup, site.hasJsonAttribute)
        if (message !== undefined) {
          loadProblems.push(at(position, message))
        }
      }
    } else {
      const problem = rule.problemOf(site)
      if (problem?.type === 'value') {
        valueProblems.push(at(position, problem.message))
      } else if (problem) {
        packageProblems.push(at(position, problem.message))
        drop()
      }
    }
  }

  for (const directive of [...file.referencedFiles, ...file.typeReferenceDirectives, ...file.libReferenceDirectives]) {
    directiveProblems.push(at(directive.pos, 'A reference directive is not permitted.'))
  }
  const noCheck = findNoCheck(text)
  if (noCheck) {
    directiveProblems.push(at(noCheck.pos, '@ts-nocheck is not permitted.'))
  }

  directiveProblems.push(...hiddenTypeProblems(input, fileName, posix.basename(fileName), text))

  const sameType: CodeProblem[] = []
  if (componentType !== undefined) {
    const suffix = kind === 'script' ? '.script.json' : '.view.json'
    for (const other of others.filter((candidate) => candidate.componentType === componentType)) {
      const [first, second] = [`${input.name}${suffix}`, `${other.name}${suffix}`].sort()
      sameType.push({
        file: sidecarFile,
        message:
          kind === 'script' ?
            `${first} and ${second} have the same component type ${componentType}`
          : `the sidecars ${first} and ${second} name the same component type ${componentType}. No view is drawn.`,
      })
    }
  }

  return {
    problems: [
      ...packageProblems,
      ...valueProblems,
      ...outProblems,
      ...assetProblems,
      ...loadProblems,
      ...directiveProblems,
      ...sameType,
    ],
    dropped,
  }
}

/**
 * The text of the load for a value import of a file of the folder. No value: Node.js loads the path.
 */
const loadMessage = (
  specifier: string,
  from: string,
  resolved: string,
  lookup: (path: string) => Answer,
  hasJsonAttribute: boolean,
): string | undefined => {
  const twin = twinMessage(specifier, from, lookup)
  if (twin !== undefined) {
    return twin
  }
  const named = posix.normalize(posix.join(posix.dirname(from), specifier))
  const namedAnswer = lookup(named)
  const target = typeof namedAnswer === 'string' && named !== resolved ? named : resolved
  const shown = named === target ? specifier : relativeSpecifier(from, target)
  if (target.endsWith('.json')) {
    return hasJsonAttribute ? undefined : `Node.js loads "${shown}" only with { type: 'json' }.`
  }
  if (target.endsWith('.tsx') || target.endsWith('.jsx')) {
    return `Node.js does not load "${shown}".`
  }
  return named === target ? undefined : `Node.js does not load "${specifier}". Use the path "${shown}".`
}
