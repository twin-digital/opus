import type { ProductProblem } from '@thrashplay/wishem-core'
import type { UpdatePart } from '@thrashplay/wishem-update'
import type { PagePort } from './page-port.js'
import { reloadErrorLine, useUpdatePart } from './script-fault.js'
import { usePart } from './use-part.js'
import type { StageState } from './use-stage-link.js'
import { useMemo } from 'react'

const MARK = ': the code file cannot be loaded: '
const NAMED = /^(\S+?):(\d+): /

/**
 * The file and the line of a load error. The helper file and its line when the text after `the code file cannot be
 * loaded: ` starts with `<file>:<line>: `, else the code file at the start. No value for a message of an other form.
 */
export const reloadFile = (message: string): { file: string; line?: number } | undefined => {
  const at = message.indexOf(MARK)
  if (at <= 0) {
    return undefined
  }
  const named = NAMED.exec(message.slice(at + MARK.length))
  return named ? { file: named[1], line: Number(named[2]) } : { file: message.slice(0, at) }
}

const rowOf = (update: UpdatePart | undefined): ProductProblem[] => {
  const message = reloadErrorLine(update)
  if (message === undefined || update?.reloadError == null) {
    return []
  }
  return [{ severity: 'error', source: 'script', message, ...reloadFile(update.reloadError.message) }]
}

/**
 * The rows of a failed reload: the part `update` of the stage link (product), then the part `update` of the page port
 * (workbench).
 */
export const reloadProblems = (
  product: UpdatePart | undefined,
  workbench: UpdatePart | undefined,
): ProductProblem[] => [...rowOf(product), ...rowOf(workbench)]

/**
 * The rows of a failed reload. The list changes by identity only when one of the two parts changes.
 */
export const useReloadProblems = (stage: StageState, port: PagePort): readonly ProductProblem[] => {
  const product = useUpdatePart(stage)
  const workbench = usePart(port, 'update') as UpdatePart | undefined
  return useMemo(() => reloadProblems(product, workbench), [product, workbench])
}
