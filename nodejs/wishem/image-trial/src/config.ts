import { isAbsolute } from 'node:path'

/**
 * The limits of a run.
 */
export interface RunLimits {
  runUsd: number
  slotUsd: number
  minutes: number
  /**
   * `null`: no safety stop of the model calls.
   */
  modelCalls: number | null
  /**
   * The slot groups: the name of a group to its slot names. Absent: no group.
   */
  groups?: Readonly<Record<string, readonly string[]>>
  /**
   * The limit of one slot group. Present when `groups` has a group.
   */
  groupUsd?: number
}

/**
 * The configuration file of a run.
 */
export interface RunConfig {
  trial: string
  run: number
  pin: string
  gatewayPort: number
  limits: RunLimits
  slots: readonly string[] | 'all'
  thresholds: { picture: number | null; animation: number | null; screenshot: number | null; set: number | null }
  gates: Readonly<Record<string, Readonly<Record<string, number | boolean>>>>
  judge: { samples: number; model: string; checkModel: string; concurrency?: number }
  /**
   * True when `evaluate` also makes the baseline arm. Absent means false.
   */
  baseline?: boolean
  /**
   * `off` turns off the word-for-word scrub of the judge notes in the final check and in the model host. Absent means `on`.
   */
  leakCheck?: 'on' | 'off'
  /**
   * The absolute path of the JSON file with the prompts of the baseline arm: `groups.<group>` and `tileset.lower`,
   * `tileset.upper`, `tileset.transition`.
   */
  baselinePrompts?: string
  designerModel: string
  agentModel: string
}

/**
 * The model of the in-app agent when the configuration file has no `agentModel`.
 */
export const DEFAULT_AGENT_MODEL = 'claude-opus-5-5'

/**
 * The judge samples of a run when the configuration file has no `judge.samples`.
 */
export const DEFAULT_JUDGE_SAMPLES = 5

/**
 * The most judge asks that are open at one time when the configuration file has no `judge.concurrency`.
 */
export const DEFAULT_JUDGE_CONCURRENCY = 4

/**
 * A fault of a command. The text has no name of the command: the command puts it in front. A `raw` fault is a line of
 * another tool, which the command prints as it is.
 */
export class RunError extends Error {
  readonly raw: boolean

  constructor(message: string, raw = false) {
    super(message)
    this.name = 'RunError'
    this.raw = raw
  }
}

type Table = Record<string, unknown>

const isTable = (value: unknown): value is Table => typeof value === 'object' && value !== null && !Array.isArray(value)

const isNumber = (value: unknown): value is number => typeof value === 'number' && Number.isFinite(value)

const isText = (value: unknown): value is string => typeof value === 'string' && value !== ''

/**
 * Takes the table at `key` of `table`. A missing or wrong value is a fault that names `file` and the path of the key.
 */
const need = <T>(
  file: string,
  path: string,
  value: unknown,
  accept: (value: unknown) => value is T,
  fault: string,
): T => {
  if (value === undefined) {
    throw new RunError(`${file}: ${path} is missing`)
  }
  if (!accept(value)) {
    throw new RunError(`${file}: ${path} ${fault}`)
  }
  return value
}

const isPositive = (value: unknown): value is number => isNumber(value) && value > 0

const isCount = (value: unknown): value is number => isNumber(value) && Number.isInteger(value) && value > 0

const isCountOrNull = (value: unknown): value is number | null => value === null || isCount(value)

const isPercent = (value: unknown): value is number | null =>
  value === null || (isNumber(value) && value >= 0 && value <= 100)

const isConcurrency = (value: unknown): value is number =>
  isNumber(value) && Number.isInteger(value) && value >= 1 && value <= 8

const isFlagOrNumber = (value: unknown): value is number | boolean => typeof value === 'boolean' || isNumber(value)

/**
 * Reads `limits.groups`: undefined when absent or empty. A group is a list of one or more slot names, and a slot is in
 * one group at most.
 */
const readGroups = (file: string, limitsTable: Table): Record<string, readonly string[]> | undefined => {
  const value = limitsTable.groups
  if (value === undefined) {
    return undefined
  }
  const table = need(file, 'limits.groups', value, isTable, 'is not an object')
  const groups: Record<string, readonly string[]> = {}
  const owner = new Map<string, string>()
  for (const [name, list] of Object.entries(table)) {
    const slots = need(
      file,
      `limits.groups.${name}`,
      list,
      (v): v is string[] => Array.isArray(v) && v.length > 0 && v.every(isText),
      'is not a list of one or more slot names',
    )
    for (const slot of slots) {
      if (owner.has(slot)) {
        throw new RunError(`${file}: limits.groups puts the slot ${slot} in two groups`)
      }
      owner.set(slot, name)
    }
    groups[name] = slots
  }
  return Object.keys(groups).length === 0 ? undefined : groups
}

/**
 * Checks the text of a configuration file. `slotNames` are the slots of the manifest of the copy. Gives the
 * configuration, or throws a `RunError` that names the first key with a fault.
 */
