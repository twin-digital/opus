import { packageNameProblem, rangeProblem, sideProblem } from '@thrashplay/wishem-core'
import { InputRefusedError } from '@thrashplay/wishem-hub'
import type { Input, InputProblem, ModelSubsystem, RecordedInput } from '@thrashplay/wishem-hub'
import { isWishAnswer } from './answer.js'
import type { WishAnswer } from './answer.js'
import { AGENT_ID, AGENT_RUNNER_ID, isWishId } from './ids.js'
import { TURN_COUNT, TURN_TEXT_LIMIT } from './turns.js'

export type WishPlace =
  { kind: 'wish-box' } | { kind: 'component-type'; target: 'workbench' | 'product'; componentType: string }

export interface WishTurn {
  wish: string
  reply: string
}

/**
 * The payload of `agent/wish`. At most 100 selected IDs of 200 characters each, and at most 6 turns of
 * 2000 characters in the wish and in the reply.
 */
export interface WishPayload {
  wish: string
  text: string
  place?: WishPlace
  selection?: string[]
  turns?: WishTurn[]
}

export type WishStatus = 'running' | 'stopping' | 'done' | 'stopped' | 'failed'

export type AgentProblemCode =
  | 'not-installed'
  | 'not-logged-in'
  | 'usage-limit'
  | 'tools-not-allowed'
  | 'no-tool-server'
  | 'time'
  | 'rewound'
  | 'failed'

export interface AgentProblem {
  code: AgentProblemCode
  message: string
}

export type RequestStatus = 'waiting' | 'allowed' | 'denied' | 'expired' | 'stopped'

/**
 * A request of a wish to add a package. `seq` is the `seq` of its input `agent/ask`.
 */
export interface PackageRequest {
  /**
   * Only a run request has a kind.
   */
  kind?: never
  seq: number
  name: string
  range: string
  side: 'workbench' | 'product'
  version: string
  size: number | null
  dependencies: number
  installScript: boolean
  status: RequestStatus
}

/**
 * A request of a wish to run a stage that costs money.
 */
export interface RunRequest {
  seq: number
  kind: 'run'
  stage: string
  file: string
  /**
   * The price of one run in US dollars, `unknown` when the price table has no price for it, or null when the stage type
   * gives no price.
   */
  price: number | 'unknown' | null
  status: RequestStatus
}

export type WishRequest = PackageRequest | RunRequest

/**
 * The payload of `agent/ask`.
 */
export type AskPayload = (Omit<PackageRequest, 'seq' | 'status'> | Omit<RunRequest, 'seq' | 'status'>) & {
  wish: string
}

export type ApproveAnswer = 'allow' | 'deny' | 'expired'

/**
 * The time totals of a wish. Each value is a whole number of 0 or more.
 */
export interface WishTimeTotals {
  totalMs: number
  modelMs: number
  toolMs: number
  checkMs: number
  calls: number
  turns: number
  apiMs?: number
  outputTokens?: number
}

export interface WishEntry {
  wish: string
  text: string
  place: WishPlace
  /**
   * The `seq` of the input `agent/wish`.
   */
  seq: number
  status: WishStatus
  tools: readonly string[]
  changes: number
  /**
   * The requests of the wish, at most 20.
   */
  requests?: readonly WishRequest[]
  reply?: string
  answer?: WishAnswer
  problem?: AgentProblem
  times?: WishTimeTotals
  /**
   * The `seq` of the undo.
   */
  undone?: number
}

export interface UndoEntry {
  seq: number
  wish: string
  includeLater: readonly number[]
  status: 'pending' | 'done' | 'refused'
  problem?: string
  rewind?: number
  later?: readonly string[]
  laterSeqs?: readonly number[]
}

export interface AgentPart {
  wishes: readonly WishEntry[]
  /**
   * Each wish ID that the part applied, also of an entry that left.
   */
  used: readonly string[]
  undo?: UndoEntry
}

