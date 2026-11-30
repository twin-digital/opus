// Sums the tokens of each Claude Code session and of its subagents, from the transcripts of all projects of this user.
// Usage: node token-log.mjs [--session <id>] [--since <ISO time>] [--until <ISO time>] [--by agent|model|day|hour|change|session] [--json] [--cumulative-at <ISO time>,...]
// `--cumulative-at` adds `cumulative` to the JSON: the output, cache write, and weighted units from `--since` up to each time.
// `weighted` is the estimate of the cost in units (MODEL_WEIGHTS and TOKEN_WEIGHTS below).
import { existsSync, readFileSync, readdirSync } from 'node:fs'
import { homedir } from 'node:os'
import { basename, join } from 'node:path'

const PROJECTS = join(homedir(), '.claude', 'projects')

const args = process.argv.slice(2)
const USAGE =
  'usage: node token-log.mjs [--session <id>] [--since <ISO time>] [--until <ISO time>] [--by agent|model|day|hour|change|session] [--json] [--cumulative-at <ISO time>,...]'
const fail = (message) => {
  console.error(`${message}\n${USAGE}`)
  process.exit(2)
}
const VALUE_OPTIONS = ['session', 'since', 'until', 'by', 'cumulative-at']
for (let i = 0; i < args.length; i++) {
  const a = args[i]
  if (a === '--json') continue
  if (!a.startsWith('--') || !VALUE_OPTIONS.includes(a.slice(2))) fail(`unknown argument: ${a}`)
  if (args[i + 1] === undefined || args[i + 1].startsWith('--')) fail(`missing value for ${a}`)
  i += 1
}
const option = (name) => {
  const i = args.indexOf(`--${name}`)
  return i === -1 ? undefined : args[i + 1]
}
const time = (name, fallback) => {
  const value = option(name)
  if (value === undefined) return fallback
  const t = Date.parse(value)
  if (Number.isNaN(t)) fail(`invalid time for --${name}: ${value}`)
  return t
}
const BY = ['agent', 'model', 'day', 'hour', 'change', 'session']
const by = option('by') ?? 'agent'
if (!BY.includes(by)) fail(`invalid value for --by: ${by}`)
const since = time('since', -Infinity)
const until = time('until', Infinity)
const asJson = args.includes('--json')
const cumulativeAt = (option('cumulative-at')?.split(',') ?? []).map((value) => {
  const t = Date.parse(value)
  if (Number.isNaN(t)) fail(`invalid time for --cumulative-at: ${value}`)
  return t
})

const onlySession = option('session')

const lines = (file) => readFileSync(file, 'utf8').split('\n').filter(Boolean)
const parse = (line) => {
  try {
    return JSON.parse(line)
  } catch {
    return undefined
  }
}

/** Each model call of a transcript once, by message ID, with its time, model and usage. */
const calls = (file) => {
  const seen = new Map()
  for (const line of lines(file)) {
    const o = parse(line)
    const m = o?.message
    if (o?.type !== 'assistant' || !m?.usage || !m.id) continue
    seen.set(m.id, { id: m.id, time: Date.parse(o.timestamp), model: m.model ?? 'unknown', usage: m.usage })
  }
  return [...seen.values()]
}

/** The description of each Agent call of a lead agent, by agent ID. */
const agentNames = (mainFile) => {
  const byToolUse = new Map()
  const names = new Map()
  if (!existsSync(mainFile)) return names
  for (const line of lines(mainFile)) {
    const o = parse(line)
    const content = o?.message?.content
    if (!Array.isArray(content)) continue
    for (const c of content) {
      if (c.type === 'tool_use' && c.name === 'Agent') byToolUse.set(c.id, c.input?.description ?? '')
      if (c.type === 'tool_result' && byToolUse.has(c.tool_use_id)) {
        const text = Array.isArray(c.content) ? c.content.map((x) => x.text ?? '').join('') : String(c.content ?? '')
        const id = /agentId: (\w+)/.exec(text)?.[1]
        if (id) names.set(id, byToolUse.get(c.tool_use_id))
      }
    }
  }
  return names
}

/** The `.jsonl` files under a folder, at any depth. */
const jsonlFiles = (dir) =>
  readdirSync(dir, { withFileTypes: true }).flatMap((e) =>
    e.isDirectory() ? jsonlFiles(join(dir, e.name))
    : e.name.endsWith('.jsonl') ? [join(dir, e.name)]
    : [],
  )

/** The change of a lead agent session: the number or the name of the worktree in the first cwd of its transcript. */
const leadChange = (file) => {
  for (const line of lines(file).slice(0, 50)) {
    const cwd = parse(line)?.cwd
    const name = typeof cwd === 'string' ? /\/\.claude\/worktrees\/([^/]+)/.exec(cwd)?.[1] : undefined
    if (name) return /^(\d{3,4})-/.exec(name)?.[1] ?? name
  }
  return 'lead'
}

/** The `.meta.json` beside a subagent transcript: its description and, for a nested agent, `parentAgentId`. */
const metaOf = (transcript) => {
  try {
    return JSON.parse(readFileSync(transcript.replace(/\.jsonl$/, '.meta.json'), 'utf8'))
  } catch {
    return {}
  }
}

