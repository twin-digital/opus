// Usage: node land.mjs <pr> (--issue <number>... | --no-issue) [--worktree <path> [--reports-copied]] [--row <match>] [--release] [--comment <file>]
// --release: permits the merge of a release pull request (the branch `changeset-release/main`), see merge-when-green.mjs.
// --comment <file>: after a merge that succeeds, it posts the text of the file as a comment on each issue of --issue.
// It reads the file before the merge. A file that is not readable or is empty gives `NOT merged` (exit 1).
// A comment that is not posted adds `; comment FAILED on #<issue>: <error>` to the line (exit 1); the other steps run.
// Run it in the background, one time for each pull request that is ready. It does `merge-when-green.mjs <pr>`,
// then `after-merge.mjs` with the same arguments (run of `main`, sheet row, worktree, break-test issues).
// Then it waits until the run of `main` ends.
// It prints one line: `LAND <pr> merged[; rerun <n>: <checks>]; after-merge ok; run <id> <green|cancelled>; log <path>` (exit 0), or a line
// with `NOT merged`, `after-merge FAILED`, `run <id> FAILED: <jobs>; ci log <folder>`, `run <id> not finished`, or
// `run <id> watch failed: <error>`, or `FAILED: <error>` for an unexpected error (exit 1).
// Each give-up path ends with exit code 1 and this one line. The full output is in /workspace/.agent/wishem/land/<pr>.log.
// The folder /workspace/.agent/wishem/land/ci/<run>/ holds the log of each failed job of the run of `main`.
// --no-issue: the pull request has no issue. Only the merge runs.
// Draft: before the merge, it reads `draft` of the pull request (REST). For a draft it runs `gh pr ready <pr>`.
// When that fails, or the read fails, it prints `LAND <pr> NOT merged: draft (<reason>)` (exit 1).
// Archive check: before `gh pr ready` and the merge, it reads `openspec/changes/` at the head of the pull request (REST).
// A folder `<issue>-<name>` there, for an issue of --issue, gives `LAND <pr> NOT merged: change <issue>-<name> is not archived` (exit 1).
// A read that fails gives `NOT merged: change folders are not readable: ...`. `--no-issue` skips the check.
// Gate G3: before the merge, it reads the milestone of each issue of --issue. For an issue of the milestone `[WSH] CI Stability`,
// it needs the rulings file for the close: `reports/<issue>/<issue>-close-rulings.txt` of the state folder, with a line `Ruling `.
// With no such file, or when GitHub does not give the milestone, it prints `LAND <pr> NOT merged: gate G3 ...` (exit 1).
// Review record (review-record.mjs): before the merge, it reads the pull request and the newest entry of `reviews/<pr>.log`.
// It refuses (`NOT merged`, exit 1) an entry with a Critical or Important finding, a head that is behind the reviewed
// head, and a head after which a file of the pull request changed that is a flow file, or that is not in openspec/ or
// .changeset/ and not `.md`. With no entry, it refuses a pull request that
// changes a flow file or a non-`.md` file of nodejs/wishem/ outside docs/, except Version Packages. Each other pull
// request with no entry merges, and the line has `; review: not needed`.
// Work events (work-events.mjs): for each issue it writes `land-started` (after gate G3), `merged`, and `land-failed` (with the reason, for each exit code 1).
// A fault of an event write does not change the output or the exit code. `--no-issue` writes no event.
// `gates.G3` of `control/limits.json` turns the gate off with the value `false`.
// Copy check: after the argument check it compares its own folder with origin/main (copy-check.mjs). For an old copy it
// refreshes flow-main and runs `land.mjs` of the new copy with the same arguments (self-refresh.mjs).
// When the refresh fails or the check cannot decide, it prints `LAND <pr> NOT run: <reason>` (exit 1) and does nothing else.
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { isMain } from './main-guard.mjs'
import { afterMerge } from './after-merge.mjs'
import { checkCopy, reasonOf } from './copy-check.mjs'
import { reportFolder, rulingsFiles, STABILITY_MILESTONE } from './gates.mjs'
import { gateOn } from './limits.mjs'
import { mergeWhenGreen } from './merge-when-green.mjs'
import { execGh } from './rate-limit.mjs'
import { readRecord } from './review-record.mjs'
import { selfRefresh } from './self-refresh.mjs'
import { STATE_DIR } from './state-dir.mjs'
import { watchRun } from './watch-run.mjs'
import { appendEvent } from './work-events.mjs'