export interface WishReport {
  kind: 'wish'
  wish: string
  status: WishStatus
  tools: readonly string[]
  changes: number
  reply?: string
  answer?: WishAnswer
  problem?: AgentProblem
  times?: WishTimeTotals
  undone?: number
}

export interface UndoReport {
  kind: 'undo'
  seq: number
  wish: string
  includeLater: readonly number[]
  status: 'done' | 'refused'
  problem?: string
  rewind?: number
  later?: readonly string[]
  laterSeqs?: readonly number[]
  entry?: WishReport
  /**
   * The entries that the rewind of the undo removed from the part. The part gets them again, after its entries.
   */
  kept?: readonly WishEntry[]
}

const MAX_WISHES = 100
const MAX_TEXT = 20000
const MAX_SELECTION = 100
const MAX_ID = 200
const MAX_INCLUDE_LATER = 100
const MAX_VERSION = 64
export const MAX_REQUESTS = 20
const MAX_STAGE_NAME = 200
const MAX_FILE = 500

const REQUEST_STATUSES: readonly string[] = ['waiting', 'allowed', 'denied', 'expired', 'stopped']
const VERSION = /^[0-9A-Za-z.+-]+$/

const STATUSES: readonly string[] = ['running', 'stopping', 'done', 'stopped', 'failed']
const CODES: readonly string[] = [
  'not-installed',
  'not-logged-in',
  'usage-limit',
  'tools-not-allowed',
  'no-tool-server',
  'time',
  'rewound',
  'failed',
]

const BAD_WISH_ID_FORM = 'A wish ID has the form wish-<UUID in lowercase>.'

type Fields = Record<string, unknown>

const isFields = (value: unknown): value is Fields =>
  typeof value === 'object' && value !== null && !Array.isArray(value)

const fieldsOf = (payload: unknown): Fields => (isFields(payload) ? payload : {})

const refuse = (message: string, path?: readonly (string | number)[]): never => {
  throw new InputRefusedError([path ? { message, path } : { message }])
}

const isStrings = (value: unknown): value is string[] =>
  Array.isArray(value) && value.every((item) => typeof item === 'string')

const isNonNegativeInteger = (value: unknown): value is number =>
  typeof value === 'number' && Number.isInteger(value) && value >= 0

const TIMES_KEYS = ['totalMs', 'modelMs', 'toolMs', 'checkMs', 'calls', 'turns'] as const

/**
 * Returns the totals in `value`, or `false` when they are not correct.
 */
const parseTimes = (value: unknown): WishTimeTotals | false => {
  if (!isFields(value) || !TIMES_KEYS.every((key) => isNonNegativeInteger(value[key]))) {
    return false
  }
  const { apiMs, outputTokens } = value
  if (
    (apiMs !== undefined && !isNonNegativeInteger(apiMs)) ||
    (outputTokens !== undefined && !isNonNegativeInteger(outputTokens))
  ) {
    return false
  }
  return {
    totalMs: value.totalMs as number,
    modelMs: value.modelMs as number,
    toolMs: value.toolMs as number,
    checkMs: value.checkMs as number,
    calls: value.calls as number,
    turns: value.turns as number,
    ...(apiMs === undefined ? {} : { apiMs }),
    ...(outputTokens === undefined ? {} : { outputTokens }),
  }
}

const isIntegers = (value: unknown): value is number[] =>
  Array.isArray(value) && value.every((item) => typeof item === 'number' && Number.isInteger(item))

const isTurns = (value: unknown): value is WishTurn[] =>
  Array.isArray(value) &&
  value.every((turn) => isFields(turn) && typeof turn.wish === 'string' && typeof turn.reply === 'string')

const isRunning = (entry: WishEntry): boolean => entry.status === 'running' || entry.status === 'stopping'

const parsePlace = (value: unknown): WishPlace | undefined => {
  if (!isFields(value)) {
    return undefined
  }
  if (value.kind === 'wish-box') {
    return { kind: 'wish-box' }
  }
  const { target, componentType } = value
  if (
    value.kind === 'component-type' &&
    (target === 'workbench' || target === 'product') &&
    typeof componentType === 'string' &&
    componentType !== '' &&
    componentType.length <= MAX_ID
  ) {
    return { kind: 'component-type', target, componentType }
  }
  return undefined
}

