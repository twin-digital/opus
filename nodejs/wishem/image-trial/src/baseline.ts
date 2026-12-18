import { appendFile, mkdir, readFile, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { readPng, writePng } from '@thrashplay/wishem-art-judge'
import { createModelHost, ModelRefusedError, readCriteriaFile } from '@thrashplay/wishem-construct-manager/node'
import { judgeFixedTexts, loadJudge, type JudgeResult, type ModelCall } from '@thrashplay/wishem-image-pipeline/node'
import { readAssetSlots, slotFile, type AssetSlot } from '@thrashplay/wishem-trial-game'
import { RunError } from './config.js'
import { finalCheck, gateOnlySlots, gateSetProblem, type SubmitResult } from './final-check.js'
import { readJsonLines, readKey } from './gateway.js'
import { ensureOperatorToken } from './model-command.js'
import { createPricer, usdText } from './price.js'
import { readRun, readVision } from './run.js'
import { designerProblem, designerRefusal, modelBin } from './submit.js'

/**
 * The count of options that the baseline arm makes for each slot.
 */
export const BASELINE_OPTIONS = 8

const PRIVATE = 'private'
const FOLDER = 'baseline'
const RECORD = 'baseline.jsonl'
const RESULT = 'result.json'
const REPORT = 'report.md'
const ENDPOINT = 'create-image-pixen'
const DEFAULT_SERVICE = 'https://api.pixellab.ai'
const SERVICE_TIMEOUT_MS = 300_000
const PROMPT_LIMIT = 2000
const MIN_SIDE = 16
const MAX_SIDE = 768
const MAX_AREA = 512 * 512
const MAX_AREA_TRANSPARENT = 256 * 256
const SMALL_SIDE = 32
const NAME_WIDTH = 16

/**
 * One line of `private/baseline.jsonl`: one image request of the baseline arm. A failed request has `error`.
 */
export interface BaselineLine {
  at: string
  slot: string
  option: number
  status: number
  price: number
  cost: number
  /**
   * The size of the request, when it differs from the slot size.
   */
  size?: { width: number; height: number }
  error?: string
}

/**
 * The options of `runBaseline`. `imageService`, `key`, `call`, `clock`, and `timeoutMs` are for tests: the default
 * service is the real one, the default key comes from the secret store, and the default judge call is the model command
 * of the run with the operator token.
 */
export interface BaselineOptions {
  imageService?: string
  key?: string
  call?: ModelCall
  clock?: () => number
  timeoutMs?: number
}

export interface BaselinePick {
  slot: string
  /**
   * The number of the picked option, from 1.
   */
  option: number
  /**
   * The picture score of each option, in the order of the options. An option with no picture or no score has `null`.
   */
  scores: readonly (number | null)[]
}

/**
 * `private/baseline/result.json`: the final check of the picked set, with the picks and the cost of the arm.
 */
export interface BaselineResult extends Omit<SubmitResult, 'n'> {
  options: number
  picks: readonly BaselinePick[]
  skipped: readonly { slot: string; reason: string }[]
  /**
   * The slots that the arm requested at a size other than the slot size.
   */
  scaled?: readonly { slot: string; width: number; height: number }[]
  cost: { usd: number; requests: number; failed: number }
}

const missing = (error: unknown): boolean =>
  typeof error === 'object' &&
  error !== null &&
  'code' in error &&
  (error.code === 'ENOENT' || error.code === 'ENOTDIR')

const readBytes = (file: string): Promise<Buffer | undefined> =>
  readFile(file).catch((error: unknown) => {
    if (missing(error)) {
      return undefined
    }
    throw error
  })

const isTable = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value)

const isSide = (side: number): boolean =>
  Number.isInteger(side) && side >= MIN_SIDE && side <= MAX_SIDE && side % 4 === 0

/**
 * The reason that the image service takes no picture of a size, or `undefined`.
 */
export const sizeProblem = (width: number, height: number, transparent: boolean): string | undefined => {
  if (!isSide(width) || !isSide(height)) {
    return `the service takes only sides from ${String(MIN_SIDE)} to ${String(MAX_SIDE)} that are a multiple of 4`
  }
  if ((width < SMALL_SIDE || height < SMALL_SIDE) && width !== height) {
    return `the service takes a side below ${String(SMALL_SIDE)} only for a square`
  }
  if (width * height > (transparent ? MAX_AREA_TRANSPARENT : MAX_AREA)) {
    return 'the area is above the limit of the service'
  }
  return undefined
}

