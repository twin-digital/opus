import { appendFileSync, mkdirSync, readdirSync, writeFileSync } from 'node:fs'
import path from 'node:path'

export type ActionKind =
  | 'wish'
  | 'generation'
  | 'regeneration'
  | 'import'
  | 'asset-change'
  | 'select'
  | 'picture'
  | 'image-call'
  | 'undo'
  | 'error'

/**
 * Who made a change: the in-app agent, a script, a task, the page, the storage of the product folder, or an unknown source.
 */
export type ChangeSource = 'agent' | 'script' | 'task' | 'page' | 'storage' | 'unknown'

export const CHANGE_SOURCES: readonly ChangeSource[] = ['agent', 'script', 'task', 'page', 'storage', 'unknown']

export const ACTION_KINDS: readonly ActionKind[] = [
  'wish',
  'generation',
  'regeneration',
  'import',
  'asset-change',
  'select',
  'picture',
  'image-call',
  'undo',
  'error',
]

export interface SessionStartLine {
  kind: 'session-start'
  session: string
  at: string
  version: 1
}

export type Action =
  | { kind: 'wish'; seq: number; wish?: string }
  | { kind: 'undo'; seq: number }
  | { kind: 'generation' | 'regeneration'; seq: number; generator: string; images: number }
  | { kind: 'import'; seq: number; asset: string }
  | { kind: 'asset-change'; seq: number; asset: string; input: string; by?: ChangeSource }
  | { kind: 'select'; seq: number; asset: string }
  | {
      kind: 'picture'
      seq: number
      store: 'workbench' | 'product'
      asset: string
      hash: string
      by: ChangeSource
      wish?: string
      from?: string
    }
  | { kind: 'image-call'; wish: string; tool: string; hash: string }
  | { kind: 'error'; text: string }

export type ActionLine = Action & { at: string }
export type SessionLine = SessionStartLine | ActionLine

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value)

const isString = (value: unknown): value is string => typeof value === 'string'
const isNumber = (value: unknown): value is number => typeof value === 'number' && Number.isFinite(value)
const isSource = (value: unknown): value is ChangeSource => CHANGE_SOURCES.includes(value as ChangeSource)

const parseAction = (value: Record<string, unknown>): Action | undefined => {
  const { kind, seq } = value
  switch (kind) {
    case 'error':
      return isString(value.text) ? { kind, text: value.text } : undefined
    case 'wish':
      if (!isNumber(seq) || (value.wish !== undefined && !isString(value.wish))) {
        return undefined
      }
      return value.wish === undefined ? { kind, seq } : { kind, seq, wish: value.wish }
    case 'undo':
      return isNumber(seq) ? { kind, seq } : undefined
    case 'generation':
    case 'regeneration':
      return isNumber(seq) && isString(value.generator) && isNumber(value.images) ?
          { kind, seq, generator: value.generator, images: value.images }
        : undefined
    case 'import':
    case 'select':
      return isNumber(seq) && isString(value.asset) ? { kind, seq, asset: value.asset } : undefined
    case 'asset-change':
      if (!isNumber(seq) || !isString(value.asset) || !isString(value.input)) {
        return undefined
      }
      if (value.by === undefined) {
        return { kind, seq, asset: value.asset, input: value.input }
      }
      return isSource(value.by) ? { kind, seq, asset: value.asset, input: value.input, by: value.by } : undefined
    case 'picture':
      if (
        !isNumber(seq) ||
        (value.store !== 'workbench' && value.store !== 'product') ||
        !isString(value.asset) ||
        !isString(value.hash) ||
        !isSource(value.by) ||
        (value.wish !== undefined && !isString(value.wish)) ||
        (value.from !== undefined && !isString(value.from))
      ) {
        return undefined
      }
      return {
        kind,
        seq,
        store: value.store,
        asset: value.asset,
        hash: value.hash,
        by: value.by,
        ...(value.wish === undefined ? {} : { wish: value.wish }),
        ...(value.from === undefined ? {} : { from: value.from }),
      }
    case 'image-call':
      return isString(value.wish) && isString(value.tool) && isString(value.hash) ?
          { kind, wish: value.wish, tool: value.tool, hash: value.hash }
        : undefined
    default:
      return undefined
  }
}