/** Each transcript of each session of each project: the lead agent of the session, then its subagents. */
const sources = []
for (const project of readdirSync(PROJECTS)) {
  const dir = join(PROJECTS, project)
  let files
  try {
    files = readdirSync(dir).filter((f) => f.endsWith('.jsonl'))
  } catch {
    continue
  }
  for (const f of files) {
    const session = f.replace(/\.jsonl$/, '')
    if (onlySession && session !== onlySession) continue
    const mainFile = join(dir, f)
    sources.push({ session, agent: 'lead', name: 'lead agent', file: mainFile, change: leadChange(mainFile) })
    const subDir = join(dir, session, 'subagents')
    if (!existsSync(subDir)) continue
    const names = agentNames(mainFile)
    for (const s of jsonlFiles(subDir)) {
      const id = basename(s)
        .replace(/^agent-/, '')
        .replace(/\.jsonl$/, '')
      const meta = metaOf(s)
      sources.push({
        session,
        agent: id,
        name: names.get(id) ?? meta.description ?? '',
        parent: meta.parentAgentId,
        file: s,
      })
    }
  }
}

/** The change or issue that a description names: "#<n>" or "<n>-<name>", for example "#881" or "843-flow-x". */
const changeOf = (source) =>
  source.change ?? /#(\d+)\b/.exec(source.name)?.[1] ?? /\b(\d{3,4})-[a-z]/.exec(source.name)?.[1] ?? 'other'
const hourOf = (t) => new Date(t).toISOString().slice(0, 13) + ':00Z'
const keyOf = (source, call) =>
  by === 'model' ? call.model
  : by === 'day' ? new Date(call.time).toISOString().slice(0, 10)
  : by === 'hour' ? hourOf(call.time)
  : by === 'change' ? changeOf(source)
  : by === 'session' ? source.session
  : `${source.session.slice(0, 8)} ${source.agent} ${source.name}`.trim()

/**
 * The weights of the weighted units: an estimate of the cost of a call, in millions of input tokens of a sonnet model.
 * A model whose name has no key here gets the weight 1. The weights are a fit to the reports of the owner, not a price list.
 */
export const MODEL_WEIGHTS = { opus: 5, sonnet: 1, haiku: 1 / 3 }
export const TOKEN_WEIGHTS = { input: 1, cacheWrite: 1.25, cacheRead: 0.1, output: 5 }
const modelWeight = (model) => Object.entries(MODEL_WEIGHTS).find(([name]) => String(model).includes(name))?.[1] ?? 1
const weightedOf = (model, u) =>
  (modelWeight(model) *
    ((u.input_tokens ?? 0) * TOKEN_WEIGHTS.input +
      (u.cache_creation_input_tokens ?? 0) * TOKEN_WEIGHTS.cacheWrite +
      (u.cache_read_input_tokens ?? 0) * TOKEN_WEIGHTS.cacheRead +
      (u.output_tokens ?? 0) * TOKEN_WEIGHTS.output)) /
  1e6

const rows = new Map()
const seenIds = new Set()
const cumulative = cumulativeAt.map((at) => ({ at, output: 0, cacheWrite: 0, weighted: 0 }))
const total = { calls: 0, input: 0, cacheWrite: 0, cacheRead: 0, output: 0, weighted: 0 }
for (const source of sources) {
  if (!existsSync(source.file)) continue
  for (const call of calls(source.file)) {
    if (seenIds.has(call.id)) continue
    seenIds.add(call.id)
    if (call.time < since || call.time >= until) continue
    for (const c of cumulative)
      if (call.time < c.at) {
        c.output += call.usage.output_tokens ?? 0
        c.cacheWrite += call.usage.cache_creation_input_tokens ?? 0
        c.weighted += weightedOf(call.model, call.usage)
      }
    const key = keyOf(source, call)
    const row = rows.get(key) ?? {
      key,
      parent: source.parent ?? '-',
      calls: 0,
      input: 0,
      cacheWrite: 0,
      cacheRead: 0,
      output: 0,
      weighted: 0,
      models: new Set(),
    }
    const u = call.usage
    for (const target of [row, total]) {
      target.calls += 1
      target.weighted += weightedOf(call.model, u)
      target.input += u.input_tokens ?? 0
      target.cacheWrite += u.cache_creation_input_tokens ?? 0
      target.cacheRead += u.cache_read_input_tokens ?? 0
      target.output += u.output_tokens ?? 0
    }
    row.models.add(call.model)
    rows.set(key, row)
  }
}

const sorted = [...rows.values()].sort((a, b) =>
  by === 'day' || by === 'hour' ? a.key.localeCompare(b.key) : b.output + b.cacheWrite - (a.output + a.cacheWrite),
)
if (asJson) {
  console.log(
    JSON.stringify(
      {
        session: onlySession ?? 'all',
        by,
        rows: sorted.map(({ parent, ...r }) => ({
          ...r,
          ...(by === 'agent' ? { parent } : {}),
          models: [...r.models],
        })),
        total,
        cumulative,
      },
      null,
      2,
    ),
  )
} else {
  const k = (n) => `${(n / 1000).toFixed(0)}k`
  console.log(`session ${onlySession ?? 'all'}, by ${by}`)
  // In `--by agent`, the last column is the parent agent ID of a nested agent ("-" when there is none).
  const parentColumn = (value) => (by === 'agent' ? `\t${value}` : '')
  console.log(`calls\tinput\tcache_write\tcache_read\toutput\tweighted\tkey${parentColumn('parent')}`)
  for (const r of sorted)
    console.log(
      `${r.calls}\t${k(r.input)}\t${k(r.cacheWrite)}\t${k(r.cacheRead)}\t${k(r.output)}\t${r.weighted.toFixed(1)}\t${r.key}${parentColumn(r.parent)}`,
    )
  console.log(
    `${total.calls}\t${k(total.input)}\t${k(total.cacheWrite)}\t${k(total.cacheRead)}\t${k(total.output)}\t${total.weighted.toFixed(1)}\ttotal${parentColumn('-')}`,
  )
}
