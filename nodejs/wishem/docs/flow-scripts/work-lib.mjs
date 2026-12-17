// Work for the control page: the milestones, the issues, and the tasks of each change.
// Issues in work and their tasks come from the worktrees of the repository (no GitHub call).
// GitHub data comes from the REST API only (no GraphQL), at most one refresh each 10 minutes.
// A build reconciles the claims with the agent logs (reconcile.mjs) and adds the section `slots` (slots.mjs).
import { execFile, spawn, spawnSync } from 'node:child_process'
import {
  closeSync,
  existsSync,
  mkdirSync,
  openSync,
  readdirSync,
  readFileSync,
  renameSync,
  statSync,
  unlinkSync,
  writeFileSync,
} from 'node:fs'
import { join } from 'node:path'
import { promisify } from 'node:util'
import { STATE_DIR } from './control-lib.mjs'
import { drainSession } from './drain-lib.mjs'
import { applyControl, orderLine, readControl } from './milestone-control.mjs'
import { logFacts } from './claim-check.mjs'
import { DEFAULT_LIMITS, loadLimits } from './limits.mjs'
import { reconcile } from './reconcile.mjs'
import { appendFill, buildSlots } from './slots.mjs'
import { appendEventTo } from './work-events.mjs'
import { applyEvents, eventIssues, foldDaily, loadFolded } from './work-fold.mjs'

export const REPO = 'twin-digital/opus'
export const REPO_DIR = process.env.WISHEM_REPO_DIR ?? '/workspace/opus'
const URL = `https://github.com/${REPO}`
const GITHUB_EVERY = 600_000
const LOCAL_EVERY = 60_000
const ACTIVE_HOURS = 6
const CLOSED_SHOWN = 12
const DONE_IDLE_HOURS = 6
const STALE_HOURS = 24
const LOCK_STALE = 180_000
export const SNAPSHOT_EVERY = 300_000

/** Issues of milestones that have no line `Marker issue: #<n>` (the same table as state.mjs). */
export const MILESTONE_ISSUES = {
  'M1 Core model': 479,
  'M2 Agent access': 480,
  'M3 Behavior prompts': 481,
  'M4 Asset prompts': 482,
  'M5 Expectations': 483,
  'M6 Tools': 484,
  'M7 Other engines': 485,
  'A1-A6 Architecture': 522,
}

/**
 * Reads the `## Task <n>` sections of a `tasks.md`. A task with all boxes checked is `done`,
 * a task with some boxes checked is `progress`, and a task with no box checked is `todo`.
 */
export const parseTasks = (text) => {
  const tasks = []
  let task = null
  for (const line of text.split('\n')) {
    const heading = /^##\s+(.*)$/.exec(line)
    if (heading) {
      const match = /^Task\s+(\w+)\s*[:.]?\s*(.*)$/.exec(heading[1])
      task = match ? { n: match[1], title: match[2].trim(), done: 0, total: 0 } : null
      if (task) tasks.push(task)
      continue
    }
    const box = /^\s*[-*]\s+\[( |x|X)\]/.exec(line)
    if (task && box) {
      task.total++
      if (box[1] !== ' ') task.done++
    }
  }
  return tasks.map((item) => ({
    ...item,
    state:
      item.total && item.done === item.total ? 'done'
      : item.done ? 'progress'
      : 'todo',
  }))
}

/** Counts the tasks by state, and gives the first task that is not done. */
export const taskSummary = (tasks) => ({
  done: tasks.filter((task) => task.state === 'done').length,
  progress: tasks.filter((task) => task.state === 'progress').length,
  todo: tasks.filter((task) => task.state === 'todo').length,
  current: tasks.find((task) => task.state !== 'done') ?? null,
})

/** The issue numbers in a branch or folder name: a group of 3 to 5 digits between `-`, `/`, or the ends. */
export const issueNumbers = (name = '') =>
  [...name.matchAll(/(?:^|[-/_])(\d{3,5})(?=[-/_]|$)/g)].map((match) => Number(match[1]))

