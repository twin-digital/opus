import { InputRefusedError } from '@thrashplay/wishem-hub'
import type { Hub, HubEvent, Input, InputProblem, ModelSubsystem, Port, RecordedInput } from '@thrashplay/wishem-hub'
import { deepFreeze, isEqual } from './equality.js'
import type { Id } from './model.js'

/**
 * The ID of the model subsystem `problems`.
 */
export const PROBLEMS_ID = 'problems'

/**
 * The ID of the port of the problem list. It is the only source that the subsystem accepts by default.
 */
export const PROBLEMS_REPORTER_ID = 'problems-reporter'

export type ProblemSeverity = 'error' | 'warning' | 'message'
export type ProblemSource = 'model' | 'script' | 'view' | 'run' | 'task'

/**
 * The thing of the product that a problem is about.
 */
export type ProblemThing =
  | { kind: 'entity'; entity: Id; label: string }
  | { kind: 'component'; entity: Id; component: Id; componentType?: Id; label: string }
  | { kind: 'field'; entity: Id; component: Id; componentType?: Id; field: Id; label: string }
  | { kind: 'component-type'; componentType: Id; field?: Id; label: string }
  | { kind: 'asset'; asset: Id; component?: Id; componentType?: Id; field?: Id; label: string }
  | { kind: 'script'; script: string; componentType?: Id; label: string }
  | { kind: 'view'; view: string; componentType?: Id; label: string }

/**
 * One problem of the product.
 */
export interface ProductProblem {
  severity: ProblemSeverity
  message: string
  source: ProblemSource
  /**
   * Relative to the folder of the source, with `/`.
   */
  file?: string
  /**
   * From 1.
   */
  line?: number
  /**
   * From 1. Only with `line`.
   */
  column?: number
  thing?: ProblemThing
}

/**
 * The part `problems`: the present problems of each key.
 */
export type ProblemsPart = Readonly<Record<string, readonly ProductProblem[]>>

export interface SetProblemsPayload {
  key: string
  problems: readonly ProductProblem[]
}

export const PROBLEM_LIMITS = {
  keys: 100,
  problems: 500,
  message: 2000,
  key: 200,
  file: 500,
  label: 300,
  id: 200,
} as const

const SET = 'problems/set'
const SEVERITIES: readonly string[] = ['error', 'warning', 'message']
const SOURCES: readonly string[] = ['model', 'script', 'view', 'run', 'task']
const MEMBERS = ['severity', 'message', 'source', 'file', 'line', 'column', 'thing']

/**
 * The ID members of each kind of thing: the required ones, then the optional ones.
 */
const THING_IDS: Readonly<Record<string, readonly [readonly string[], readonly string[]]>> = {
  entity: [['entity'], []],
  component: [['entity', 'component'], ['componentType']],
  field: [['entity', 'component', 'field'], ['componentType']],
  'component-type': [['componentType'], ['field']],
  asset: [['asset'], ['component', 'componentType', 'field']],
  script: [['script'], ['componentType']],
  view: [['view'], ['componentType']],
}

export const problemsInputs = {
  set: (payload: SetProblemsPayload): Input => ({ type: SET, payload }),
}

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value)

// eslint-disable-next-line no-control-regex
const CONTROL = /[\u0000-\u001f\u007f-\u009f]/u
const DRIVE = /^[A-Za-z]:/u

const isText = (value: unknown, max: number): value is string =>
  typeof value === 'string' && value.length >= 1 && value.length <= max

const isPosition = (value: unknown): value is number =>
  typeof value === 'number' && Number.isInteger(value) && value >= 1

const fileProblem = (file: unknown): string | undefined => {
  if (!isText(file, PROBLEM_LIMITS.file)) {
    return `The file is not a text of 1 to ${String(PROBLEM_LIMITS.file)} characters.`
  }
  if (file.includes('\\') || file.startsWith('/') || DRIVE.test(file)) {
    return 'The file is not a relative path with "/".'
  }
  if (file.split('/').some((name) => name === '' || name === '.' || name === '..')) {
    return 'The file holds an empty name, ".", or "..".'
  }
  return undefined
}