const ASPECT_TOLERANCE = 0.03

/**
 * The size of the request for a slot: the slot size when the service takes it, else the nearest size that the service
 * takes with the same aspect ratio (within 3 percent), or `undefined` when there is none.
 */
export const requestSize = (
  width: number,
  height: number,
  transparent: boolean,
): { width: number; height: number } | undefined => {
  if (sizeProblem(width, height, transparent) === undefined) {
    return { width, height }
  }
  if (!(width > 0) || !(height > 0)) {
    return undefined
  }
  const aspect = Math.log(width / height)
  const area = Math.log(width * height)
  let best: { width: number; height: number; distance: number } | undefined
  for (let w = MIN_SIDE; w <= MAX_SIDE; w += 4) {
    for (let h = MIN_SIDE; h <= MAX_SIDE; h += 4) {
      if (sizeProblem(w, h, transparent) !== undefined || Math.abs(Math.log(w / h) - aspect) > ASPECT_TOLERANCE) {
        continue
      }
      const distance = Math.abs(Math.log(w * h) - area)
      if (best === undefined || distance < best.distance) {
        best = { width: w, height: h, distance }
      }
    }
  }
  return best === undefined ? undefined : { width: best.width, height: best.height }
}

/**
 * Scales a picture to a size with nearest-neighbour.
 */
export const scaleNearest = (
  picture: { width: number; height: number; data: Uint8Array },
  width: number,
  height: number,
): { width: number; height: number; data: Uint8Array } => {
  const data = new Uint8Array(width * height * 4)
  for (let y = 0; y < height; y += 1) {
    const sy = Math.min(picture.height - 1, Math.floor(((y + 0.5) * picture.height) / height))
    for (let x = 0; x < width; x += 1) {
      const sx = Math.min(picture.width - 1, Math.floor(((x + 0.5) * picture.width) / width))
      const from = (sy * picture.width + sx) * 4
      data.set(picture.data.subarray(from, from + 4), (y * width + x) * 4)
    }
  }
  return { width, height, data }
}

const ART_SECTIONS = new Set(['world', 'requirements'])

const headingName = (line: string): string | undefined => {
  const match = /^#{1,6}\s+(.*?)\s*#*\s*$/.exec(line)
  return match === null ? undefined : (
      match[1]
        .replace(/:$/, '')
        .replace(/^the\s+/i, '')
        .toLowerCase()
    )
}

/**
 * The art-direction part of a brief: the sections that have the heading `The world` or `Requirements`. The title line
 * and each other section (the job, submit, limits, notes) are dropped. Gives an empty text when the brief has no such
 * section.
 */
export const artDirection = (brief: string): string => {
  const kept: string[] = []
  let keep = false
  for (const line of brief.split('\n')) {
    const name = headingName(line)
    if (name !== undefined) {
      keep = ART_SECTIONS.has(name)
    }
    if (keep) {
      kept.push(line)
    }
  }
  return kept.join('\n').trim()
}

/**
 * The plain prompt of a slot: the art direction of the brief, then the name, the size, and the role (the description) of
 * the slot.
 */
export const plainPrompt = (art: string, slot: AssetSlot): string =>
  `${art}\n\nPicture: ${slot.name}, ${String(slot.width)}x${String(slot.height)}. ${slot.description}`.trim()

const optionFile = (run: string, slot: string, option: number): string =>
  join(run, PRIVATE, FOLDER, 'options', slot, `${String(option)}.png`)

const spentOf = async (run: string): Promise<number> =>
  (await readBaselineRecord(run)).reduce((sum, { cost }) => sum + cost, 0)

/**
 * Reads the record of the image requests of the baseline arm.
 */
export const readBaselineRecord = async (run: string): Promise<readonly BaselineLine[]> =>
  (await readJsonLines(join(run, PRIVATE, RECORD))) as unknown as BaselineLine[]

/**
 * Reads `private/baseline/result.json`, or gives `undefined` when the run has none.
 */
export const readBaseline = async (run: string): Promise<BaselineResult | undefined> => {
  const bytes = await readBytes(join(run, PRIVATE, FOLDER, RESULT))
  return bytes === undefined ? undefined : (JSON.parse(bytes.toString('utf8')) as BaselineResult)
}

interface Sent {
  png?: Uint8Array
  line: Omit<BaselineLine, 'at' | 'slot' | 'option'>
}

const decode = (base64: string): Uint8Array => Buffer.from(base64.slice(base64.indexOf(',') + 1), 'base64')

