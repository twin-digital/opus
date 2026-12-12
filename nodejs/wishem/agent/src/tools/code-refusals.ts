import type { CodeCheck, CodeKind, CodeProblem } from '../check/checker.js'
import { codeEntryExists } from './folders.js'
import type { ToolResult } from './types.js'

const NAME_SUFFIXES = ['.script.json', '.view.json', '.tsx', '.ts']

export const problemLine = ({ file, line, column, code, message }: CodeProblem): string => {
  const place = `${file}${line === undefined ? '' : `:${String(line)}`}${column === undefined ? '' : `:${String(column)}`}`
  return `- ${place}${code === undefined ? ':' : ` ${code}:`} ${message}`
}

export const refusal = (text: string): ToolResult => ({ ok: false, text })

/**
 * The name of a script or a view that a file name of a code part has.
 */
export const nameOf = (file: string): string => {
  const suffix = NAME_SUFFIXES.find((entry) => file.endsWith(entry))
  return suffix === undefined ? file : file.slice(0, -suffix.length)
}

/**
 * The error result for a write to a folder that is only read. `subject` is for example `script Count`.
 */
export const readOnlyRefusal = (target: string, role: string, subject: string, done = 'written'): ToolResult => {
  const reason = target === 'workbench' && role === 'views' ? ' (the views of the installed workbench)' : ''
  return refusal(`The ${role} folder of the ${target} is only read${reason}, so the ${subject} was not ${done}.`)
}

/**
 * The error result for a target with no code part.
 */
export const noCodePartRefusal = (target: string, subject: string, done = 'written'): ToolResult =>
  refusal(`The ${target} has no code part, so the ${subject} was not ${done}.`)

/**
 * The error result for a name that differs only in case from the file `other` of the state. `other` is a file name,
 * and `label` says what it is, for example `script Count`.
 */
export const caseRefusal = (name: string, label: string, other: string): ToolResult =>
  refusal(`The name ${name} differs only in case from the ${label}. Use the name ${other}, or a different name.`)

/**
 * The first file of `files` that is on the disk of `folder` and not in `texts`, as an error result. Undefined when each
 * file is in the state or not on the disk.
 */
export const diskEntryRefusal = async (
  folder: string,
  role: string,
  target: string,
  files: readonly string[],
  texts: Readonly<Record<string, string>>,
  subject: string,
  again: string,
): Promise<ToolResult | undefined> => {
  for (const file of files) {
    if (Object.hasOwn(texts, file)) {
      continue
    }
    if (await codeEntryExists(folder, file)) {
      return refusal(
        `The file ${role}/${file} of the ${target} is not in the state (for example a link, or a file that is not text or is too large), so the ${subject} was not written. Remove or rename the file, and write the ${again} again.`,
      )
    }
  }
  return undefined
}

/**
 * The files of `texts` whose names differ only in case from `file`, and are not `file`.
 */
export const caseOther = (texts: Readonly<Record<string, string>>, file: string): string | undefined =>
  Object.keys(texts).find((entry) => entry !== file && entry.toLowerCase() === file.toLowerCase())

/**
 * The error result for a check that found problems.
 */
export const problemsResult = (kind: CodeKind | 'helper file', name: string, check: CodeCheck): ToolResult => ({
  ok: false,
  text: [
    `The check found problems, so the ${kind} ${name} was not written.`,
    ...check.problems.map(problemLine),
    ...(check.more > 0 ? [`- ${String(check.more)} more problems`] : []),
  ].join('\n'),
  value: { ok: false, passes: false, problems: check.problems, more: check.more, warnings: check.warnings },
})
