// Usage: node scout.mjs runner <run folder> --commit <sha> --subject <issue> | prepare <run folder> --commit <sha> | search <run folder> | merge <run folder> | briefs <run folder> [--commit <sha>] [--subject <text>]
// `runner` prints the prompt of the one agent that the lead agent starts. That agent does each other step.
// A run folder is a path, or a name under /workspace/.agent/wishem/scout/.
import { execFileSync, spawnSync } from 'node:child_process'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'

const HERE = path.dirname(fileURLToPath(import.meta.url))
const REPO = path.resolve(HERE, '../../../../..')
const SCOUT_ROOT = '/workspace/.agent/wishem/scout'
const SNAP_ROOT = path.join(SCOUT_ROOT, 'snap')
const TOLERANCE = 3
const MAX_TEXT = 200
const MAX_SHOWN = 8
const EXCLUDED = ['node_modules', '.git', 'dist', '.superpowers', 'pnpm-lock.yaml']

const readJson = (file) => JSON.parse(fs.readFileSync(file, 'utf8'))
const writeJson = (file, value) => fs.writeFileSync(file, JSON.stringify(value, null, 1) + '\n')
const short = (commit) => commit.slice(0, 8)

/**
 * Reads the answers of a judge. A missing or bad file gives an empty list.
 * A file with one object, or with code fences, also works.
 */
const readAnswers = (file) => {
  if (!fs.existsSync(file)) return []
  try {
    const text = fs
      .readFileSync(file, 'utf8')
      .replace(/^\s*```(?:json)?\s*/, '')
      .replace(/\s*```\s*$/, '')
    const value = JSON.parse(text)
    return Array.isArray(value) ? value : [value]
  } catch {
    return []
  }
}

/**
 * Checks one place against the lines of its file.
 * Each quoted line must equal the file line at its number, ignoring spaces at both ends.
 * A quote has 1 to 3 lines.
 */
export const checkQuote = (lines, place) => {
  if (typeof place.quote !== 'string' || place.quote === '') return false
  const quoted = place.quote.split('\n')
  if (quoted.length > 3 || !Number.isInteger(place.line) || place.line < 1) return false
  return quoted.every(
    (text, i) => lines[place.line - 1 + i] !== undefined && lines[place.line - 1 + i].trim() === text.trim(),
  )
}

/** Joins the places of one file that are at most 3 lines apart. Returns `{ file, from, to, members }`. */
export const cluster = (places) => {
  const byFile = new Map()
  for (const place of places) byFile.set(place.file, [...(byFile.get(place.file) ?? []), place])
  const out = []
  for (const file of [...byFile.keys()].sort()) {
    let current = null
    for (const place of byFile.get(file).sort((a, b) => a.from - b.from)) {
      if (current && place.from <= current.to + TOLERANCE) {
        current.to = Math.max(current.to, place.to)
        current.members.push(place)
      } else {
        current = { file, from: place.from, to: place.to, members: [place] }
        out.push(current)
      }
    }
  }
  return out
}

/** Writes the text of `places.txt`: one group for each question, with its places or its not found line. */
export const formatPlaces = (groups) =>
  groups
    .map((g) => {
      const head = `## ${g.id} ${g.question}`
      if (g.clusters.length === 0) return `${head}\nnot found. last command: ${g.notFound ?? 'none'}\n`
      return `${head}\n${g.clusters.map((c) => `${c.file}:${c.from}-${c.to}\n${[...c.lines, ...(c.to - c.from + 1 > c.lines.length ? ['...'] : [])].map((l) => `  ${l}`).join('\n')}`).join('\n')}\n`
    })
    .join('\n')

const resolveRun = (arg) => (arg.includes('/') ? path.resolve(arg) : path.join(SCOUT_ROOT, arg))

const loadQuestions = (run) => {
  const file = path.join(run, 'questions.json')
  if (!fs.existsSync(file)) throw new Error(`missing ${file}`)
  const list = readJson(file)
  if (!Array.isArray(list) || list.length === 0 || list.some((q) => !q.id || !q.question))
    throw new Error(`bad ${file}: need a list of { id, question }`)
  return list
}

