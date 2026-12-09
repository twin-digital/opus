// Metrics for the control page: transcript tokens, agents, turns, resources, and GitHub counts.
// The transcript scan is incremental. It keeps its cache in <state>/metrics-cache.json.
import { execFile } from 'node:child_process'
import { closeSync, existsSync, openSync, readFileSync, readSync, readdirSync, statSync, writeFileSync } from 'node:fs'
import { homedir } from 'node:os'
import { join } from 'node:path'
import { promisify } from 'node:util'

export const DAYS = 14
const HOUR = 3_600_000
const SAMPLE = 600_000
const MODEL_WEIGHTS = { opus: 5, sonnet: 1, haiku: 1 / 3 }
const TOKEN_WEIGHTS = [1, 5, 1.25, 0.1] // input, output, cacheWrite, cacheRead
const modelName = (model) =>
  ['fable', ...Object.keys(MODEL_WEIGHTS)].find((name) => String(model).includes(name)) ?? 'other'
export const units = (model, tokens) =>
  (MODEL_WEIGHTS[model] ?? 1) * tokens.reduce((sum, value, index) => sum + value * TOKEN_WEIGHTS[index], 0)

/** Category of a subagent, from its meta description. */
export const category = (description = '') => {
  const text = description.toLowerCase()
  for (const [name, pattern] of [
    ['sublead', /sub-?lead/],
    ['break-test', /break-?test/],
    ['gate', /gate/],
    ['fixer', /fix/],
    ['implementer', /implement/],
    ['judge', /judge/],
    ['review', /review/],
    ['plan', /plan/],
    ['scout', /scout/],
    ['finisher', /finish/],
  ])
    if (pattern.test(text)) return name
  return 'other'
}

const hourKey = (ms) => Math.floor(ms / HOUR) * HOUR

const projectDirs = (root) =>
  existsSync(root) ?
    readdirSync(root)
      .filter((name) => name.startsWith('-workspace-opus') || name === '-workspace--agent-wishem-concierge')
      .map((name) => join(root, name))
  : []

/** Lists each transcript file with its kind: lead (main session of the repository), concierge, or sub. */
const transcripts = (root, since) => {
  const files = []
  const add = (path, kind, metaPath) => {
    try {
      const stat = statSync(path)
      if (stat.mtimeMs >= since) files.push({ path, kind, metaPath, size: stat.size, mtimeMs: stat.mtimeMs })
    } catch {}
  }
  for (const dir of projectDirs(root)) {
    const kind =
      dir.endsWith('concierge') ? 'concierge'
      : dir.endsWith('-workspace-opus') ? 'lead'
      : 'session'
    for (const entry of readdirSync(dir, { withFileTypes: true })) {
      if (entry.isFile() && entry.name.endsWith('.jsonl')) add(join(dir, entry.name), kind)
      else if (entry.isDirectory()) {
        const sub = join(dir, entry.name, 'subagents')
        if (existsSync(sub))
          for (const name of readdirSync(sub))
            if (name.endsWith('.jsonl')) add(join(sub, name), 'sub', join(sub, name.replace(/\.jsonl$/, '.meta.json')))
      }
    }
  }
  return files
}

const emptyRecord = () => ({ offset: 0, lastId: null, first: null, last: null, hours: {}, turns: {}, calls: {} })

/** Reads the new bytes of one transcript and adds them to its record. */
const readMore = (file, record) => {
  const fd = openSync(file.path, 'r')
  try {
    const buffer = Buffer.alloc(Math.min(file.size - record.offset, 64 * 1024 * 1024))
    let rest = ''
    while (record.offset < file.size) {
      const count = readSync(fd, buffer, 0, Math.min(buffer.length, file.size - record.offset), record.offset)
      if (!count) break
      const text = rest + buffer.toString('utf8', 0, count)
      const end = text.lastIndexOf('\n')
      if (end < 0) {
        rest = text
        record.offset += count
        continue
      }
      rest = text.slice(end + 1)
      record.offset += count
      for (const line of text.slice(0, end).split('\n')) addLine(line, file.kind, record)
    }
    record.offset -= Buffer.byteLength(rest)
  } finally {
    closeSync(fd)
  }
}

