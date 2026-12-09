import { InputRefusedError } from '@thrashplay/wishem-hub'
import type { Input, InputProblem, ModelSubsystem, RecordedInput } from '@thrashplay/wishem-hub'
import { ModelError } from './errors.js'
import { deepFreeze } from './equality.js'

export type CodeRole = 'scripts' | 'views' | 'tests'

/**
 * The text of each code file, by `scripts/<file>`, `views/<file>`, or `tests/<file>`.
 */
export type CodePart = Readonly<Record<string, string>>

export interface SetFilesPayload {
  /**
   * `null`: the file is removed.
   */
  readonly files: Readonly<Record<string, string | null>>
}

export interface CodeInputs {
  setFiles(files: SetFilesPayload['files']): Input
}

export const CODE_LIMITS = { fileBytes: 262144, totalBytes: 4194304, files: 1000 } as const

const EXTENSIONS: Record<CodeRole, readonly string[]> = {
  scripts: ['.ts', '.mts', '.cts', '.js', '.mjs', '.cjs', '.json'],
  views: ['.ts', '.tsx', '.mts', '.js', '.jsx', '.mjs', '.json', '.css', '.svg'],
  tests: ['.playtest.json'],
}
const EXCLUDED_SUFFIXES = ['.script.gen.ts', '.view.gen.ts', '.test.ts', '.test.tsx']
const NAME = /^(?![.\s])[^/\\\p{Cc}:*?"<>|]{1,128}$/u
// 64 characters and `.playtest.json`.
const MAX_TEST_NAME = 64 + '.playtest.json'.length
const PATH = /^(scripts|views|tests)\/([^/]*)$/
const TEST_NAME = /^[a-z0-9]+(?:-[a-z0-9]+)*\.playtest\.json$/

/**
 * The one rule of the name of a code file in a role.
 */
export const isCodeFileName = (role: CodeRole, name: string): boolean =>
  NAME.test(name) &&
  (role !== 'tests' || (TEST_NAME.test(name) && name.length <= MAX_TEST_NAME)) &&
  EXTENSIONS[role].some((extension) => name.endsWith(extension)) &&
  !EXCLUDED_SUFFIXES.some((suffix) => name.endsWith(suffix))

/**
 * Tells whether a path is `scripts/<file>`, `views/<file>`, or `tests/<file>` with a code file name of its role.
 */
export const isCodePath = (path: string): boolean => {
  const match = PATH.exec(path)
  return match !== null && isCodeFileName(match[1] as CodeRole, match[2])
}

/**
 * For example `code/set-files`.
 */
export const setFilesType = (id: string): string => `${id}/set-files`

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value)

/**
 * The UTF-8 length of a text, from its code units.
 */
export const utf8Length = (text: string): number => {
  let bytes = 0
  for (let index = 0; index < text.length; index += 1) {
    const unit = text.charCodeAt(index)
    if (unit < 0x80) {
      bytes += 1
    } else if (unit < 0x800) {
      bytes += 2
    } else if (unit >= 0xd800 && unit < 0xdc00 && index + 1 < text.length) {
      const next = text.charCodeAt(index + 1)
      if (next >= 0xdc00 && next < 0xe000) {
        bytes += 4
        index += 1
      } else {
        bytes += 3
      }
    } else {
      bytes += 3
    }
  }
  return bytes
}

interface Total {
  readonly bytes: number
  readonly count: number
}

/**
 * The total of each part, by the part object.
 */
const totals = new WeakMap<object, Total>()

const totalOf = (part: CodePart): Total => {
  const known = totals.get(part)
  if (known !== undefined) {
    return known
  }
  let bytes = 0
  const entries = Object.values(part)
  for (const text of entries) {
    bytes += utf8Length(text)
  }
  const total = { bytes, count: entries.length }
  totals.set(part, total)
  return total
}

const describe = (value: unknown): string => (typeof value === 'string' ? `"${value}"` : JSON.stringify(value))

/**
 * The problems of one entry. Gives the byte length of a correct text, `null` for a removal.
 */
const entryProblems = (
  path: string,
  value: unknown,
  allowNull: boolean,
): { problems: string[]; bytes: number | null } => {
  const problems: string[] = []
  if (!isCodePath(path)) {
    problems.push(
      `The path "${path}" is not "scripts/<file>", "views/<file>", or "tests/<file>" with the name of a code file`,
    )
  }
  if (value === null && allowNull) {
    return { problems, bytes: null }
  }
  if (typeof value !== 'string') {
    problems.push(`The value of "${path}" is not a text${allowNull ? ' or null' : ''}: ${describe(value)}`)
    return { problems, bytes: null }
  }
  if (!value.isWellFormed()) {
    problems.push(`The text of "${path}" is not well-formed Unicode`)
  } else if (value.includes('\u0000')) {
    problems.push(`The text of "${path}" holds the character U+0000`)
  }
  const bytes = utf8Length(value)
  if (bytes > CODE_LIMITS.fileBytes) {
    problems.push(`The text of "${path}" has ${String(bytes)} bytes, and the limit is ${String(CODE_LIMITS.fileBytes)}`)
  }
  return { problems, bytes }
}