const parseProblem = (value: unknown): AgentProblem | undefined | false => {
  if (value === undefined) {
    return undefined
  }
  if (
    isFields(value) &&
    typeof value.code === 'string' &&
    CODES.includes(value.code) &&
    typeof value.message === 'string'
  ) {
    return { code: value.code as AgentProblemCode, message: value.message }
  }
  return false
}

const isVersion = (value: unknown): value is string =>
  typeof value === 'string' && value.length >= 1 && value.length <= MAX_VERSION && VERSION.test(value)

const isText = (value: unknown, limit: number): value is string =>
  typeof value === 'string' && value.length >= 1 && value.length <= limit

const isPrice = (value: unknown): value is RunRequest['price'] =>
  value === null || value === 'unknown' || (typeof value === 'number' && Number.isFinite(value) && value >= 0)

const parseRunRequest = (value: Fields): RunRequest | undefined => {
  const { seq, stage, file, price, status } = value
  if (
    !isNonNegativeInteger(seq) ||
    !isText(stage, MAX_STAGE_NAME) ||
    !isText(file, MAX_FILE) ||
    !isPrice(price) ||
    typeof status !== 'string' ||
    !REQUEST_STATUSES.includes(status)
  ) {
    return undefined
  }
  return { seq, kind: 'run', stage, file, price, status: status as RequestStatus }
}

/**
 * Returns the request in `value`, or `undefined` when it is not correct.
 */
const parseRequest = (value: unknown): WishRequest | undefined => {
  if (!isFields(value)) {
    return undefined
  }
  if (value.kind === 'run') {
    return parseRunRequest(value)
  }
  const { seq, name, range, side, version, size, dependencies, installScript, status } = value
  if (
    !isNonNegativeInteger(seq) ||
    packageNameProblem(name) !== undefined ||
    rangeProblem(range) !== undefined ||
    sideProblem(side) !== undefined ||
    !isVersion(version) ||
    !(size === null || isNonNegativeInteger(size)) ||
    !isNonNegativeInteger(dependencies) ||
    typeof installScript !== 'boolean' ||
    typeof status !== 'string' ||
    !REQUEST_STATUSES.includes(status)
  ) {
    return undefined
  }
  return {
    seq,
    name: name as string,
    range: range as string,
    side: side as PackageRequest['side'],
    version,
    size,
    dependencies,
    installScript,
    status: status as RequestStatus,
  }
}

const parseRequests = (value: unknown): WishRequest[] | undefined => {
  if (!Array.isArray(value) || value.length > MAX_REQUESTS) {
    return undefined
  }
  const requests = (value as unknown[]).map(parseRequest)
  return requests.every((request) => request !== undefined) ? requests : undefined
}

/**
 * Returns the wish report in `value`, or `undefined` when it is not correct.
 */
const parseWishReport = (value: unknown): WishReport | undefined => {
  if (!isFields(value) || value.kind !== 'wish' || typeof value.wish !== 'string') {
    return undefined
  }
  const { status, tools, changes, reply, undone, answer } = value
  const problem = parseProblem(value.problem)
  const times = value.times === undefined ? undefined : parseTimes(value.times)
  if (
    times === false ||
    typeof status !== 'string' ||
    !STATUSES.includes(status) ||
    !isStrings(tools) ||
    !isNonNegativeInteger(changes) ||
    (reply !== undefined && typeof reply !== 'string') ||
    problem === false ||
    (answer !== undefined && !isWishAnswer(answer)) ||
    (undone !== undefined && !isNonNegativeInteger(undone))
  ) {
    return undefined
  }
  return {
    kind: 'wish',
    wish: value.wish,
    status: status as WishStatus,
    tools: [...tools],
    changes,
    ...(reply === undefined ? {} : { reply }),
    ...(answer === undefined ? {} : { answer: structuredClone(answer) }),
    ...(problem === undefined ? {} : { problem }),
    ...(times === undefined ? {} : { times }),
    ...(undone === undefined ? {} : { undone }),
  }
}

