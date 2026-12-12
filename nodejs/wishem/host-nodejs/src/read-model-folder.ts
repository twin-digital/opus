import { readdir, readFile, stat } from 'node:fs/promises'
import path from 'node:path'
import { parse } from 'jsonc-parser'
import type { ParseError } from 'jsonc-parser'
import type { Problem } from '@thrashplay/wishem-core'
import { locateJsonPaths, positionAt } from './locate-json.js'
import type { JsonPath } from './locate-json.js'

export interface ModelFolderResult {
  /**
   * The data to give to the core. Absent when a file cannot be read or parsed.
   */
  data?: unknown
  /**
   * Problems of files: a missing `state.json`, or text that is not valid JSON.
   */
  problems: Problem[]
  /**
   * The file of each item of `definitions`, in the same order. Empty when `data` is absent.
   */
  definitionFiles: string[]
  /**
   * The text of each file that the read parsed, by file, relative to the model folder.
   */
  texts: Map<string, string>
}

const STATE_FILE = 'state.json'
const DEFINITIONS_FOLDER = 'definitions'

const fileProblem = (source: string, message: string): Problem => ({
  severity: 'error',
  message,
  path: [],
  source,
})

const describeParseError = (error: unknown): string => {
  const text = error instanceof Error ? error.message : String(error)
  const line = /line (\d+)/.exec(text)
  return line ? `the text is not valid JSON (line ${line[1]})` : 'the text is not valid JSON'
}

/**
 * The position of the first fault that `jsonc-parser` finds. Absent when it finds none.
 */
const parseFailureAt = (text: string): { line: number; column: number } | undefined => {
  const errors: ParseError[] = []
  parse(text, errors, { disallowComments: true, allowTrailingComma: false })
  const first = errors.at(0)
  return first === undefined ? undefined : positionAt(text, first.offset)
}

type Parsed = { ok: true; value: unknown; text: string } | { ok: false; problem: Problem }

const readJson = async (folder: string, source: string): Promise<Parsed> => {
  let text: string
  try {
    text = await readFile(path.join(folder, source), 'utf8')
  } catch (error) {
    const missing = (error as NodeJS.ErrnoException).code === 'ENOENT'
    return {
      ok: false,
      problem: fileProblem(source, missing ? 'the file does not exist' : `the file cannot be read (${String(error)})`),
    }
  }
  try {
    return { ok: true, value: JSON.parse(text) as unknown, text }
  } catch (error) {
    const at = parseFailureAt(text)
    const message = at === undefined ? describeParseError(error) : 'the text is not valid JSON'
    return { ok: false, problem: { ...fileProblem(source, message), ...at } }
  }
}

/**
 * Reads `definitions/*.json` and `state.json` of a model folder into the data for a core.
 */
export const readModelFolder = async (folder: string): Promise<ModelFolderResult> => {
  const failure = (...problems: Problem[]): ModelFolderResult => ({
    problems,
    definitionFiles: [],
    texts: new Map(),
  })

  const info = await stat(folder).catch(() => undefined)
  if (!info?.isDirectory()) {
    return failure(fileProblem(folder, `the model folder ${folder} does not exist`))
  }

  const names = await readdir(path.join(folder, DEFINITIONS_FOLDER)).catch(() => [] as string[])
  const definitionFiles = names
    .filter((name) => name.endsWith('.json'))
    .sort()
    .map((name) => path.join(DEFINITIONS_FOLDER, name))

  const [state, ...definitions] = await Promise.all([
    readJson(folder, STATE_FILE),
    ...definitionFiles.map((file) => readJson(folder, file)),
  ])

  const problems = [state, ...definitions].flatMap((parsed) => (parsed.ok ? [] : [parsed.problem]))
  if (problems.length > 0 || !state.ok) {
    return failure(...problems)
  }

  const { entities, assets } = (state.value ?? {}) as { entities?: unknown; assets?: unknown }
  return {
    data: {
      definitions: definitions.map((parsed) => (parsed.ok ? parsed.value : undefined)),
      entities,
      ...(assets === undefined ? {} : { assets }),
    },
    problems: [],
    definitionFiles,
    texts: new Map(
      [state, ...definitions].flatMap((parsed, index) =>
        parsed.ok ? [[index === 0 ? STATE_FILE : definitionFiles[index - 1], parsed.text] as const] : [],
      ),
    ),
  }
}

/**
 * Sets `source` on each problem from the core, by the `path` of the problem.
 */
export const withSource = (problems: Problem[], result: Pick<ModelFolderResult, 'definitionFiles'>): Problem[] =>
  problems.map((problem) => {
    const [section, index] = problem.path
    if (problem.source !== undefined) {
      return problem
    }
    if (section === 'entities' || section === 'assets') {
      return { ...problem, source: STATE_FILE }
    }
    if (section === 'definitions' && typeof index === 'number') {
      const source = index < result.definitionFiles.length ? result.definitionFiles[index] : undefined
      return source === undefined ? problem : { ...problem, source }
    }
    return problem
  })

/**
 * Sets each `source` to an absolute path. A source is relative to `folder`, or is `folder` itself.
 */
export const toAbsoluteSources = (problems: Problem[], folder: string): Problem[] =>
  problems.map((problem) =>
    problem.source === undefined ? problem
    : problem.source === folder ? { ...problem, source: path.resolve(folder) }
    : { ...problem, source: path.resolve(folder, problem.source) },
  )

/**
 * Gives the line and the column of each problem whose path names a value of a file that the read parsed, or the
 * nearest value that holds it. Another problem stays as it is.
 */
export const locateProblems = (
  problems: Problem[],
  result: Pick<ModelFolderResult, 'texts' | 'definitionFiles'>,
): Problem[] => {
  const fileOf = (problem: Problem): string | undefined => {
    const [section, index] = problem.path
    return (
      section === 'entities' || section === 'assets' ? STATE_FILE
      : section === 'definitions' && typeof index === 'number' ? result.definitionFiles[index]
      : undefined
    )
  }
  const pathInFile = (problem: Problem): JsonPath =>
    problem.path[0] === 'definitions' ? problem.path.slice(2) : problem.path

  const wanted = new Map<string, JsonPath[]>()
  for (const problem of problems) {
    const file = fileOf(problem)
    if (file !== undefined && result.texts.has(file)) {
      wanted.set(file, [...(wanted.get(file) ?? []), pathInFile(problem)])
    }
  }
  const positions = new Map<string, ReturnType<typeof locateJsonPaths>>()
  for (const [file, paths] of wanted) {
    positions.set(file, locateJsonPaths(result.texts.get(file) ?? '', paths))
  }

  const used = new Map<string, number>()
  return problems.map((problem) => {
    const file = fileOf(problem)
    const found = file === undefined ? undefined : positions.get(file)
    if (file === undefined || found === undefined) {
      return problem
    }
    const at = used.get(file) ?? 0
    used.set(file, at + 1)
    const position = found[at]
    return position === undefined ? problem : { ...problem, ...position }
  })
}

/**
 * The text of a problem of a read for a row: no path, only the error code of a file that cannot be read.
 */
export const modelRowMessage = (problem: Problem): string => {
  if (/^the model folder .* does not exist$/.test(problem.message)) {
    return 'the model folder does not exist'
  }
  if (problem.message.startsWith('the file cannot be read (')) {
    const code = /\((?:\w*Error: )?(E[A-Z0-9]+):/.exec(problem.message)?.[1]
    return code === undefined ? 'the file cannot be read' : `the file cannot be read (${code})`
  }
  return problem.message.replace(/ \(line \d+\)$/, '')
}