const loadRun = (run) => {
  const file = path.join(run, 'run.json')
  if (!fs.existsSync(file)) throw new Error(`missing ${file}: run prepare first`)
  return readJson(file)
}

/** Resolves a commit name to its 40-character sha. Throws when it names no commit. */
const resolveCommit = (name, repo) => {
  if (name.startsWith('-')) throw new Error(`bad --commit ${name}`)
  let sha
  try {
    sha = execFileSync('git', ['rev-parse', '--verify', `${name}^{commit}`], {
      cwd: repo,
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'ignore'],
    }).trim()
  } catch {
    throw new Error(`--commit ${name} is no commit of ${repo}`)
  }
  if (!/^[0-9a-f]{40}$/.test(sha)) throw new Error(`--commit ${name} gives no 40-character sha`)
  return sha
}

/** Returns the snapshot folder of a commit. Throws when it is missing. */
const snapshotDir = (snapRoot, commit) => {
  const dir = path.join(snapRoot, short(commit))
  if (!fs.existsSync(dir)) throw new Error(`missing snapshot ${dir}: run prepare first`)
  return dir
}

/** Makes the snapshot of a commit with `git archive`, in two steps, when it is not there. */
const snapshot = (commit, snapRoot, repo) => {
  const dir = path.join(snapRoot, short(commit))
  if (fs.existsSync(dir)) return dir
  const tar = path.join(snapRoot, `${short(commit)}.tar`)
  const partial = path.join(snapRoot, `${short(commit)}.partial`)
  fs.mkdirSync(snapRoot, { recursive: true })
  fs.rmSync(partial, { recursive: true, force: true })
  fs.mkdirSync(partial)
  execFileSync('git', ['archive', '--format=tar', '-o', tar, commit], { cwd: repo })
  execFileSync('tar', ['-xf', tar, '-C', partial])
  fs.rmSync(tar)
  fs.renameSync(partial, dir)
  return dir
}

/** Makes the snapshot and writes `run.json` and the batch files of the terms agent and the judges. */
export const prepareRun = (run, { commit: name, snapRoot = SNAP_ROOT, repo = REPO } = {}) => {
  if (!name) throw new Error('missing --commit <sha>')
  const questions = loadQuestions(run)
  const commit = resolveCommit(name, repo)
  const snap = snapshot(commit, snapRoot, repo)
  const batchQuestions = questions.map((q) => ({
    id: q.id,
    commit,
    snapshot: snap,
    question: q.question,
    ...(q.hints ? { hints: q.hints } : {}),
  }))
  const file = (name) => path.join(run, name)
  writeJson(file('run.json'), { commit, snapshot: snap })
  writeJson(file('batch-terms.json'), {
    batch: 'terms',
    files: { terms: file('terms.json') },
    questions: batchQuestions,
  })
  for (const q of batchQuestions) {
    writeJson(file(`batch-judge-${q.id}.json`), {
      batch: q.id,
      files: {
        hits: file(`hits-${q.id}.txt`),
        index: file(`index-${q.id}.txt`),
        answers: file(`answers-4-${q.id}.json`),
      },
      questions: [q],
    })
  }
  writeJson(file('batch-judge-map.json'), {
    batch: 'map',
    files: { hits: file('hits-map.txt'), answers: file('answers-map.json') },
    questions: batchQuestions,
  })
  return { snapshot: snap, questions: batchQuestions.length }
}

const hasRg = () => spawnSync('rg', ['--version']).status === 0

/** Searches one term in a folder. A term that starts with `re:` is a regular expression; others are fixed strings. */
const searchTerm = (dir, term, rg) => {
  const isRegex = term.startsWith('re:')
  const text = isRegex ? term.slice(3) : term
  const result =
    rg ?
      spawnSync(
        'rg',
        [
          '-n',
          '--no-heading',
          '--with-filename',
          '-i',
          ...(isRegex ? [] : ['-F']),
          ...EXCLUDED.flatMap((e) => ['-g', '!' + e]),
          '-e',
          text,
          '.',
        ],
        { cwd: dir, maxBuffer: 1 << 29 },
      )
    : spawnSync(
        'grep',
        [
          '-rnIi',
          isRegex ? '-E' : '-F',
          ...EXCLUDED.map((e) => (e === 'pnpm-lock.yaml' ? `--exclude=${e}` : `--exclude-dir=${e}`)),
          '-e',
          text,
          '.',
        ],
        { cwd: dir, maxBuffer: 1 << 29 },
      )
  const out = []
  for (const l of (result.stdout?.toString() ?? '').split('\n')) {
    const m = l.match(/^(?:\.\/)?(.+?):(\d+):(.*)$/)
    if (m) out.push({ file: m[1], line: Number(m[2]), text: m[3] })
  }
  return out
}

