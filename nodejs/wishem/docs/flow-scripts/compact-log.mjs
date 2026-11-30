// Keeps a durable log of each compact of a lead agent session, with its cost and its saving, from the transcripts.
// Usage: node compact-log.mjs record [--transcript <path>]... [--log <path>]
//        node compact-log.mjs report [--since <ISO time>] [--json] [--log <path>]
// The log is the CSV `/workspace/.agent/wishem/compacts.csv`. It holds numbers, times, and session IDs only.
//
// `record` upserts one row for each `system`/`compact_boundary` entry. The key is the session and the time of the
// boundary. A row is replaced when the segment after it has at least as many calls as before (the segment still grows).
// A row of a transcript that is gone stays. The file is written to a temporary file in the same folder and renamed.
// The default transcripts are the main transcripts (never `subagents/`) in `~/.claude/projects/-workspace-opus*/`.
// A session is a lead session when an `attachment` entry after one of its boundaries, before the next model call,
// holds the text "WISHEM LEAD AGENT RESUME" (the SessionStart hook that runs after a compact). `--transcript` skips this check.
// A transcript is read with a stream. Each message ID counts once. Sidechain entries are skipped.
//
// Units are the weighted units of `token-log.mjs` (`token-weights.mjs`), in millions. The context of a call is its input,
// cache write, and cache read tokens. A segment is the main-thread calls between two boundaries (or the session start/end).
//
// MEASURED columns (from the transcript):
//   time, session, trigger, precomputed, durationMs, preTokens, postTokens (the boundary entry); model (last call before);
//   beforeCalls, beforeHours, beforeFirstCtx, beforeMeanCtx, beforeLastCtx, beforeUnits (segment before, with output);
//   firstInput, firstCacheWrite, firstCacheRead, firstUnits (first call after; without its output);
//   resumeCalls, resumeGrowth, resumeUnits (the resume phase, below); afterCalls, afterFirstCtx;
//   repeatedCount, repeatedTokens; cacheLossCalls, cacheLossUnits.
// ESTIMATED columns:
//   summaryUnits: the transcript has no usage of the summary call (checked in 8 transcripts: the boundary says
//     `precomputed`, with `durationMs` of a few ms, and no assistant entry holds the call). The estimate is a read of
//     preTokens (cache read weight) and an output of postTokens. summaryEstimated is always 1.
//   repeatedTokens: the characters of the results divided by 4.
//   savingUnits, netUnits, breakEvenCalls: the counterfactual below. costUnits = summaryUnits + firstUnits + resumeUnits.
//
// The RESUME phase: the calls after the first call after the compact, up to (not including) the first call that starts
// an agent (Agent, SendMessage) or changes something (a tool other than Read, Grep, Glob, ToolSearch, Skill, or a Bash command
// that writes: git commit/push/add/checkout/merge/rebase/reset/stash/worktree, gh create/merge/edit/comment/close, a
// redirect to a file, rm, mv, cp, mkdir, tee, pnpm, npm, ship, merge-when-green), with a limit of 15 calls.
// Its units are the full units of those calls: a conservative cost, because some of that work would happen anyway.
//
// REPEATED work: in the first 30 calls after the compact, the Read calls (same file path) and Bash calls (same command text)
// whose input also occurs in the segment before. The flow file (autonomous-flow.md, lead.md), state.mjs, and the resume hook are
// excluded: the resume steps need them. The count is the calls; the tokens are the size of their results.
//
// SAVING: the counterfactual is that no compact happens and the context stays at the last context before the compact plus the
// growth after it. Each call after the compact then reads (last context before - first context after) more tokens from the
// cache: savingUnits = sum over the calls after of that difference x cache read weight x model weight.
// breakEvenCalls = costUnits / (the saving of one call). Limits of the counterfactual: the context window (the long context
// would pass the window and compact anyway, so a long segment after overstates the saving); a lost cache (a long context
// loses its cache more often, which the counterfactual does not charge); the quality of the answers (a long context and a
// summary have different quality); and the cache write of the growth (the same in both cases).
//
// CACHE LOSS: the calls of the segment before (not the first) with a cache write of at least 20000 tokens and a cache read of
// at most 20 % of the context: the cache expired. cacheLossUnits is the extra cost of the write over a read of the same
// tokens, (cache write weight - cache read weight) x tokens x model weight. These calls cost like a compact.
import { createReadStream, existsSync, mkdirSync, readFileSync, readdirSync, renameSync, writeFileSync } from 'node:fs'
import { homedir } from 'node:os'
import { basename, dirname, join } from 'node:path'
import { createInterface } from 'node:readline'
import { STATE_DIR } from './state-dir.mjs'
import { TOKEN_WEIGHTS, modelWeight } from './token-weights.mjs'