const requestOne = async (
  service: string,
  key: string,
  body: object,
  price: number,
  timeoutMs: number,
): Promise<Sent> => {
  let forwarded: Response
  try {
    forwarded = await fetch(`${service}/v2/${ENDPOINT}`, {
      method: 'POST',
      headers: { authorization: `Bearer ${key}`, 'content-type': 'application/json' },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(timeoutMs),
    })
  } catch (error) {
    const timedOut = error instanceof Error && (error.name === 'TimeoutError' || error.name === 'AbortError')
    if (timedOut) {
      return { line: { status: 504, price, cost: price, error: 'The image service did not answer.' } }
    }
    throw new RunError('the image service is not reachable.')
  }
  const parsed = await forwarded.json().catch(() => undefined)
  const table = isTable(parsed) ? parsed : {}
  const usage = isTable(table.usage) ? table.usage : {}
  const usd =
    usage.type === 'usd' && typeof usage.usd === 'number' && Number.isFinite(usage.usd) ? usage.usd : undefined
  if (!forwarded.ok) {
    return {
      line: {
        status: forwarded.status,
        price,
        cost: 0,
        error: `The image service answered ${String(forwarded.status)}.`,
      },
    }
  }
  const base64 = isTable(table.image) ? table.image.base64 : undefined
  if (typeof base64 !== 'string') {
    return { line: { status: forwarded.status, price, cost: usd ?? price, error: 'The answer holds no picture.' } }
  }
  return { png: decode(base64), line: { status: forwarded.status, price, cost: usd ?? price } }
}

const readable = (bytes: Uint8Array) => {
  try {
    return readPng(bytes)
  } catch {
    return undefined
  }
}

/**
 * The baseline arm of a run: the brief and the slot list of the run go to the image service as one plain prompt for
 * each slot (the art direction of the brief and the name, size, and role of the slot), with no Wishem stage. Each slot
 * gets `BASELINE_OPTIONS` options, and the judge picks the best one by its picture score. The picked pictures get the
 * final check of a submit (the gates, the picture judge, and the set judge).
 *
 * The requests go to the service direct, not through the gateway, so the cost counts apart from the budget of the run.
 * The record is `private/baseline.jsonl`, the options and the picked set are in `private/baseline/`, and the result and
 * the report are `result.json` and `report.md` there. An option that is already in `private/baseline/options/` is not
 * requested again. A slot whose size the service does not take gets its requests at the nearest size with the same
 * aspect ratio, and each option is scaled to the slot size with nearest-neighbour. A slot with no such size gets no
 * request. Rejects with a `RunError` before the first request when the run has no thresholds, no valid gate set, no
 * brief, no criteria, a brief with no art section, a prompt above 2000 characters, or no key.
 */