/** The issue numbers that a pull request names: its branch, and each `closes #<n>` of its body. */
export const pullIssues = ({ head = '', body = '' }) => [
  ...new Set([
    ...issueNumbers(head),
    ...[...String(body ?? '').matchAll(/\b(?:close[sd]?|fix(?:e[sd])?|resolve[sd]?)\s+#(\d+)/gi)].map((match) =>
      Number(match[1]),
    ),
  ]),
]

/** Lists each worktree of `.claude/worktrees` with its branch, its last commit time, and the tasks of each change. */
export const scanWorktrees = (repoDir = REPO_DIR) => {
  const list = spawnSync('git', ['-C', repoDir, 'worktree', 'list', '--porcelain'], { encoding: 'utf8' })
  if (list.status !== 0) throw new Error(`git worktree list: ${list.stderr.trim()}`)
  const trees = []
  for (const block of list.stdout.split('\n\n')) {
    const path = /^worktree (.*)$/m.exec(block)?.[1]
    if (!path || !path.includes('/.claude/worktrees/')) continue
    trees.push({
      path,
      name: path.split('/').pop(),
      head: /^HEAD (\w+)$/m.exec(block)?.[1],
      branch: /^branch refs\/heads\/(.*)$/m.exec(block)?.[1] ?? null,
    })
  }
  const heads = [...new Set(trees.map((tree) => tree.head).filter(Boolean))]
  const times = new Map()
  if (heads.length) {
    const log = spawnSync('git', ['-C', repoDir, 'log', '--no-walk=unsorted', '--format=%H %ct', ...heads], {
      encoding: 'utf8',
    })
    for (const line of log.stdout.split('\n')) {
      const [sha, seconds] = line.split(' ')
      if (sha) times.set(sha, Number(seconds) * 1000)
    }
  }
  return trees.map((tree) => {
    const folder = join(tree.path, 'openspec', 'changes')
    const changes =
      existsSync(folder) ?
        readdirSync(folder, { withFileTypes: true })
          .filter(
            (entry) =>
              entry.isDirectory() && entry.name !== 'archive' && existsSync(join(folder, entry.name, 'tasks.md')),
          )
          .map((entry) => ({
            name: entry.name,
            tasks: parseTasks(readFileSync(join(folder, entry.name, 'tasks.md'), 'utf8')),
          }))
      : []
    return { ...tree, commitMs: times.get(tree.head) ?? null, changes }
  })
}

export { milestoneState } from './milestone-state.mjs'

/**
 * The flags of an issue in work. DONE-NOT-LANDED: each task is done and no commit came for 6 hours.
 * STALE: a task is not done and no commit came for 24 hours. MERGED-STILL-QUEUED: a pull request is merged, no task is open,
 * no pull request is open, and no commit came for 6 hours.
 */
export const flagsFor = (issue, now = Date.now()) => {
  const hours = issue.lastMs ? (now - issue.lastMs) / 3_600_000 : null
  if (hours == null) return []
  if (issue.mergedPulls?.length && !issue.pulls?.length && !issue.summary?.current && hours >= DONE_IDLE_HOURS)
    return ['MERGED-STILL-QUEUED']
  if (issue.tasks.length && !issue.summary?.current && hours >= DONE_IDLE_HOURS) return ['DONE-NOT-LANDED']
  if (hours >= STALE_HOURS) return ['STALE']
  return []
}

/** Joins the GitHub data and the worktrees into the data of the work tab. */
export const buildWork = ({
  milestones = [],
  openIssues = [],
  closedIssues = [],
  pulls = [],
  merged = [],
  worktrees = [],
  events = null,
  unreadIssues = [],
  now = Date.now(),
}) => {
  const open = new Map(openIssues.map((issue) => [issue.number, issue]))
  const pullsOf = new Map()
  for (const pull of pulls)
    for (const number of pullIssues(pull)) {
      if (!pullsOf.has(number)) pullsOf.set(number, [])
      pullsOf
        .get(number)
        .push({ number: pull.number, title: pull.title, draft: pull.draft, url: `${URL}/pull/${pull.number}` })
    }
  const mergedOf = new Map()
  for (const pull of merged)
    for (const number of pullIssues(pull)) {
      if (!mergedOf.has(number)) mergedOf.set(number, [])
      mergedOf.get(number).push({ number: pull.number, title: pull.title, url: `${URL}/pull/${pull.number}` })
    }
  const treesOf = new Map()
  for (const tree of worktrees) {
    const named = new Set([...issueNumbers(tree.branch ?? ''), ...issueNumbers(tree.name)])
    const all = new Set([...named, ...tree.changes.flatMap((change) => issueNumbers(change.name))])
    for (const number of all) {
      if (!open.has(number)) continue
      if (!treesOf.has(number)) treesOf.set(number, [])
      treesOf.get(number).push({ ...tree, named: named.has(number) })
    }
  }
  // An issue with only a pull request counts when it is in a milestone.
  const withPull = [...pullsOf.keys()].filter((number) => open.get(number)?.milestone)
  const withEvents = events ? eventIssues(events.state).filter((number) => open.has(number)) : []
  const current = [...new Set([...treesOf.keys(), ...withPull, ...withEvents])]
    .map((number) => {
      const issue = open.get(number)
      const trees = (treesOf.get(number) ?? []).sort(
        (a, b) => Number(b.named) - Number(a.named) || (b.commitMs ?? 0) - (a.commitMs ?? 0),
      )
      const lastMs = Math.max(0, ...trees.map((tree) => tree.commitMs ?? 0)) || null
      let change = null
      for (const tree of trees) {
        change = tree.changes.find((item) => issueNumbers(item.name)[0] === number)
        if (change) break
      }
      return {
        number,
        title: issue.title,
        url: `${URL}/issues/${number}`,
        type: issue.type ?? null,
        milestone: issue.milestone ?? null,
        pulls: pullsOf.get(number) ?? [],
        mergedPulls: mergedOf.get(number) ?? [],
        worktrees: trees.length,
        worktreeNames: trees.map((tree) => tree.name),
        lastMs,
        active: Boolean(lastMs && now - lastMs < ACTIVE_HOURS * 3_600_000),
        change: change?.name ?? null,
        tasks: change?.tasks ?? [],
        summary: change ? taskSummary(change.tasks) : null,
      }
    })
    .sort((a, b) => (b.lastMs ?? 0) - (a.lastMs ?? 0) || b.number - a.number)
  const inWork = new Set(current.map((issue) => issue.number))
  const shown = milestones.map((milestone) => {
    const marker =
      Number(/Marker issue: #(\d+)/.exec(milestone.description ?? '')?.[1]) || MILESTONE_ISSUES[milestone.title] || null
    // An issue with an open blocker is not in progress, even with a worktree or a plan pull request.
    const progress = openIssues.filter(
      (issue) =>
        issue.milestone?.number === milestone.number &&
        issue.number !== marker &&
        inWork.has(issue.number) &&
        !issue.blockedBy,
    ).length
    // The marker issue is not work: it closes after the owner checks the milestone.
    const markerOpen = openIssues.some(
      (issue) => issue.number === marker && issue.milestone?.number === milestone.number,
    )
    const markerClosed =
      !markerOpen &&
      closedIssues.some((issue) => issue.number === marker && issue.milestone?.number === milestone.number)
    const open = Math.max(0, milestone.open_issues - Number(markerOpen))
    const counts = {
      done: Math.max(0, milestone.closed_issues - Number(markerClosed)),
      progress,
      todo: Math.max(0, open - progress),
      open,
    }
    // Approximate build order: in progress first, then not blocked, then started, then the ones that block others, then the oldest.
    const issues = openIssues
      .filter((issue) => issue.milestone?.number === milestone.number && issue.number !== marker)
      .map((issue) => ({
        number: issue.number,
        title: issue.title,
        url: `${URL}/issues/${issue.number}`,
        type: issue.type ?? null,
        state:
          issue.blockedBy ? 'blocked'
          : inWork.has(issue.number) ? 'progress'
          : 'todo',
        started: inWork.has(issue.number),
        blockedBy: issue.blockedBy ?? 0,
        blocking: issue.blocking ?? 0,
      }))
      .sort(
        (a, b) =>
          (a.state === 'progress' ? 0 : 1) - (b.state === 'progress' ? 0 : 1) ||
          Math.sign(a.blockedBy) - Math.sign(b.blockedBy) ||
          Number(b.started) - Number(a.started) ||
          b.blocking - a.blocking ||
          a.number - b.number,
      )
    return {
      issues,
      number: milestone.number,
      title: milestone.title,
      url: `${URL}/milestone/${milestone.number}`,
      marker,
      markerUrl: marker ? `${URL}/issues/${marker}` : null,
      markerOpen,
      ...counts,
    }
  })
  const closed = closedIssues
    .slice()
    .sort((a, b) => Date.parse(b.closed_at) - Date.parse(a.closed_at))
    .slice(0, CLOSED_SHOWN)
    .map((issue) => ({
      number: issue.number,
      title: issue.title,
      url: `${URL}/issues/${issue.number}`,
      closedMs: Date.parse(issue.closed_at),
      reason: issue.state_reason ?? null,
      milestone: issue.milestone ?? null,
      type: issue.type ?? null,
    }))
  const leftovers = worktrees
    .filter((tree) => {
      const numbers = [
        ...issueNumbers(tree.branch ?? ''),
        ...issueNumbers(tree.name),
        ...tree.changes.flatMap((change) => issueNumbers(change.name)),
      ]
      return numbers.length && !numbers.some((number) => open.has(number))
    })
    .map((tree) => tree.name)
  for (const issue of current) issue.flags = flagsFor(issue, now)
  if (events) applyEvents(current, events, { now, unreadIssues })
  return { milestones: shown, current, closed, leftovers }
}

const ghLines = async (path, jq, paginate) => {
  const args = ['api', ...(paginate ? ['--paginate'] : []), '-X', 'GET', path, '--jq', jq]
  const { stdout } = await promisify(execFile)('gh', args, {
    encoding: 'utf8',
    timeout: 120_000,
    maxBuffer: 32 * 1024 * 1024,
    env: { ...process.env, GH_ORG: 'twin-digital' },
  })
  return stdout
    .split('\n')
    .filter(Boolean)
    .map((line) => JSON.parse(line))
}

const ISSUE =
  '{number, title, state_reason, closed_at, type: .type.name, blockedBy: (.issue_dependencies_summary.blocked_by // 0), blocking: (.issue_dependencies_summary.blocking // 0), milestone: (if .milestone then {number: .milestone.number, title: .milestone.title} else null end)}'

/** Reads GitHub with REST only: 5 calls. A call with `--paginate` makes one request for each page. */
export const githubWork = async () => {
  if (process.env.WISHEM_NO_GITHUB) return { milestones: [], openIssues: [], closedIssues: [], pulls: [], merged: [] }
  const [milestones, openIssues, closedIssues, pulls, merged] = await Promise.all([
    ghLines(
      `repos/${REPO}/milestones?state=open&per_page=100`,
      '.[] | {number, title, description, open_issues, closed_issues}',
      true,
    ),
    ghLines(`repos/${REPO}/issues?state=open&per_page=100`, `.[] | select(.pull_request | not) | ${ISSUE}`, true),
    ghLines(
      `repos/${REPO}/issues?state=closed&sort=updated&direction=desc&per_page=50`,
      `.[] | select(.pull_request | not) | ${ISSUE}`,
      false,
    ),
    ghLines(
      `repos/${REPO}/pulls?state=open&per_page=100`,
      '.[] | {number, title, draft, head: .head.ref, body: ((.body // "") | .[0:1500])}',
      true,
    ),
    ghLines(
      `repos/${REPO}/pulls?state=closed&sort=updated&direction=desc&per_page=50`,
      '.[] | select(.merged_at) | {number, title, head: .head.ref, body: ((.body // "") | .[0:1500])}',
      false,
    ),
  ])
  return { milestones, openIssues, closedIssues, pulls, merged }
}

export const WORK_DIR = join(STATE_DIR, 'work')
const writeJson = (path, value) => {
  const temp = `${path}.${process.pid}.tmp`
  writeFileSync(temp, JSON.stringify(value))
  renameSync(temp, path)
}
const readJson = (path) => {
  try {
    return JSON.parse(readFileSync(path, 'utf8'))
  } catch {
    return null
  }
}

/** Runs `run` while it holds the build lock. Returns null when a different build holds it. */
const withLock = async (dir, run) => {
  const lock = join(dir, 'build.lock')
  try {
    if (Date.now() - statSync(lock).mtimeMs > LOCK_STALE) unlinkSync(lock)
  } catch {}
  let fd
  try {
    fd = openSync(lock, 'wx')
  } catch {
    return null
  }
  try {
    return await run()
  } finally {
    closeSync(fd)
    try {
      unlinkSync(lock)
    } catch {}
  }
}

/**
 * Builds the snapshot `work/state.json`: the GitHub data (from the cache `work/github.json` when it is
 * younger than `githubMaxAgeMs`) and the worktrees. Returns the snapshot, or null when a different build runs.
 */
export const buildSnapshot = async ({
  dir = WORK_DIR,
  repoDir = REPO_DIR,
  githubMaxAgeMs = GITHUB_EVERY,
  fetchGithub = githubWork,
  facts = logFacts,
  limits = loadLimits,
  now = Date.now(),
} = {}) => {
  mkdirSync(dir, { recursive: true })
  return withLock(dir, async () => {
    const cachePath = join(dir, 'github.json')
    let cache = readJson(cachePath)
    let githubError = null
    if (!cache || now - cache.at > githubMaxAgeMs) {
      try {
        cache = { at: now, data: await fetchGithub() }
        writeJson(cachePath, cache)
      } catch (error) {
        githubError = String(error.message).split('\n')[0]
      }
    }
    let worktrees = [],
      localError = null
    try {
      worktrees = scanWorktrees(repoDir)
    } catch (error) {
      localError = error.message
    }
    let events = null,
      eventsError = null,
      reconciled = null
    try {
      foldDaily(dir, now)
      events = loadFolded(dir)
    } catch (error) {
      eventsError = String(error.message).split('\n')[0]
    }
    if (events) {
      try {
        reconciled = reconcile(events.state, {
          now,
          facts,
          drain: drainSession({ proc: process.env.WISHEM_PROC_DIR ?? '/proc' }),
          append: (fields) => appendEventTo(dir, fields, new Date(now)),
        })
        eventsError = reconciled.error ?? eventsError
      } catch (error) {
        eventsError = String(error.message).split('\n')[0]
      }
      try {
        if (reconciled?.released.length || reconciled?.reopened.length) events = loadFolded(dir)
      } catch (error) {
        eventsError = String(error.message).split('\n')[0]
      }
    }
    const unreadIssues = (reconciled?.unread ?? []).map((claim) => claim.issue)
    let slots = null
    if (events) {
      try {
        let loaded
        try {
          loaded = limits()
        } catch (error) {
          loaded = { limits: DEFAULT_LIMITS, faults: [String(error.message).split('\n')[0]] }
        }
        slots = buildSlots({
          state: events.state,
          limits: loaded.limits,
          limitsError: loaded.faults.length > 0 ? loaded.faults.join('; ') : null,
          unread: reconciled?.unread ?? [],
          previous: readJson(join(dir, 'state.json'))?.slots,
          now,
        })
        appendFill(dir, slots, now)
      } catch (error) {
        eventsError = String(error.message).split('\n')[0]
      }
    }
    const snapshot = {
      at: now,
      githubAt: cache?.at ?? 0,
      githubError,
      localError,
      eventsError,
      slots,
      ...buildWork({ ...(cache?.data ?? {}), worktrees, events, unreadIssues, now }),
    }
    writeJson(join(dir, 'state.json'), snapshot)
    return snapshot
  })
}

/** Makes the next build fetch GitHub again, and starts that build. */
export const refetchGithub = (dir = WORK_DIR) => {
  const cachePath = join(dir, 'github.json')
  const cache = readJson(cachePath)
  if (cache) writeJson(cachePath, { ...cache, at: 0 })
  return buildSnapshot({ dir, githubMaxAgeMs: 0 }).catch(() => null)
}

/** Reads the snapshot, or null. */
export const readSnapshot = (dir = WORK_DIR) => readJson(join(dir, 'state.json'))

/**
 * Starts a build in the background when the snapshot is older than `maxAgeMs`. It does not wait.
 * It starts nothing when `WISHEM_NO_WORK_BUILD` is set (tests).
 */
export const refreshInBackground = (dir = WORK_DIR, maxAgeMs = SNAPSHOT_EVERY) => {
  if (process.env.WISHEM_NO_WORK_BUILD) return false
  const snapshot = readSnapshot(dir)
  if (snapshot && Date.now() - snapshot.at < maxAgeMs) return false
  const child = spawn(process.execPath, [join(import.meta.dirname, 'work-state.mjs'), 'build'], {
    detached: true,
    stdio: 'ignore',
    env: process.env,
  })
  child.unref()
  return true
}

const hoursAgo = (ms, now) => (ms ? `${Math.round((now - ms) / 3_600_000)} h` : 'no commit')

const cut = (text, length) => (text.length <= length ? text : `${text.slice(0, length - 1)}…`)

/** One line of an issue for the resume hook: the flags, the stage, the tasks, the agents, the pull request, `next`. Up to 72 characters. */
const issueRow = (issue) => {
  const tasks = issue.summary ? ` ${issue.summary.done}/${issue.tasks.length}` : ''
  const pull =
    issue.pulls?.length ? ` PR${issue.pulls[0].number}`
    : issue.mergedPulls?.length ? ` merged${issue.mergedPulls[0].number}`
    : ''
  const agents = issue.agents?.length ? ` ag${issue.agents.length}` : ''
  const next = issue.next ? ` > ${issue.next}` : ''
  const waits = issue.waiting_on ? ` waits ${issue.waiting_on.on ?? ''}` : ''
  const head = `- ${issue.flags?.length ? issue.flags.join(',') : 'ok'} #${issue.number} ${issue.stage ?? '-'}`
  return cut(`${head} ${cut(issue.title, 30)}${tasks}${agents}${pull}${waits}${next}`, 72)
}

const FULL_ROWS = 8
const TOKEN_LINE = 100
const token = (issue) => `#${issue.number} ${issue.stage ?? '-'}${issue.flags?.length ? '!' : ''}`

/** Packs tokens into lines of at most 100 characters. */
const packTokens = (tokens) => {
  const out = []
  for (const item of tokens) {
    const last = out.at(-1)
    if (last !== undefined && last.length + 1 + item.length <= TOKEN_LINE) out[out.length - 1] = `${last} ${item}`
    else out.push(`- ${item}`)
  }
  return out
}

const freeText = ({ free, freeMin }) =>
  free > 0 && freeMin !== null ?
    ` free ${freeMin < 100 ? `${freeMin}m` : `${Math.min(99, Math.floor(freeMin / 60))}h`}`
  : ''

/**
 * The line `SLOTS ...`: held and cap of each kind with the free time, the claims with an unreadable log, and the reconcile
 * rate of 24 hours (`ALARM` above 10 percent). A snapshot with no `slots` section gives `SLOTS: not built`. At most 120 bytes for caps of one digit.
 */
export const slotsLine = (slots) => {
  if (!slots?.kinds) return 'SLOTS: not built'
  const { implementation, fable, milestone, total } = slots.kinds
  const part = (name, kind) => `${name} ${kind.held}/${kind.cap}${freeText(kind)}`
  const claims = [implementation, fable, milestone, total].flatMap((kind) =>
    Object.values(kind.milestones ?? {}).flat(),
  )
  const unread = new Set(claims.filter((claim) => claim.verdict === 'unread').map((claim) => claim.id)).size
  const { released, total: all, rate, alarm } = slots.reconcile ?? { total: 0 }
  const tail = [
    ...(unread > 0 ? [`unread ${unread}`] : []),
    ...(all > 0 ? [`reconcile ${released}/${all} ${Math.round(rate * 100)}%${alarm ? ' ALARM' : ''}`] : []),
  ]
  const head = `SLOTS ${[part('impl', implementation), part('fable', fable), part('ms', milestone), part('total', total)].join(', ')}`
  return [head, ...tail].join('; ')
}

/**
 * One summary line and one line for each flagged issue, at most `max` flagged lines. With `all`, at most `max` issues
 * in work, the flagged first: a full row for each of the first 8 flagged issues, and a token `#<n> <stage>` for each
 * other issue (`!` marks a flagged issue), packed in lines of at most 100 characters. A snapshot older than 15 minutes gets a warning line first.
 */
export const snapshotLines = (snapshot, { max = 10, all = false, now = Date.now(), control, controlError } = {}) => {
  if (!snapshot) return ['WORK: no snapshot yet (node work-state.mjs build)']
  const flagged = snapshot.current.filter((issue) => issue.flags?.length)
  const age = Math.round((now - snapshot.at) / 60_000)
  const lines = []
  if (age > 15) lines.push(`WARNING: the snapshot is ${age} min old (more than 15). Run: node work-state.mjs build`)
  lines.push(
    `WORK (${age} min old): ${snapshot.current.length} issues in work, ${snapshot.current.filter((issue) => issue.active).length} active, ${flagged.length} flagged, ${snapshot.leftovers?.length ?? 0} worktrees with no open issue${snapshot.githubError ? `; GitHub: ${snapshot.githubError}` : ''}${snapshot.eventsError ? `; events: ${snapshot.eventsError}` : ''}`,
  )
  lines.push(slotsLine(snapshot.slots))
  if (!control && !controlError) ({ control, error: controlError } = safeControl())
  lines.push(
    controlError ?
      `ALERT milestone order unknown: ${controlError}. Start no new work until the owner fixes control/milestones.json.`
    : orderLine(applyControl(snapshot.milestones ?? [], control)),
  )
  if (all) {
    const rows = [...flagged, ...snapshot.current.filter((issue) => !issue.flags?.length)].slice(0, max)
    lines.push(
      ...rows
        .slice(0, FULL_ROWS)
        .filter((issue) => issue.flags?.length)
        .map(issueRow),
    )
    const full = rows.filter((issue, at) => at < FULL_ROWS && issue.flags?.length)
    lines.push(...packTokens(rows.filter((issue) => !full.includes(issue)).map(token)))
    const total = snapshot.current.length
    if (total > max) lines.push(`- ${total - max} more: node work-state.mjs lines --all --max 100`)
    return lines
  }
  for (const issue of flagged.slice(0, max)) {
    const tasks = issue.summary ? `tasks ${issue.summary.done}/${issue.tasks.length}` : 'no tasks.md'
    lines.push(
      `- ${issue.flags.join(',')} #${issue.number} ${issue.title.slice(0, 70)} (${tasks}, last commit ${hoursAgo(issue.lastMs, now)}${
        issue.pulls.length ? `, PR ${issue.pulls.map((pull) => `#${pull.number}`).join(' ')}`
        : issue.mergedPulls?.length ? `, merged PR ${issue.mergedPulls.map((pull) => `#${pull.number}`).join(' ')}`
        : ', no PR'
      })`,
    )
  }
  if (flagged.length > max) lines.push(`- ${flagged.length - max} more flagged: node work-state.mjs lines --max 100`)
  return lines
}

/** Runs `build` now and at each `everyMs` until `signal` aborts. A failing build does not stop the loop. */
export const watchBuild = async (build, everyMs = SNAPSHOT_EVERY, signal) => {
  while (!signal?.aborted) {
    try {
      await build()
    } catch {}
    if (signal?.aborted) break
    await new Promise((resolve) => {
      const timer = setTimeout(resolve, everyMs)
      signal?.addEventListener('abort', () => (clearTimeout(timer), resolve()), { once: true })
    })
  }
}

/** The milestone control, or the defaults and the error when the file has a fault. */
const safeControl = () => {
  try {
    return { control: readControl(), error: null }
  } catch (error) {
    return { control: { released: [], order: [], paused: {} }, error: error.message }
  }
}

/** Keeps the snapshot fresh while the page runs: one build each minute (GitHub from the cache, at most each 10 minutes). */
export const makeWork = (dir = WORK_DIR) => {
  let error = null
  const build = () =>
    buildSnapshot({ dir }).then(
      () => {
        error = null
      },
      (failure) => {
        error = failure.message
      },
    )
  const timer = setInterval(build, LOCAL_EVERY)
  timer.unref()
  return {
    start: () => {
      setTimeout(build, 0).unref()
    },
    get: () => {
      const snapshot = readSnapshot(dir)
      if (!snapshot) return { milestones: [], current: [], closed: [], leftovers: [], loading: true, buildError: error }
      const { control, error: controlError } = safeControl()
      return {
        ...snapshot,
        milestones: applyControl(snapshot.milestones ?? [], control),
        localAt: snapshot.at,
        loading: false,
        buildError: error,
        controlError,
      }
    },
  }
}
