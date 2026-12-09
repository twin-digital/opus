// The pool of fault candidates of the lead (#1768): the pool file, the render of the lead log, and the `claude -p` runs.
import { spawnSync } from 'node:child_process'
import { closeSync, existsSync, mkdirSync, openSync, readFileSync, renameSync, writeSync } from 'node:fs'
import { join } from 'node:path'
import { now, STATE_DIR } from './control-lib.mjs'

export const FAULTS = join(STATE_DIR, 'lead-faults')
export const POOL = join(FAULTS, 'pool.jsonl')
export const DONE = join(FAULTS, 'done')
/** The folder where each scanner and reviewer starts, so that the metrics do not count the run as the lead. */
export const SCAN_DIR = process.env.WISHEM_FAULT_SCAN_DIR ?? '/workspace/opus/.claude/fault-scan'
export const SOURCES = ['scan', 'lead']
export const KINDS = ['brief', 'ruling', 'dispatch', 'forbidden', 'other']
export const MAX_QUOTE = 200
export const MAX_NOTE = 300
export const SLICE_LINES = 400

const oneLine = (text, max) =>
  String(text ?? '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, max)

/**
 * Adds one candidate to the pool as one line: {time, source, quote, kind, note?}.
 * The line goes to the file in one write with O_APPEND, so two writers do not mix their lines.
 */
export const addCandidate = ({ source, kind, quote, note, time }) => {
  if (!SOURCES.includes(source)) throw new Error(`source: one of ${SOURCES.join(', ')}`)
  if (!KINDS.includes(kind)) throw new Error(`kind: one of ${KINDS.join(', ')}`)
  const row = { time: time ?? now(), source, quote: oneLine(quote, MAX_QUOTE), kind }
  if (Number.isNaN(Date.parse(row.time))) throw new Error('time: an ISO time, for example 2026-12-09T10:00:00Z')
  if (!row.quote) throw new Error('quote: the words of the log, at most 200 characters')
  if (oneLine(note, MAX_NOTE)) row.note = oneLine(note, MAX_NOTE)
  mkdirSync(FAULTS, { recursive: true })
  const fd = openSync(POOL, 'a')
  try {
    writeSync(fd, `${JSON.stringify(row)}\n`)
  } finally {
    closeSync(fd)
  }
  return row
}

/** Moves the pool to done/pool-<UTC>.jsonl and returns the new path, or null when no pool exists. */
export const rotate = () => {
  if (!existsSync(POOL)) return null
  mkdirSync(DONE, { recursive: true })
  const stamp = now().replaceAll(':', '-')
  let target = join(DONE, `pool-${stamp}.jsonl`)
  for (let n = 2; existsSync(target); n++) target = join(DONE, `pool-${stamp}-${n}.jsonl`)
  renameSync(POOL, target)
  return target
}

const cut = (text, max = 600) => {
  const value = String(text)
  return value.length > max ? `${value.slice(0, max)} ...[+${value.length - max}]` : value
}

/** Returns the text lines of one entry of a session log. An entry with no text gives no line. */
export const renderEntry = (entry) => {
  if (!entry.timestamp) return []
  const content = entry.message?.content
  const head = `[${entry.timestamp}] ${entry.message?.role || entry.type}${entry.isSidechain ? ' (sidechain)' : ''}`
  if (typeof content === 'string') return [`${head}: ${cut(content, 4000)}`]
  if (entry.type === 'queue-operation')
    return typeof entry.content === 'string' && entry.content.trim() ?
        [`[${entry.timestamp}] queue ${entry.operation}: ${cut(entry.content)}`]
      : []
  if (entry.type === 'attachment' || entry.attachment)
    return typeof entry.attachment?.prompt === 'string' ?
        [`[${entry.timestamp}] attachment ${entry.attachment.type}: ${cut(entry.attachment.prompt)}`]
      : []
  if (!Array.isArray(content)) return []
  const out = []
  for (const part of content) {
    if (part.type === 'text') out.push(`${head} TEXT: ${part.text}`)
    else if (part.type === 'tool_use')
      out.push(`${head} TOOL_USE ${part.name}: ${cut(JSON.stringify(part.input), 2000)}`)
    else if (part.type === 'tool_result')
      out.push(
        `${head} TOOL_RESULT: ${cut(Array.isArray(part.content) ? part.content.map((item) => item.text || '').join('\n') : part.content)}`,
      )
    else if (part.type === 'thinking') out.push(`${head} THINKING: ${cut(part.thinking, 300)}`)
  }
  return out
}

/**
 * Cuts the complete lines of a part of a session log into slices of about `sliceLines` text lines.
 * A slice ends at the end of an entry. `end` is the byte offset in the log after the slice; `base` is the offset of
 * the buffer. `errors` counts the lines that are not JSON.
 */
export const slicesOf = (buffer, base = 0, sliceLines = SLICE_LINES) => {
  const slices = []
  let errors = 0
  let lines = []
  let count = 0
  let at = 0
  const close = () => {
    if (lines.length) slices.push({ text: lines.join('\n'), end: base + at })
    lines = []
    count = 0
  }
  for (;;) {
    const next = buffer.indexOf(10, at)
    if (next < 0) break
    const raw = buffer.toString('utf8', at, next)
    at = next + 1
    if (!raw.trim()) continue
    let rendered
    try {
      rendered = renderEntry(JSON.parse(raw))
    } catch {
      errors++
      continue
    }
    for (const line of rendered) {
      lines.push(line)
      count += line.split('\n').length
    }
    if (count >= sliceLines) close()
  }
  close()
  if (slices.length) slices.at(-1).end = base + at
  return { slices, errors, end: base + at }
}

/** The prompt file of an agent, next to this file. */
export const promptOf = (name) => readFileSync(new URL(`./${name}.md`, import.meta.url), 'utf8')

/**
 * Runs one `claude -p` in the dedicated folder. The session is saved. The project settings do not load, so the hooks
 * and CLAUDE.md of the repository stay out of the run.
 */
export const runClaude = ({ model, tools, allowed, prompt, timeout = 15 * 60_000 }) => {
  mkdirSync(SCAN_DIR, { recursive: true })
  const args = [
    '-p',
    '--model',
    model,
    '--tools',
    tools,
    '--allowedTools',
    allowed,
    '--setting-sources',
    'user',
    '--strict-mcp-config',
    '--disable-slash-commands',
  ]
  const result = spawnSync(process.env.WISHEM_CLAUDE_BIN ?? 'claude', args, {
    cwd: SCAN_DIR,
    input: prompt,
    encoding: 'utf8',
    timeout,
    maxBuffer: 16 * 1024 * 1024,
    env: { ...process.env, WISHEM_LEAD_FAULT_RUN: '1' },
  })
  return {
    ok: result.status === 0,
    out: result.stdout ?? '',
    detail: result.error?.message ?? `exit ${result.status}: ${(result.stderr ?? '').trim().slice(0, 300)}`,
  }
}