const parseKept = (value: unknown): WishEntry[] | undefined => {
  if (!Array.isArray(value) || value.length > MAX_WISHES) {
    return undefined
  }
  const kept: WishEntry[] = []
  for (const item of value as unknown[]) {
    const report = parseWishReport(isFields(item) ? { ...item, kind: 'wish' } : undefined)
    const fields = fieldsOf(item)
    const place = parsePlace(fields.place)
    if (
      report === undefined ||
      typeof fields.text !== 'string' ||
      place === undefined ||
      !isNonNegativeInteger(fields.seq)
    ) {
      return undefined
    }
    const requests = fields.requests === undefined ? undefined : parseRequests(fields.requests)
    if (fields.requests !== undefined && requests === undefined) {
      return undefined
    }
    const { kind: _kind, ...state } = report
    kept.push({ ...state, text: fields.text, place, seq: fields.seq, ...(requests === undefined ? {} : { requests }) })
  }
  return kept
}

const parseUndoReport = (value: unknown): UndoReport | undefined => {
  if (!isFields(value) || value.kind !== 'undo' || typeof value.wish !== 'string') {
    return undefined
  }
  const { seq, includeLater, status, problem, rewind, later, laterSeqs } = value
  const entry = value.entry === undefined ? undefined : parseWishReport(value.entry)
  const kept = value.kept === undefined ? undefined : parseKept(value.kept)
  if (
    !isNonNegativeInteger(seq) ||
    !isIntegers(includeLater) ||
    (status !== 'done' && status !== 'refused') ||
    (problem !== undefined && typeof problem !== 'string') ||
    (rewind !== undefined && !isNonNegativeInteger(rewind)) ||
    (later !== undefined && !isStrings(later)) ||
    (laterSeqs !== undefined && !isIntegers(laterSeqs)) ||
    (value.entry !== undefined && entry === undefined) ||
    (value.kept !== undefined && kept === undefined)
  ) {
    return undefined
  }
  return {
    kind: 'undo',
    seq,
    wish: value.wish,
    includeLater: [...includeLater],
    status,
    ...(problem === undefined ? {} : { problem }),
    ...(rewind === undefined ? {} : { rewind }),
    ...(later === undefined ? {} : { later: [...later] }),
    ...(laterSeqs === undefined ? {} : { laterSeqs: [...laterSeqs] }),
    ...(entry === undefined ? {} : { entry }),
    ...(kept === undefined ? {} : { kept }),
  }
}

const refuseBusy = (part: AgentPart): void => {
  if (part.wishes.some(isRunning)) {
    refuse('A wish runs. Stop it or wait for its reply.')
  }
  if (part.undo?.status === 'pending') {
    refuse('An undo runs. Wait for its result.')
  }
}

