// Sums the tokens of each Claude Code session and of its subagents, from the transcripts of all projects of this user.
// Usage: node token-log.mjs [--session <id>] [--since <ISO time>] [--until <ISO time>] [--by agent|model|day|hour|change|session] [--json]
import { existsSync, readFileSync, readdirSync } from 'node:fs'
import { homedir } from 'node:os'
import { join } from 'node:path'

const PROJECTS = join(homedir(), '.claude', 'projects')

const args = process.argv.slice(2)
const option = (name) => {
  const i = args.indexOf(`--${name}`)
  return i === -1 ? undefined : args[i + 1]
}
const by = option('by') ?? 'agent'
const since = option('since') ? Date.parse(option('since')) : -Infinity
const until = option('until') ? Date.parse(option('until')) : Infinity
const asJson = args.includes('--json')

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
    seen.set(m.id, { time: Date.parse(o.timestamp), model: m.model ?? 'unknown', usage: m.usage })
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
    sources.push({ session, agent: 'lead', name: 'lead agent', file: mainFile })
    const subDir = join(dir, session, 'subagents')
    if (!existsSync(subDir)) continue
    const names = agentNames(mainFile)
    for (const s of readdirSync(subDir).filter((x) => x.endsWith('.jsonl'))) {
      const id = s.replace(/^agent-/, '').replace(/\.jsonl$/, '')
      sources.push({ session, agent: id, name: names.get(id) ?? '', file: join(subDir, s) })
    }
  }
}

/** The change or issue that a description names, for example "843" in "Review 843 Task 2" or "#881". */
const changeOf = (name) => /#?(\d{3,4})\b/.exec(name)?.[1] ?? (name === 'lead agent' ? 'lead' : 'other')
const hourOf = (t) => new Date(t).toISOString().slice(0, 13) + ':00Z'
const keyOf = (source, call) =>
  by === 'model' ? call.model
  : by === 'day' ? new Date(call.time).toISOString().slice(0, 10)
  : by === 'hour' ? hourOf(call.time)
  : by === 'change' ? changeOf(source.name)
  : by === 'session' ? source.session
  : `${source.session.slice(0, 8)} ${source.agent} ${source.name}`.trim()

const rows = new Map()
const total = { calls: 0, input: 0, cacheWrite: 0, cacheRead: 0, output: 0 }
for (const source of sources) {
  if (!existsSync(source.file)) continue
  for (const call of calls(source.file)) {
    if (call.time < since || call.time >= until) continue
    const key = keyOf(source, call)
    const row = rows.get(key) ?? { key, calls: 0, input: 0, cacheWrite: 0, cacheRead: 0, output: 0, models: new Set() }
    const u = call.usage
    for (const target of [row, total]) {
      target.calls += 1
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
      { session: onlySession ?? 'all', by, rows: sorted.map((r) => ({ ...r, models: [...r.models] })), total },
      null,
      2,
    ),
  )
} else {
  const k = (n) => `${(n / 1000).toFixed(0)}k`
  console.log(`session ${onlySession ?? 'all'}, by ${by}`)
  console.log('calls\tinput\tcache_write\tcache_read\toutput\tkey')
  for (const r of sorted)
    console.log(`${r.calls}\t${k(r.input)}\t${k(r.cacheWrite)}\t${k(r.cacheRead)}\t${k(r.output)}\t${r.key}`)
  console.log(
    `${total.calls}\t${k(total.input)}\t${k(total.cacheWrite)}\t${k(total.cacheRead)}\t${k(total.output)}\ttotal`,
  )
}
