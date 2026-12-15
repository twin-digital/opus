import { posix, relative, join, sep } from 'node:path'
import { viewSidecarTypes } from '@thrashplay/wishem-renderer-react/view-types'
import { packagesStamp, scriptPackages, type ScriptPackages } from '@thrashplay/wishem-scripts/node'
import { scriptSidecarTypes } from '@thrashplay/wishem-scripts/script-types'
import ts from 'typescript'
import { AMBIENT_VIEW } from './assets.js'
import { checkScriptDefaultExport, scriptHandlerNames, scriptProbe } from './default-export.js'
import {
  AMBIENT_SCRIPT,
  compilerOptions,
  createCheckHost,
  createHostSession,
  type HostFs,
  type HostSession,
} from './host.js'
import {
  cleanMessage,
  finishProblems,
  type CodeCheck,
  type CodeKind,
  type CodeProblem,
  type CodeRequest,
  type FileAnswer,
  type ResolveRequest,
} from './problems.js'
import { resolveSpecifiers } from './resolve-package.js'
import { moduleFolderOf } from './module-folders.js'
import { findNodeLoads, type NodeLoads } from './node-load.js'
import { checkViewDefaultExport, viewProbe } from './view-default-export.js'
import { findNeeds, type Answer } from './resolve.js'
import { checkRules, hiddenTypeProblems, helperLoadProblems, javaScriptProblems, sitesOf } from './rules.js'
import { stageSidecarProblems } from './stage-sidecar.js'

export interface RunningCheck {
  /**
   * The paths below the root that the check needs and has not asked for. Empty: call `run`.
   */
  needs(): string[]
  /**
   * The answers of the parent.
   */
  give(files: Readonly<Record<string, FileAnswer>>): void
  run(): CodeCheck
}

export interface CheckSession {
  startCheck(request: CodeRequest): RunningCheck
  /**
   * The types file of each specifier as a script of the folder resolves it, or `null`. A folder that is not the scripts
   * folder of a project gives `null` for each specifier.
   */
  resolvePackage(request: ResolveRequest): (string | null)[]
}

const DROPPED_CODES = new Set([2307, 2591, 2882])

/**
 * The text of the problem for a use of the global `fetch` in a script.
 */
export const GLOBAL_FETCH_PROBLEM =
  'fetch is not a global of a script. A task uses the network with the fetch of its context: task(async (props, { fetch }) => ...).'

/**
 * The codes of TypeScript for an unknown name or member.
 */
const UNKNOWN_NAME_CODES = new Set([2304, 2339, 2551, 2552, 7017])

/**
 * The codes for an unknown `process`, and for an unknown name in a shorthand property.
 */
const UNKNOWN_PROCESS_CODES = new Set([2580, 2591, 18004])

const isGlobalFetch = ({ code, file, start, length }: ts.Diagnostic): boolean =>
  UNKNOWN_NAME_CODES.has(code) && start !== undefined && file?.text.slice(start, start + (length ?? 0)) === 'fetch'

/**
 * The type of the value that a computed name destructures.
 */
const destructuredType = (checker: ts.TypeChecker, node: ts.Node, start: number): string | undefined => {
  if (ts.isComputedPropertyName(node) && node.expression.getStart() === start) {
    const pattern = node.parent.parent
    const source =
      ts.isObjectLiteralExpression(pattern) && ts.isBinaryExpression(pattern.parent) ? pattern.parent.right : pattern
    return checker.typeToString(checker.getTypeAtLocation(source))
  }
  return ts.forEachChild(node, (child) => destructuredType(checker, child, start))
}

/**
 * True for the diagnostic of a way to the global `fetch`, `process`, or `global`.
 */
const isRefusedGlobal = (checker: ts.TypeChecker, diagnostic: ts.Diagnostic): boolean => {
  const { code, file, start, length } = diagnostic
  if (!file || start === undefined) {
    return false
  }
  const message = ts.flattenDiagnosticMessageText(diagnostic.messageText, '\n')
  // A computed key of `globalThis` can name each global.
  if (code === 7053 || code === 2537) {
    return message.includes('typeof globalThis')
  }
  if (code === 2538) {
    return destructuredType(checker, file, start) === 'typeof globalThis'
  }
  // A missing member counts only on `globalThis`: a JavaScript file has other missing members.
  if (code === 2339 || code === 2551) {
    return /^Property '(?:fetch|process|global)' /.test(message) && message.includes('typeof globalThis')
  }
  return (
    (UNKNOWN_NAME_CODES.has(code) || UNKNOWN_PROCESS_CODES.has(code)) &&
    ['fetch', 'process', 'global'].includes(file.text.slice(start, start + (length ?? 0)))
  )
}

/**
 * The problem of a link. `file` and `link` are paths in the scripts folder.
 */