const applyWish = (part: AgentPart, input: RecordedInput): AgentPart => {
  refuseBusy(part)
  const fields = fieldsOf(input.payload)
  const problems: InputProblem[] = []
  const add = (message: string, key: string): number => problems.push({ message, path: ['payload', key] })

  const { wish, text, selection, turns } = fields
  if (typeof wish !== 'string') {
    add(`The wish ID is not correct. ${BAD_WISH_ID_FORM}`, 'wish')
  } else if (!isWishId(wish)) {
    add(`The wish ID "${wish}" is not correct. ${BAD_WISH_ID_FORM}`, 'wish')
  } else if (part.used.includes(wish)) {
    add(`The wish ID "${wish}" is in use.`, 'wish')
  }
  if (typeof text !== 'string' || text.trim() === '') {
    add('The text of a wish is empty.', 'text')
  } else if (text.length > MAX_TEXT) {
    add(`The text of a wish has more than ${MAX_TEXT} characters.`, 'text')
  }
  const place = fields.place === undefined ? ({ kind: 'wish-box' } as const) : parsePlace(fields.place)
  if (place === undefined) {
    add('The place is not correct.', 'place')
  }
  if (selection !== undefined) {
    if (!isStrings(selection)) {
      add('The selection is not correct.', 'selection')
    } else if (selection.length > MAX_SELECTION) {
      add(`More than ${MAX_SELECTION} IDs are selected.`, 'selection')
    } else if (selection.some((item) => item.length > MAX_ID)) {
      add(`A selected ID has more than ${MAX_ID} characters.`, 'selection')
    }
  }
  if (turns !== undefined) {
    if (!isTurns(turns)) {
      add('The turns are not correct.', 'turns')
    } else if (turns.length > TURN_COUNT) {
      add(`More than ${TURN_COUNT} turns are given.`, 'turns')
    } else if (turns.some((turn) => turn.wish.length > TURN_TEXT_LIMIT || turn.reply.length > TURN_TEXT_LIMIT)) {
      add(`A turn has a text of more than ${TURN_TEXT_LIMIT} characters.`, 'turns')
    }
  }
  if (problems.length > 0 || typeof wish !== 'string' || typeof text !== 'string' || place === undefined) {
    throw new InputRefusedError(problems)
  }

  const entry: WishEntry = { wish, text, place, seq: input.seq, status: 'running', tools: [], changes: 0 }
  return { ...part, wishes: [...part.wishes, entry].slice(-MAX_WISHES), used: [...part.used, wish] }
}

const stoppedRequests = (entry: WishEntry): Pick<WishEntry, 'requests'> | undefined =>
  entry.requests === undefined ?
    undefined
  : {
      requests: entry.requests.map((request) =>
        request.status === 'waiting' ? { ...request, status: 'stopped' } : request,
      ),
    }

const applyStop = (part: AgentPart, input: RecordedInput): AgentPart => {
  const running = part.wishes.find(isRunning)
  if (running === undefined) {
    return refuse('No wish runs.')
  }
  const { wish } = fieldsOf(input.payload)
  if (typeof wish !== 'string') {
    return refuse(`The wish ID is not correct. ${BAD_WISH_ID_FORM}`, ['payload', 'wish'])
  }
  if (wish !== running.wish) {
    return refuse(`The wish ${wish} does not run.`, ['payload', 'wish'])
  }
  if (running.status === 'stopping') {
    return part
  }
  return {
    ...part,
    wishes: part.wishes.map((entry) =>
      entry === running ? { ...entry, status: 'stopping', ...stoppedRequests(entry) } : entry,
    ),
  }
}

type Check = (message: string | undefined, key: string) => void

const packageRequest = (fields: Fields, seq: number, add: Check): PackageRequest => {
  const { name, range, side, version, size, dependencies, installScript } = fields
  add(packageNameProblem(name), 'name')
  add(rangeProblem(range), 'range')
  add(sideProblem(side), 'side')
  add(isVersion(version) ? undefined : 'The version is not correct.', 'version')
  add(size === null || isNonNegativeInteger(size) ? undefined : 'The size is not correct.', 'size')
  add(isNonNegativeInteger(dependencies) ? undefined : 'The number of dependencies is not correct.', 'dependencies')
  add(typeof installScript === 'boolean' ? undefined : 'The install script flag is not correct.', 'installScript')
  return {
    seq,
    name,
    range,
    side,
    version,
    size,
    dependencies,
    installScript,
    status: 'waiting',
  } as PackageRequest
}

const runRequest = (fields: Fields, seq: number, add: Check): RunRequest => {
  const { stage, file, price } = fields
  add(isText(stage, MAX_STAGE_NAME) ? undefined : 'The stage is not correct.', 'stage')
  add(isText(file, MAX_FILE) ? undefined : 'The file is not correct.', 'file')
  add(isPrice(price) ? undefined : 'The price is not correct.', 'price')
  return { seq, kind: 'run', stage, file, price, status: 'waiting' } as RunRequest
}