/** Renders the hit list of one question: term hits, and map lines (`file:line`) tagged `[map]`. */
const renderHits = (dir, terms, mapLines, rg) => {
  const hits = new Map()
  const add = (file, line, text, tag) => {
    if (!hits.has(file)) hits.set(file, new Map())
    const entry = hits.get(file).get(line) ?? { text, tags: new Set() }
    entry.tags.add(tag)
    hits.get(file).set(line, entry)
  }
  const head = []
  for (const term of terms) {
    const found = searchTerm(dir, term, rg)
    head.push(`# term ${JSON.stringify(term)}: ${found.length} hits`)
    for (const h of found) add(h.file, h.line, h.text, 't')
  }
  for (const ml of mapLines) {
    const m = ml.match(/^(.+?):(\d+)\s*$/)
    const p = m && path.join(dir, m[1])
    if (!p || !fs.existsSync(p) || !fs.statSync(p).isFile()) continue
    add(m[1], Number(m[2]), fs.readFileSync(p, 'utf8').split('\n')[Number(m[2]) - 1] ?? '', 'map')
  }
  const body = []
  for (const file of [...hits.keys()].sort()) {
    for (const line of [...hits.get(file).keys()].sort((a, b) => a - b)) {
      const entry = hits.get(file).get(line)
      const tag =
        entry.tags.has('map') ?
          entry.tags.has('t') ?
            ' [map+term]'
          : ' [map]'
        : ''
      body.push(`${file}:${line}:${tag} ${entry.text.trim().slice(0, MAX_TEXT)}`)
    }
  }
  const count = body.length
  return [...head, `# ${count} hits in ${hits.size} files`, ...body].join('\n')
}

const termTest = (term) => {
  if (term.startsWith('re:')) {
    const re = new RegExp(term.slice(3), 'i')
    return (s) => re.test(s)
  }
  return (s) => s.toLowerCase().includes(term.toLowerCase())
}