const MARK = 'WISHEM LEAD AGENT RESUME'
const HOUR = 3600 * 1000
const RESUME_LIMIT = 15
const REPEAT_WINDOW = 30
const LOSS_WRITE = 20000
const LOSS_READ_SHARE = 0.2
const EXCLUDED = /autonomous-flow\.md|lead\.md|state\.mjs|resume-hook/
const READ_ONLY_TOOLS = /^(Read|Grep|Glob|ToolSearch|Skill|TaskGet|TaskList|TaskOutput)$/
const WRITING_BASH =
  /\bgit\s+(commit|push|add|checkout|switch|merge|rebase|reset|stash|worktree\s+(add|remove)|branch\s+-[dD])|\bgh\s+(pr|issue)\s+(create|merge|edit|comment|close|reopen)|\bgh\s+api\b.*(--method|-X)\s*(POST|PATCH|PUT|DELETE)|(^|[\s;&|])(rm|mv|cp|mkdir|tee|pnpm|npm)\s|[^0-9&>]>>?\s*[^&\s]|ship\.mjs|merge-when-green/

const DEFAULT_LOG = join(STATE_DIR, 'compacts.csv')
const COLUMNS = [
  'time',
  'session',
  'trigger',
  'precomputed',
  'durationMs',
  'model',
  'preTokens',
  'postTokens',
  'beforeCalls',
  'beforeHours',
  'beforeFirstCtx',
  'beforeMeanCtx',
  'beforeLastCtx',
  'beforeUnits',
  'summaryEstimated',
  'summaryUnits',
  'firstInput',
  'firstCacheWrite',
  'firstCacheRead',
  'firstUnits',
  'resumeCalls',
  'resumeGrowth',
  'resumeUnits',
  'costUnits',
  'repeatedCount',
  'repeatedTokens',
  'afterCalls',
  'afterFirstCtx',
  'savingUnits',
  'netUnits',
  'breakEvenCalls',
  'cacheLossCalls',
  'cacheLossUnits',
]

const USAGE = `usage: node compact-log.mjs record [--transcript <path>]... [--log <path>]
       node compact-log.mjs report [--since <ISO time>] [--json] [--log <path>]`
const fail = (message) => {
  console.error(`${message}\n${USAGE}`)
  process.exit(2)
}

const [command, ...args] = process.argv.slice(2)
const OPTIONS = { record: ['transcript', 'log'], report: ['since', 'log'] }
const FLAGS = { record: [], report: ['json'] }
if (!OPTIONS[command]) fail(command ? `unknown command: ${command}` : 'missing command')
const given = new Map()
for (let i = 0; i < args.length; i++) {
  const name = args[i].slice(2)
  if (FLAGS[command].includes(name) && args[i].startsWith('--')) {
    given.set(name, [true])
    continue
  }
  if (!args[i].startsWith('--') || !OPTIONS[command].includes(name)) fail(`unknown argument: ${args[i]}`)
  if (args[i + 1] === undefined || args[i + 1].startsWith('--')) fail(`missing value for ${args[i]}`)
  given.set(name, [...(given.get(name) ?? []), args[i + 1]])
  i += 1
}
const logPath = given.get('log')?.at(-1) ?? DEFAULT_LOG

const context = (u) => (u.input_tokens ?? 0) + (u.cache_creation_input_tokens ?? 0) + (u.cache_read_input_tokens ?? 0)
const unitsOf = (model, u, withOutput = true) =>
  (modelWeight(model) *
    ((u.input_tokens ?? 0) * TOKEN_WEIGHTS.input +
      (u.cache_creation_input_tokens ?? 0) * TOKEN_WEIGHTS.cacheWrite +
      (u.cache_read_input_tokens ?? 0) * TOKEN_WEIGHTS.cacheRead +
      (withOutput ? (u.output_tokens ?? 0) * TOKEN_WEIGHTS.output : 0))) /
  1e6
const round = (n) => Number(n.toFixed(9))