const USAGE =
  'usage: node land.mjs <pr> (--issue <number>... | --no-issue) [--worktree <path> [--reports-copied]] [--row <match>] [--release] [--comment <file>]'
const FAILED_STEP =
  /^(row not dropped|worktree kept|worktree removed; branch|after-merge failed|after-merge:|break-test step failed|no run of main)/
const oneLine = (text) => text.replaceAll(/\s+/g, ' ').trim()
const FLOW_FILE =
  /^(nodejs\/wishem\/docs\/(autonomous-flow\.md$|break-test-rules\.md$|flow\/|flow-scripts\/)|\.claude\/(hooks\/|settings\.json$))/
const needsReview = (file) =>
  FLOW_FILE.test(file) ||
  (file.startsWith('nodejs/wishem/') && !file.startsWith('nodejs/wishem/docs/') && !file.endsWith('.md'))
const TEXT_ONLY = [/^openspec\//, /^\.changeset\//, /\.md$/]
const COMPARE_LIMIT = 300
const readApi = (args) =>
  execGh(['api', ...args], {
    env: { ...process.env, GH_ORG: 'twin-digital' },
    encoding: 'utf8',
    maxBuffer: 64 * 1024 * 1024,
    stdio: ['ignore', 'pipe', 'pipe'],
  }).trim()
/**
 * True when the patch of the file in compare main...<head> is the same at both heads, with hunk line numbers removed.
 */
export const samePatch = (read, from, to, file) => {
  const patch = (head) => {
    const path = `repos/twin-digital/opus/compare/main...${head}?per_page=300`
    const jq = `.files[] | select(.filename == ${JSON.stringify(file)}) | .patch // ""`
    return read([path, '--jq', jq])
      .split('\n')
      .map((line) => line.replace(/^@@ [^@]*@@.*$/, '@@'))
      .join('\n')
  }
  const base = patch(from)
  return base !== '' && base === patch(to)
}
const names = (text) => text.split('\n').filter((line) => line !== '')

const defaults = () => ({
  copyCheck: () => checkCopy(import.meta.dirname),
  selfRefresh: (argv) => selfRefresh('land.mjs', argv),
  merge: mergeWhenGreen,
  after: afterMerge,
  watch: watchRun,
  event: (fields) => appendEvent(STATE_DIR, fields),
  readRecord,
  prInfo: (pr) => {
    const path = `repos/twin-digital/opus/pulls/${pr}`
    const { sha, ref } = JSON.parse(readApi([path, '--jq', '{sha: .head.sha, ref: .head.ref}']))
    const jq = '.[] | .filename, (.previous_filename // empty)'
    return { sha, ref, files: names(readApi(['--paginate', `${path}/files?per_page=100`, '--jq', jq])) }
  },
  compare: (from, to) => {
    const jq = '{files: .files, behind: .behind_by}'
    const { files, behind } = JSON.parse(readApi([`repos/twin-digital/opus/compare/${from}...${to}`, '--jq', jq]))
    // GitHub cuts the list of files at this size.
    if (files.length >= COMPARE_LIMIT) throw new Error(`compare ${from}...${to} has too many files to read`)
    return { files: files.flatMap((file) => [file.filename, file.previous_filename].filter(Boolean)), behind }
  },
  sameDiff: (_pr, from, to, file) => samePatch(readApi, from, to, file),
  gateOn: () => gateOn('G3'),
  milestone: (issue) =>
    execGh(['api', `repos/twin-digital/opus/issues/${issue}`, '--jq', '.milestone.title // ""'], {
      env: { ...process.env, GH_ORG: 'twin-digital' },
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'pipe'],
    }).trim(),
  changeFolders: (pr) => {
    const sha = readApi([`repos/twin-digital/opus/pulls/${pr}`, '--jq', '.head.sha'])
    try {
      const jq = '.[] | select(.type == "dir") | .name'
      return names(readApi([`repos/twin-digital/opus/contents/openspec/changes?ref=${sha}`, '--jq', jq]))
    } catch (error) {
      if (/\b404\b|Not Found/.test(String(error?.stderr ?? ''))) return []
      throw error
    }
  },
  draft: (pr) =>
    execGh(['api', `repos/twin-digital/opus/pulls/${pr}`, '--jq', '.draft'], {
      env: { ...process.env, GH_ORG: 'twin-digital' },
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'pipe'],
    }).trim() === 'true',
  ready: (pr) => {
    try {
      execGh(['pr', 'ready', pr, '--repo', 'twin-digital/opus'], {
        env: { ...process.env, GH_ORG: 'twin-digital' },
        encoding: 'utf8',
        stdio: ['ignore', 'pipe', 'pipe'],
      })
      return { ok: true, out: '' }
    } catch (error) {
      return { ok: false, out: oneLine(`${error.stdout ?? ''}${error.stderr ?? ''}` || String(error.message)) }
    }
  },
  comment: (issue, body) => {
    execGh(['api', '--method', 'POST', `repos/twin-digital/opus/issues/${issue}/comments`, '-f', `body=${body}`], {
      env: { ...process.env, GH_ORG: 'twin-digital' },
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'pipe'],
    })
  },
  closeRuling: (issue) => rulingsFiles(issue, 'close').length > 0,
  rulingPath: (issue) => join(reportFolder(issue), `${issue}-close-rulings.txt`),
  logPath: (pr) => join(STATE_DIR, 'land', `${pr}.log`),
  writeLog: (pr, text) => {
    mkdirSync(join(STATE_DIR, 'land'), { recursive: true })
    writeFileSync(join(STATE_DIR, 'land', `${pr}.log`), text)
  },
})