const applyAsk = (part: AgentPart, input: RecordedInput): AgentPart => {
  const fields = fieldsOf(input.payload)
  const running = part.wishes.find((entry) => entry.status === 'running')
  if (running?.wish !== input.source || fields.wish !== input.source) {
    return refuse('Only the running wish can ask for a package.')
  }
  const requests = running.requests ?? []
  if (requests.some((request) => request.status === 'waiting')) {
    return refuse('A package request waits for the designer. Wait for its answer.')
  }
  const isRun = fields.kind === 'run'
  if (requests.length >= MAX_REQUESTS) {
    return refuse(
      isRun ?
        `A wish can ask the designer at most ${MAX_REQUESTS} questions.`
      : `A wish can ask for at most ${MAX_REQUESTS} packages.`,
    )
  }
  const problems: InputProblem[] = []
  const add: Check = (message, key) => {
    if (message !== undefined) {
      problems.push({ message, path: ['payload', key] })
    }
  }
  const request = isRun ? runRequest(fields, input.seq, add) : packageRequest(fields, input.seq, add)
  if (problems.length > 0) {
    throw new InputRefusedError(problems)
  }
  return {
    ...part,
    wishes: part.wishes.map((entry) => (entry === running ? { ...entry, requests: [...requests, request] } : entry)),
  }
}

const ANSWER_STATUS = { allow: 'allowed', deny: 'denied', expired: 'expired' } as const

const applyApprove = (part: AgentPart, input: RecordedInput): AgentPart => {
  const { wish, seq, answer } = fieldsOf(input.payload)
  if (answer !== 'allow' && answer !== 'deny' && answer !== 'expired') {
    return refuse('The answer is not correct.', ['payload', 'answer'])
  }
  if (answer === 'expired') {
    if (input.source !== AGENT_RUNNER_ID) {
      return refuse('Only the agent subsystem can expire a package request.')
    }
  } else if (input.source === AGENT_RUNNER_ID || isWishId(input.source)) {
    return refuse('Only the designer can answer a package request.')
  }
  const entry = part.wishes.find((item) => item.wish === wish)
  const request = entry?.requests?.find((item) => item.seq === seq)
  if (entry === undefined || request?.status !== 'waiting') {
    return refuse(`The package request ${String(seq)} does not wait.`)
  }
  const status = ANSWER_STATUS[answer]
  return {
    ...part,
    wishes: part.wishes.map((item) =>
      item === entry ?
        { ...item, requests: (item.requests ?? []).map((one) => (one === request ? { ...one, status } : one)) }
      : item,
    ),
  }
}

const applyUndo = (part: AgentPart, input: RecordedInput): AgentPart => {
  const { includeLater = [], wish } = fieldsOf(input.payload)
  if (wish !== undefined && typeof wish !== 'string') {
    return refuse(`The wish ID is not correct. ${BAD_WISH_ID_FORM}`, ['payload', 'wish'])
  }
  if (!isIntegers(includeLater) || includeLater.length > MAX_INCLUDE_LATER) {
    return refuse('The includeLater list is not correct.', ['payload', 'includeLater'])
  }
  if (part.wishes.some(isRunning)) {
    return refuse('Stop the wish before you undo it.')
  }
  if (part.undo?.status === 'pending') {
    return refuse('An undo runs. Wait for its result.')
  }
  const target = part.wishes.findLast((entry) => entry.changes >= 1 && entry.undone === undefined)
  if (target === undefined) {
    return refuse('No wish of this run has a change to undo.')
  }
  if (wish !== undefined && wish !== target.wish) {
    return refuse(`The wish ${wish} is not the last wish that has changes.`, ['payload', 'wish'])
  }
  return { ...part, undo: { seq: input.seq, wish: target.wish, includeLater: [...includeLater], status: 'pending' } }
}

/**
 * Sets the full state of the entry of the report. Throws when the part has no such entry.
 */