const limitProblems = (bytes: number, count: number): string[] => {
  const problems: string[] = []
  if (bytes > CODE_LIMITS.totalBytes) {
    problems.push(`The code would have ${String(bytes)} bytes, and the limit is ${String(CODE_LIMITS.totalBytes)}`)
  }
  if (count > CODE_LIMITS.files) {
    problems.push(`The code would have ${String(count)} files, and the limit is ${String(CODE_LIMITS.files)}`)
  }
  return problems
}

/**
 * The first files of a part. Throws a `ModelError` when a file is not correct.
 */
const firstPart = (files: CodePart): CodePart => {
  const messages: { message: string; path: (string | number)[] }[] = []
  let bytes = 0
  const entries = Object.entries(files)
  for (const [path, value] of entries) {
    const checked = entryProblems(path, value, false)
    messages.push(...checked.problems.map((message) => ({ message, path: ['files', path] })))
    bytes += checked.bytes ?? 0
  }
  messages.push(...limitProblems(bytes, entries.length).map((message) => ({ message, path: ['files'] })))
  if (messages.length > 0) {
    throw new ModelError(messages.map((problem) => ({ severity: 'error' as const, ...problem })))
  }
  const part = deepFreeze(Object.fromEntries(entries) as Record<string, string>)
  totals.set(part, { bytes, count: entries.length })
  return part
}

/**
 * Throws a `ModelError` when a first file is not correct.
 */
export const createCode = (options: { id: string; files?: CodePart }): ModelSubsystem<CodePart> => {
  const { id } = options
  const type = setFilesType(id)
  const initial = firstPart(options.files ?? {})

  return {
    id,
    inputs: [type],
    initial,
    apply: (part: CodePart, input: RecordedInput): CodePart => {
      if (input.type !== type) {
        throw new InputRefusedError([
          { message: `The code part "${id}" does not apply the input type "${input.type}"`, path: ['type'] },
        ])
      }
      const { payload } = input
      if (!isRecord(payload)) {
        throw new InputRefusedError([{ message: 'The payload is not an object', path: ['payload'] }])
      }
      if (!Object.hasOwn(payload, 'files') || !isRecord(payload.files)) {
        throw new InputRefusedError([{ message: 'The payload has no "files" object', path: ['payload', 'files'] }])
      }
      const entries = Object.entries(payload.files)
      if (entries.length === 0) {
        throw new InputRefusedError([{ message: 'The payload has no file', path: ['payload', 'files'] }])
      }
      const before = totalOf(part)
      const problems: InputProblem[] = []
      const next: Record<string, string> = {}
      const removed: string[] = []
      let bytes = before.bytes
      let count = before.count
      let changed = false
      for (const [path, value] of entries) {
        const checked = entryProblems(path, value, true)
        for (const message of checked.problems) {
          problems.push({ message, path: ['payload', 'files', path] })
        }
        if (checked.problems.length > 0) {
          continue
        }
        const old = Object.hasOwn(part, path) ? part[path] : undefined
        if (old !== undefined) {
          if (old === value) {
            continue
          }
          bytes -= utf8Length(old)
          count -= 1
        }
        if (value === null) {
          if (old !== undefined) {
            removed.push(path)
            changed = true
          }
        } else {
          next[path] = value as string
          bytes += checked.bytes ?? 0
          count += 1
          changed = true
        }
      }
      if (problems.length === 0) {
        problems.push(...limitProblems(bytes, count).map((message) => ({ message, path: ['payload', 'files'] })))
      }
      if (problems.length > 0) {
        throw new InputRefusedError(problems)
      }
      if (!changed) {
        return part
      }
      const result = new Map(Object.entries(part))
      for (const path of removed) {
        result.delete(path)
      }
      for (const [path, text] of Object.entries(next)) {
        result.set(path, text)
      }
      const created = deepFreeze(Object.fromEntries(result) as Record<string, string>)
      totals.set(created, { bytes, count })
      return created
    },
  }
}

/**
 * The functions that make the inputs of a code part.
 */
export const codeInputs = (id: string): CodeInputs => ({
  setFiles: (files) => ({ type: setFilesType(id), payload: { files } }),
})
