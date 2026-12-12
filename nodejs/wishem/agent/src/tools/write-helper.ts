import { codeInputs } from '@thrashplay/wishem-core'
import type { CodePart } from '@thrashplay/wishem-core'
import { CodeCheckError, checkSizes } from '../check/checker.js'
import type { CodeCheck, CodeFiles, CodeProblem } from '../check/checker.js'
import { SESSION_CLOSED, submit } from './change.js'
import {
  caseOther,
  caseRefusal,
  diskEntryRefusal,
  noCodePartRefusal,
  problemsResult,
  readOnlyRefusal,
  refusal,
} from './code-refusals.js'
import { codeTexts } from './code-state.js'
import { FolderError } from './folders.js'
import { importGraph, importersOf, isHelperFile, isWritableHelperName, reachingCodeFiles } from './helper-files.js'
import type { ReadHelperArgs, RemoveHelperArgs, WriteHelperArgs } from './schemas.js'
import { NO_PRODUCT, resolveTarget } from './target.js'
import type { Tool, ToolContext, ToolResult } from './types.js'

const KIND = { scripts: 'script', views: 'view' } as const
const SIDECAR_SUFFIX = { scripts: '.script.json', views: '.view.json' } as const
const WRITE_TOOL = { scripts: 'writeScript', views: 'writeView' } as const
const CODE_SUFFIX = /\.tsx?$/

const problemKey = ({ file, line, column, code, message }: CodeProblem): string =>
  JSON.stringify([file, line, column, code, message])

/**
 * The problems of the checks in one list, with each equal problem one time.
 */
const joined = (checks: readonly CodeCheck[]): CodeCheck => {
  const seen = new Set<string>()
  const problems: CodeProblem[] = []
  for (const problem of checks.flatMap((check) => check.problems)) {
    if (!seen.has(problemKey(problem))) {
      seen.add(problemKey(problem))
      problems.push(problem)
    }
  }
  return {
    problems,
    more: checks.reduce((sum, check) => sum + check.more, 0),
    warnings: [...new Set(checks.flatMap((check) => check.warnings))],
  }
}

/**
 * Writes a helper file of the scripts folder or of the views folder after a check of the file and of each script and
 * view that imports it. One input holds the file.
 */
interface Prepared {
  readonly resolved: Extract<ReturnType<typeof resolveTarget>, { ok: true }>
  readonly root: string
  readonly partId: string
  readonly first: CodePart
  readonly texts: Readonly<Record<string, string>>
  readonly kind: 'script' | 'view'
}

/**
 * The refusals that `writeHelper` and `removeHelper` share, and the state that they read. `done` is `written` or
 * `removed`. `disk` makes the refusal of a disk entry that the state does not hold (a write only).
 */
const prepare = async (
  context: ToolContext,
  { target, folder, file }: ReadHelperArgs,
  done: 'written' | 'removed',
  disk: boolean,
): Promise<Prepared | ToolResult> => {
  if (!isWritableHelperName(folder, file)) {
    return refusal(
      `The file name "${file}" is not correct. A helper file name has the form <name>.ts in the scripts folder, or <name>.ts or <name>.tsx in the views folder. The name matches ^[A-Za-z][A-Za-z0-9]*$.`,
    )
  }
  const resolved = resolveTarget(context, target)
  if (!resolved.ok) {
    return refusal(target === 'product' ? NO_PRODUCT : resolved.text)
  }
  const root = resolved.folders?.[folder]
  if (root === undefined) {
    return refusal(`The ${target} has no ${folder} folder.`)
  }
  const subject = `helper file ${file}`
  if (resolved.folders?.readOnly?.includes(folder) === true) {
    return readOnlyRefusal(target, folder, subject, done)
  }
  const partId = context.codeParts[target]
  const first = context.port.read()[partId] as CodePart | undefined
  if (first === undefined) {
    return noCodePartRefusal(target, subject, done)
  }
  const texts = codeTexts(first, folder)
  const other = caseOther(texts, file)
  if (other !== undefined) {
    return caseRefusal(file, `${isHelperFile(first, folder, other) ? 'helper file' : 'file'} ${other}`, other)
  }
  if (disk) {
    const onDisk = await diskEntryRefusal(root, folder, target, [file], texts, subject, 'helper file')
    if (onDisk !== undefined) {
      return onDisk
    }
  }
  const name = file.replace(CODE_SUFFIX, '')
  const kind = KIND[folder]
  if (Object.hasOwn(texts, `${name}${SIDECAR_SUFFIX[folder]}`)) {
    return refusal(
      `The file ${file} is the code file of the ${kind} ${name}, so the helper file was not ${done}.${done === 'written' ? ` Use ${WRITE_TOOL[folder]}.` : ''}`,
    )
  }
  return { resolved, root, partId, first, texts, kind }
}