/** Reads a transcript with a stream: the main-thread calls and the compact boundaries in order, and the size of each tool result. */
const readTranscript = async (file) => {
  const events = []
  const byId = new Map()
  const resultChars = new Map()
  let waiting
  const lines = createInterface({ input: createReadStream(file, { encoding: 'utf8' }), crlfDelay: Infinity })
  for await (const line of lines) {
    const isCall = line.includes('"type":"assistant"')
    const isBoundary = line.includes('"compact_boundary"')
    const isResult = line.includes('"tool_result"')
    const isMark = waiting !== undefined && line.includes(MARK)
    if (!isCall && !isBoundary && !isResult && !isMark) continue
    let entry
    try {
      entry = JSON.parse(line)
    } catch {
      continue
    }
    if (entry.isSidechain) continue
    if (entry.type === 'system' && entry.subtype === 'compact_boundary') {
      const m = entry.compactMetadata ?? {}
      waiting = { kind: 'boundary', at: Date.parse(entry.timestamp), meta: m, mark: false }
      events.push(waiting)
    } else if (entry.type === 'assistant' && entry.message?.usage) {
      waiting = undefined
      const id = entry.message.id
      const tools = (Array.isArray(entry.message.content) ? entry.message.content : [])
        .filter((c) => c.type === 'tool_use')
        .map((c) => ({ id: c.id, name: c.name, input: c.input ?? {} }))
      const known = id ? byId.get(id) : undefined
      if (known) {
        known.usage = entry.message.usage
        for (const t of tools) if (!known.tools.some((x) => x.id === t.id)) known.tools.push(t)
        continue
      }
      const event = {
        kind: 'call',
        at: Date.parse(entry.timestamp),
        model: entry.message.model ?? 'unknown',
        usage: entry.message.usage,
        tools,
      }
      if (id) byId.set(id, event)
      events.push(event)
    } else if (entry.type === 'user' && Array.isArray(entry.message?.content)) {
      for (const c of entry.message.content) {
        if (c.type !== 'tool_result') continue
        const text = Array.isArray(c.content) ? c.content.map((x) => x.text ?? '').join('') : String(c.content ?? '')
        resultChars.set(c.tool_use_id, text.length)
      }
    } else if (isMark && entry.type === 'attachment') waiting.mark = true
  }
  return { events, resultChars }
}

const changes = (call) =>
  call.tools.some((t) =>
    t.name === 'Bash' ? WRITING_BASH.test(String(t.input.command ?? '')) : !READ_ONLY_TOOLS.test(t.name),
  )
const keysOf = (call) =>
  call.tools.flatMap((t) => {
    const value =
      t.name === 'Read' ? t.input.file_path
      : t.name === 'Bash' ? t.input.command
      : undefined
    return typeof value === 'string' && !EXCLUDED.test(value) ? [{ id: t.id, key: `${t.name}\0${value.trim()}` }] : []
  })