const thingProblem = (thing: unknown): string | undefined => {
  if (!isRecord(thing)) {
    return 'The thing is not an object.'
  }
  const ids = typeof thing.kind === 'string' && Object.hasOwn(THING_IDS, thing.kind) ? THING_IDS[thing.kind] : undefined
  if (ids === undefined) {
    return 'The kind of the thing is not correct.'
  }
  const [required, optional] = ids
  const allowed = ['kind', 'label', ...required, ...optional]
  if (Object.keys(thing).some((member) => !allowed.includes(member))) {
    return 'The thing has a member that its kind does not have.'
  }
  if (!isText(thing.label, PROBLEM_LIMITS.label)) {
    return `The thing has no label of 1 to ${String(PROBLEM_LIMITS.label)} characters.`
  }
  for (const member of required) {
    if (!isText(thing[member], PROBLEM_LIMITS.id)) {
      return `The thing has no ${member} of 1 to ${String(PROBLEM_LIMITS.id)} characters.`
    }
  }
  for (const member of optional) {
    if (thing[member] !== undefined && !isText(thing[member], PROBLEM_LIMITS.id)) {
      return `The ${member} of the thing is not a text of 1 to ${String(PROBLEM_LIMITS.id)} characters.`
    }
  }
  return undefined
}

/**
 * The first problem of a record that is not valid, or `undefined`.
 */
const recordProblem = (record: unknown): string | undefined => {
  if (!isRecord(record)) {
    return 'The problem is not an object.'
  }
  if (Object.keys(record).some((member) => !MEMBERS.includes(member))) {
    return 'The problem has a member that a problem does not have.'
  }
  if (typeof record.severity !== 'string' || !SEVERITIES.includes(record.severity)) {
    return 'The severity is not error, warning, or message.'
  }
  if (!isText(record.message, PROBLEM_LIMITS.message)) {
    return `The message is not a text of 1 to ${String(PROBLEM_LIMITS.message)} characters.`
  }
  if (typeof record.source !== 'string' || !SOURCES.includes(record.source)) {
    return 'The source is not model, script, view, run, or task.'
  }
  if (record.file !== undefined) {
    const problem = fileProblem(record.file)
    if (problem !== undefined) {
      return problem
    }
  }
  if (record.line !== undefined && !isPosition(record.line)) {
    return 'The line is not an integer from 1.'
  }
  if (record.column !== undefined) {
    if (record.line === undefined) {
      return 'The column has no line.'
    }
    if (!isPosition(record.column)) {
      return 'The column is not an integer from 1.'
    }
  }
  return record.thing === undefined ? undefined : thingProblem(record.thing)
}

const keyProblem = (key: unknown): string | undefined =>
  !isText(key, PROBLEM_LIMITS.key) || CONTROL.test(key) ?
    `The key is not a text of 1 to ${String(PROBLEM_LIMITS.key)} characters with no control character.`
  : undefined

const refuse = (problems: InputProblem[]): never => {
  throw new InputRefusedError(problems)
}

/**
 * Makes the model subsystem `problems`. Only the inputs of `options.sources` change it.
 * Throws no error: an input that is not valid gives an `InputRefusedError` at apply.
 */
export const createProblems = (options: { sources?: readonly string[] } = {}): ModelSubsystem<ProblemsPart> => {
  const sources = options.sources ?? [PROBLEMS_REPORTER_ID]
  const initial: ProblemsPart = deepFreeze({})
  return {
    id: PROBLEMS_ID,
    inputs: [SET],
    initial,
    apply: (part: ProblemsPart, input: RecordedInput): ProblemsPart => {
      if (input.type !== SET) {
        return refuse([
          { message: `The part "${PROBLEMS_ID}" does not apply the input type "${input.type}".`, path: ['type'] },
        ])
      }
      if (!sources.includes(input.source)) {
        return refuse([{ message: 'The input problems/set comes only from the problem list.', path: ['source'] }])
      }
      const { payload } = input
      if (!isRecord(payload) || !Array.isArray(payload.problems)) {
        return refuse([{ message: 'The payload has no key and no list of problems.', path: ['payload'] }])
      }
      const { key } = payload
      const list = payload.problems as unknown[]
      const found: InputProblem[] = []
      const badKey = keyProblem(key)
      if (badKey !== undefined) {
        found.push({ message: badKey, path: ['payload', 'key'] })
      }
      if (list.length > PROBLEM_LIMITS.problems) {
        found.push({
          message: `The list has ${String(list.length)} problems, and the limit is ${String(PROBLEM_LIMITS.problems)}.`,
          path: ['payload', 'problems'],
        })
      } else {
        list.forEach((record, index) => {
          const message = recordProblem(record)
          if (message !== undefined) {
            found.push({ message, path: ['payload', 'problems', index] })
          }
        })
      }
      if (found.length > 0) {
        return refuse(found)
      }
      const name = key as string
      const held = Object.hasOwn(part, name) ? part[name] : undefined
      if (list.length === 0) {
        if (held === undefined) {
          return part
        }
        return deepFreeze(Object.fromEntries(Object.entries(part).filter(([other]) => other !== name)))
      }
      if (held !== undefined && isEqual(held, list)) {
        return part
      }
      if (held === undefined && Object.keys(part).length >= PROBLEM_LIMITS.keys) {
        return refuse([
          {
            message: `The part has ${String(PROBLEM_LIMITS.keys)} keys, and that is the limit.`,
            path: ['payload', 'key'],
          },
        ])
      }
      return deepFreeze({ ...part, [name]: JSON.parse(JSON.stringify(list)) as ProductProblem[] })
    },
  }
}