/**
 * Refuses a change of the text of the helper file after the first read. `done` is `written` or `removed`.
 */
const unchangedCheck =
  (context: ToolContext, partId: string, path: string, file: string, first: CodePart, done: string) =>
  (): ToolResult | undefined => {
    const now = context.port.read()[partId] as CodePart
    return now[path] === first[path] ?
        undefined
      : refusal(
          `The helper file ${file} changed while the check ran, so it was not ${done}. Read it again, and keep each hand edit.`,
        )
  }

/**
 * Removes a helper file that no file of its folder imports. One input removes the file.
 */
export const removeHelper: Tool<RemoveHelperArgs> = async (context, args) => {
  const { target, folder, file } = args
  const prepared = await prepare(context, args, 'removed', false)
  if ('ok' in prepared) {
    return prepared
  }
  const { partId, first } = prepared
  const path = `${folder}/${file}`
  if (!Object.hasOwn(first, path)) {
    return refusal(`The ${folder} folder of the ${target} has no helper file ${file}.`)
  }
  const graph = await importGraph(first, folder)
  const users = [
    ...new Set([
      ...(await importersOf(first, folder, file, graph)),
      ...(await reachingCodeFiles(first, folder, file, graph)),
    ]),
  ].sort()
  if (users.length > 0) {
    return refusal(`The helper file ${file} was not removed, because these files import it: ${users.join(', ')}.`)
  }
  if (!context.isOpen()) {
    return refusal(SESSION_CLOSED)
  }
  return submit(
    context,
    'removeHelper',
    target,
    () => codeInputs(partId).setFiles({ [path]: null }),
    { files: [path], warnings: [] },
    undefined,
    { verify: unchangedCheck(context, partId, path, file, first, 'removed') },
  )
}

export const writeHelper: Tool<WriteHelperArgs> = async (context, args) => {
  const { target, folder, file, code } = args
  const prepared = await prepare(context, args, 'written', true)
  if ('ok' in prepared) {
    return prepared
  }
  const { resolved, root, partId, first, texts, kind } = prepared
  const path = `${folder}/${file}`
  const importRoot = kind === 'view' ? resolved.folders?.viewsImportRoot : undefined
  const packages = kind === 'view' && target === 'workbench' ? resolved.folders?.viewPackages : undefined
  const files = (replaced: Readonly<Record<string, string>>): CodeFiles => ({
    folder: root,
    ...(importRoot === undefined ? {} : { importRoot }),
    ...(packages === undefined ? {} : { packages }),
    texts: { ...texts, ...replaced },
  })
  const checks: CodeCheck[] = []
  try {
    checkSizes(code)
    const options = { isWanted: context.isOpen }
    checks.push(await context.checker.checkHelper(kind, file, code, files({ [file]: code }), options))
    const graph = await importGraph(first, folder)
    for (const importer of await reachingCodeFiles(first, folder, file, graph)) {
      const importerName = importer.replace(CODE_SUFFIX, '')
      checks.push(
        await context.checker.checkCode(
          kind,
          importerName,
          texts[importer],
          texts[`${importerName}${SIDECAR_SUFFIX[folder]}`],
          resolved.model.definitions,
          files({ [file]: code }),
          options,
        ),
      )
    }
  } catch (error) {
    if (error instanceof CodeCheckError || error instanceof FolderError) {
      return refusal(error.message)
    }
    throw error
  }
  if (!context.isOpen()) {
    return refusal(SESSION_CLOSED)
  }
  const check = joined(checks)
  if (check.problems.length > 0) {
    return problemsResult('helper file', file, check)
  }
  if (first[path] === code) {
    return { ok: true, value: { ok: true, unchanged: true, warnings: check.warnings } } satisfies ToolResult
  }
  const verify = unchangedCheck(context, partId, path, file, first, 'written')
  return submit(
    context,
    'writeHelper',
    target,
    () => codeInputs(partId).setFiles({ [path]: code }),
    { files: [path], warnings: check.warnings },
    undefined,
    { verify },
  )
}
