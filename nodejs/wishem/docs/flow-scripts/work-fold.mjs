// The work events in the snapshot (design: work-status-design.md, sections 3.4 to 3.6).
// `foldEvents` turns event lines into a state: the running agents, and for each issue the `next` text, the pause,
// the wait, the block, and the land. `loadFolded` reads `baseline.json` and the event files that are newer than it.
// The state also keeps `released` (the claims that a `returned` event closed in the last 24 hours), `returnedIds` (the `returned` events that
// closed no claim, by agent), `parents`, `reopens`, and `leadSession`.
// `foldDaily` folds the event files of earlier days into the baseline, and moves old files to `archive/`.
// `applyEvents` adds the stage, the agents, and the flags to the issues of the snapshot. A derived fact wins over an event.
import { existsSync, mkdirSync, readdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

const DAY_MS = 86_400_000
export const NO_EVENT_GRACE_MS = 10 * 60_000
export const ARCHIVE_DAYS = 14
const FILE = /^events-(\d{4}-\d{2}-\d{2})\.jsonl$/

/** The UTC day `YYYY-MM-DD` of a time in milliseconds. */
export const dayOf = (ms) => new Date(ms).toISOString().slice(0, 10)

export const RELEASED_MS = DAY_MS

export const emptyState = () => ({
  through: null,
  agents: [],
  issues: {},
  released: [],
  returnedIds: {},
  reopens: [],
  parents: {},
  leadSession: null,
})

const readJson = (path) => {
  try {
    return JSON.parse(readFileSync(path, 'utf8'))
  } catch {
    return null
  }
}

const writeJson = (path, value) => {
  const temp = `${path}.${process.pid}.tmp`
  writeFileSync(temp, JSON.stringify(value))
  renameSync(temp, path)
}

/** Lists the event files of a folder as `{ day, file }`, oldest day first. */
export const eventFiles = (dir) => {
  if (!existsSync(dir)) return []
  return readdirSync(dir)
    .map((name) => ({ day: FILE.exec(name)?.[1], file: join(dir, name) }))
    .filter((entry) => entry.day !== undefined)
    .sort((a, b) => a.day.localeCompare(b.day))
}

/** Reads the event lines of a file. A line that is not valid JSON is skipped. */
export const readEventFile = (file) =>
  readFileSync(file, 'utf8')
    .split('\n')
    .filter(Boolean)
    .flatMap((line) => {
      try {
        const event = JSON.parse(line)
        return typeof event?.ev === 'string' && Number.isFinite(Date.parse(event.t)) ? [event] : []
      } catch {
        return []
      }
    })

const issueOf = (state, number) =>
  (state.issues[number] ??= {
    next: null,
    waiting: null,
    paused: null,
    blocked: null,
    abandoned: null,
    landing: null,
    merged: null,
    lastDispatchMs: null,
    lastReturnedAt: null,
  })

const detail = (event) => ({ on: event.on ?? null, why: event.why ?? null, by: event.by, t: event.t })

/** Returns a new state: `base` with the `events` applied in the order of their time. */
export const foldEvents = (base, events) => {
  const state = structuredClone(base)
  state.released ??= []
  state.parents ??= {}
  state.leadSession ??= null
  state.reopens ??= []
  state.returnedIds ??= {}
  const sorted = events
    .map((event, at) => ({ event, at }))
    .sort((a, b) => Date.parse(a.event.t) - Date.parse(b.event.t) || a.at - b.at)
  for (const { event } of sorted) {
    const ms = Date.parse(event.t)
    const issue = event.issue === undefined ? null : issueOf(state, event.issue)
    if (event.ev === 'dispatched') {
      if (event.agent !== undefined && typeof event.parent === 'string') state.parents[event.agent] = event.parent
      if (event.parent === null && typeof event.session === 'string') state.leadSession = event.session
      if (event.by === 'reconcile') state.reopens.push(event.t)
      if (event.agent !== undefined) state.released = state.released.filter((entry) => entry.id !== event.agent)
    }
    if (event.ev === 'dispatched' && issue) {
      const at = state.agents.findIndex(
        (agent) =>
          (event.tool_use_id !== undefined && agent.tool_use_id === event.tool_use_id) ||
          (event.agent !== undefined && agent.id === event.agent),
      )
      if (at >= 0) {
        const agent = state.agents[at]
        agent.id ??= event.agent ?? null
        agent.tool_use_id ??= event.tool_use_id ?? null
        agent.slot ??= event.slot ?? null
        agent.milestone ??= event.milestone ?? null
      } else {
        state.agents.push({
          id: event.agent ?? null,
          tool_use_id: event.tool_use_id ?? null,
          issue: event.issue,
          role: event.role ?? null,
          model: event.model ?? null,
          slot: event.slot ?? null,
          milestone: event.milestone ?? null,
          parent: event.parent ?? null,
          session: event.session ?? null,
          since: event.t,
        })
      }
      const early = event.agent === undefined ? undefined : state.returnedIds[event.agent]
      if (early) {
        const at = state.agents.findIndex((agent) => agent.id === event.agent)
        issueOf(state, state.agents[at].issue).lastReturnedAt = Date.parse(early.t)
        state.released.push({ ...state.agents[at], at: early.t, by: early.by, why: early.why })
        state.agents.splice(at, 1)
        delete state.returnedIds[event.agent]
      }
      if (event.next !== undefined) issue.next = event.next
      issue.lastDispatchMs = ms
    } else if (event.ev === 'returned') {
      const done = state.agents.find(
        (agent) =>
          (event.agent !== undefined && agent.id === event.agent) ||
          (event.tool_use_id !== undefined && agent.tool_use_id === event.tool_use_id),
      )
      if (done) {
        issueOf(state, done.issue).lastReturnedAt = ms
        state.released.push({ ...done, at: event.t, by: event.by, why: event.why ?? null })
      } else if (event.agent !== undefined) {
        state.returnedIds[event.agent] = { t: event.t, by: event.by, why: event.why ?? null }
      }
      state.agents = state.agents.filter(
        (agent) =>
          !(
            (event.agent !== undefined && agent.id === event.agent) ||
            (event.tool_use_id !== undefined && agent.tool_use_id === event.tool_use_id)
          ),
      )
    } else if (issue && event.ev === 'paused') issue.paused = detail(event)
    else if (issue && event.ev === 'waiting') issue.waiting = detail(event)
    else if (issue && event.ev === 'blocked') issue.blocked = detail(event)
    else if (issue && event.ev === 'abandoned') issue.abandoned = detail(event)
    else if (issue && event.ev === 'resumed') {
      issue.paused = issue.waiting = issue.blocked = issue.abandoned = null
    } else if (issue && event.ev === 'land-started') issue.landing = { state: 'started', t: event.t, why: null }
    else if (issue && event.ev === 'land-failed')
      issue.landing = { state: 'failed', t: event.t, why: event.why ?? null }
    else if (issue && event.ev === 'merged') {
      issue.merged = event.t
      issue.landing = { state: 'merged', t: event.t, why: null }
    } else if (event.issue !== undefined && event.ev === 'worktree-removed') delete state.issues[event.issue]
  }
  if (sorted.length > 0) {
    const newest = Date.parse(sorted.at(-1).event.t)
    state.released = state.released.filter((entry) => newest - Date.parse(entry.at) <= RELEASED_MS)
    state.reopens = state.reopens.filter((time) => newest - Date.parse(time) <= RELEASED_MS)
    state.returnedIds = Object.fromEntries(
      Object.entries(state.returnedIds).filter(([, entry]) => newest - Date.parse(entry.t) <= RELEASED_MS),
    )
    const kept = new Set([...state.agents, ...state.released].map((claim) => claim.id))
    state.parents = Object.fromEntries(Object.entries(state.parents).filter(([id]) => kept.has(id)))
  }
  return state
}

/**
 * Reads `baseline.json` and the event files of the days after it, and folds them.
 * Returns `{ state, hasEvents }`. `hasEvents` is false when no event was ever written.
 */
export const loadFolded = (dir) => {
  const baseline = readJson(join(dir, 'baseline.json')) ?? emptyState()
  const events = eventFiles(dir)
    .filter((entry) => baseline.through === null || entry.day > baseline.through)
    .flatMap((entry) => readEventFile(entry.file))
  return { state: foldEvents(baseline, events), hasEvents: baseline.through !== null || events.length > 0 }
}

/**
 * Folds the event files of the days before today into `baseline.json`, and moves the files that are older than
 * 14 days (and in the baseline) to `archive/`. Returns `{ folded, archived }`, the numbers of files.
 */
export const foldDaily = (dir, now = Date.now()) => {
  const today = dayOf(now)
  const baseline = readJson(join(dir, 'baseline.json')) ?? emptyState()
  const files = eventFiles(dir)
  const fresh = files.filter(
    (entry) => entry.day < today && (baseline.through === null || entry.day > baseline.through),
  )
  let through = baseline.through
  if (fresh.length > 0) {
    through = fresh.at(-1).day
    writeJson(join(dir, 'baseline.json'), {
      ...foldEvents(
        baseline,
        fresh.flatMap((entry) => readEventFile(entry.file)),
      ),
      through,
    })
  }
  const limit = dayOf(now - ARCHIVE_DAYS * DAY_MS)
  const old = files.filter((entry) => through !== null && entry.day <= through && entry.day < limit)
  if (old.length > 0) mkdirSync(join(dir, 'archive'), { recursive: true })
  for (const entry of old) renameSync(entry.file, join(dir, 'archive', entry.file.split('/').pop()))
  return { folded: fresh.length, archived: old.length }
}

/**
 * The stage of an issue. Derived facts first: a merged pull request gives `merged`. Then the events: `paused`,
 * `blocked`, a land that runs. Then the role of a running agent (review, gate, plan, or build). Then the tasks: none gives `plan`, some open
 * tasks give `build`, all done give `review` with an open pull request and `gate` without one.
 */
export const stageOf = (issue, entry, agents) => {
  const roles = agents.map((agent) => agent.role ?? '')
  if (issue.mergedPulls?.length && !issue.pulls?.length) return 'merged'
  if (entry?.merged && !issue.pulls?.length) return 'merged'
  if (entry?.paused) return 'paused'
  if (entry?.blocked) return 'blocked'
  if (entry?.landing?.state === 'started') return 'landing'
  if (roles.some((role) => /plan/.test(role))) return 'plan'
  if (roles.some((role) => /finisher/.test(role))) return 'landing'
  if (roles.some((role) => /review/.test(role))) return 'review'
  if (roles.some((role) => /gate/.test(role))) return 'gate'
  if (roles.some((role) => /implement|fixer|sublead/.test(role))) return 'build'
  if (!issue.summary) return 'plan'
  if (issue.summary.current) return 'build'
  return issue.pulls?.length ? 'review' : 'gate'
}

/**
 * Adds `stage`, `agents`, `next`, `waiting_on`, `paused`, and `blocked` to each issue of `current`, and changes its flags.
 * AGENT-LOST: the issue is in `unreadIssues`, the issues that have a claim with an unreadable agent log (claim-check.mjs). NO-EVENT: the issue has commits, no running agent, and either
 * no `dispatched` event ever, or a last commit later than the last `returned` time plus 10 minutes with no `dispatched`
 * event after that return (checked only when events exist, and not for a merged, paused, waiting, or blocked issue).
 * A `paused` or `waiting` event removes DONE-NOT-LANDED and STALE.
 */
export const applyEvents = (current, { state, hasEvents }, { now = Date.now(), unreadIssues = [] } = {}) => {
  for (const issue of current) {
    const entry = state.issues[issue.number]
    const agents = state.agents.filter((agent) => agent.issue === issue.number)
    issue.agents = agents.map((agent) => ({ id: agent.id, role: agent.role, since: agent.since }))
    issue.next = entry?.next ?? null
    issue.waiting_on = entry?.waiting ?? entry?.blocked ?? null
    issue.paused = entry?.paused ?? null
    issue.stage = stageOf(issue, entry, agents)
    let flags = issue.flags ?? []
    if (entry?.paused || entry?.waiting) flags = flags.filter((flag) => flag !== 'DONE-NOT-LANDED' && flag !== 'STALE')
    if (unreadIssues.includes(issue.number) && !flags.includes('AGENT-LOST')) flags = [...flags, 'AGENT-LOST']
    const dispatchedAt = entry?.lastDispatchMs ?? null
    const returnedAt = entry?.lastReturnedAt ?? null
    const unexplained =
      dispatchedAt === null ||
      (returnedAt !== null && dispatchedAt <= returnedAt && issue.lastMs > returnedAt + NO_EVENT_GRACE_MS)
    if (
      hasEvents &&
      issue.lastMs &&
      agents.length === 0 &&
      unexplained &&
      issue.stage !== 'merged' &&
      !entry?.paused &&
      !entry?.waiting &&
      !entry?.blocked
    )
      flags = [...flags, 'NO-EVENT']
    issue.flags = flags
  }
}

/** The numbers of the issues that the events keep in the snapshot: a running agent, a pause, a wait, or a block. */
export const eventIssues = (state) => [
  ...new Set([
    ...state.agents.map((agent) => agent.issue),
    ...Object.entries(state.issues)
      .filter(([, entry]) => entry.paused || entry.waiting || entry.blocked)
      .map(([number]) => Number(number)),
  ]),
]

/**
 * One line of context for a dispatch that names an issue of the snapshot, or `null`. The issue is merged,
 * has a running agent, or is paused.
 */
export const dispatchNote = (snapshot, number) => {
  const issue = snapshot?.current?.find((item) => item.number === number)
  if (!issue) return null
  const notes = []
  if (issue.stage === 'merged')
    notes.push(`is merged (PR ${(issue.mergedPulls ?? []).map((pull) => `#${pull.number}`).join(' ') || 'event'})`)
  if (issue.agents?.length)
    notes.push(
      `has ${issue.agents.length} running agent: ${issue.agents.map((agent) => agent.role ?? 'agent').join(', ')}`,
    )
  if (issue.paused) notes.push(`is paused${issue.paused.why ? `: ${issue.paused.why}` : ''}`)
  return notes.length > 0 ? `Work snapshot: #${number} ${notes.join('; ')}. Check before you start the agent.` : null
}