export interface ProblemList {
  /**
   * Replaces the problems of `key`. An empty list removes the key. Resolves after the hub applied or refused it.
   */
  set(key: string, problems: readonly ProductProblem[]): Promise<void>
  /**
   * The problems that the sources set, by key.
   */
  current(): ProblemsPart
  close(): void
}

const cutMessage = (message: string): string => {
  if (message.length <= PROBLEM_LIMITS.message) {
    return message
  }
  let end = PROBLEM_LIMITS.message - 1
  const last = message.charCodeAt(end - 1)
  if (last >= 0xd800 && last < 0xdc00) {
    end -= 1
  }
  return `${message.slice(0, end)}…`
}

const rowSource = (problems: readonly ProductProblem[]): ProblemSource => {
  const source: unknown = problems.at(0)?.source
  return typeof source === 'string' && SOURCES.includes(source) ? (source as ProblemSource) : 'run'
}

const limited = (problems: readonly ProductProblem[]): readonly ProductProblem[] => {
  const cut = problems.map((problem) =>
    typeof problem.message === 'string' && problem.message.length > PROBLEM_LIMITS.message ?
      { ...problem, message: cutMessage(problem.message) }
    : problem,
  )
  if (cut.length <= PROBLEM_LIMITS.problems) {
    return cut
  }
  const kept = cut.slice(0, PROBLEM_LIMITS.problems - 1)
  const more = cut.length - kept.length
  return [
    ...kept,
    { severity: 'message', message: `${String(more)} more problems are not listed.`, source: rowSource(problems) },
  ]
}

const REWIND = 'hub/rewind'

/**
 * Attaches the port `problems-reporter` to the hub. The list keeps the problems of each key and writes them to the
 * part again after each rewind and at each start of the hub, so the part holds the present problems.
 *
 * A key that the part refuses with `invalid` calls `onRefused` and then holds one row of the severity `message`.
 */
export const attachProblemList = (
  hub: Hub,
  options: { onRefused?: (key: string, problems: readonly InputProblem[]) => void } = {},
): ProblemList => {
  const port: Port = hub.attach({ id: PROBLEMS_REPORTER_ID, kind: 'input' })
  const wanted = new Map<string, readonly ProductProblem[]>()
  let closed = false

  const held = (key: string): readonly ProductProblem[] | undefined => {
    const part = port.read()[PROBLEMS_ID] as ProblemsPart | undefined
    return part !== undefined && Object.hasOwn(part, key) ? part[key] : undefined
  }

  const same = (key: string): boolean => {
    const value = wanted.get(key)
    const now = held(key)
    return value === undefined ? now === undefined : now !== undefined && isEqual(now, value)
  }

  const send = async (key: string): Promise<void> => {
    const problems = wanted.get(key) ?? []
    const result = await port.submit(problemsInputs.set({ key, problems }))
    if (result.ok || result.reason !== 'invalid' || closed) {
      return
    }
    options.onRefused?.(key, result.problems)
    const row: ProductProblem = {
      severity: 'message',
      message: `The problems of ${key} cannot be shown.`,
      source: rowSource(problems),
    }
    wanted.set(key, [row])
    await port.submit(problemsInputs.set({ key, problems: [row] }))
  }

  const sendAll = (): Promise<void> => {
    const keys = new Set([
      ...wanted.keys(),
      ...Object.keys((port.read()[PROBLEMS_ID] as ProblemsPart | undefined) ?? {}),
    ])
    return Promise.all([...keys].filter((key) => !same(key)).map(send)).then(() => undefined)
  }

  const unsubscribe = port.subscribe((event: HubEvent) => {
    if (closed) {
      return
    }
    if (event.type === 'started' || (event.type === 'applied' && event.input.type === REWIND)) {
      void sendAll()
    }
  })

  return {
    set: async (key, problems) => {
      if (closed) {
        return
      }
      const value = limited(problems)
      if (value.length === 0) {
        wanted.delete(key)
      } else {
        wanted.set(key, value)
      }
      if (!same(key)) {
        await send(key)
      }
    },
    current: () => Object.fromEntries(wanted),
    close: () => {
      closed = true
      unsubscribe()
      port.close()
    },
  }
}