const linkProblem = (file: string, link: string): CodeProblem => ({
  file,
  message: `${file}: the file is not state: ${link === file ? 'it is not a regular file' : `${link} is a link`}`,
})

/**
 * The problems of the imports of one file that reach a `node_modules` folder below the scripts folder.
 */
const moduleProblems = (folder: string, from: string, text: string, packages?: ScriptPackages): CodeProblem[] => {
  const file = ts.createSourceFile(from, text, ts.ScriptTarget.ESNext, false)
  const source = packages ? `${packages.side}/package.json` : 'the package.json of its side'
  return sitesOf(file).flatMap(({ specifier, literal }) => {
    const copy = moduleFolderOf(folder, from, specifier)
    if (copy === undefined) {
      return []
    }
    const { line, character } = file.getLineAndCharacterOfPosition(literal.getStart(file))
    const message = `The import "${specifier}" reaches the folder ${copy} in the scripts folder. A script imports a package only from ${source}.`
    return [{ file: from, message, line: line + 1, column: character + 1 }]
  })
}

const positionOf = ({ file, line, column }: CodeProblem): string => `${file}:${String(line)}:${String(column)}`

const normalize = (path: string): string => posix.normalize(path.replaceAll('\\', '/')).replace(/^\.\//, '')

/**
 * Makes the checks of one process. The session keeps the source files of the lib folder and the packages, the reads
 * of their files, and the last program of each kind. It starts again when the install of a project changes.
 */
export const createCheckSession = (fs?: HostFs): CheckSession => {
  let hostSession: HostSession = createHostSession(fs)
  let installKey = ''
  const oldPrograms = new Map<CodeKind, ts.Program>()

  /**
   * The host session for the packages of a folder. A new install of the project starts a new session.
   */
  const sessionFor = (packages: ScriptPackages | undefined): HostSession => {
    const stamp = packages ? packagesStamp(packages) : undefined
    const key = packages ? `${packages.root}|${stamp ?? ''}` : ''
    if (key !== installKey) {
      installKey = key
      hostSession = createHostSession(fs)
      oldPrograms.clear()
    }
    return hostSession
  }

  const resolvePackage = (request: ResolveRequest): (string | null)[] => {
    const packages = scriptPackages(request.folder)
    if (packages === undefined) {
      return request.specifiers.map(() => null)
    }
    return resolveSpecifiers(sessionFor(packages), packages, request.specifiers)
  }

  const startCheck = (request: CodeRequest): RunningCheck => {
    const { kind, name, code, sidecar, definitions, folder, root, others } = request
    const viewPackages = kind === 'view' ? request.viewPackages : undefined
    const packages = kind === 'script' ? scriptPackages(folder) : undefined
    const session = sessionFor(packages)
    const isView = kind === 'view'
    const extension = isView ? 'tsx' : 'ts'
    const folderRel = relative(root, folder).split(sep).join('/')
    const rel = (file: string) => posix.join(folderRel, file)
    const codeRel = rel(`${name}.${extension}`)
    const codeFile = `${name}.${extension}`
    const sidecarFile = isView ? `${name}.view.json` : `${name}.script.json`
    const viewTypes = isView ? viewSidecarTypes(sidecarFile, sidecar, definitions, 'checkView') : undefined
    const types = viewTypes ?? scriptSidecarTypes(sidecarFile, sidecar, definitions, 'checkScript')
    const isReact = !isView || viewTypes?.kind === 'react'
    const text = types.hasDefinition ? types.text : undefined

    const codePath = join(folder, `${name}.${extension}`)
    const genPath = join(folder, isView ? `${name}.view.gen.ts` : `${name}.script.gen.ts`)
    const probePath = join(folder, '__wishem_probe__.ts')
    const ambientPath = join(folder, '__wishem_ambient__.d.ts')
    const memory = new Map<string, string>([
      [codePath, code],
      [join(folder, sidecarFile), sidecar],
      [ambientPath, isView ? AMBIENT_VIEW : AMBIENT_SCRIPT],
    ])
    if (text !== undefined) {
      memory.set(genPath, text)
    }
    const answers = new Map<string, string | true | null>()
    // Path below the root → the link on it.
    const linked = new Map<string, string>()

    const lookup = (path: string): Answer => {
      const text = memory.get(join(root, path))
      return text ?? answers.get(path)
    }

    const sidecarProblems: CodeProblem[] = types.errors.map((message) => ({ file: sidecarFile, message }))
    if (isView && !isReact && sidecarProblems.length === 0) {
      sidecarProblems.push({
        file: sidecarFile,
        message: `${sidecarFile}: the kind "${String(viewTypes?.kind)}" is not "react". The check takes React views only.`,
      })
    } else if (sidecarProblems.length === 0 && !types.hasDefinition) {
      sidecarProblems.push({
        file: sidecarFile,
        message: `${sidecarFile}: the component type ${String(types.componentType)} has no definition`,
      })
    }

    // A sidecar with no problem is a JSON object.
    const object = isView || sidecarProblems.length > 0 ? {} : (JSON.parse(sidecar) as Record<string, unknown>)
    const isStage = 'stage' in object
    const stageProblems: CodeProblem[] =
      isStage ?
        stageSidecarProblems({
          file: sidecarFile,
          sidecar: object,
          componentType: types.componentType,
          props: types.props,
          definitions,
        }).map((message) => ({ file: sidecarFile, message }))
      : []

    // Node.js loads the files of a script. A bundler loads the files of a view.
    const nodeLoads = (): NodeLoads =>
      isView ? { files: [], needs: [], problems: [] } : findNodeLoads(codeRel, lookup)

    return {
      needs: () => {
        const loads = nodeLoads()
        return [...new Set([...loads.needs, ...findNeeds(codeRel, kind, lookup, loads.files)])]
      },
      give: (files) => {
        for (const [path, answer] of Object.entries(files)) {
          if (typeof answer === 'object' && answer !== null) {
            linked.set(normalize(path), answer.link)
            answers.set(normalize(path), true)
          } else {
            answers.set(normalize(path), answer)
          }
        }
      },
      run: () => {
        const rules = checkRules({
          kind,
          name,
          fileName: codeRel,
          text: code,
          lookup,
          sidecarFile,
          componentType: isReact ? types.componentType : undefined,
          others,
          packages,
          viewPackages: Object.keys(viewPackages ?? {}),
        })
        const hasTypes = sidecarProblems.length === 0
        if (hasTypes) {
          memory.set(probePath, isView ? viewProbe(name) : scriptProbe(name))
        }
        const host = createCheckHost({ kind, root, folder, memory, answers, session, packages, viewPackages })
        host.hasInvalidatedResolutions = () => true
        const oldProgram = oldPrograms.get(kind)
        const loads = nodeLoads()
        const loaded = loads.files.filter((path) => typeof lookup(path) === 'string')
        const loadedSources = loaded.filter((path) => /\.[cm]?[jt]s$/.test(path)).map((path) => join(root, path))
        const program = ts.createProgram({
          rootNames: [ambientPath, codePath, ...(hasTypes ? [genPath, probePath] : []), ...loadedSources],
          options: compilerOptions(kind),
          host,
          ...(oldProgram ? { oldProgram } : {}),
        })
        oldPrograms.set(kind, program)

        const hidden = new Set([genPath, probePath, ambientPath, join(folder, sidecarFile)])
        const checked = program
          .getSourceFiles()
          .filter(
            (file) =>
              file.fileName.startsWith(folder + sep) && !hidden.has(file.fileName) && !file.fileName.endsWith('.json'),
          )
          .sort(
            (a, b) =>
              Number(b.fileName === codePath) - Number(a.fileName === codePath) || a.fileName.localeCompare(b.fileName),
          )
        const problemOf = (diagnostic: ts.Diagnostic): CodeProblem => {
          const message =
            !isView && isGlobalFetch(diagnostic) ?
              GLOBAL_FETCH_PROBLEM
            : cleanMessage(ts.flattenDiagnosticMessageText(diagnostic.messageText, '\n'), root)
          const { file } = diagnostic
          if (!file || diagnostic.start === undefined) {
            return { file: codeFile, message, code: `TS${String(diagnostic.code)}` }
          }
          const { line, character } = file.getLineAndCharacterOfPosition(diagnostic.start)
          return {
            file: relative(folder, file.fileName).split(sep).join('/'),
            message,
            line: line + 1,
            column: character + 1,
            code: `TS${String(diagnostic.code)}`,
          }
        }

        const shownOf = (path: string) => posix.relative(folderRel, path)
        const rulesOfFile = (path: string, text: string, isJavaScript: boolean): CodeProblem[] => {
          const shown = shownOf(path)
          const javaScript =
            isJavaScript ?
              javaScriptProblems(
                { kind, lookup, packages },
                path,
                shown,
                text,
                (specifier) => host.resolveOne(specifier, join(root, path))?.resolvedFileName,
              )
            : []
          const loadFaults = isView ? [] : helperLoadProblems(lookup, path, shown, text)
          return [...javaScript, ...loadFaults, ...hiddenTypeProblems({ kind, lookup }, path, shown, text)]
        }
        const inProgram = new Set(checked.map((file) => file.fileName))
        // TypeScript reports no unknown name in a JavaScript file, so a second program with `checkJs` finds the globals.
        const javaScriptFiles = new Map<string, string>()
        if (!isView) {
          for (const { fileName } of checked.filter((file) => /\.[cm]?js$/.test(file.fileName))) {
            javaScriptFiles.set(fileName, fileName)
          }
          for (const path of loaded.filter((path) => !inProgram.has(join(root, path)))) {
            const copy = join(root, `${path}.__wishem__.js`)
            memory.set(copy, String(lookup(path)))
            javaScriptFiles.set(copy, join(root, path))
          }
        }
        const globalProblems = (): CodeProblem[] => {
          if (javaScriptFiles.size === 0) {
            return []
          }
          const javaScript = ts.createProgram({
            rootNames: [ambientPath, ...javaScriptFiles.keys()],
            options: { ...compilerOptions(kind), checkJs: true },
            host,
          })
          const checker = javaScript.getTypeChecker()
          return [...javaScriptFiles].flatMap(([checkedName, fileName]) =>
            javaScript
              .getSemanticDiagnostics(javaScript.getSourceFile(checkedName))
              .filter((diagnostic) => isRefusedGlobal(checker, diagnostic))
              .map((diagnostic) => ({
                ...problemOf(diagnostic),
                file: relative(folder, fileName).split(sep).join('/'),
              })),
          )
        }
        const imported = [
          ...globalProblems(),
          ...checked
            .filter((file) => file.fileName !== codePath)
            .flatMap((file) => {
              const path = relative(root, file.fileName).split(sep).join('/')
              return rulesOfFile(path, file.text, !isView && /\.[cm]?js$/.test(path))
            }),
          // The files that Node.js runs as JavaScript and that TypeScript cannot read.
          ...loaded
            .filter((path) => !inProgram.has(join(root, path)))
            .flatMap((path) => rulesOfFile(path, String(lookup(path)), true)),
          ...loads.problems.map(({ path, ...problem }) => ({ file: shownOf(path), ...problem })),
        ]
        const syntax = checked.flatMap((file) => program.getSyntacticDiagnostics(file).map(problemOf))
        const problems: CodeProblem[] = [
          ...sidecarProblems,
          ...stageProblems,
          ...rules.problems,
          ...imported,
          ...syntax,
        ]
        // A file behind a link is not read, so the types are not complete.
        if (syntax.length === 0 && hasTypes && linked.size === 0) {
          const semantic = checked.flatMap((file) =>
            program
              .getSemanticDiagnostics(file)
              .filter(
                (diagnostic) =>
                  !(
                    file.fileName === codePath &&
                    DROPPED_CODES.has(diagnostic.code) &&
                    rules.dropped.some(
                      (span) => (diagnostic.start ?? -1) >= span.start && (diagnostic.start ?? -1) <= span.end,
                    )
                  ),
              )
              .map(problemOf),
          )
          problems.push(...semantic)
          if (!problems.some((problem) => problem.file === codeFile)) {
            problems.push(
              ...(isView ?
                checkViewDefaultExport({ program, name, codePath, probePath })
              : checkScriptDefaultExport({
                  program,
                  name,
                  codePath,
                  probePath,
                  propNames: new Set(Object.keys(types.props ?? {})),
                  isStage,
                })),
            )
          }
        }
        const links = new Map([...linked].map(([path, link]) => [shownOf(path), shownOf(link)]))
        for (const file of request.links ?? []) {
          links.set(file, file)
        }
        const sources = new Map([
          ...checked.map((file) => [relative(folder, file.fileName).split(sep).join('/'), file.text] as const),
          ...loaded.map((path) => [shownOf(path), String(lookup(path))] as const),
          [codeFile, code],
        ])
        const modules =
          isView ? [] : [...sources].flatMap(([from, text]) => moduleProblems(folder, from, text, packages))
        const replaced = new Set(modules.map(positionOf))
        const finished = finishProblems([
          ...[...links].sort(([a], [b]) => a.localeCompare(b)).map(([file, link]) => linkProblem(file, link)),
          ...modules,
          // An import of a `node_modules` folder has one problem.
          ...problems.filter((problem) => !replaced.has(positionOf(problem))),
        ])
        return {
          problems: finished.problems,
          more: finished.more,
          warnings: types.warnings,
          ...(types.props ? { props: types.props } : {}),
          ...(text !== undefined ? { types: text } : {}),
          ...(isView ? {} : { handlers: scriptHandlerNames(program, codePath) }),
        }
      },
    }
  }

  return { startCheck, resolvePackage }
}

let shared: CheckSession | undefined

/**
 * Starts a check in the session of the process.
 */
export const startCheck = (request: CodeRequest): RunningCheck => {
  shared ??= createCheckSession()
  return shared.startCheck(request)
}

/**
 * Resolves the specifiers of a package in the session of the process.
 */
export const resolvePackage = (request: ResolveRequest): (string | null)[] => {
  shared ??= createCheckSession()
  return shared.resolvePackage(request)
}
