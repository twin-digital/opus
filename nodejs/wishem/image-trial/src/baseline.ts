import { appendFile, mkdir, readFile, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { readPng, writePng } from '@thrashplay/wishem-art-judge'
import { createModelHost, ModelRefusedError, readCriteriaFile } from '@thrashplay/wishem-construct-manager/node'
import { judgeFixedTexts, loadJudge, type JudgeResult, type ModelCall } from '@thrashplay/wishem-image-pipeline/node'
import {
  readAssetSlots,
  slotFile,
  type AssetSlot,
  type SlotAnimation,
  type SlotFloor,
} from '@thrashplay/wishem-trial-game'
import { RunError } from './config.js'
import { writeContactSheets } from './sheet.js'
import { finalCheck, gateOnlySlots, gateSetProblem, type SubmitResult } from './final-check.js'
import { readJsonLines, readKey } from './gateway.js'
import { createJudgeCache } from './judge-cache.js'
import { ensureOperatorToken } from './model-command.js'
import { createPricer, usdText, type Pricer } from './price.js'
import { hasOneShape } from './one-shape.js'
import { readRun } from './run.js'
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
const PLAIN: BaselineEndpoint = 'create-image-pixen'
const ANIMATE = 'animate-with-text-v3' as const
const TILESET = 'create-tileset' as const

/**
 * The price in US dollars of one tileset of the mode `standard`: one generation. The service gives no dollar amount for
 * a generation. A generation costs about 0.0082 US dollars (10 generations of `generate-image-v2` cost about 0.082).
 */
export const STANDARD_TILESET_USD = 0.0082

const DETAIL_LENGTH = 300
const TILE_SIDES = [16, 32, 64]
const TILE_SIDE_REASON = 'the tileset endpoint takes only tiles of 16, 32, or 64 pixels'
const FLOOR_UNIT = 'floor'
const CORNER_NAMES = ['NW', 'NE', 'SW', 'SE'] as const
const DEFAULT_JOB_WAIT_MS = 5000
const FRAMES = 4
const DEFAULT_SERVICE = 'https://api.pixellab.ai'
const SERVICE_TIMEOUT_MS = 300_000
const PROMPT_LIMIT = 2000

/**
 * The reason that the record gives for a first frame with more than one shape.
 */
export const ONE_SHAPE_REASON = 'one-shape'
const ONE_SHAPE_ANIMATIONS: readonly string[] = ['enemy-a', 'enemy-b', 'enemy-c']
const MIN_SIDE = 16
const MAX_SIDE = 768
const MAX_AREA = 512 * 512
const MAX_AREA_TRANSPARENT = 256 * 256
const SMALL_SIDE = 32
const NAME_WIDTH = 16

/**
 * The image service endpoint of a request of the baseline arm.
 */
export type BaselineEndpoint = 'create-image-pixen' | 'animate-with-text-v3' | 'create-tileset'

/**
 * One line of `private/baseline.jsonl`: one image request of the baseline arm. A failed request has `error`.
 */
export interface BaselineLine {
  at: string
  /**
   * The unit: a slot, an animation name, or `floor`.
   */
  slot: string
  option: number
  /**
   * Absent in a record made before trial 2: `create-image-pixen`.
   */
  endpoint?: BaselineEndpoint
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
  /**
   * The wait between two reads of a background job. Default 5000.
   */
  jobWaitMs?: number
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
  /**
   * The endpoint of an animation or floor slot. Absent for a plain slot.
   */
  via?: typeof ANIMATE | typeof TILESET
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

/**
 * The prompts file that `baselinePrompts` of the run config names: `groups` gives one full prompt for each slot group of
 * `limits.groups`, and `tileset` gives the prompts `lower`, `upper`, and `transition` of the floor.
 */
export interface BaselinePrompts {
  groups: Readonly<Record<string, unknown>>
  tileset: Readonly<Record<string, unknown>>
}

/**
 * Reads the prompts file. Throws a `RunError` for a file that cannot be read or is not a JSON object.
 */
export const readBaselinePrompts = async (file: string | undefined): Promise<BaselinePrompts> => {
  if (file === undefined) {
    throw new RunError('the run config has no baselinePrompts file.')
  }
  const text = await readFile(file, 'utf8').catch(() => {
    throw new RunError('the baseline prompts file cannot be read.')
  })
  let data: unknown
  try {
    data = JSON.parse(text)
  } catch {
    throw new RunError('the baseline prompts file is not valid JSON.')
  }
  if (!isTable(data)) {
    throw new RunError('the baseline prompts file is not a JSON object.')
  }
  return { groups: isTable(data.groups) ? data.groups : {}, tileset: isTable(data.tileset) ? data.tileset : {} }
}

/**
 * The prompt `value` of `name`: a text of 1 to 2000 characters. Throws a `RunError` for another value.
 */
export const checkedPrompt = (name: string, value: unknown): string => {
  if (typeof value !== 'string' || value.trim() === '') {
    throw new RunError(`the baseline prompt ${name} is missing.`)
  }
  if (value.length > PROMPT_LIMIT) {
    throw new RunError(
      `the baseline prompt ${name} has ${String(value.length)} characters. The limit is ${String(PROMPT_LIMIT)}.`,
    )
  }
  return value
}

/**
 * The frames of an animate answer. The real service gives the first frame that it got, then the 4 new frames: the arm
 * takes the last `FRAMES` images.
 */
export const animateFrames = (images: readonly Uint8Array[]): Uint8Array[] => images.slice(-FRAMES)

/**
 * The action text of an animation: the description of its first frame slot and the loop text.
 */
export const actionText = (animation: SlotAnimation, first: AssetSlot): string =>
  `${first.description} ${animation.loop ? 'A loop of 4 frames.' : '4 frames, played one time.'}`

/**
 * The terrain of one corner of a floor tile: the base floor is `lower` and the patch floor is `upper`.
 */
export type Terrain = 'lower' | 'upper'

/**
 * The terrain of the four corners of a floor tile.
 */
export interface Corners {
  NW: Terrain
  NE: Terrain
  SW: Terrain
  SE: Terrain
}

/**
 * The corners of each floor slot, from the layout and the patch of the floor. A vertex of the grid is upper when it is
 * inside the patch. Throws a `RunError` for a slot whose cells have two corner patterns.
 */
export const floorCorners = (floor: SlotFloor): ReadonlyMap<string, Corners> => {
  const { column: left, row: top, size } = floor.patch
  const terrain = (x: number, y: number): Terrain =>
    x > left && x < left + size && y > top && y < top + size ? 'upper' : 'lower'
  const found = new Map<string, Corners>()
  for (const [row, text] of floor.layout.entries()) {
    for (const [column, character] of Array.from(text).entries()) {
      const slot = floor.tiles[character]
      const corners: Corners = {
        NW: terrain(column, row),
        NE: terrain(column + 1, row),
        SW: terrain(column, row + 1),
        SE: terrain(column + 1, row + 1),
      }
      const known = found.get(slot)
      if (known !== undefined && CORNER_NAMES.some((name) => known[name] !== corners[name])) {
        throw new RunError(`the floor slot ${slot} has two corner patterns.`)
      }
      found.set(slot, corners)
    }
  }
  return found
}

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

/**
 * The answer of `requestService`: the pictures, the line of the record (with no slot and no option), and the deadline of
 * the request in `Date.now()` milliseconds.
 */
export interface ServiceAnswer {
  images: Uint8Array[]
  /**
   * The tiles of the tileset of a completed `create-tileset` job.
   */
  tiles: { corners: Record<string, unknown>; image: Uint8Array }[]
  line: Omit<BaselineLine, 'at' | 'slot' | 'option'> & { endpoint: BaselineEndpoint }
  deadline: number
}

export interface ServiceContext {
  url: string
  key: string
  price: Pricer
  timeoutMs: number
  waitMs: number
}

const decode = (base64: string): Uint8Array => Buffer.from(base64.slice(base64.indexOf(',') + 1), 'base64')

const usdOf = (table: Record<string, unknown>): number | undefined => {
  const usage = isTable(table.usage) ? table.usage : {}
  return usage.type === 'usd' && typeof usage.usd === 'number' && Number.isFinite(usage.usd) ? usage.usd : undefined
}

const imagesOf = (value: unknown): Uint8Array[] =>
  Array.isArray(value) ?
    (value as unknown[]).flatMap((item) =>
      isTable(item) && typeof item.base64 === 'string' ? [decode(item.base64)] : [],
    )
  : []

const tilesOf = (table: Record<string, unknown>): ServiceAnswer['tiles'] => {
  const tiles = isTable(table.tileset) ? table.tileset.tiles : undefined
  return Array.isArray(tiles) ?
      (tiles as unknown[]).flatMap((tile) => {
        const image = isTable(tile) && isTable(tile.image) ? tile.image.base64 : undefined
        return isTable(tile) && isTable(tile.corners) && typeof image === 'string' ?
            [{ corners: tile.corners, image: decode(image) }]
          : []
      })
    : []
}

const sleep = (ms: number): Promise<void> =>
  new Promise((resolve) => {
    setTimeout(resolve, ms)
  })

type Reply = { status: number; ok: boolean; table: Record<string, unknown> } | 'timeout'

const failureText = (reply: { status: number; table: Record<string, unknown> }): string => {
  const { detail } = reply.table
  const text =
    typeof detail === 'string' ? detail
    : detail === undefined ? ''
    : JSON.stringify(detail)
  return text === '' ?
      `The image service answered ${String(reply.status)}.`
    : `The image service answered ${String(reply.status)}: ${text.slice(0, DETAIL_LENGTH)}`
}

const exchange = async (
  service: ServiceContext,
  path: string,
  body: object | undefined,
  deadline: number,
): Promise<Reply> => {
  try {
    const forwarded = await fetch(`${service.url}/v2/${path}`, {
      method: body === undefined ? 'GET' : 'POST',
      headers: {
        authorization: `Bearer ${service.key}`,
        ...(body === undefined ? {} : { 'content-type': 'application/json' }),
      },
      ...(body === undefined ? {} : { body: JSON.stringify(body) }),
      signal: AbortSignal.timeout(Math.max(1, deadline - Date.now())),
    })
    const parsed = await forwarded.json().catch(() => undefined)
    return { status: forwarded.status, ok: forwarded.ok, table: isTable(parsed) ? parsed : {} }
  } catch (error) {
    if (error instanceof Error && (error.name === 'TimeoutError' || error.name === 'AbortError')) {
      return 'timeout'
    }
    throw new RunError('the image service is not reachable.')
  }
}

/**
 * One request of the arm. An answer with `image` gives the picture. An answer with `background_job_id` (status 200 or 202) starts the
 * wait: the job is read every `waitMs` until it is `completed` or `failed`, within one deadline of `timeoutMs` that
 * starts at the request. The pictures of a completed job are `last_response.images`.
 */
export const requestService = async (
  service: ServiceContext,
  endpoint: BaselineEndpoint,
  body: object,
): Promise<ServiceAnswer> => {
  const deadline = Date.now() + service.timeoutMs
  const price = endpoint === TILESET ? STANDARD_TILESET_USD : service.price(endpoint, body)
  const done = (
    line: Omit<ServiceAnswer['line'], 'endpoint'>,
    images: Uint8Array[] = [],
    tiles: ServiceAnswer['tiles'] = [],
  ): ServiceAnswer => ({
    images,
    tiles,
    deadline,
    line: { endpoint, ...line },
  })
  const timedOut = { status: 504, price, cost: price, error: 'The image service did not answer.' }
  const first = await exchange(service, endpoint, body, deadline)
  if (first === 'timeout') {
    return done(timedOut)
  }
  if (!first.ok) {
    return done({ status: first.status, price, cost: 0, error: failureText(first) })
  }
  const jobId = first.table.background_job_id
  if (typeof jobId !== 'string') {
    const image = isTable(first.table.image) ? first.table.image.base64 : undefined
    return done(
      { status: first.status, price, cost: usdOf(first.table) ?? price },
      typeof image === 'string' ? [decode(image)] : [],
    )
  }
  for (;;) {
    const read = await exchange(service, `background-jobs/${jobId}`, undefined, deadline)
    if (read === 'timeout') {
      return done(timedOut)
    }
    if (!read.ok) {
      return done({ status: read.status, price, cost: 0, error: failureText(read) })
    }
    if (read.table.status === 'completed') {
      const response = isTable(read.table.last_response) ? read.table.last_response : {}
      const line = { status: first.status, price, cost: usdOf(first.table) ?? usdOf(read.table) ?? price }
      const tilesetId = first.table.tileset_id
      if (endpoint !== TILESET || typeof tilesetId !== 'string') {
        return done(line, imagesOf(response.images))
      }
      const tileset = await exchange(service, `tilesets/${tilesetId}`, undefined, deadline)
      if (tileset === 'timeout') {
        return done(timedOut)
      }
      if (!tileset.ok) {
        return done({
          status: tileset.status,
          price,
          cost: line.cost,
          error: failureText(tileset),
        })
      }
      return done(line, [], tilesOf(tileset.table))
    }
    if (read.table.status === 'failed') {
      return done({
        status: first.status,
        price,
        cost: usdOf(read.table) ?? 0,
        error: 'The background job failed.',
      })
    }
    const left = deadline - Date.now()
    if (left <= 0) {
      return done(timedOut)
    }
    await sleep(Math.min(service.waitMs, left))
  }
}

interface Unit {
  name: string
  animation: SlotAnimation | undefined
  members: AssetSlot[]
  first: AssetSlot
  transparent: boolean
  description: string
  size: { width: number; height: number }
  resized: boolean
  floor?: {
    corners: ReadonlyMap<string, Corners>
    lower: string
    upper: string
    transition: string
    upperSlot: string
    tile: number
  }
}

const readable = (bytes: Uint8Array) => {
  try {
    return readPng(bytes)
  } catch {
    return undefined
  }
}

/**
 * The baseline arm of a run: the prompt of each slot group (the file of `baselinePrompts` in the run config) goes to the
 * image service as the plain prompt of the first slot of the group, with no Wishem stage. Each slot
 * gets `BASELINE_OPTIONS` options, and the judge picks the best one by its picture score. The picked pictures get the
 * final check of a submit (the gates, the picture judge, and the set judge).
 *
 * The requests go to the service direct, not through the gateway, so the cost counts apart from the budget of the run.
 * The record is `private/baseline.jsonl`, the options and the picked set are in `private/baseline/`, and the result and
 * the report are `result.json` and `report.md` there. An option that is already in `private/baseline/options/` is not
 * requested again. A slot whose size the service does not take gets its requests at the nearest size with the same
 * aspect ratio, and each option is scaled to the slot size with nearest-neighbour. A slot with no such size gets no
 * request. Rejects with a `RunError` before the first request when the run has no thresholds, no valid gate set, no
 * criteria, no prompts file, a slot group with no prompt, a prompt above 2000 characters, or no key.
 */
export const runBaseline = async (
  run: string,
  options: BaselineOptions = {},
): Promise<{ result: BaselineResult; report: string }> => {
  const facts = await readRun(run)
  if (
    facts.thresholds.picture === null ||
    facts.thresholds.animation === null ||
    facts.thresholds.screenshot === null ||
    facts.thresholds.set === null
  ) {
    throw new RunError('the run has no thresholds.')
  }
  const gateProblem = gateSetProblem(facts.gates)
  if (gateProblem !== undefined) {
    throw new RunError(`${gateProblem}.`)
  }
  if ((await readBaseline(run)) !== undefined) {
    throw new RunError('the baseline of the run exists.')
  }
  const criteria = await readCriteriaFile(join(run, PRIVATE, 'criteria.txt')).catch(() => {
    throw new RunError('the criteria file cannot be read.')
  })
  const prompts = await readBaselinePrompts(facts.baselinePrompts)
  const groupOf = new Map<string, string>()
  for (const [group, names] of Object.entries(facts.limits.groups ?? {})) {
    for (const name of names) {
      groupOf.set(name, group)
    }
  }
  const promptOfUnit = (members: readonly AssetSlot[]): string => {
    const group = members.map(({ name }) => groupOf.get(name)).find((one) => one !== undefined)
    if (group === undefined) {
      throw new RunError(`the slot ${members[0].name} is in no slot group of limits.groups.`)
    }
    return checkedPrompt(`of the group ${group}`, prompts.groups[group])
  }
  const manifest = await readAssetSlots(facts.project)
  const inRun = new Set(
    manifest.slots.filter(({ name }) => facts.slots === 'all' || facts.slots.includes(name)).map(({ name }) => name),
  )
  const floor = (manifest as { floor?: SlotFloor }).floor
  const floorSlots = new Set(floor === undefined ? [] : Object.values(floor.tiles))
  const animationOf = new Map<string, SlotAnimation>()
  for (const animation of (manifest as { animations?: SlotAnimation[] }).animations ?? []) {
    for (const frame of animation.frames) {
      animationOf.set(frame, animation)
    }
  }
  const skipped: { slot: string; reason: string }[] = []
  const scaled: { slot: string; width: number; height: number }[] = []
  const units: Unit[] = []
  const seen = new Set<string>()
  for (const slot of manifest.slots) {
    const isFloor = floor !== undefined && floorSlots.has(slot.name)
    const animation = isFloor ? undefined : animationOf.get(slot.name)
    const name = isFloor ? FLOOR_UNIT : (animation?.name ?? slot.name)
    if (seen.has(name)) {
      continue
    }
    seen.add(name)
    const members =
      isFloor ? manifest.slots.filter((one) => floorSlots.has(one.name))
      : animation === undefined ? [slot]
      : animation.frames.map(
          (frame) =>
            manifest.slots.find((one) => one.name === frame) ??
            ((): never => {
              throw new RunError(`the animation ${animation.name} names the slot ${frame}, which the manifest lacks.`)
            })(),
        )
    if (!members.some((member) => inRun.has(member.name))) {
      continue
    }
    if (isFloor) {
      const corners = floorCorners(floor)
      if (!TILE_SIDES.includes(floor.tile)) {
        skipped.push(
          ...members
            .filter(({ name: one }) => inRun.has(one))
            .map(({ name: one }) => ({ slot: one, reason: TILE_SIDE_REASON })),
        )
        continue
      }
      const withTerrain = (terrain: Terrain) =>
        members.find(({ name: one }) => {
          const found = corners.get(one)
          return found !== undefined && CORNER_NAMES.every((corner) => found[corner] === terrain)
        })
      const lowerSlot = withTerrain('lower')
      const upperSlot = withTerrain('upper')
      if (lowerSlot === undefined || upperSlot === undefined) {
        throw new RunError('the floor has no slot with four lower corners and no slot with four upper corners.')
      }
      const lower = checkedPrompt('tileset.lower', prompts.tileset.lower)
      const upper = checkedPrompt('tileset.upper', prompts.tileset.upper)
      const transition = checkedPrompt('tileset.transition', prompts.tileset.transition)
      units.push({
        name,
        animation: undefined,
        members,
        first: lowerSlot,
        transparent: false,
        description: lower,
        size: { width: floor.tile, height: floor.tile },
        resized: false,
        floor: { corners, lower, upper, transition, upperSlot: upperSlot.name, tile: floor.tile },
      })
      continue
    }
    const first = members[0]
    const transparent = first.name !== 'background'
    const size = requestSize(first.width, first.height, transparent)
    if (size === undefined) {
      for (const member of members.filter(({ name: one }) => inRun.has(one))) {
        skipped.push({
          slot: member.name,
          reason:
            sizeProblem(first.width, first.height, transparent) ?? 'the service takes no size with this aspect ratio',
        })
      }
      continue
    }
    const resized = size.width !== first.width || size.height !== first.height
    if (resized) {
      scaled.push({ slot: first.name, ...size })
    }
    const description = promptOfUnit(members)
    units.push({ name, animation, members, first, transparent, description, size, resized })
  }
  const key = options.key ?? (await readKey())
  const factsFile = join(run, PRIVATE, 'run.json')
  const baselinePromptLength: Record<string, number> = {}
  for (const { first, description, floor: tiled } of units) {
    baselinePromptLength[first.name] = description.length
    if (tiled !== undefined) {
      baselinePromptLength[tiled.upperSlot] = tiled.upper.length
    }
  }
  await writeFile(
    factsFile,
    `${JSON.stringify({ ...JSON.parse(await readFile(factsFile, 'utf8')), baselinePromptLength }, null, 2)}\n`,
    { mode: 0o600 },
  )
  const service: ServiceContext = {
    url: (options.imageService ?? DEFAULT_SERVICE).replace(/\/+$/, ''),
    key,
    price: await createPricer(),
    timeoutMs: options.timeoutMs ?? SERVICE_TIMEOUT_MS,
    waitMs: options.jobWaitMs ?? DEFAULT_JOB_WAIT_MS,
  }
  const clock = options.clock ?? Date.now

  const ask = async (
    unit: Unit,
    option: number,
    endpoint: BaselineEndpoint,
    body: object,
    check: (answer: ServiceAnswer) => string | undefined,
    size?: { width: number; height: number },
  ): Promise<ServiceAnswer & { ok: boolean }> => {
    const answer = await requestService(service, endpoint, body)
    const error = answer.line.error ?? (answer.line.status < 300 ? check(answer) : undefined)
    const line: BaselineLine = {
      at: new Date(clock()).toISOString(),
      slot: unit.name,
      option,
      ...answer.line,
      ...(error === undefined ? {} : { error }),
      ...(size === undefined ? {} : { size }),
    }
    await appendFile(join(run, PRIVATE, RECORD), `${JSON.stringify(line)}\n`, { mode: 0o600 })
    if (answer.line.status === 401 || answer.line.status === 402 || answer.line.status === 403) {
      throw new RunError(`the image service refused the request: ${String(answer.line.status)}.`)
    }
    return { ...answer, ok: error === undefined }
  }
  const onePicture = ({ images }: ServiceAnswer) => (images.length === 0 ? 'The answer holds no picture.' : undefined)
  const refused = new Map<string, number>()
  const firstFrame = (unit: Unit) => (answer: ServiceAnswer) => {
    const problem = onePicture(answer)
    if (problem !== undefined || !ONE_SHAPE_ANIMATIONS.includes(unit.name)) {
      return problem
    }
    const picture = readable(answer.images[0])
    if (picture === undefined || hasOneShape(picture)) {
      return undefined
    }
    refused.set(unit.name, (refused.get(unit.name) ?? 0) + 1)
    return ONE_SHAPE_REASON
  }
  const fourFrames = ({ images }: ServiceAnswer) =>
    images.length < FRAMES ? `The answer holds ${String(images.length)} frames.` : undefined
  const tileOf = (unit: Unit, tiles: ServiceAnswer['tiles'], slot: string) => {
    const corners = unit.floor?.corners.get(slot)
    return corners === undefined ? undefined : (
        tiles.find(({ corners: given }) => CORNER_NAMES.every((name) => given[name] === corners[name]))
      )
  }
  const missingTile = (unit: Unit, { tiles }: ServiceAnswer) => {
    const slot = unit.members.find(({ name }) => tileOf(unit, tiles, name) === undefined)
    return slot === undefined ? undefined : `The tileset has no tile for ${slot.name}.`
  }
  const keep = async (member: AssetSlot, option: number, png: Uint8Array): Promise<void> => {
    const picture = readable(png)
    const bytes =
      picture === undefined || (picture.width === member.width && picture.height === member.height) ?
        png
      : writePng(scaleNearest(picture, member.width, member.height))
    await writeFile(optionFile(run, member.name, option), bytes, { mode: 0o600 })
  }

  await mkdir(join(run, PRIVATE, FOLDER), { recursive: true, mode: 0o700 })
  for (const unit of units) {
    await mkdir(join(run, PRIVATE, FOLDER, 'options', unit.name), { recursive: true, mode: 0o700 })
    for (const member of unit.members) {
      await mkdir(join(run, PRIVATE, FOLDER, 'options', member.name), { recursive: true, mode: 0o700 })
    }
    for (let option = 1; option <= BASELINE_OPTIONS; option += 1) {
      const files = await Promise.all(unit.members.map((member) => readBytes(optionFile(run, member.name, option))))
      if (files.every((file) => file !== undefined)) {
        continue
      }
      const plainBody = {
        description: unit.description,
        image_size: unit.size,
        no_background: unit.transparent,
      }
      const firstFile = join(run, PRIVATE, FOLDER, 'options', unit.name, `${String(option)}.first.png`)
      if (unit.floor !== undefined) {
        const sent = await ask(
          unit,
          option,
          TILESET,
          {
            lower_description: unit.floor.lower,
            upper_description: unit.floor.upper,
            transition_description: unit.floor.transition,
            tile_size: unit.size,
            mode: 'standard',
            transition_size: 0,
          },
          (answer) => missingTile(unit, answer),
        )
        if (sent.ok) {
          for (const member of unit.members) {
            await keep(member, option, tileOf(unit, sent.tiles, member.name)?.image ?? new Uint8Array())
          }
        }
        continue
      }
      if (unit.animation === undefined) {
        const sent = await ask(unit, option, PLAIN, plainBody, onePicture, unit.resized ? unit.size : undefined)
        const png = sent.images[0] as Uint8Array | undefined
        if (png !== undefined && sent.ok) {
          const picture = unit.resized ? readable(png) : undefined
          const bytes =
            picture === undefined ? png : writePng(scaleNearest(picture, unit.first.width, unit.first.height))
          await writeFile(optionFile(run, unit.first.name, option), bytes, { mode: 0o600 })
        }
        continue
      }
      let firstPng: Uint8Array | undefined = await readBytes(firstFile)
      if (firstPng === undefined) {
        const sent = await ask(unit, option, PLAIN, plainBody, firstFrame(unit), unit.resized ? unit.size : undefined)
        const png = sent.images[0] as Uint8Array | undefined
        if (png === undefined || !sent.ok) {
          continue
        }
        firstPng = png
        await writeFile(firstFile, firstPng, { mode: 0o600 })
      }
      const sent = await ask(
        unit,
        option,
        ANIMATE,
        {
          first_frame: { type: 'base64', base64: Buffer.from(firstPng).toString('base64'), format: 'png' },
          action: actionText(unit.animation, unit.first),
          frame_count: FRAMES,
          no_background: true,
          enhance_prompt: true,
        },
        fourFrames,
      )
      if (!sent.ok) {
        continue
      }
      for (const [index, member] of unit.members.entries()) {
        await keep(member, option, animateFrames(sent.images)[index])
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
    const judgeOptions = {
      call,
      criteriaMark,
      settings: facts.judge,
      encode: writePng,
      cache: createJudgeCache(join(run, PRIVATE, FOLDER, 'judge-cache')),
    }
    const picks: BaselinePick[] = []
    const files = new Map<string, Uint8Array>()
    for (const unit of units) {
      const found = await Promise.all(
        unit.members.map(async (member) => {
          const table = new Map<number, { bytes: Uint8Array; picture: NonNullable<ReturnType<typeof readable>> }>()
          for (let option = 1; option <= BASELINE_OPTIONS; option += 1) {
            const bytes = await readBytes(optionFile(run, member.name, option))
            const picture = bytes === undefined ? undefined : readable(bytes)
            if (bytes !== undefined && picture !== undefined) {
              table.set(option, { bytes, picture })
            }
          }
          return table
        }),
      )
      const complete = Array.from({ length: BASELINE_OPTIONS }, (_, index) => index + 1).flatMap((option) => {
        const entries = found.map((table) => table.get(option))
        return entries.every((entry) => entry !== undefined) ? [{ option, entries }] : []
      })
      const named = unit.members.filter(({ name }) => inRun.has(name))
      if (complete.length === 0) {
        const reason =
          (refused.get(unit.name) ?? 0) >= BASELINE_OPTIONS ?
            `${ONE_SHAPE_REASON}: each first frame has more than one shape`
          : 'the service gave no picture'
        skipped.push(...named.map(({ name }) => ({ slot: name, reason })))
        continue
      }
      const scoreOf = new Map<string, Map<number, number>>()
      for (const [index, member] of unit.members.entries()) {
        const results: JudgeResult[] = await judge.judgePictures(
          complete.map(({ entries }) => ({ name: member.name, picture: entries[index].picture })),
          judgeOptions,
        )
        const problem = results.find((one) => one.problem !== undefined)
        if (problem !== undefined) {
          throw new RunError(`the judge could not run: ${designerProblem(problem.problem ?? '')}`)
        }
        const scores = new Map<number, number>()
        for (const [at, { option }] of complete.entries()) {
          const score = results[at]?.score
          if (score !== undefined) {
            scores.set(option, score)
          }
        }
        scoreOf.set(member.name, scores)
      }
      let best: { option: number; mean: number } | undefined
      for (const { option } of complete) {
        const all = unit.members.map(({ name }) => scoreOf.get(name)?.get(option))
        const scores = all.filter((score) => score !== undefined)
        if (scores.length < all.length) {
          continue
        }
        const mean = scores.reduce((sum, score) => sum + score, 0) / scores.length
        if (best === undefined || mean > best.mean) {
          best = { option, mean }
        }
      }
      if (best === undefined) {
        skipped.push(...named.map(({ name }) => ({ slot: name, reason: 'the judge gave no score' })))
        continue
      }
      for (const member of named) {
        const index = unit.members.indexOf(member)
        const bytes = complete.find(({ option }) => option === best.option)?.entries[index].bytes ?? new Uint8Array()
        picks.push({
          slot: member.name,
          option: best.option,
          scores: Array.from(
            { length: BASELINE_OPTIONS },
            (_, at): number | null => scoreOf.get(member.name)?.get(at + 1) ?? null,
          ),
          ...(unit.floor !== undefined ? { via: TILESET }
          : unit.animation === undefined ? {}
          : { via: ANIMATE }),
        })
        files.set(member.name, bytes)
        await mkdir(join(run, PRIVATE, FOLDER, 'set'), { recursive: true, mode: 0o700 })
        await writeFile(join(run, PRIVATE, FOLDER, 'set', `${member.name}.png`), bytes, { mode: 0o600 })
      }
    }

    const gateFiles = new Map<string, Uint8Array>()
    const manifest = await readAssetSlots(facts.project)
    const runSlots = facts.slots === 'all' ? manifest.slots.map(({ name }) => name) : facts.slots
    for (const name of gateOnlySlots(runSlots, manifest)) {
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
    await writeContactSheets(join(run, PRIVATE, FOLDER), manifest, new Map([...gateFiles, ...files]))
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
      : `option ${String(pick.option)}  score ${scoreText(slot.judge?.score)}  ${gates}${requestText(result, slot.slot)}${pick.via === undefined ? '' : `  via ${pick.via}`}`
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