const addLine = (line, kind, record) => {
  const isUsage = line.includes('"usage"')
  const isTurn =
    kind !== 'sub' &&
    line.includes('"type":"user"') &&
    !line.includes('"tool_result"') &&
    !line.includes('"isMeta":true')
  if (!isUsage && !isTurn) return
  let entry
  try {
    entry = JSON.parse(line)
  } catch {
    return
  }
  const ms = Date.parse(entry.timestamp)
  if (!ms) return
  record.first = Math.min(record.first ?? ms, ms)
  record.last = Math.max(record.last ?? ms, ms)
  const key = hourKey(ms)
  if (entry.type === 'user' && isTurn && !entry.isCompactSummary) {
    record.turns[key] = (record.turns[key] ?? 0) + 1
    return
  }
  const usage = entry.message?.usage
  if (entry.type !== 'assistant' || !usage || entry.message.id === record.lastId) return
  record.lastId = entry.message.id
  const model = modelName(entry.message.model)
  const hour = (record.hours[key] ??= {})
  const sums = (hour[model] ??= [0, 0, 0, 0])
  sums[0] += usage.input_tokens ?? 0
  sums[1] += usage.output_tokens ?? 0
  sums[2] += usage.cache_creation_input_tokens ?? 0
  sums[3] += usage.cache_read_input_tokens ?? 0
  record.calls[key] = (record.calls[key] ?? 0) + 1
}

/** Brings the cache up to date with the transcripts. Returns the cache. */
export const scan = ({ stateDir, root = join(homedir(), '.claude', 'projects'), now = Date.now() }) => {
  const cachePath = join(stateDir, 'metrics-cache.json')
  const since = now - DAYS * 24 * HOUR
  let cache = { files: {} }
  try {
    cache = JSON.parse(readFileSync(cachePath, 'utf8'))
  } catch {}
  const files = {}
  for (const file of transcripts(root, since)) {
    let record = cache.files[file.path]
    if (!record || record.offset > file.size) record = emptyRecord()
    record.kind = file.kind
    if (record.offset < file.size) readMore(file, record)
    if (file.metaPath && !record.finished) {
      try {
        const meta = JSON.parse(readFileSync(file.metaPath, 'utf8'))
        Object.assign(record, {
          category: category(meta.description),
          description: meta.description,
          finished: Boolean(meta.finished),
        })
      } catch {
        record.category ??= 'other'
      }
    }
    record.mtimeMs = file.mtimeMs
    files[file.path] = record
  }
  cache = { files, scannedAt: now }
  writeFileSync(cachePath, JSON.stringify(cache))
  return cache
}

/** Hourly and sampled series from the cache. */
export const transcriptSeries = (cache, now = Date.now()) => {
  const since = hourKey(now - DAYS * 24 * HOUR)
  const tokens = {},
    turns = {},
    calls = {},
    done = {}
  const intervals = []
  for (const record of Object.values(cache.files)) {
    for (const [key, models] of Object.entries(record.hours)) {
      if (key < since) continue
      const row = (tokens[key] ??= {})
      for (const [model, sums] of Object.entries(models)) {
        const slot = (row[model] ??= { input: 0, output: 0, cacheWrite: 0, cacheRead: 0, units: 0 })
        slot.input += sums[0]
        slot.output += sums[1]
        slot.cacheWrite += sums[2]
        slot.cacheRead += sums[3]
        slot.units += units(model, sums)
        const who = (row._by ??= {})
        who[record.kind === 'sub' ? record.category : record.kind] =
          (who[record.kind === 'sub' ? record.category : record.kind] ?? 0) + units(model, sums)
      }
    }
    for (const [key, count] of Object.entries(record.turns))
      if (key >= since) (turns[key] ??= {})[record.kind] = (turns[key]?.[record.kind] ?? 0) + count
    for (const [key, count] of Object.entries(record.calls))
      if (key >= since) (calls[key] ??= {})[record.kind] = (calls[key]?.[record.kind] ?? 0) + count
    if (record.kind === 'sub' && record.first) {
      const end = record.finished || now - record.mtimeMs > 30 * 60_000 ? record.last : now
      intervals.push([record.first, end, record.category])
      if (record.finished) {
        const key = hourKey(record.last)
        ;(done[key] ??= {})[record.category] = (done[key]?.[record.category] ?? 0) + 1
      }
    }
  }
  const sessions = Object.values(cache.files)
    .filter((record) => record.kind !== 'sub' && record.first)
    .map((record) => [record.first, now - record.mtimeMs < 10 * 60_000 ? now : record.last, record.kind])
  const agents = []
  for (let time = Math.floor((now - DAYS * 24 * HOUR) / SAMPLE) * SAMPLE; time <= now; time += SAMPLE) {
    const row = { time, total: 0 }
    for (const [start, end, name] of intervals)
      if (start <= time && end >= time) {
        row[name] = (row[name] ?? 0) + 1
        row.total++
      }
    row.sessions = sessions.filter(([start, end]) => start <= time && end >= time).length
    agents.push(row)
  }
  const sort = (object) =>
    Object.entries(object)
      .map(([key, value]) => ({ time: Number(key), ...value }))
      .sort((a, b) => a.time - b.time)
  return { tokens: sort(tokens), turns: sort(turns), calls: sort(calls), done: sort(done), agents }
}