/**
 * Gives the line, or `undefined` when the text is not one correct line.
 */
export const parseSessionLine = (text: string): SessionLine | undefined => {
  let value: unknown
  try {
    value = JSON.parse(text)
  } catch {
    return undefined
  }
  if (!isRecord(value) || !isString(value.at)) {
    return undefined
  }
  if (value.kind === 'session-start') {
    return isString(value.session) && value.version === 1 ?
        { kind: 'session-start', session: value.session, at: value.at, version: 1 }
      : undefined
  }
  const action = parseAction(value)
  return action === undefined ? undefined : { ...action, at: value.at }
}

/**
 * `2026-12-11T09:14:02.118Z` gives `2026-12-11T09-14-02-118Z`.
 */
export const sessionId = (time: Date): string => time.toISOString().replace(/[:.]/g, '-')

export interface SessionLogOptions {
  folder: string
  now?: () => Date
  log?: (line: string) => void
}

export interface SessionLog {
  readonly id: string
  readonly file: string
  /**
   * Appends one line with the time of `now`. Does nothing after a failed write.
   */
  append(action: Action): void
  /**
   * The actions of this run, in order.
   */
  actions(): readonly Action[]
}

const reason = (error: unknown): string => (error instanceof Error ? error.message : String(error))

/**
 * Creates the folder and the file, and writes the `session-start` line. Throws when that fails.
 * A second file with the same start time gets `-1`, `-2`, and so on after the ID.
 */
export const createSessionLog = ({
  folder,
  now = () => new Date(),
  log = console.error,
}: SessionLogOptions): SessionLog => {
  const start = now()
  const base = sessionId(start)
  mkdirSync(folder, { recursive: true })
  const startLine: SessionStartLine = { kind: 'session-start', session: base, at: start.toISOString(), version: 1 }
  let id = base
  for (let n = 1; ; n += 1) {
    try {
      writeFileSync(path.join(folder, `${id}.jsonl`), `${JSON.stringify({ ...startLine, session: id })}\n`, {
        flag: 'wx',
      })
      break
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code !== 'EEXIST') {
        throw error
      }
      id = `${base}-${String(n)}`
    }
  }
  const file = path.join(folder, `${id}.jsonl`)
  const written: Action[] = []
  let closed = false
  return {
    id,
    file,
    append: (action) => {
      if (closed) {
        return
      }
      try {
        appendFileSync(file, `${JSON.stringify({ ...action, at: now().toISOString() })}\n`)
        written.push(action)
      } catch (error) {
        closed = true
        log(`wishem: the session log cannot be written (${reason(error)}). The workbench goes on with no session log.`)
      }
    },
    actions: () => written,
  }
}

/**
 * The session IDs of the folder, oldest first. `[]` when the folder does not exist.
 */
export const listSessions = (folder: string): readonly string[] => {
  try {
    return readdirSync(folder)
      .filter((name) => name.endsWith('.jsonl'))
      .map((name) => name.slice(0, -'.jsonl'.length))
      .sort()
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT') {
      return []
    }
    throw error
  }
}

export interface SessionSummary {
  session: string
  file: string
  counts: Record<ActionKind, number>
  images: { generation: number; regeneration: number }
  /**
   * The count of the `picture` lines for each source.
   */
  pictures: Record<ChangeSource, number>
  /**
   * The image calls of the in-app agent for each wish, in order of the first line of the wish.
   */
  wishes: readonly { wish: string; imageCalls: readonly { tool: string; hash: string; at: string }[] }[]
  first?: string
  last?: string
  durationMs: number
  errors: readonly { at: string; text: string }[]
  skipped: number
}

/**
 * Reads the text of a session log. A line that is not correct counts in `skipped`.
 */