// Returns `{ text, ok }` for the run of `main`: the part of the output line, and false when the run is a failure.
const watchMain = async (run, deps, log) => {
  let result
  try {
    result = await deps.watch(run)
  } catch (error) {
    result = { state: 'watch failed', jobs: [oneLine(String(error?.stderr ?? error?.message ?? error))], lines: [] }
  }
  log.push(`run ${run} ${result.state}`, ...(Array.isArray(result.lines) ? result.lines : []))
  if (result.state === 'green' || result.state === 'cancelled')
    return { text: `; run ${run} ${result.state}`, ok: true }
  if (result.state === 'not finished') return { text: `; run ${run} not finished`, ok: false }
  const jobs = Array.isArray(result.jobs) ? result.jobs : []
  const where = result.dir === undefined ? '' : `; ci log ${result.dir}`
  const state = result.state === 'failed' ? 'FAILED' : result.state
  return { text: `; run ${run} ${state}${jobs.length > 0 ? `: ${jobs.join(', ')}` : ''}${where}`, ok: false }
}

/** Gate G3. Returns the reason that the merge is refused, or `undefined`. */
const closeGate = (issues, deps) => {
  if (!deps.gateOn()) return undefined
  for (const issue of issues) {
    let milestone
    try {
      milestone = deps.milestone(issue)
    } catch (error) {
      const why = oneLine(String(error?.stderr || error?.message || error))
      return `gate G3 cannot decide: the milestone of #${issue} is not readable (${why})`
    }
    if (milestone === STABILITY_MILESTONE && !deps.closeRuling(issue))
      return `gate G3: #${issue} is in the milestone ${STABILITY_MILESTONE} and has no rulings file for the close (${deps.rulingPath(issue)}). Ask for the ruling (flow/rulings.md)`
  }
  return undefined
}

/** Returns `{ refused }` with the reason, or `{ note }` for the output line. */
const reviewGate = (pr, deps) => {
  const { sha, ref, files } = deps.prInfo(pr)
  const entry = deps.readRecord(pr)
  if (entry === undefined) {
    if (ref === 'changeset-release/main' || !files.some(needsReview)) return { note: '; review: not needed' }
    return { refused: `no review record: run review-record.mjs add ${pr} <report>` }
  }
  const reviewed = entry.head.slice(0, 8)
  if (entry.c + entry.i > 0) return { refused: `review ${reviewed} has C=${entry.c} I=${entry.i}: fix and re-review` }
  if (sha === entry.head) return { note: '' }
  const since = deps.compare(entry.head, sha)
  const needsRead = (file) =>
    files.includes(file) && (FLOW_FILE.test(file) || !TEXT_ONLY.some((pattern) => pattern.test(file)))
  const unchanged = (file) => {
    try {
      return deps.sameDiff(pr, entry.head, sha, file)
    } catch {
      return false
    }
  }
  const unread = since.files.some((file) => needsRead(file) && !unchanged(file))
  if (since.behind > 0 || unread) return { refused: `no review read ${sha.slice(0, 8)} (last review ${reviewed})` }
  return { note: '' }
}