/** Parses a simple CSV (quoted fields allowed). */
export const parseCsv = (text, header) => {
  const rows = []
  for (const line of text.split('\n')) {
    if (!line) continue
    const cells = []
    let cell = '',
      quoted = false
    for (let index = 0; index < line.length; index++) {
      const char = line[index]
      if (quoted) {
        if (char === '"' && line[index + 1] === '"') {
          cell += '"'
          index++
        } else if (char === '"') quoted = false
        else cell += char
      } else if (char === '"') quoted = true
      else if (char === ',') {
        cells.push(cell)
        cell = ''
      } else cell += char
    }
    cells.push(cell)
    rows.push(cells)
  }
  const names = header ?? rows.shift() ?? []
  return rows.map((cells) => Object.fromEntries(names.map((name, index) => [name, cells[index]])))
}

const readCsv = (path, header) => {
  try {
    return parseCsv(readFileSync(path, 'utf8'), header)
  } catch {
    return []
  }
}

/** Means of numeric columns in fixed time steps. */
export const bucketMeans = (rows, columns, step, since) => {
  const buckets = new Map()
  for (const row of rows) {
    const ms = Date.parse(row.time)
    if (!(ms >= since)) continue
    const key = Math.floor(ms / step) * step
    const bucket = buckets.get(key) ?? { n: 0, sums: {}, max: {} }
    bucket.n++
    for (const column of columns) {
      const value = Number(row[column])
      if (Number.isFinite(value)) {
        bucket.sums[column] = (bucket.sums[column] ?? 0) + value
        bucket.max[column] = Math.max(bucket.max[column] ?? -Infinity, value)
      }
    }
    buckets.set(key, bucket)
  }
  return [...buckets]
    .sort((a, b) => a[0] - b[0])
    .map(([time, bucket]) => ({
      time,
      count: bucket.n,
      ...Object.fromEntries(
        columns.map((column) => [column, bucket.sums[column] == null ? null : bucket.sums[column] / bucket.n]),
      ),
      max: bucket.max,
    }))
}