/** One row for each boundary of a transcript. */
const rowsOf = ({ events, resultChars }, session) => {
  const rows = []
  const boundaries = events.flatMap((e, i) => (e.kind === 'boundary' ? [i] : []))
  boundaries.forEach((b, n) => {
    const from = n === 0 ? 0 : boundaries[n - 1] + 1
    const to = boundaries[n + 1] ?? events.length
    const before = events.slice(from, b).filter((e) => e.kind === 'call')
    const after = events.slice(b + 1, to).filter((e) => e.kind === 'call')
    const { meta, at } = events[b]
    const model = before.at(-1)?.model ?? after[0]?.model ?? 'unknown'
    const ctx = before.map((c) => context(c.usage))
    const lastBefore = ctx.at(-1) ?? 0
    const first = after[0]
    const firstCtx = first ? context(first.usage) : 0
    const pre = meta.preTokens ?? 0
    const post = meta.postTokens ?? 0

    const summaryUnits = (modelWeight(model) * (pre * TOKEN_WEIGHTS.cacheRead + post * TOKEN_WEIGHTS.output)) / 1e6
    const firstUnits = first ? unitsOf(first.model, first.usage, false) : 0

    let resumeEnd = 0
    for (let i = 1; i < Math.min(after.length, RESUME_LIMIT + 1); i++) {
      if (changes(after[i])) break
      resumeEnd = i
    }
    const resume = after.slice(1, resumeEnd + 1)
    const resumeUnits = resume.reduce((s, c) => s + unitsOf(c.model, c.usage), 0)
    const resumeGrowth = resumeEnd > 0 ? context(after[resumeEnd].usage) - firstCtx : 0

    const seenBefore = new Set(before.flatMap((c) => keysOf(c).map((k) => k.key)))
    let repeatedCount = 0
    let repeatedChars = 0
    for (const c of after.slice(0, REPEAT_WINDOW))
      for (const k of keysOf(c))
        if (seenBefore.has(k.key)) {
          repeatedCount += 1
          repeatedChars += resultChars.get(k.id) ?? 0
        }

    const gain = Math.max(0, lastBefore - firstCtx)
    const savingUnits = after.reduce((s, c) => s + (gain * TOKEN_WEIGHTS.cacheRead * modelWeight(c.model)) / 1e6, 0)
    const costUnits = summaryUnits + firstUnits + resumeUnits
    const perCall = first ? (gain * TOKEN_WEIGHTS.cacheRead * modelWeight(first.model)) / 1e6 : 0

    const losses = before.slice(1).filter((c) => {
      const u = c.usage
      return (
        (u.cache_creation_input_tokens ?? 0) >= LOSS_WRITE &&
        (u.cache_read_input_tokens ?? 0) <= LOSS_READ_SHARE * context(u)
      )
    })
    const cacheLossUnits = losses.reduce(
      (s, c) =>
        s +
        (modelWeight(c.model) *
          (c.usage.cache_creation_input_tokens ?? 0) *
          (TOKEN_WEIGHTS.cacheWrite - TOKEN_WEIGHTS.cacheRead)) /
          1e6,
      0,
    )

    rows.push({
      mark: events[b].mark,
      row: {
        time: new Date(at).toISOString(),
        session,
        trigger: meta.trigger ?? '',
        precomputed: String(meta.precomputed ?? ''),
        durationMs: meta.durationMs ?? '',
        model,
        preTokens: pre,
        postTokens: post,
        beforeCalls: before.length,
        beforeHours: before.length ? round((before.at(-1).at - before[0].at) / HOUR) : 0,
        beforeFirstCtx: ctx[0] ?? 0,
        beforeMeanCtx: ctx.length ? Math.round(ctx.reduce((s, v) => s + v, 0) / ctx.length) : 0,
        beforeLastCtx: lastBefore,
        beforeUnits: round(before.reduce((s, c) => s + unitsOf(c.model, c.usage), 0)),
        summaryEstimated: 1,
        summaryUnits: round(summaryUnits),
        firstInput: first?.usage.input_tokens ?? 0,
        firstCacheWrite: first?.usage.cache_creation_input_tokens ?? 0,
        firstCacheRead: first?.usage.cache_read_input_tokens ?? 0,
        firstUnits: round(firstUnits),
        resumeCalls: resume.length,
        resumeGrowth,
        resumeUnits: round(resumeUnits),
        costUnits: round(costUnits),
        repeatedCount,
        repeatedTokens: Math.round(repeatedChars / 4),
        afterCalls: after.length,
        afterFirstCtx: firstCtx,
        savingUnits: round(savingUnits),
        netUnits: round(savingUnits - costUnits),
        breakEvenCalls: perCall > 0 ? round(costUnits / perCall) : '',
        cacheLossCalls: losses.length,
        cacheLossUnits: round(cacheLossUnits),
      },
    })
  })
  return rows
}

const readLog = () => {
  if (!existsSync(logPath)) return []
  const [head, ...body] = readFileSync(logPath, 'utf8').split('\n').filter(Boolean)
  const keys = head.split(',')
  return body.map((l) => Object.fromEntries(l.split(',').map((v, i) => [keys[i], v])))
}

const defaultTranscripts = () => {
  const root = join(homedir(), '.claude', 'projects')
  if (!existsSync(root)) return []
  return readdirSync(root)
    .filter((d) => d.startsWith('-workspace-opus'))
    .flatMap((d) =>
      readdirSync(join(root, d), { withFileTypes: true })
        .filter((e) => e.isFile() && e.name.endsWith('.jsonl'))
        .map((e) => join(root, d, e.name)),
    )
}