/**
 * Returns `{ output, code }` with one output line.
 * The overrides replace the merge, the steps after it, the watch of the run of `main`, and the log.
 */
export const land = async (argv, overrides = {}) => {
  const deps = { ...defaults(), ...overrides }
  try {
    return await landSteps(argv, deps)
  } catch (error) {
    const pr = argv[0] ?? '?'
    const output = `LAND ${pr} FAILED: ${oneLine(String(error?.stderr ?? error?.message ?? error))}`
    emit(deps, argv, 'land-failed', output.slice(`LAND ${pr} `.length))
    return { output, code: 1 }
  }
}

// Writes one event for each issue of the arguments. A fault does not stop the land.
const emit = (deps, argv, ev, why) => {
  const pr = Number(argv[0])
  const start = argv.indexOf('--issue')
  for (let at = start + 1; start !== -1 && at < argv.length && /^\d+$/.test(argv[at]); at += 1) {
    try {
      deps.event({ ev, issue: Number(argv[at]), pr, ...(why === undefined ? {} : { why }), by: 'land' })
    } catch {}
  }
}

// Returns the reason when the head of the pull request has a change folder of an issue that is not archived.
const archiveGate = (pr, issues, deps) => {
  let folders
  try {
    folders = deps.changeFolders(pr)
  } catch (error) {
    return `change folders are not readable: ${oneLine(String(error?.stderr || error?.message || error))}`
  }
  const open = folders.find((name) => name !== 'archive' && issues.some((issue) => name.startsWith(`${issue}-`)))
  return open === undefined ? undefined : `change ${open} is not archived`
}

// Returns undefined when the pull request is ready for review, or the reason when it is a draft that stays a draft.
const markReady = (pr, deps, log) => {
  let draft
  try {
    draft = deps.draft(pr)
  } catch (error) {
    const why = `the draft field is not readable: ${oneLine(String(error?.stderr || error?.message || error))}`
    log.push(why)
    return why
  }
  if (!draft) return undefined
  const ready = deps.ready(pr)
  log.push(ready.ok ? `pull request ${pr} was a draft: gh pr ready done` : `gh pr ready failed: ${ready.out}`)
  return ready.ok ? undefined : `gh pr ready failed: ${ready.out}`
}

// Returns the part of the output line for the comments that are not posted.
const postComments = (issues, body, deps, log) => {
  let unposted = ''
  for (const issue of issues) {
    try {
      deps.comment(issue, body)
      log.push(`comment posted on #${issue}`)
    } catch (error) {
      const why = `; comment FAILED on #${issue}: ${oneLine(String(error?.stderr || error?.message || error))}`
      log.push(why.slice(2))
      unposted += why
    }
  }
  return unposted
}

