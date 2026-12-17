import path from 'node:path'
import { modelProblemThing } from '@thrashplay/wishem-core'
import type { Problem, ProductProblem } from '@thrashplay/wishem-core'
import { modelRowMessage } from './read-model-folder.js'

export const FOLDER_MISSING = /^the model folder .* does not exist$/

/**
 * The file of a problem for a row: relative to the model folder, with `/`. Absent for a problem of the folder itself.
 */
export const problemFile = (problem: Problem): string | undefined => {
  const { source } = problem
  if (source === undefined || FOLDER_MISSING.test(problem.message) || path.isAbsolute(source)) {
    return undefined
  }
  return source.replaceAll('\\', '/')
}

const STAYS = 'The last correct model stays.'

/**
 * The rows of the source `model` for the problems of a read. `stays` adds the message row. `waitFile` is the file that
 * saves wait for.
 */
export const modelProblemRows = (input: {
  problems: readonly Problem[]
  data: unknown
  stays: boolean
  waitFile?: string
}): ProductProblem[] => {
  const rows = input.problems.map((problem): ProductProblem => {
    const file = problemFile(problem)
    const thing = modelProblemThing(input.data, problem.path)
    return {
      severity: problem.severity,
      message: modelRowMessage(problem),
      source: 'model',
      ...(file === undefined ? {} : { file }),
      ...(problem.line === undefined ? {} : { line: problem.line }),
      ...(problem.line === undefined || problem.column === undefined ? {} : { column: problem.column }),
      ...(thing === undefined ? {} : { thing }),
    }
  })
  if (!input.stays) {
    return rows
  }
  const message = input.waitFile === undefined ? STAYS : `${STAYS} Saves wait until ${input.waitFile} is fixed.`
  return [...rows, { severity: 'message', message, source: 'model' }]
}

/**
 * The row of the severity `message` that a held product has after the rows of its problems.
 */
export const HELD_MESSAGE =
  'The model on the disk is not correct, so the product is empty. It loads when the files are correct.'