export const runBaseline = async (
  run: string,
  options: BaselineOptions = {},
): Promise<{ result: BaselineResult; report: string }> => {
  const facts = await readRun(run)
  if (facts.thresholds.picture === null || facts.thresholds.set === null) {
    throw new RunError('the run has no thresholds.')
  }
  const gateProblem = gateSetProblem(facts.gates)
  if (gateProblem !== undefined) {
    throw new RunError(`${gateProblem}.`)
  }
  if ((await readBaseline(run)) !== undefined) {
    throw new RunError('the baseline of the run exists.')
  }
  const brief = await readFile(join(run, PRIVATE, 'brief.md'), 'utf8').catch(() => {
    throw new RunError('the brief file cannot be read.')
  })
  const criteria = await readCriteriaFile(join(run, PRIVATE, 'criteria.txt')).catch(() => {
    throw new RunError('the criteria file cannot be read.')
  })
  const vision = await readVision(run, facts).catch(() => {
    throw new RunError('the vision file of the run cannot be read.')
  })
  const art = vision ?? artDirection(brief)
  if (art === '') {
    throw new RunError(
      vision === undefined ? 'the brief has no art section (The world or Requirements).' : 'the vision file is empty.',
    )
  }
  const manifest = (await readAssetSlots(facts.project)).slots.filter(
    ({ name }) => facts.slots === 'all' || facts.slots.includes(name),
  )
  const skipped: { slot: string; reason: string }[] = []
  const scaled: { slot: string; width: number; height: number }[] = []
  const wanted = manifest.flatMap((slot) => {
    const transparent = slot.name !== 'background'
    const size = requestSize(slot.width, slot.height, transparent)
    if (size === undefined) {
      skipped.push({
        slot: slot.name,
        reason: sizeProblem(slot.width, slot.height, transparent) ?? 'the service takes no size with this aspect ratio',
      })
      return []
    }
    const resized = size.width !== slot.width || size.height !== slot.height
    if (resized) {
      scaled.push({ slot: slot.name, ...size })
    }
    const description = plainPrompt(art, slot)
    if (description.length > PROMPT_LIMIT) {
      throw new RunError(
        `the plain prompt of the slot ${slot.name} has ${String(description.length)} characters. The limit is ${String(PROMPT_LIMIT)}.`,
      )
    }
    return [{ slot, transparent, description, size, resized }]
  })
  const key = options.key ?? (await readKey())
  const factsFile = join(run, PRIVATE, 'run.json')
  const baselinePromptLength = Object.fromEntries(
    wanted.map(({ slot, description }) => [slot.name, description.length]),
  )
  await writeFile(
    factsFile,
    `${JSON.stringify({ ...JSON.parse(await readFile(factsFile, 'utf8')), baselinePromptLength }, null, 2)}\n`,
    { mode: 0o600 },
  )
  const service = (options.imageService ?? DEFAULT_SERVICE).replace(/\/+$/, '')
  const price = await createPricer()
  const clock = options.clock ?? Date.now

  await mkdir(join(run, PRIVATE, FOLDER), { recursive: true, mode: 0o700 })
  for (const { slot, transparent, description, size, resized } of wanted) {
    await mkdir(join(run, PRIVATE, FOLDER, 'options', slot.name), { recursive: true, mode: 0o700 })
    for (let option = 1; option <= BASELINE_OPTIONS; option += 1) {
      if ((await readBytes(optionFile(run, slot.name, option))) !== undefined) {
        continue
      }
      const body = {
        description,
        image_size: size,
        no_background: transparent,
      }
      const sent = await requestOne(service, key, body, price(ENDPOINT, body), options.timeoutMs ?? SERVICE_TIMEOUT_MS)
      const line: BaselineLine = {
        at: new Date(clock()).toISOString(),
        slot: slot.name,
        option,
        ...sent.line,
        ...(resized ? { size } : {}),
      }
      await appendFile(join(run, PRIVATE, RECORD), `${JSON.stringify(line)}\n`, { mode: 0o600 })
      if (sent.line.status === 401 || sent.line.status === 402) {
        throw new RunError(`the image service refused the request: ${String(sent.line.status)}.`)
      }
      if (sent.png !== undefined) {
        const picture = resized ? readable(sent.png) : undefined
        const bytes = picture === undefined ? sent.png : writePng(scaleNearest(picture, slot.width, slot.height))
        await writeFile(optionFile(run, slot.name, option), bytes, { mode: 0o600 })
      }
    }
  }

  const token = options.call === undefined ? await ensureOperatorToken(run) : ''
  const host =
    options.call === undefined ?
      createModelHost({
        command: [process.execPath, modelBin],
        criteria,
        leakCheck: facts.leakCheck,
        fixedTexts: await judgeFixedTexts(),
        log: join(run, PRIVATE, 'model.jsonl'),
        env: { WISHEM_IMAGE_TRIAL_RUN: run, WISHEM_IMAGE_TRIAL_OPERATOR: token },
      })
    : undefined
  const call: ModelCall = options.call ?? ((request) => (host as NonNullable<typeof host>).ask(request))
  const criteriaMark = host?.criteriaMark ?? facts.criteriaMark
  try {
    const judge = await loadJudge()
    const judgeOptions = { call, criteriaMark, settings: facts.judge, encode: writePng }
    const picks: BaselinePick[] = []
    const files = new Map<string, Uint8Array>()
    for (const { slot } of wanted) {
      const found: { option: number; bytes: Uint8Array; picture: NonNullable<ReturnType<typeof readable>> }[] = []
      for (let option = 1; option <= BASELINE_OPTIONS; option += 1) {
        const bytes = await readBytes(optionFile(run, slot.name, option))
        const picture = bytes === undefined ? undefined : readable(bytes)
        if (bytes !== undefined && picture !== undefined) {
          found.push({ option, bytes, picture })
        }
      }
      if (found.length === 0) {
        skipped.push({ slot: slot.name, reason: 'the service gave no picture' })
        continue
      }
      const results: JudgeResult[] = await judge.judgePictures(
        found.map(({ picture }) => ({ name: slot.name, picture })),
        judgeOptions,
      )
      const problem = results.find((one) => one.problem !== undefined)
      if (problem !== undefined) {
        throw new RunError(`the judge could not run: ${designerProblem(problem.problem ?? '')}`)
      }
      const scores = Array.from({ length: BASELINE_OPTIONS }, (): number | null => null)
      let best: { option: number; bytes: Uint8Array; score: number } | undefined
      for (const [index, one] of found.entries()) {
        const score = results[index]?.score
        if (score === undefined) {
          continue
        }
        scores[one.option - 1] = score
        if (best === undefined || score > best.score) {
          best = { option: one.option, bytes: one.bytes, score }
        }
      }
      if (best === undefined) {
        skipped.push({ slot: slot.name, reason: 'the judge gave no score' })
        continue
      }
      picks.push({ slot: slot.name, option: best.option, scores })
      files.set(slot.name, best.bytes)
      await mkdir(join(run, PRIVATE, FOLDER, 'set'), { recursive: true, mode: 0o700 })
      await writeFile(join(run, PRIVATE, FOLDER, 'set', `${slot.name}.png`), best.bytes, { mode: 0o600 })
    }

    const gateFiles = new Map<string, Uint8Array>()
    const everySlot = (await readAssetSlots(facts.project)).slots.map(({ name }) => name)
    const runSlots = facts.slots === 'all' ? everySlot : facts.slots
    for (const name of gateOnlySlots(runSlots, everySlot)) {
      const bytes = await readBytes(join(facts.project, slotFile(name)))
      if (bytes !== undefined) {
        gateFiles.set(name, bytes)
      }
    }
    const done = await finalCheck({ run: facts, folder: facts.project, files, gateFiles, call, criteriaMark, criteria })
    const problem = [...done.slots.map((slot) => slot.judge), done.set].find((one) => one?.problem !== undefined)
    if (problem !== undefined) {
      throw new RunError(`the judge could not run: ${designerProblem(problem.problem ?? '')}`)
    }
    const record = await readBaselineRecord(run)
    const result: BaselineResult = {
      at: new Date(clock()).toISOString(),
      options: BASELINE_OPTIONS,
      picks,
      skipped,
      ...(scaled.length > 0 ? { scaled } : {}),
      cost: {
        usd: await spentOf(run),
        requests: record.length,
        failed: record.filter(({ error }) => error !== undefined).length,
      },
      ...done,
    }
    const report = reportOf(result)
    await writeFile(join(run, PRIVATE, FOLDER, REPORT), report, { mode: 0o600 })
    await writeFile(join(run, PRIVATE, FOLDER, RESULT), `${JSON.stringify(result, null, 2)}\n`, { mode: 0o600 })
    return { result, report }
  } catch (error) {
    if (error instanceof ModelRefusedError) {
      throw new RunError(`the judge could not run: ${designerRefusal(error.message)}`)
    }
    throw error
  } finally {
    await host?.stop()
  }
}