const landSteps = async (allArgs, deps) => {
  const release = allArgs.includes('--release')
  const argv = allArgs.filter((arg) => arg !== '--release')
  const option = argv.indexOf('--comment')
  const [, commentPath] = option === -1 ? [] : argv.splice(option, 2)
  if (option !== -1 && (commentPath === undefined || commentPath.startsWith('--'))) return { output: USAGE, code: 2 }
  const [pr, ...rest] = argv
  const noIssue = rest.length === 1 && rest[0] === '--no-issue'
  if (!/^\d+$/.test(pr ?? '') || (!noIssue && !/^\d+$/.test(rest[rest.indexOf('--issue') + 1] ?? ''))) {
    return { output: USAGE, code: 2 }
  }
  if (!noIssue && rest.indexOf('--issue') === -1) return { output: USAGE, code: 2 }
  if (noIssue && commentPath !== undefined) return { output: USAGE, code: 2 }
  const copy = deps.copyCheck()
  if (copy.state !== 'current') {
    const { result, failed } = copy.state === 'old' ? await deps.selfRefresh(allArgs) : {}
    if (result) return result
    return { output: `LAND ${pr} NOT run: ${reasonOf(copy)}${failed ? `; ${failed}` : ''}`, code: 1 }
  }
  const log = []
  let note = ''
  const finish = (text, code) => {
    deps.writeLog(pr, `${log.join('\n')}\n`)
    if (code !== 0) emit(deps, argv, 'land-failed', text)
    return { output: `LAND ${pr} ${text}${note}; log ${deps.logPath(pr)}`, code }
  }
  const issues = []
  for (let at = rest.indexOf('--issue') + 1; !noIssue && at < rest.length && /^\d+$/.test(rest[at]); at += 1)
    issues.push(rest[at])
  const refused = closeGate(issues, deps)
  if (refused !== undefined) {
    log.push(refused)
    return finish(`NOT merged: ${refused}`, 1)
  }
  let body
  if (commentPath !== undefined) {
    let why
    try {
      body = readFileSync(commentPath, 'utf8')
      if (body.trim() === '') why = 'is empty'
    } catch (error) {
      why = `is not readable (${oneLine(String(error.message))})`
    }
    if (why !== undefined) {
      log.push(`comment file ${commentPath} ${why}`)
      return finish(`NOT merged: comment file ${commentPath} ${why}`, 1)
    }
  }
  const unarchived = noIssue ? undefined : archiveGate(pr, issues, deps)
  if (unarchived !== undefined) {
    log.push(unarchived)
    return finish(`NOT merged: ${unarchived}`, 1)
  }
  const review = reviewGate(pr, deps)
  if (review.refused !== undefined) {
    log.push(review.refused)
    return finish(`NOT merged: ${review.refused}`, 1)
  }
  note = review.note
  emit(deps, argv, 'land-started')
  const notReady = markReady(pr, deps, log)
  if (notReady !== undefined) return finish(`NOT merged: draft (${notReady})`, 1)
  let merged = false
  try {
    merged = await deps.merge(pr, { log: (line) => log.push(line), release })
  } catch (error) {
    log.push(`merge-when-green failed: ${oneLine(String(error?.stderr ?? error?.message ?? error))}`)
  }
  log.push(`${pr} merged=${merged}`)
  const reruns = log.filter((line) => line.startsWith('rerun of the failed jobs of run '))
  const names = reruns.map((line) => line.replace(/^rerun of the failed jobs of run \d+: /, '')).join(', ')
  const rerun = reruns.length === 0 ? '' : `; rerun ${reruns.length}: ${names}`
  if (!merged) return finish(`NOT merged${rerun}: ${log.slice(-3, -1).map(oneLine).join(' | ')}`, 1)
  emit(deps, argv, 'merged')
  const unposted = body === undefined ? '' : postComments(issues, body, deps, log)
  if (noIssue) return finish(`merged${rerun}; no issue: after-merge not run`, 0)
  let after
  try {
    after = await deps.after(argv, { copyCheck: () => copy })
  } catch (error) {
    after = { output: `after-merge: ${oneLine(String(error?.stderr ?? error?.message ?? error))}`, code: 1 }
  }
  const lines = after.output.split('\n').filter((line) => line !== '')
  log.push(...lines)
  const run = lines.find((line) => /^run \d+$/.test(line))?.slice(4)
  const main = run === undefined ? { text: '', ok: true } : await watchMain(run, deps, log)
  const tail = main.text
  if (after.code === 0)
    return finish(`merged${rerun}${unposted}; after-merge ok${tail}`, main.ok && unposted === '' ? 0 : 1)
  const failed = lines.filter((line) => FAILED_STEP.test(line)).map((line) => line.replace(/^after-merge: /, ''))
  const why = failed.length > 0 ? failed.join(' | ') : `exit code ${after.code}`
  return finish(`merged${rerun}${unposted}; after-merge FAILED: ${why}${tail}`, 1)
}

if (isMain(import.meta.url)) {
  const { output, code } = await land(process.argv.slice(2))
  if (output !== '') console[code === 2 ? 'error' : 'log'](output)
  process.exit(code)
}
