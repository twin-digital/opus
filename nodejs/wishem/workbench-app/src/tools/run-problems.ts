import type { ConstructEntry } from '@thrashplay/wishem-construct-manager'
import { PROBLEM_LIMITS, type Model, type ProblemThing, type ProductProblem } from '@thrashplay/wishem-core'
import type { PortReader } from '@thrashplay/wishem-renderer-react'
import { TASK_STOPPED, type TasksPart, type UpdatePart } from '@thrashplay/wishem-update'
import { useMemo } from 'react'
import { compareCodePoints } from '../components/problem-order.js'
import { faultText, NO_PORT, stagePortOf, waitText } from './script-fault.js'
import type { StageState } from './use-stage-link.js'
import { usePart } from './use-part.js'

const lastName = (path: string): string => {
  const name = path
    .split(/[\\/]/u)
    .filter((part) => part !== '')
    .at(-1)
  return name ?? path
}

const withoutUrls = (text: string): string => text.replace(/file:\/\/(?=\/)/gu, '').replace(/\?load=\d+/gu, '')

const ABSOLUTE = /(^|[\s"'`(=[,])((?:\/|[A-Za-z]:[\\/])[^\s"'`),;\]]*)/gu
const ANY_PATH = /(^|[\s"'`(])([^\s"'`),;]*[\\/][^\s"'`),;]*)/gu

/**
 * The text with each `file://` URL as its path, no `?load=<digits>`, and each absolute path as its last name.
 */
export const withoutPaths = (text: string): string =>
  withoutUrls(text).replace(ABSOLUTE, (_match, before: string, path: string) => `${before}${lastName(path)}`)

const cut = (text: string): string => {
  if (text.length <= PROBLEM_LIMITS.message) {
    return text
  }
  let end = PROBLEM_LIMITS.message - 1
  const last = text.charCodeAt(end - 1)
  if (last >= 0xd800 && last < 0xdc00) {
    end -= 1
  }
  return `${text.slice(0, end)}…`
}

const clean = (text: string): string => cut(withoutPaths(text))

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value)

const short = (id: string): string => id.slice(0, 10)

const cutLabel = (label: string): string =>
  label.length > PROBLEM_LIMITS.label ? `${label.slice(0, PROBLEM_LIMITS.label - 1)}…` : label

const componentThing = (product: Model | undefined, entity: string, component: string): ProblemThing => {
  const type = product?.entities
    .find((item) => item.id === entity)
    ?.components.find((item) => item.id === component)?.type
  if (type === undefined) {
    return { kind: 'component', entity, component, label: cutLabel(`Entity ${short(entity)}`) }
  }
  const label = product?.definitions.find((item) => item.id === type)?.label ?? short(type)
  return {
    kind: 'component',
    entity,
    component,
    componentType: type,
    label: cutLabel(`Entity ${short(entity)} · ${label}`),
  }
}

/**
 * The rows of the run: the fault, the waits in the order of `waiting`, then the failed tasks in code-point order of the
 * component IDs.
 */
export const runProblemRows = ({
  update,
  tasks,
  product,
}: {
  update: UpdatePart | undefined
  tasks: TasksPart | undefined
  product: Model | undefined
}): ProductProblem[] => {
  const rows: ProductProblem[] = []
  const fault = update?.fault
  if (fault) {
    rows.push({
      severity: 'error',
      source: 'run',
      message: clean(faultText(fault)),
      ...(fault.entity === '' ? {} : { file: `${fault.script}.ts` }),
      ...(fault.line === undefined ? {} : { line: fault.line }),
      ...(fault.entity === '' ? {} : { thing: componentThing(product, fault.entity, fault.component) }),
    })
  }
  for (const wait of update?.waiting ?? []) {
    const definition = product?.definitions.find((item) => item.id === wait.componentType)
    rows.push({
      severity: 'warning',
      source: 'run',
      message: clean(waitText(wait, definition?.label ?? wait.componentType)),
      file: `${wait.script}.script.json`,
      thing: {
        kind: 'component-type',
        componentType: wait.componentType,
        label: cutLabel(definition?.label ?? short(wait.componentType)),
      },
    })
  }
  if (isRecord(tasks)) {
    for (const id of Object.keys(tasks).sort(compareCodePoints)) {
      const entry = tasks[id]
      if (!isRecord(entry) || entry.status !== 'failed' || entry.error === TASK_STOPPED) {
        continue
      }
      const script = entry.script
      const reason = typeof entry.error === 'string' && entry.error !== '' ? `: ${entry.error}` : '.'
      rows.push({
        severity: 'error',
        source: 'task',
        message: clean(`The task of the script ${script} failed${reason}`),
        file: `${script}.ts`,
        thing: componentThing(product, entry.entity, id),
      })
    }
  }
  return rows
}

/**
 * The message of the run state `Failed`. No value for each other state.
 */
export const failedRunMessage = (entry: ConstructEntry | undefined): string | undefined =>
  entry?.status === 'failed' && entry.message !== undefined && entry.message !== '' ? clean(entry.message) : undefined

const names = (text: string): string =>
  withoutUrls(text).replace(ANY_PATH, (_match, before: string, path: string) => `${before}${lastName(path)}`)

/**
 * The rows with one more row of the source `run` for the failure, except when a row holds the same fault or a check
 * row of a script reports the same syntax error. Gives the same array object when it adds no row.
 */
export const withRunFailure = (
  problems: readonly ProductProblem[],
  failure: string | undefined,
): readonly ProductProblem[] => {
  if (failure === undefined) {
    return problems
  }
  const text = names(failure)
  const syntax = text.includes('ERR_INVALID_TYPESCRIPT_SYNTAX')
  const held = problems.some((row) => {
    const message = names(row.message)
    if (message !== '' && text.includes(message) && (row.file === undefined || text.includes(names(row.file)))) {
      return true
    }
    return (
      syntax &&
      row.severity === 'error' &&
      row.source === 'script' &&
      row.line !== undefined &&
      row.file !== undefined &&
      row.message.startsWith('TS1') &&
      text.startsWith(`${names(row.file)}: `)
    )
  })
  return held ? problems : [...problems, { severity: 'error', source: 'run', message: failure }]
}

/**
 * The rows of the stage link; the same array object while the parts do not change. Reads the part `product` with
 * `port ?? NO_PORT`.
 */
export const useRunProblems = (port: PortReader | undefined, stage: StageState): readonly ProductProblem[] => {
  const stagePort = stagePortOf(stage) ?? NO_PORT
  const update = usePart(stagePort, 'update') as UpdatePart | undefined
  const tasks = usePart(stagePort, 'tasks') as TasksPart | undefined
  const product = usePart(port ?? NO_PORT, 'product') as Model | undefined
  return useMemo(() => runProblemRows({ update, tasks, product }), [update, tasks, product])
}