export const parseConfig = (text: string, file: string, slotNames: () => Promise<readonly string[]>) => {
  let data: unknown
  try {
    data = JSON.parse(text)
  } catch {
    throw new RunError(`${file}: the text is not valid JSON`)
  }
  if (!isTable(data)) {
    throw new RunError(`${file}: the text is not a JSON object`)
  }
  const section = (key: string): Table => need(file, key, data[key], isTable, 'is not an object')
  const inner = <T>(table: Table, outer: string, key: string, accept: (v: unknown) => v is T, fault: string): T =>
    need(file, `${outer}.${key}`, table[key], accept, fault)

  const trial = need(file, 'trial', data.trial, isText, 'is not a text')
  const run = need(file, 'run', data.run, isNumber, 'is not a number')
  const pin = need(file, 'pin', data.pin, (v): v is string => isText(v) && isAbsolute(v), 'is not an absolute path')
  const gatewayPort = need(
    file,
    'gatewayPort',
    data.gatewayPort,
    (v): v is number => isNumber(v) && Number.isInteger(v) && v >= 1024 && v <= 65535,
    'is not a whole number from 1024 to 65535',
  )
  const limitsTable = section('limits')
  const groups = readGroups(file, limitsTable)
  const limits: RunLimits = {
    runUsd: inner(limitsTable, 'limits', 'runUsd', isPositive, 'is not a number above 0'),
    slotUsd: inner(limitsTable, 'limits', 'slotUsd', isPositive, 'is not a number above 0'),
    minutes: inner(limitsTable, 'limits', 'minutes', isPositive, 'is not a number above 0'),
    modelCalls: inner(limitsTable, 'limits', 'modelCalls', isCountOrNull, 'is not a whole number above 0 or null'),
    ...(groups === undefined ?
      {}
    : {
        groups,
        groupUsd: inner(limitsTable, 'limits', 'groupUsd', isPositive, 'is not a number above 0'),
      }),
  }
  const thresholdsTable = section('thresholds')
  const thresholds = {
    picture: inner(thresholdsTable, 'thresholds', 'picture', isPercent, 'is not a number from 0 to 100 or null'),
    animation: inner(thresholdsTable, 'thresholds', 'animation', isPercent, 'is not a number from 0 to 100 or null'),
    screenshot: inner(thresholdsTable, 'thresholds', 'screenshot', isPercent, 'is not a number from 0 to 100 or null'),
    set: inner(thresholdsTable, 'thresholds', 'set', isPercent, 'is not a number from 0 to 100 or null'),
  }
  const gatesTable = section('gates')
  const gates: Record<string, Record<string, number | boolean>> = {}
  for (const [check, settings] of Object.entries(gatesTable)) {
    const table = need(file, `gates.${check}`, settings, isTable, 'is not an object')
    gates[check] = {}
    for (const [name, value] of Object.entries(table)) {
      gates[check][name] = need(file, `gates.${check}.${name}`, value, isFlagOrNumber, 'is not a number or a flag')
    }
  }
  const judgeTable = section('judge')
  const judge = {
    samples:
      judgeTable.samples === undefined ?
        DEFAULT_JUDGE_SAMPLES
      : inner(judgeTable, 'judge', 'samples', isCount, 'is not a whole number above 0'),
    model: inner(judgeTable, 'judge', 'model', isText, 'is not a text'),
    checkModel: inner(judgeTable, 'judge', 'checkModel', isText, 'is not a text'),
    concurrency:
      judgeTable.concurrency === undefined ?
        DEFAULT_JUDGE_CONCURRENCY
      : inner(judgeTable, 'judge', 'concurrency', isConcurrency, 'is not a whole number from 1 to 8'),
  }
  const baseline =
    data.baseline === undefined ?
      false
    : need(file, 'baseline', data.baseline, (v): v is boolean => typeof v === 'boolean', 'is not true or false')
  const leakCheck =
    data.leakCheck === undefined ?
      'on'
    : need(file, 'leakCheck', data.leakCheck, (v): v is 'on' | 'off' => v === 'on' || v === 'off', 'is not on or off')
  const baselinePrompts =
    data.baselinePrompts === undefined ?
      undefined
    : need(
        file,
        'baselinePrompts',
        data.baselinePrompts,
        (v): v is string => isText(v) && isAbsolute(v),
        'is not an absolute path',
      )
  const designerModel = need(file, 'designerModel', data.designerModel, isText, 'is not a text')
  const agentModel =
    data.agentModel === undefined ?
      DEFAULT_AGENT_MODEL
    : need(file, 'agentModel', data.agentModel, isText, 'is not a text')
  const slots = need(
    file,
    'slots',
    data.slots,
    (v): v is readonly string[] | 'all' => v === 'all' || (Array.isArray(v) && v.every(isText)),
    'is not a list of slot names or all',
  )
  const config: RunConfig = {
    trial,
    run,
    pin,
    gatewayPort,
    limits,
    slots,
    thresholds,
    gates,
    judge,
    baseline,
    leakCheck,
    ...(baselinePrompts === undefined ? {} : { baselinePrompts }),
    designerModel,
    agentModel,
  }
  return {
    config,
    checkSlots: async (): Promise<void> => {
      const grouped = Object.values(limits.groups ?? {}).flat()
      if (slots === 'all' && grouped.length === 0) {
        return
      }
      const known = await slotNames()
      const unknown = slots === 'all' ? [] : slots.filter((name) => !known.includes(name))
      if (unknown.length > 0) {
        throw new RunError(`${file}: slots names no slot of the manifest: ${unknown.join(', ')}`)
      }
      const unknownGrouped = grouped.filter((name) => !known.includes(name))
      if (unknownGrouped.length > 0) {
        throw new RunError(`${file}: limits.groups names no slot of the manifest: ${unknownGrouped.join(', ')}`)
      }
    },
  }
}