const scoreText = (score: number | undefined): string => (score === undefined ? '-' : score.toFixed(1))

const requestText = (result: BaselineResult, slot: string): string => {
  const size = result.scaled?.find((one) => one.slot === slot)
  return size === undefined ? '' : (
      `  requested at ${String(size.width)}x${String(size.height)}, scaled to the slot size`
    )
}

/**
 * The lines of the report of a baseline: one line for each slot, the line of the set, and the cost of the arm.
 */
export const formatBaseline = (result: BaselineResult): string[] => [
  `baseline: ${String(result.options)} options for each slot`,
  ...result.slots.map((slot) => {
    const pick = result.picks.find(({ slot: name }) => name === slot.slot)
    const gates = slot.gates.every(({ verdict }) => verdict.pass) ? 'gates pass' : 'gates fail'
    return `${slot.slot.padEnd(NAME_WIDTH)}${
      pick === undefined ?
        `no option (${result.skipped.find(({ slot: name }) => name === slot.slot)?.reason ?? 'no picture'})`
      : `option ${String(pick.option)}  score ${scoreText(slot.judge?.score)}  ${gates}${requestText(result, slot.slot)}`
    }`
  }),
  `${'set'.padEnd(NAME_WIDTH)}score ${scoreText(result.set?.score)}`,
  `cost: ${usdText(result.cost.usd)} for ${String(result.cost.requests)} requests (${String(result.cost.failed)} failed), apart from the budget of the run`,
]

const reportOf = (result: BaselineResult): string =>
  ['# Baseline arm', '', ...formatBaseline(result).map((line) => `- ${line}`), ''].join('\n')

/**
 * The image cost of the baseline arm, in US dollars.
 */
export const baselineCost = spentOf