export const summarizeSession = (file: string, text: string): SessionSummary => {
  const counts = Object.fromEntries(ACTION_KINDS.map((kind) => [kind, 0])) as Record<ActionKind, number>
  const images = { generation: 0, regeneration: 0 }
  const pictures = Object.fromEntries(CHANGE_SOURCES.map((source) => [source, 0])) as Record<ChangeSource, number>
  const wishes = new Map<string, { tool: string; hash: string; at: string }[]>()
  const errors: { at: string; text: string }[] = []
  let session = path.basename(file, '.jsonl')
  let first: string | undefined
  let last: string | undefined
  let skipped = 0
  for (const raw of text.split('\n')) {
    if (raw.trim() === '') {
      continue
    }
    const line = parseSessionLine(raw)
    if (line === undefined) {
      skipped += 1
      continue
    }
    if (line.kind === 'session-start') {
      session = line.session
      continue
    }
    counts[line.kind] += 1
    if (line.kind === 'generation' || line.kind === 'regeneration') {
      images[line.kind] += line.images
    }
    if (line.kind === 'picture') {
      pictures[line.by] += 1
    }
    if (line.kind === 'wish' && line.wish !== undefined && !wishes.has(line.wish)) {
      wishes.set(line.wish, [])
    }
    if (line.kind === 'image-call') {
      const calls = wishes.get(line.wish) ?? []
      calls.push({ tool: line.tool, hash: line.hash, at: line.at })
      wishes.set(line.wish, calls)
    }
    if (line.kind === 'error') {
      errors.push({ at: line.at, text: line.text })
    }
    first ??= line.at
    last = line.at
  }
  const durationMs = first === undefined || last === undefined ? 0 : Math.max(0, Date.parse(last) - Date.parse(first))
  return {
    session,
    file,
    counts,
    images,
    pictures,
    wishes: [...wishes].map(([wish, imageCalls]) => ({ wish, imageCalls })),
    ...(first === undefined ? {} : { first }),
    ...(last === undefined ? {} : { last }),
    durationMs,
    errors,
    skipped,
  }
}

const formatDuration = (durationMs: number): string => {
  const total = Math.floor(durationMs / 1000)
  const hours = Math.floor(total / 3600)
  const minutes = Math.floor((total % 3600) / 60)
  const seconds = total % 60
  if (hours > 0) {
    return `${String(hours)}h ${String(minutes)}m ${String(seconds)}s`
  }
  if (minutes > 0) {
    return `${String(minutes)}m ${String(seconds)}s`
  }
  return `${String(seconds)}s`
}

const clock = (at: string): string => at.slice(11, 19)

const imageNote = (count: number): string => `   (${String(count)} ${count === 1 ? 'image' : 'images'})`

/**
 * The text that `wishem actions` prints.
 */
export const formatSummary = (summary: SessionSummary): string => {
  const rows = ACTION_KINDS.map((kind) => {
    const note = kind === 'generation' || kind === 'regeneration' ? imageNote(summary.images[kind]) : ''
    const pictures =
      kind === 'picture' && summary.counts.picture > 0 ?
        `   (${CHANGE_SOURCES.filter((source) => summary.pictures[source] > 0)
          .map((source) => `${source} ${String(summary.pictures[source])}`)
          .join(', ')})`
      : ''
    return `${kind.padEnd(15)}${String(summary.counts[kind])}${note}${pictures}`
  })
  const wishes = summary.wishes.map(
    ({ wish, imageCalls }) =>
      `wish ${wish}: ${String(imageCalls.length)} image ${imageCalls.length === 1 ? 'call' : 'calls'}`,
  )
  const range =
    summary.first === undefined || summary.last === undefined ?
      ''
    : ` (${clock(summary.first)} to ${clock(summary.last)} UTC)`
  const errors =
    summary.errors.length === 0 ?
      ['errors: none']
    : ['errors:', ...summary.errors.map((error) => `  ${clock(error.at)} ${error.text}`)]
  return [
    `wishem: session ${summary.session}`,
    `file: ${summary.file}`,
    ...rows,
    ...wishes,
    `time: ${formatDuration(summary.durationMs)}${range}`,
    ...errors,
  ].join('\n')
}