const setEntry = (part: AgentPart, report: WishReport): AgentPart => {
  const current = part.wishes.find((entry) => entry.wish === report.wish)
  if (current === undefined) {
    return refuse(`The wish ${report.wish} is not in the part.`)
  }
  const { kind: _kind, ...state } = report
  const next: WishEntry = {
    text: current.text,
    place: current.place,
    seq: current.seq,
    ...(current.requests === undefined ? {} : { requests: current.requests }),
    ...state,
  }
  if (report.status === 'done' || report.status === 'stopped' || report.status === 'failed') {
    Object.assign(next, stoppedRequests(next))
  }
  return { ...part, wishes: part.wishes.map((entry) => (entry === current ? next : entry)) }
}

const applyReport = (part: AgentPart, input: RecordedInput): AgentPart => {
  if (input.source !== AGENT_RUNNER_ID) {
    return refuse('Only the agent subsystem can report a wish.')
  }
  const payload = input.payload
  const wishReport = parseWishReport(payload)
  if (wishReport !== undefined) {
    return setEntry(part, wishReport)
  }
  const undoReport = parseUndoReport(payload)
  if (undoReport === undefined) {
    return refuse('The report is not correct.', ['payload'])
  }
  const { kind: _kind, entry, kept = [], ...undo } = undoReport
  const next = entry === undefined ? part : setEntry(part, entry)
  const again = kept.filter((item) => !next.wishes.some((current) => current.wish === item.wish))
  return {
    ...next,
    wishes: [...next.wishes, ...again].slice(-MAX_WISHES),
    used: [...next.used, ...again.map((item) => item.wish).filter((wish) => !next.used.includes(wish))],
    undo,
  }
}

/**
 * The model subsystem `agent`. Its part holds the wishes of the run (at most 100), the IDs of each wish
 * that it applied, and the pending or last undo. It applies `agent/wish`, `agent/stop`, `agent/undo`, `agent/ask`,
 * `agent/approve`, and `agent/report`. Only the source `agent-runner` can report.
 */
export const createWishList = (): ModelSubsystem<AgentPart> => ({
  id: AGENT_ID,
  inputs: ['agent/wish', 'agent/stop', 'agent/undo', 'agent/ask', 'agent/approve', 'agent/report'],
  initial: { wishes: [], used: [] },
  apply: (part, input) => {
    switch (input.type) {
      case 'agent/wish':
        return applyWish(part, input)
      case 'agent/stop':
        return applyStop(part, input)
      case 'agent/undo':
        return applyUndo(part, input)
      case 'agent/ask':
        return applyAsk(part, input)
      case 'agent/approve':
        return applyApprove(part, input)
      default:
        return applyReport(part, input)
    }
  },
})

export const agentInputs = {
  /**
   * The input `agent/wish`.
   */
  wish: (payload: WishPayload): Input => ({ type: 'agent/wish', payload }),
  /**
   * The input `agent/stop`.
   */
  stop: (wish: string): Input => ({ type: 'agent/stop', payload: { wish } }),
  /**
   * The input `agent/undo`.
   */
  undo: (options: { wish?: string; includeLater?: readonly number[] } = {}): Input => ({
    type: 'agent/undo',
    payload: {
      ...(options.wish === undefined ? {} : { wish: options.wish }),
      includeLater: options.includeLater ?? [],
    },
  }),
  /**
   * The input `agent/ask`. Only the running wish can send it.
   */
  ask: (payload: AskPayload): Input => ({ type: 'agent/ask', payload }),
  /**
   * The input `agent/approve`. A person sends `allow` and `deny`. Only `agent-runner` sends `expired`.
   */
  approve: (payload: { wish: string; seq: number; answer: ApproveAnswer }): Input => ({
    type: 'agent/approve',
    payload,
  }),
  /**
   * The input `agent/report`. Only the source `agent-runner` can send it.
   */
  report: (payload: WishReport | UndoReport): Input => ({ type: 'agent/report', payload }),
}
