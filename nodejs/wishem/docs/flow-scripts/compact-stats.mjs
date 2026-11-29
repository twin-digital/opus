// Gives the compacts of the lead agent session and an estimate of the cost at other auto-compact windows.
// Usage: node compact-stats.mjs [--transcript <path>] [--since <ISO time>] [--resume <tokens>] [--windows <n>,<n>,...] [--json]
// The default transcript is the newest main transcript (not a subagent) in ~/.claude/projects that has a compact.
// The model replays the growth of the context, turn by turn, and compacts when the context passes the window.
// The cost of a turn is the cache read of the context and the cache write of its growth (TOKEN_WEIGHTS of token-log.mjs).
// The cost of a compact is one read of the full context, the output of the summary, and the cache write of the new
// context. The new context is the first call after a compact (the system prompt, the tools, the summary: the median of the
// transcript) plus the resume reads (`--resume`, default 25000 tokens: the flow file, state.mjs, the ledgers).
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs'
import { homedir } from 'node:os'
import { join } from 'node:path'

const TOKEN_WEIGHTS = { input: 1, cacheWrite: 1.25, cacheRead: 0.1, output: 5 }
const HOUR = 3600 * 1000

const args = process.argv.slice(2)
const USAGE =
  'usage: node compact-stats.mjs [--transcript <path>] [--since <ISO time>] [--resume <tokens>] [--windows <n>,<n>,...] [--json]'
const VALUE_OPTIONS = ['transcript', 'since', 'resume', 'windows']
const fail = (message) => {
  console.error(`${message}\n${USAGE}`)
  process.exit(2)
}
for (let i = 0; i < args.length; i++) {
  if (args[i] === '--json') continue
  if (!args[i].startsWith('--') || !VALUE_OPTIONS.includes(args[i].slice(2))) fail(`unknown argument: ${args[i]}`)
  if (args[i + 1] === undefined || args[i + 1].startsWith('--')) fail(`missing value for ${args[i]}`)
  i += 1
}
const option = (name) => {
  const i = args.indexOf(`--${name}`)
  return i === -1 ? undefined : args[i + 1]
}
const number = (name, fallback) => {
  const value = option(name)
  if (value === undefined) return fallback
  const n = Number(value)
  if (!Number.isFinite(n) || n < 0) fail(`invalid number for --${name}: ${value}`)
  return n
}
const since = option('since') === undefined ? -Infinity : Date.parse(option('since'))
if (Number.isNaN(since)) fail(`invalid time for --since: ${option('since')}`)
const resume = number('resume', 25000)
const windows = (option('windows') ?? '200000,150000,100000').split(',').map((w) => {
  const n = Number(w)
  if (!Number.isInteger(n) || n < 50000) fail(`invalid window: ${w}`)
  return n
})

const newestTranscript = () => {
  const root = join(homedir(), '.claude', 'projects')
  let best
  for (const project of readdirSync(root)) {
    const dir = join(root, project)
    if (!statSync(dir).isDirectory()) continue
    for (const name of readdirSync(dir)) {
      if (!name.endsWith('.jsonl')) continue
      const path = join(dir, name)
      const mtime = statSync(path).mtimeMs
      if (best && mtime <= best.mtime) continue
      if (!readFileSync(path, 'utf8').includes('"compact_boundary"')) continue
      best = { path, mtime }
    }
  }
  return best?.path
}

const transcript = option('transcript') ?? newestTranscript()
if (!transcript || !existsSync(transcript)) fail(`no transcript: ${transcript ?? '(none with a compact)'}`)