if (command === 'record') {
  const explicit = given.get('transcript')
  for (const t of explicit ?? []) if (!existsSync(t)) fail(`no transcript: ${t}`)
  const files = explicit ?? defaultTranscripts()
  const table = new Map(readLog().map((r) => [`${r.session}|${r.time}`, r]))
  let recorded = 0
  for (const file of files) {
    const session = basename(file).replace(/\.jsonl$/, '')
    const found = rowsOf(await readTranscript(file), session)
    if (!explicit && !found.some((r) => r.mark)) continue
    for (const { row } of found) {
      const key = `${row.session}|${row.time}`
      const old = table.get(key)
      if (old && Number(old.afterCalls) > row.afterCalls) continue
      table.set(key, Object.fromEntries(COLUMNS.map((c) => [c, String(row[c])])))
      recorded += 1
    }
  }
  const sorted = [...table.values()].sort((a, b) => a.time.localeCompare(b.time) || a.session.localeCompare(b.session))
  if (sorted.length > 0 || existsSync(logPath)) {
    mkdirSync(dirname(logPath), { recursive: true })
    const temporary = join(dirname(logPath), `.${basename(logPath)}.${process.pid}.tmp`)
    writeFileSync(
      temporary,
      `${[COLUMNS.join(','), ...sorted.map((r) => COLUMNS.map((c) => r[c] ?? '').join(','))].join('\n')}\n`,
    )
    renameSync(temporary, logPath)
  }
  console.log(`recorded ${recorded} compacts from ${files.length} transcripts, ${sorted.length} rows in ${logPath}`)
} else {
  const since = given.has('since') ? Date.parse(given.get('since')[0]) : -Infinity
  if (Number.isNaN(since)) fail(`invalid time for --since: ${given.get('since')[0]}`)
  if (!existsSync(logPath)) fail(`no log: ${logPath}`)
  const rows = readLog().filter((r) => Date.parse(r.time) >= since)
  const num = (r, c) => Number(r[c]) || 0
  const median = (values) => {
    const s = [...values].sort((a, b) => a - b)
    return (
      s.length ?
        s.length % 2 ?
          s[(s.length - 1) / 2]
        : (s[s.length / 2 - 1] + s[s.length / 2]) / 2
      : null
    )
  }
  const sum = (c) => rows.reduce((s, r) => s + num(r, c), 0)
  const totals = {
    compacts: rows.length,
    cost: sum('costUnits'),
    saving: sum('savingUnits'),
    net: sum('netUnits'),
    medianBreakEvenCalls: median(rows.filter((r) => r.breakEvenCalls !== '').map((r) => num(r, 'breakEvenCalls'))),
    repeatedTokens: sum('repeatedTokens'),
    cacheLossCalls: sum('cacheLossCalls'),
    cacheLossUnits: sum('cacheLossUnits'),
  }
  if (given.has('json')) console.log(JSON.stringify({ rows, totals }, null, 2))
  else {
    const k = (n) => `${Math.round(n / 1000)}k`
    const u = (n) => n.toFixed(2)
    console.log('time             session  trig   ctx k->k    cost   save    net  break-even  after  repeat  loss')
    for (const r of rows) {
      const be = r.breakEvenCalls === '' ? '-' : num(r, 'breakEvenCalls').toFixed(1)
      console.log(
        [
          r.time.slice(0, 16),
          r.session.slice(0, 8).padEnd(8),
          r.trigger.padEnd(6),
          `${k(num(r, 'beforeLastCtx'))}>${k(num(r, 'afterFirstCtx'))}`.padEnd(9),
          u(num(r, 'costUnits')).padStart(6),
          u(num(r, 'savingUnits')).padStart(6),
          u(num(r, 'netUnits')).padStart(6),
          be.padStart(10),
          String(num(r, 'afterCalls')).padStart(6),
          k(num(r, 'repeatedTokens')).padStart(6),
          String(num(r, 'cacheLossCalls')).padStart(5),
        ].join(' '),
      )
    }
    const be = totals.medianBreakEvenCalls === null ? '-' : totals.medianBreakEvenCalls.toFixed(1)
    console.log(
      `total ${totals.compacts} compacts: cost ${u(totals.cost)}, saving ${u(totals.saving)}, net ${u(totals.net)}, median break-even ${be} calls`,
    )
    console.log(
      `repeated ${k(totals.repeatedTokens)} tokens; cache loss ${totals.cacheLossCalls} calls, ${u(totals.cacheLossUnits)} units (units: millions, weighted)`,
    )
  }
}