export const fileSeries = (stateDir, now = Date.now()) => {
  const since = now - DAYS * 24 * HOUR
  const resources = bucketMeans(
    readCsv(join(stateDir, 'resources.csv')),
    [
      'mem_pct',
      'anon_mb',
      'mem_max_mb',
      'swap_mb',
      'cpu_pct',
      'cpu_cores_used',
      'throttled_pct',
      'mem_psi_some60',
      'cpu_psi_some60',
      'heavy_procs',
      'node_procs',
      'oom_kills',
    ],
    2 * 60_000,
    since,
  )
  const heavyRows = readCsv(join(stateDir, 'heavy-log.csv'))
    .filter((row) => row.slot !== 'stopped')
    .map((row) => ({
      ...row,
      failed: Number(row.exit) ? 1 : 0,
      wait_s: Number(row.wait_ms) / 1000,
      run_s: Number(row.run_ms) / 1000,
    }))
  const heavy = bucketMeans(heavyRows, ['wait_s', 'run_s', 'failed'], HOUR, since)
  const compacts = readCsv(join(stateDir, 'compacts.csv'))
    .filter((row) => Date.parse(row.time) >= since)
    .map((row) => ({
      time: Date.parse(row.time),
      trigger: row.trigger,
      model: row.model,
      preTokens: Number(row.preTokens),
      postTokens: Number(row.postTokens),
      costUnits: Number(row.costUnits),
      netUnits: Number(row.netUnits),
    }))
  const usage = readCsv(join(stateDir, 'utilization.csv'))
    .filter((row) => row.percent !== '' && Date.parse(row.reported_at) >= since)
    .map((row) => ({ time: Date.parse(row.reported_at), percent: Number(row.percent), note: row.note }))
  const flakes = readCsv(join(stateDir, 'flakes.csv'), ['time', 'pr', 'run', 'job', 'result'])
    .filter((row) => Date.parse(row.time) >= since)
    .map((row) => ({ time: Date.parse(row.time), job: row.job, result: row.result }))
  return { resources, heavy, compacts, usage, flakes }
}

/** Issues closed, issues opened, and pull requests merged in the window, from GitHub search. */
export const githubSeries = async (now = Date.now()) => {
  if (process.env.WISHEM_NO_GITHUB) return { closed: [], opened: [], merged: [] }
  const date = new Date(now - DAYS * 24 * HOUR).toISOString().slice(0, 10)
  const search = async (query, field) => {
    const result = await promisify(execFile)(
      'gh',
      [
        'api',
        '--paginate',
        '-X',
        'GET',
        'search/issues',
        '-f',
        `q=repo:twin-digital/opus ${query}`,
        '-f',
        'per_page=100',
        '--jq',
        `.items[] | [${field}, .number, ((.labels // []) | map(.name) | join(";")), .title] | @tsv`,
      ],
      {
        encoding: 'utf8',
        timeout: 120_000,
        maxBuffer: 32 * 1024 * 1024,
        env: { ...process.env, GH_ORG: 'twin-digital' },
      },
    )
    return result.stdout
      .split('\n')
      .filter(Boolean)
      .map((line) => {
        const [time, number, labels, title] = line.split('\t')
        return { time: Date.parse(time), number: Number(number), labels, title }
      })
  }
  const [closed, opened, merged] = await Promise.all([
    search(`is:issue is:closed closed:>=${date}`, '.closed_at'),
    search(`is:issue created:>=${date}`, '.created_at'),
    search(`is:pr is:merged merged:>=${date}`, '.pull_request.merged_at'),
  ])
  return { closed, opened, merged }
}

/** Keeps the metrics fresh in the background: transcripts and files each 2 min, GitHub each 10 min. */
export const makeMetrics = (stateDir, { fetchGithub = githubSeries, root } = {}) => {
  let local = null,
    github = { closed: [], opened: [], merged: [] },
    githubAt = 0,
    githubError = null,
    busy = false
  const refreshLocal = () => {
    const now = Date.now()
    try {
      local = {
        ...transcriptSeries(scan({ stateDir, root, now }), now),
        ...fileSeries(stateDir, now),
        at: now,
        error: null,
      }
    } catch (error) {
      local = { ...local, error: error.message }
    }
  }
  const refreshGithub = async () => {
    if (busy) return
    busy = true
    try {
      github = await fetchGithub()
      githubAt = Date.now()
      githubError = null
    } catch (error) {
      githubError = String(error.message).split('\n')[0]
    } finally {
      busy = false
    }
  }
  const timers = [setInterval(refreshLocal, 120_000), setInterval(refreshGithub, 600_000)]
  for (const timer of timers) timer.unref()
  return {
    start: () => {
      setTimeout(() => {
        refreshLocal()
        refreshGithub()
      }, 0).unref()
    },
    get: () => {
      if (!local) refreshLocal()
      return { ...local, github, githubAt, githubError, days: DAYS }
    },
  }
}