const turns = []
const compacts = []
const seen = new Set()
for (const line of readFileSync(transcript, 'utf8').split('\n')) {
  if (!line.trim()) continue
  let entry
  try {
    entry = JSON.parse(line)
  } catch {
    continue
  }
  const at = Date.parse(entry.timestamp)
  if (!(at >= since)) continue
  if (entry.type === 'system' && entry.subtype === 'compact_boundary') {
    const m = entry.compactMetadata ?? {}
    compacts.push({ at, trigger: m.trigger, pre: m.preTokens ?? 0, post: m.postTokens ?? 0 })
    turns.push({ at, compact: true })
    continue
  }
  const usage = entry.type === 'assistant' ? entry.message?.usage : undefined
  if (!usage || entry.isSidechain) continue
  const id = entry.message?.id
  if (id && seen.has(id)) continue
  if (id) seen.add(id)
  const context =
    (usage.input_tokens ?? 0) + (usage.cache_read_input_tokens ?? 0) + (usage.cache_creation_input_tokens ?? 0)
  turns.push({ at, context })
}

const calls = turns.filter((t) => !t.compact)
if (calls.length < 2) fail('the transcript has fewer than two calls in the period')
const hours = (calls.at(-1).at - calls[0].at) / HOUR
const median = (values) => {
  const sorted = [...values].sort((a, b) => a - b)
  return sorted.length ? sorted[Math.floor(sorted.length / 2)] : 0
}
const summary = median(compacts.map((c) => c.post)) || 25000
const firsts = turns.flatMap((t, i) =>
  t.compact && turns[i + 1] && !turns[i + 1].compact ? [turns[i + 1].context] : [],
)
const start = median(firsts) || summary + 50000

// The growth of each call; a compact starts a new segment, so its drop is not growth.
const growth = []
let previous
for (const t of turns) {
  if (t.compact) {
    previous = undefined
    continue
  }
  if (previous !== undefined) growth.push(Math.max(0, t.context - previous))
  previous = t.context
}

const simulate = (window) => {
  const base = start + resume
  let context = base
  let cost = TOKEN_WEIGHTS.cacheWrite * base
  let count = 0
  let sum = 0
  for (const d of growth) {
    if (context + d > window) {
      count += 1
      cost += TOKEN_WEIGHTS.cacheRead * context + TOKEN_WEIGHTS.output * summary + TOKEN_WEIGHTS.cacheWrite * base
      context = base
    }
    cost += TOKEN_WEIGHTS.cacheRead * context + TOKEN_WEIGHTS.cacheWrite * d
    context += d
    sum += context
  }
  return {
    window,
    compacts: count,
    perHour: hours > 0 ? count / hours : 0,
    meanContext: sum / growth.length,
    units: cost / 1e6,
  }
}

const rows = windows.map(simulate)
const reference = rows[0].units
const result = {
  transcript,
  hours,
  calls: calls.length,
  meanContext: calls.reduce((s, t) => s + t.context, 0) / calls.length,
  compacts: compacts.map((c) => ({ at: new Date(c.at).toISOString(), trigger: c.trigger, pre: c.pre, post: c.post })),
  assumptions: { summary, start, resume },
  windows: rows.map((r) => ({ ...r, saving: 1 - r.units / reference })),
}

if (args.includes('--json')) {
  console.log(JSON.stringify(result, null, 2))
} else {
  const k = (n) => `${Math.round(n / 1000)}k`
  console.log(`transcript: ${transcript}`)
  console.log(`period: ${hours.toFixed(1)} h, ${calls.length} calls, mean context ${k(result.meanContext)}`)
  console.log(`compacts: ${compacts.length} (${compacts.filter((c) => c.trigger === 'auto').length} auto)`)
  for (const c of result.compacts) console.log(`  ${c.at} ${c.trigger} ${k(c.pre)} -> ${k(c.post)}`)
  console.log(
    `model: summary ${k(summary)}, first call after a compact ${k(start)}, resume reads ${k(resume)} (units: millions of weighted tokens of one model)`,
  )
  console.log('window  compacts  per hour  mean context  units  saving vs first window')
  for (const r of result.windows) {
    console.log(
      `${k(r.window).padEnd(8)}${String(r.compacts).padEnd(10)}${r.perHour.toFixed(2).padEnd(10)}${k(r.meanContext).padEnd(14)}${r.units.toFixed(2).padEnd(7)}${(r.saving * 100).toFixed(1)} %`,
    )
  }
}
