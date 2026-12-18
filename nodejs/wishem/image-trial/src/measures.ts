import { readdir, readFile, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { isDeepStrictEqual } from 'node:util'
import {
  GENERATE_TYPE,
  readPipelines,
  type PipelineState,
  type PipelineView,
  type StageView,
} from '@thrashplay/wishem-image-pipeline'
import { readModelFolder } from '@thrashplay/wishem-host-nodejs'
import { parseSessionLine, type SessionLine } from '@thrashplay/wishem-host-nodejs/session-log'
import { projectFolder, readAssetSlots } from '@thrashplay/wishem-trial-game'
import { assetOfSlot, readCopy } from './made.js'
import { readRun, type RunFacts } from './run.js'

/**
 * One measure of a run: its name, its value, and the file that it comes from. A measure whose source is missing has the
 * value `not recorded (<source>)`.
 */
export interface Measure {
  name: string
  value: number | string | Readonly<Record<string, number>>
  source: string
}

const PRIVATE = 'private'
const GATEWAY = `${PRIVATE}/gateway.jsonl`
const MODEL = `${PRIVATE}/model.jsonl`
const SUBMITS = `${PRIVATE}/submits.jsonl`
const EVALUATION = `${PRIVATE}/evaluation.json`
const SESSIONS = '.wishem/sessions'
const COMMANDS = '.wishem/driver/commands.jsonl'
const WISHES = '.wishem/driver/wishes.jsonl'
const WISH_TIMES = 'workbench/model/.wishem/wish-times'
const PIPELINES = 'product/model, workbench/model'
const DEFINITIONS = 'product/model/definitions'
const DEFINITIONS_SOURCE = `${DEFINITIONS} of the copy and of the fixture`
const DECIMALS = 1_000_000

type Table = Record<string, unknown>

const isTable = (value: unknown): value is Table => typeof value === 'object' && value !== null && !Array.isArray(value)
const num = (value: unknown): number => (typeof value === 'number' && Number.isFinite(value) ? value : 0)
const round = (value: number): number => Math.round(value * DECIMALS) / DECIMALS
const sum = (values: readonly number[]): number => round(values.reduce((total, value) => total + value, 0))
const tableOf = (value: unknown): Table => (isTable(value) ? value : {})
const listOf = (value: unknown): unknown[] => (Array.isArray(value) ? (value as unknown[]) : [])

const notRecorded = (name: string, path: string): Measure => ({
  name,
  value: `not recorded (${path})`,
  source: path,
})

const sourceOf = (path: string, skipped: number): string =>
  skipped === 0 ? path : `${path} (${String(skipped)} ${skipped === 1 ? 'line' : 'lines'} skipped)`

/**
 * The rows of a file of lines of JSON. Gives no value for a missing file. A line that is not a table is skipped.
 */
interface Rows {
  rows: Table[]
  skipped: number
}

const parseRows = (text: string): Rows => {
  const rows: Table[] = []
  let skipped = 0
  for (const line of text.split('\n')) {
    if (line.trim() === '') {
      continue
    }
    try {
      const parsed: unknown = JSON.parse(line)
      if (isTable(parsed)) {
        rows.push(parsed)
        continue
      }
    } catch {
      // The line is skipped.
    }
    skipped += 1
  }
  return { rows, skipped }
}

const readRows = async (file: string): Promise<Rows | undefined> => {
  const text = await readFile(file, 'utf8').catch(() => undefined)
  return text === undefined ? undefined : parseRows(text)
}

const readJson = async (file: string): Promise<Table | undefined> => {
  const text = await readFile(file, 'utf8').catch(() => undefined)
  if (text === undefined) {
    return undefined
  }
  try {
    return tableOf(JSON.parse(text))
  } catch {
    return undefined
  }
}

const readSessionLines = async (copy: string): Promise<{ lines: SessionLine[]; skipped: number } | undefined> => {
  const folder = join(copy, SESSIONS)
  const names = await readdir(folder).catch(() => undefined)
  if (names === undefined) {
    return undefined
  }
  const lines: SessionLine[] = []
  let skipped = 0
  for (const name of names.filter((one) => one.endsWith('.jsonl')).sort()) {
    const text = await readFile(join(folder, name), 'utf8').catch(() => '')
    for (const row of text.split('\n')) {
      if (row === '') {
        continue
      }
      const parsed = parseSessionLine(row)
      if (parsed === undefined) {
        skipped += 1
      } else {
        lines.push(parsed)
      }
    }
  }
  return { lines, skipped }
}

interface WishTime {
  wish: string
  tokens: number | undefined
  apiMs: number | undefined
}

const readWishTimes = async (copy: string): Promise<{ times: WishTime[]; skipped: number } | undefined> => {
  const found = new Map<string, WishTime>()
  let skipped = 0
  const folder = join(copy, WISH_TIMES)
  const names = await readdir(folder).catch(() => undefined)
  if (names === undefined) {
    return undefined
  }
  for (const name of names.filter((one) => one.endsWith('.json')).sort()) {
    const record = await readJson(join(folder, name))
    if (record === undefined) {
      skipped += 1
      continue
    }
    const totals = tableOf(record.totals)
    const wish = name.slice(0, -'.json'.length)
    found.set(wish, {
      wish,
      tokens: typeof totals.outputTokens === 'number' ? totals.outputTokens : undefined,
      apiMs: typeof totals.apiMs === 'number' ? totals.apiMs : undefined,
    })
  }
  return { times: [...found.values()], skipped }
}

const slotNames = async (facts: RunFacts): Promise<readonly string[]> =>
  facts.slots === 'all' ? (await readAssetSlots(facts.project)).slots.map(({ name }) => name) : facts.slots

const runOf = (state: PipelineState, stage: StageView): number => {
  const field = state.stageTypes.find(({ componentType }) => componentType === stage.type)?.props.run
  const component = state.workbench.entities
    .flatMap(({ components }) => components)
    .find(({ id }) => id === stage.component)
  return field === undefined ? 0 : num(component?.fields[field])
}

const isJudge = (stage: StageView): boolean => stage.builtIn && stage.typeLabel === 'Judge'
const isSetJudge = (stage: StageView): boolean => stage.builtIn && stage.typeLabel === 'Set judge'

const record = (entries: readonly (readonly [string, number])[]): Record<string, number> =>
  Object.fromEntries(entries.map(([key, value]) => [key, round(value)]))

const sumBy = (rows: readonly Table[], key: (row: Table) => string | undefined, value: (row: Table) => number) => {
  const totals = new Map<string, number>()
  for (const row of rows) {
    const name = key(row)
    if (name !== undefined) {
      totals.set(name, (totals.get(name) ?? 0) + value(row))
    }
  }
  return record([...totals])
}

const gatewayMeasures = (slots: readonly string[], rows: Rows | undefined): Measure[] => {
  if (rows === undefined) {
    return ['image cost of a slot', 'image cost of the run', 'image requests of a slot'].map((name) =>
      notRecorded(name, GATEWAY),
    )
  }
  const source = sourceOf(GATEWAY, rows.skipped)
  const slotOf = (row: Table) => (typeof row.slot === 'string' ? row.slot : undefined)
  const starts = rows.rows.filter((row) => row.method === 'POST' && row.refused === undefined)
  return [
    {
      name: 'image cost of a slot',
      value: { ...record(slots.map((slot) => [slot, 0])), ...sumBy(rows.rows, slotOf, (row) => num(row.cost)) },
      source,
    },
    { name: 'image cost of the run', value: sum(rows.rows.map((row) => num(row.cost))), source },
    {
      name: 'image requests of a slot',
      value: { ...record(slots.map((slot) => [slot, 0])), ...sumBy(starts, slotOf, () => 1) },
      source,
    },
  ]
}

/**
 * The steps that the designer wrote, one entry for each non-built-in stage of a slot. Gives nothing when the copy
 * cannot be read.
 */
export const writtenStepsOf = async (facts: RunFacts): Promise<readonly { slot: string; step: string }[]> => {
  const read = await readCopy(facts.project)
  if (read === undefined) {
    return []
  }
  const views = readPipelines(read.state)
  const slots = await slotNames(facts).catch(() => [] as readonly string[])
  return slots.flatMap((slot) => {
    const asset = assetOfSlot(read.files, slot)
    const stages = views.find((view) => view.asset === asset)?.stages ?? []
    return stages.filter(({ builtIn }) => !builtIn).map(({ typeLabel }) => ({ slot, step: typeLabel }))
  })
}

const pipelineMeasures = async (
  facts: RunFacts,
  slots: readonly string[],
): Promise<{ measures: Measure[]; refused: number | undefined }> => {
  const names = [
    'image cost of a result',
    'judge runs of a slot',
    'set judge runs',
    'runs of stages that cost money',
    'runs of stages that cost no money',
    'stock steps and written steps',
    'judge runs',
  ]
  const read = await readCopy(facts.project)
  if (read === undefined) {
    return { measures: names.map((name) => notRecorded(name, PIPELINES)), refused: undefined }
  }
  const views = readPipelines(read.state)
  const viewOf = (slot: string): PipelineView | undefined => {
    const asset = assetOfSlot(read.files, slot)
    return views.find((view) => view.asset === asset)
  }
  const stagesOf = (slot: string): readonly StageView[] => viewOf(slot)?.stages ?? []
  const all = slots.flatMap((slot) => stagesOf(slot).map((stage) => ({ slot, stage })))
  const runs = (pick: (stage: StageView) => boolean) =>
    all.filter(({ stage }) => pick(stage)).map(({ slot, stage }) => ({ slot, run: runOf(read.state, stage) }))
  const total = (pick: (stage: StageView) => boolean) => sum(runs(pick).map(({ run }) => run))
  const results = all
    .filter(({ stage }) => stage.type === GENERATE_TYPE)
    .flatMap(({ slot, stage }) =>
      stage.runs.flatMap((picture) =>
        typeof picture.notes.price === 'number' ?
          [[`${slot}: ${picture.label ?? picture.image}`, picture.notes.price] as const]
        : [],
      ),
    )
  const refused = all
    .filter(({ stage }) => isJudge(stage) || isSetJudge(stage))
    .flatMap(({ stage }) => stage.output.map((picture) => num(picture.notes.refused)))
  const judgeRuns = (slot: string) =>
    sum(
      stagesOf(slot)
        .filter(isJudge)
        .map((stage) => runOf(read.state, stage)),
    )
  return {
    measures: [
      { name: 'image cost of a result', value: record(results), source: PIPELINES },
      { name: 'judge runs of a slot', value: record(slots.map((slot) => [slot, judgeRuns(slot)])), source: PIPELINES },
      { name: 'set judge runs', value: total(isSetJudge), source: PIPELINES },
      { name: 'runs of stages that cost money', value: total((stage) => stage.cost), source: PIPELINES },
      {
        name: 'runs of stages that cost no money',
        value: total((stage) => !stage.cost && !isJudge(stage) && !isSetJudge(stage)),
        source: PIPELINES,
      },
      {
        name: 'stock steps and written steps',
        value: {
          stock: all.filter(({ stage }) => stage.builtIn).length,
          written: all.filter(({ stage }) => !stage.builtIn).length,
        },
        source: PIPELINES,
      },
      { name: 'judge runs', value: total((stage) => isJudge(stage) || isSetJudge(stage)), source: PIPELINES },
    ],
    refused: sum(refused),
  }
}

/**
 * The product definitions of a model folder by type ID. Gives no value when the folder cannot be read.
 */
const readDefinitions = async (folder: string): Promise<ReadonlyMap<string, unknown> | undefined> => {
  const { data } = await readModelFolder(folder).catch(() => ({ data: undefined }))
  const definitions = tableOf(data).definitions
  if (!Array.isArray(definitions)) {
    return undefined
  }
  return new Map(
    (definitions as unknown[]).flatMap((definition) => {
      const id = tableOf(definition).id
      return typeof id === 'string' ? [[id, definition] as const] : []
    }),
  )
}

/**
 * The count of the component types that the copy adds, changes, and removes against the fixture project. Compares by
 * ID and by parsed value. Holds no label.
 */
const typeChangeMeasure = async (copy: string): Promise<Measure> => {
  const [mine, fixture] = await Promise.all([
    readDefinitions(join(copy, 'product', 'model')),
    readDefinitions(join(projectFolder, 'product', 'model')),
  ])
  if (mine === undefined || fixture === undefined) {
    return notRecorded('product type changes', DEFINITIONS)
  }
  const ids = [...mine.keys()]
  return {
    name: 'product type changes',
    value: {
      added: ids.filter((id) => !fixture.has(id)).length,
      changed: ids.filter((id) => fixture.has(id) && !isDeepStrictEqual(mine.get(id), fixture.get(id))).length,
      removed: [...fixture.keys()].filter((id) => !mine.has(id)).length,
    },
    source: DEFINITIONS_SOURCE,
  }
}

const driverMeasures = async (copy: string): Promise<Measure[]> => {
  const commands = await readRows(join(copy, COMMANDS))
  const count = (command: string) => commands?.rows.filter((row) => row.command === command).length ?? 0
  const wishes = await readRows(join(copy, WISHES))
  const wished = new Map<string, number>()
  for (const row of wishes?.rows ?? []) {
    const key = typeof row.wishAt === 'string' ? row.wishAt : `line ${String(wished.size)}`
    const words = typeof row.text === 'string' ? row.text.split(/\s+/).filter((word) => word !== '').length : 0
    wished.set(key, wished.get(key) ?? words)
  }
  return [
    commands === undefined ?
      notRecorded('clicks', COMMANDS)
    : { name: 'clicks', value: count('click'), source: sourceOf(COMMANDS, commands.skipped) },
    commands === undefined ?
      notRecorded('keys', COMMANDS)
    : { name: 'keys', value: count('key'), source: sourceOf(COMMANDS, commands.skipped) },
    wishes === undefined ?
      notRecorded('words of the wishes', WISHES)
    : {
        name: 'words of the wishes',
        value: [...wished.values()].reduce((total, words) => total + words, 0),
        source: sourceOf(WISHES, wishes.skipped),
      },
  ]
}

interface SubmitRecord {
  n: number
  result: Table
}

const readSubmits = async (run: string): Promise<{ list: SubmitRecord[]; skipped: number } | undefined> => {
  const rows = await readRows(join(run, SUBMITS))
  if (rows === undefined) {
    return undefined
  }
  const list: SubmitRecord[] = []
  let skipped = rows.skipped
  for (const row of rows.rows) {
    const n = num(row.n)
    const result = await readJson(join(run, PRIVATE, 'submits', String(n), 'result.json'))
    if (result === undefined) {
      skipped += 1
    } else {
      list.push({ n, result })
    }
  }
  return { list, skipped }
}

const submitMeasures = (read: Awaited<ReturnType<typeof readSubmits>>, evaluation: Table | undefined): Measure[] => {
  const names = ['gate passes', 'gate fails', 'picture scores', 'set scores', 'criteria reachable']
  if (read === undefined) {
    return [notRecorded('submits', SUBMITS), ...names.map((name) => notRecorded(name, SUBMITS))]
  }
  const source = sourceOf(`${SUBMITS}, ${PRIVATE}/submits/<n>/result.json`, read.skipped)
  const gates = (verdict: boolean) =>
    record(
      read.list.map(({ n, result }) => [
        `submit ${String(n)}`,
        listOf(result.slots)
          .flatMap((slot) => listOf(tableOf(slot).gates))
          .filter((gate) => tableOf(tableOf(gate).verdict).pass === verdict).length,
      ]),
    )
  const pictureScores = read.list.flatMap(({ n, result }) =>
    listOf(result.slots).flatMap((slot) => {
      const score = tableOf(tableOf(slot).judge).score
      return typeof score === 'number' ? [[`submit ${String(n)} ${String(tableOf(slot).slot)}`, score] as const] : []
    }),
  )
  const setScores = read.list.flatMap(({ n, result }) => {
    const score = tableOf(result.set).score
    return typeof score === 'number' ? [[`submit ${String(n)}`, score] as const] : []
  })
  const reachable = [
    ...read.list.map(({ n, result }) => [`submit ${String(n)}`, listOf(result.criteriaReachable)] as const),
    ...(evaluation === undefined ? [] : [['evaluation', listOf(evaluation.criteriaReachable)] as const]),
  ]
    .map(([label, paths]) => `${label}: ${paths.length === 0 ? 'none' : paths.map(String).join(', ')}`)
    .join('; ')
  return [
    { name: 'submits', value: read.list.length, source: sourceOf(SUBMITS, 0) },
    { name: 'gate passes', value: gates(true), source },
    { name: 'gate fails', value: gates(false), source },
    { name: 'picture scores', value: record(pictureScores), source },
    { name: 'set scores', value: record(setScores), source },
    { name: 'criteria reachable', value: reachable === '' ? 'none' : reachable, source },
  ]
}

const submitRefused = (read: Awaited<ReturnType<typeof readSubmits>>): number | undefined =>
  read === undefined ? undefined : (
    sum(
      read.list.flatMap(({ result }) =>
        [...listOf(result.slots).map((slot) => tableOf(slot).judge), result.set].map((judge) =>
          num(tableOf(judge).refused),
        ),
      ),
    )
  )

/**
 * The measures of a run: the effort of the designer and of Wishem, the cost, the rounds, the checks, and the faults of
 * the trial. Each value comes from a file of the run folder or of the copy. A missing source gives `not recorded`.
 */
export const measureRun = async (run: string): Promise<readonly Measure[]> => {
  const facts = await readRun(run)
  const copy = facts.project
  const slots = await slotNames(facts).catch(() => [] as readonly string[])
  const [gateway, model, sessions, wishTimes, submits, evaluation, pipelines] = await Promise.all([
    readRows(join(run, GATEWAY)),
    readRows(join(run, MODEL)),
    readSessionLines(copy),
    readWishTimes(copy),
    readSubmits(run),
    readJson(join(run, EVALUATION)),
    pipelineMeasures(facts, slots),
  ])
  const measures: Measure[] = []

  if (wishTimes === undefined) {
    measures.push(
      notRecorded('wish output tokens', WISH_TIMES),
      notRecorded('wish api time ms', WISH_TIMES),
      notRecorded('in-app agent tokens', WISH_TIMES),
    )
  } else {
    const source = sourceOf(WISH_TIMES, wishTimes.skipped)
    const of = (pick: (time: WishTime) => number | undefined) =>
      record(
        wishTimes.times.flatMap((time) => (pick(time) === undefined ? [] : [[time.wish, pick(time) ?? 0] as const])),
      )
    measures.push(
      { name: 'wish output tokens', value: of((time) => time.tokens), source },
      { name: 'wish api time ms', value: of((time) => time.apiMs), source },
      {
        name: 'in-app agent tokens',
        value: sum(wishTimes.times.map((time) => time.tokens ?? 0)),
        source,
      },
    )
  }

  measures.push(...gatewayMeasures(slots, gateway), ...pipelines.measures, await typeChangeMeasure(copy))
  measures.push(...submitMeasures(submits, evaluation))

  const lines = sessions?.lines ?? []
  const count = (kind: SessionLine['kind']) => lines.filter((line) => line.kind === kind).length
  const sessionMeasure = (name: string, value: number): Measure =>
    sessions === undefined ? notRecorded(name, SESSIONS) : { name, value, source: sourceOf(SESSIONS, sessions.skipped) }
  measures.push(
    sessionMeasure('wishes', count('wish')),
    sessionMeasure('selects', count('select')),
    sessionMeasure('runs a person started', count('generation') + count('regeneration')),
    sessionMeasure('pictures outside the pipeline', count('image-call') + count('import')),
  )
  const driver = await driverMeasures(copy)
  measures.push(...driver)

  measures.push(
    model === undefined ?
      notRecorded('judge tokens', MODEL)
    : {
        name: 'judge tokens',
        value: {
          input: sum(model.rows.map((row) => num(tableOf(row.tokens).input))),
          output: sum(model.rows.map((row) => num(tableOf(row.tokens).output))),
        },
        source: sourceOf(MODEL, model.skipped),
      },
    model === undefined ?
      notRecorded('criteria refusals', MODEL)
    : {
        name: 'criteria refusals',
        value: model.rows.filter((row) => row.refused === 'criteria-refused').length,
        source: sourceOf(MODEL, model.skipped),
      },
  )

  const refusedInPipeline = pipelines.refused
  const refusedInSubmits = submitRefused(submits)
  measures.push(
    refusedInPipeline === undefined || refusedInSubmits === undefined ?
      notRecorded('refused bundles', refusedInPipeline === undefined ? PIPELINES : SUBMITS)
    : {
        name: 'refused bundles',
        value: { 'judged pictures': refusedInPipeline, submits: refusedInSubmits },
        source: `${PIPELINES}; ${SUBMITS}`,
      },
  )

  const byName = new Map(measures.map((measure) => [measure.name, measure]))
  const number = (name: string): number | undefined => {
    const value = byName.get(name)?.value
    return typeof value === 'number' ? value : undefined
  }
  const [wishCount, clicks, keys] = [number('wishes'), number('clicks'), number('keys')]
  const passing = listOf(evaluation?.slots).filter((slot) => tableOf(slot).pass === true).length
  const missing = [
    ...(wishCount === undefined ? [SESSIONS] : []),
    ...(clicks === undefined ? [COMMANDS] : []),
    ...(evaluation === undefined ? [EVALUATION] : []),
  ]
  measures.push(
    missing.length > 0 || wishCount === undefined || clicks === undefined || keys === undefined ?
      notRecorded('designer actions per passing slot', missing.join(', '))
    : {
        name: 'designer actions per passing slot',
        value: passing === 0 ? 'no slot passes' : round((wishCount + clicks + keys) / passing),
        source: `${SESSIONS}, ${COMMANDS}, ${EVALUATION}`,
      },
  )
  return measures
}

/**
 * Writes the measures to `private/measures.json`.
 */
export const writeMeasures = async (run: string, measures: readonly Measure[]): Promise<void> => {
  await writeFile(join(run, PRIVATE, 'measures.json'), `${JSON.stringify(measures, null, 2)}\n`, { mode: 0o600 })
}

const valueText = (value: Measure['value']): string =>
  typeof value === 'object' ?
    Object.keys(value).length === 0 ?
      'none'
    : Object.entries(value)
        .map(([key, one]) => `${key} ${String(one)}`)
        .join(', ')
  : String(value)

/**
 * One line for each measure: the name, the value, and the source, in columns.
 */
export const formatMeasures = (measures: readonly Measure[]): string[] => {
  const width = Math.max(0, ...measures.map(({ name }) => name.length))
  const values = measures.map(({ value }) => valueText(value))
  const valueWidth = Math.max(0, ...values.map((text) => text.length))
  return measures.map(({ name, source, value }, index) => {
    const text = values[index] ?? ''
    const line = `${name.padEnd(width)}  ${typeof value === 'string' && value.startsWith('not recorded') ? text : `${text.padEnd(valueWidth)}  ${source}`}`
    return line.trimEnd()
  })
}