/** Ranks the files of a hit list: most terms first, map files up, archive files last. Returns one row for each file. */
const renderIndex = (id, commit, hitsText, terms) => {
  const tests = terms.map((t) => [t, termTest(t)])
  const files = new Map()
  for (const l of hitsText.split('\n')) {
    const m = l.match(/^([^:#][^:]*):(\d+): ?(.*)$/)
    if (!m) continue
    const f = files.get(m[1]) ?? { terms: new Set(), lines: [], map: false }
    if (/^\[map/.test(m[3])) f.map = true
    for (const [t, ok] of tests) if (ok(m[3]) || ok(m[1])) f.terms.add(t)
    f.lines.push(Number(m[2]))
    files.set(m[1], f)
  }
  const rank = (name, f) =>
    f.terms.size * 10 + (f.map ? 15 : 0) - (/\/archive\//.test(name) ? 25 : 0) + Math.min(f.lines.length, 9) / 10
  const rows = [...files.entries()].sort((a, b) => rank(b[0], b[1]) - rank(a[0], a[1]))
  const lines = rows.map(
    ([name, f]) =>
      `${name} | ${f.map ? '[map] ' : ''}terms ${f.terms.size}: ${[...f.terms].join(', ')} | hits ${f.lines.length} | lines ${f.lines.slice(0, 12).join(',')}${f.lines.length > 12 ? ',…' : ''}`,
  )
  return (
    [`## ${id} ${short(commit)} (${rows.length} files, ranked: most terms first, archive last)`, ...lines].join('\n') +
    '\n'
  )
}

const mapRun = (args) =>
  spawnSync('node', [path.join(HERE, 'map.mjs'), ...args], { encoding: 'utf8', cwd: HERE }).stdout ?? ''

/** Queries the project map for one question: `find` with the identifiers and terms, `around` for each identifier. */
const mapLinesOf = (q, terms, snap, commit, repo) => {
  const ids = q.hints?.identifiers ?? []
  const words = [...new Set([...ids, ...terms.filter((t) => !t.startsWith('re:'))])]
  const texts = [mapRun(['find', ...words, '--root', snap])]
  for (const id of ids)
    texts.push(mapRun(['around', id, '--top', '20', '--root', snap, '--history-repo', repo, '--at', commit]))
  const seen = new Set()
  for (const t of texts) for (const m of t.matchAll(/^\s+([^\s:]+\.\w+):(\d+)\b/gm)) seen.add(`${m[1]}:${m[2]}`)
  return [...seen]
}

/** Writes the hits and the index of each question (terms only), the map lines, and the hits with map lines. */
export const searchRun = (run, { snapRoot = SNAP_ROOT, repo = REPO } = {}) => {
  const questions = loadQuestions(run)
  const { commit } = loadRun(run)
  const termsFile = path.join(run, 'terms.json')
  if (!fs.existsSync(termsFile)) throw new Error(`missing ${termsFile}: the terms agent writes it`)
  const terms = readJson(termsFile)
  for (const [id, list] of Object.entries(terms))
    if (!Array.isArray(list) || list.some((t) => typeof t !== 'string' || t === ''))
      throw new Error(`bad ${termsFile}: ${id} needs a list of strings`)
  const rg = hasRg()
  const mapParts = []
  const mapLines = []
  for (const q of questions) {
    const snap = snapshotDir(snapRoot, commit)
    const qTerms = terms[q.id] ?? []
    const header = `## ${q.id} ${short(commit)}\n`
    const plain = header + renderHits(snap, qTerms, [], rg)
    fs.writeFileSync(path.join(run, `hits-${q.id}.txt`), plain + '\n')
    fs.writeFileSync(path.join(run, `index-${q.id}.txt`), renderIndex(q.id, commit, plain, qTerms))
    const lines = mapLinesOf(q, qTerms, snap, commit, repo)
    mapLines.push(...lines.map((l) => `${q.id} ${l}`))
    mapParts.push(header + renderHits(snap, qTerms, lines, rg))
  }
  fs.writeFileSync(path.join(run, 'map-lines.txt'), mapLines.join('\n') + '\n')
  fs.writeFileSync(path.join(run, 'hits-map.txt'), mapParts.join('\n\n') + '\n')
  return { questions: questions.length, mapLines: mapLines.length }
}

/** Reads the answers of both judges, drops each place with a bad quote, joins places, and writes `places.txt`. */
export const mergeRun = (run, { snapRoot = SNAP_ROOT } = {}) => {
  const questions = loadQuestions(run)
  const { commit } = loadRun(run)
  const mapAnswers = readAnswers(path.join(run, 'answers-map.json'))
  const cache = new Map()
  const linesOf = (snap, file) => {
    const key = `${snap}\0${file}`
    if (!cache.has(key)) {
      const p = path.join(snap, file)
      const inside = path.relative(snap, p)
      const ok = !inside.startsWith('..') && fs.existsSync(p) && fs.statSync(p).isFile()
      cache.set(key, ok ? fs.readFileSync(p, 'utf8').split('\n') : null)
    }
    return cache.get(key)
  }
  const counts = { places: 0, dropped: 0, notFound: 0 }
  const groups = []
  for (const q of questions) {
    const snap = snapshotDir(snapRoot, commit)
    const answers = [...readAnswers(path.join(run, `answers-4-${q.id}.json`)), ...mapAnswers].filter(
      (a) => a?.id === q.id,
    )
    const good = []
    for (const answer of answers) {
      for (const p of Array.isArray(answer.places) ? answer.places : []) {
        const file = String(p?.file ?? '').replace(/^\.\//, '')
        const lines = file ? linesOf(snap, file) : null
        if (lines && checkQuote(lines, p))
          good.push({ file, from: p.line, to: p.line + p.quote.split('\n').length - 1 })
        else counts.dropped++
      }
    }
    const clusters = cluster(good).map((c) => ({
      file: c.file,
      from: c.from,
      to: c.to,
      lines: linesOf(snap, c.file)
        .slice(c.from - 1, Math.min(c.to, c.from + MAX_SHOWN - 1))
        .map((l) => l.trim().slice(0, MAX_TEXT)),
    }))
    const notFound = answers.map((a) => a.notFound?.command).find(Boolean)
    if (clusters.length === 0) counts.notFound++
    counts.places += clusters.length
    groups.push({ id: q.id, question: q.question, clusters, notFound })
  }
  fs.writeFileSync(path.join(run, 'places.txt'), formatPlaces(groups))
  return counts
}

/** Returns the one-line prompts for the question writer, the terms agent, and the judges. */
const briefLines = (run, { commit, subject }) => {
  const b = (name) => path.join(HERE, 'briefs', name)
  const lines = [
    `[sonnet] questions: Follow ${b('questions.txt')}. Run folder: ${run}. Commit: ${commit ?? '<sha>'}. Subject: ${subject ?? '<issue number or pull request>'}.`,
    `[haiku] terms: Follow ${b('terms.txt')}. Batch file: ${path.join(run, 'batch-terms.json')}.`,
  ]
  const file = path.join(run, 'questions.json')
  const ids = fs.existsSync(file) ? readJson(file).map((q) => q.id) : []
  for (const id of ids)
    lines.push(
      `[haiku] judge ${id}: Follow ${b('judge-question.txt')}. Batch file: ${path.join(run, `batch-judge-${id}.json`)}.`,
    )
  lines.push(`[haiku] judge map: Follow ${b('judge-map.txt')}. Batch file: ${path.join(run, 'batch-judge-map.json')}.`)
  return lines
}

/** Returns the one-line prompt of the scout runner: `[sonnet] #<subject> scout runner: <prompt>`. */
export const runnerLine = (run, { commit, subject } = {}) => {
  if (!commit || !subject) throw new Error('runner needs --commit and --subject')
  const brief = path.join(HERE, 'briefs', 'runner.txt')
  return `[sonnet] #${subject} scout runner: Follow ${brief}. Run folder: ${run}. Commit: ${commit}. Subject: ${subject}.`
}

const USAGE =
  'usage: node scout.mjs runner <run folder> --commit <sha> --subject <issue> | prepare <run folder> --commit <sha> | search <run folder> | merge <run folder> | briefs <run folder> [--commit <sha>] [--subject <text>]'

const main = (argv) => {
  const [cmd, runArg, ...rest] = argv
  const opt = (name) => (rest.includes(name) ? rest[rest.indexOf(name) + 1] : undefined)
  if (!runArg || !['runner', 'prepare', 'search', 'merge', 'briefs'].includes(cmd)) {
    console.error(USAGE)
    return 2
  }
  const run = resolveRun(runArg)
  try {
    if (cmd === 'runner') {
      console.log(runnerLine(run, { commit: opt('--commit'), subject: opt('--subject') }))
    } else if (cmd === 'prepare') {
      const r = prepareRun(run, { commit: opt('--commit') })
      console.log(`prepared ${r.questions} questions, snapshot ${r.snapshot}`)
    } else if (cmd === 'search') {
      const r = searchRun(run)
      console.log(`searched ${r.questions} questions, ${r.mapLines} map lines`)
    } else if (cmd === 'merge') {
      const r = mergeRun(run)
      console.log(`places=${r.places} dropped=${r.dropped} notFound=${r.notFound} -> ${path.join(run, 'places.txt')}`)
    } else {
      const saved = fs.existsSync(path.join(run, 'run.json')) ? readJson(path.join(run, 'run.json')) : {}
      console.log(briefLines(run, { commit: opt('--commit') ?? saved.commit, subject: opt('--subject') }).join('\n'))
    }
    return 0
  } catch (e) {
    console.error(`scout ${cmd}: ${e.message}`)
    return 1
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href)
  process.exitCode = main(process.argv.slice(2))
