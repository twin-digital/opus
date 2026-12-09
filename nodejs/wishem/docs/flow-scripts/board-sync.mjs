// Usage: node board-sync.mjs
// One run of the board sync. The lead agent runs it at each hourly heartbeat. No step of the flow depends on it.
// The board is an output of the snapshot `work/state.json`. A dispatch and a merge make no board write,
// except `break-test-issue.mjs` (the last step of `after-merge.mjs`), which reads and sets the board with GraphQL.
// An issue in work gets `progress`, and an issue closed as completed gets `done`. The run changes only the items that differ
// from the last synced status (the file `work/board-synced.json`), with REST calls (no GraphQL points).
// The run is skipped when fewer than 500 GraphQL points are left.
// A failed GitHub call gives one line `board-sync: skipped: <error>`, exit code 1, and no change of the synced file.
// A closed issue with the reason `not_planned` is not set to `done`.
// Then the run closes each open milestone that has no open issue (the old marker issue does not count) and whose review
// issue ("Review: the milestone <name>" in the milestone [WSH] Review) is closed. It closes the open marker issue first.
// It makes one REST read of the open milestones and one of the closed review issues. The line `close-milestones: closed M<n>`
// names the milestones that it closed. A failed step gives the line `close-milestones: failed: <error>` and exit code 1.
import { execFileSync } from 'node:child_process'
import { mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'
import { readSnapshot, WORK_DIR } from './work-lib.mjs'

export const MIN_POINTS = 500
const ORG = 'twin-digital'
const PROJECT = 6
const REVIEW_MILESTONE = 13
const STATUS_FIELD = 451429469
const OPTIONS = { todo: 'd9fe5c0f', progress: 'f04b0216', blocked: '6e1cb228', done: 'f27ade21' }
const NAMES = Object.fromEntries(Object.entries(OPTIONS).map(([name, id]) => [id, name]))

const gh = (args, input) =>
  execFileSync('gh', args, {
    env: { ...process.env, GH_ORG: ORG },
    encoding: 'utf8',
    input,
    maxBuffer: 64 * 1024 * 1024,
    stdio: ['pipe', 'pipe', 'pipe'],
  })

/** The wanted status of each issue of the snapshot: `{ <issue>: 'progress' | 'done' }`. */
export const wantedStatuses = (snapshot) => {
  const wanted = {}
  for (const issue of snapshot.closed ?? []) if (issue.reason !== 'not_planned') wanted[issue.number] = 'done'
  for (const issue of snapshot.current ?? []) wanted[issue.number] = 'progress'
  return wanted
}

const restLines = (path, jq) =>
  gh(['api', '--paginate', '-X', 'GET', path, '--jq', jq])
    .split('\n')
    .filter(Boolean)
    .map((line) => JSON.parse(line))

const defaults = () => ({
  readMilestones: () =>
    restLines(
      'repos/twin-digital/opus/milestones?state=open&per_page=100',
      '.[] | {number, title, description, open_issues} | @json',
    ),
  readClosedReviews: () =>
    restLines(
      `repos/twin-digital/opus/issues?state=closed&milestone=${REVIEW_MILESTONE}&per_page=100`,
      '.[] | select(.pull_request | not) | {number, title, state_reason} | @json',
    ),
  readIssue: (number) =>
    JSON.parse(
      gh(['api', `repos/twin-digital/opus/issues/${number}`, '--jq', '{state, milestone: .milestone.number}']),
    ),
  closeIssue: (number) => gh(['api', '-X', 'PATCH', `repos/twin-digital/opus/issues/${number}`, '-f', 'state=closed']),
  closeMilestone: (number) =>
    gh(['api', '-X', 'PATCH', `repos/twin-digital/opus/milestones/${number}`, '-f', 'state=closed']),
  dir: WORK_DIR,
  readSnapshot: () => readSnapshot(),
  readPoints: () => Number(JSON.parse(gh(['api', 'rate_limit', '--jq', '.resources.graphql.remaining']))),
  readItems: () =>
    gh([
      'api',
      '--paginate',
      '-X',
      'GET',
      `orgs/${ORG}/projectsV2/${PROJECT}/items?per_page=100&fields[]=${STATUS_FIELD}`,
      '--jq',
      '.[] | select(.content.html_url // "" | test("/issues/")) | select(.content.repository_url | endswith("/opus")) | {id, number: .content.number, option: ([.fields[] | select(.id == ' +
        STATUS_FIELD +
        ') | .value.id] | first)}',
    ])
      .split('\n')
      .filter(Boolean)
      .map((line) => {
        const item = JSON.parse(line)
        return { id: item.id, number: item.number, status: NAMES[item.option] }
      }),
  patch: (id, status) =>
    gh(
      ['api', '-X', 'PATCH', `orgs/${ORG}/projectsV2/${PROJECT}/items/${id}`, '--input', '-'],
      JSON.stringify({ fields: [{ id: STATUS_FIELD, value: OPTIONS[status] }] }),
    ),
})

const readSynced = (path) => {
  try {
    return JSON.parse(readFileSync(path, 'utf8'))
  } catch {
    return {}
  }
}

/** Returns `{ output, code }`. The overrides replace the snapshot, the budget, the board reads, and the board writes. */
export const boardSync = async (overrides = {}) => {
  try {
    return await run(overrides)
  } catch (error) {
    const why = (error instanceof Error ? error.message : String(error)).replaceAll(/\s+/g, ' ').slice(0, 300)
    return { output: `board-sync: skipped: ${why}`, code: 1 }
  }
}

const run = async (overrides) => {
  const deps = { ...defaults(), ...overrides }
  const board = await syncBoard(deps)
  const closing = await closeMilestones(deps)
  return { output: [board.output, closing.output].filter(Boolean).join('\n'), code: board.code || closing.code }
}

const MARKER = /Marker issue: #(\d+)/

/** Closes each open milestone whose issues are closed and whose review issue is closed. */
const closeMilestones = async (deps) => {
  const closed = []
  try {
    const milestones = await deps.readMilestones()
    const done = (await deps.readClosedReviews()).filter((issue) => issue.state_reason !== 'not_planned')
    const reviews = new Set(done.map((issue) => issue.title))
    for (const milestone of milestones) {
      const name = milestone.title.replace(/^\[\w+\] /, '')
      if (!reviews.has(`Review: the milestone ${name}`)) continue
      const marker = Number(MARKER.exec(milestone.description ?? '')?.[1]) || null
      let markerOpen = false
      if (milestone.open_issues === 1 && marker) {
        const issue = await deps.readIssue(marker)
        markerOpen = issue.state === 'open' && issue.milestone === milestone.number
      }
      if (milestone.open_issues - Number(markerOpen) !== 0) continue
      if (markerOpen) await deps.closeIssue(marker)
      await deps.closeMilestone(milestone.number)
      closed.push(`M${milestone.number}`)
    }
    return { output: closed.length ? `close-milestones: closed ${closed.join(', ')}` : '', code: 0 }
  } catch (error) {
    const why = (error instanceof Error ? error.message : String(error)).replaceAll(/\s+/g, ' ').slice(0, 300)
    const before = closed.length ? `closed ${closed.join(', ')}; ` : ''
    return { output: `close-milestones: ${before}failed: ${why}`, code: 1 }
  }
}

const syncBoard = async (deps) => {
  const snapshot = deps.readSnapshot()
  if (!snapshot) return { output: 'board-sync: no snapshot yet (node work-state.mjs build)', code: 1 }
  const path = join(deps.dir, 'board-synced.json')
  const synced = readSynced(path)
  const wanted = wantedStatuses(snapshot)
  const differ = Object.keys(wanted).filter((number) => synced[number] !== wanted[number])
  if (differ.length === 0) return { output: 'board-sync: nothing to sync', code: 0 }

  const points = await deps.readPoints()
  if (points < MIN_POINTS) {
    return { output: `board-sync: skipped: ${points} GraphQL points left (the minimum is ${MIN_POINTS})`, code: 0 }
  }

  const items = new Map((await deps.readItems()).map((item) => [String(item.number), item]))
  const next = { ...synced }
  const changed = []
  const missing = []
  const failed = []
  for (const number of differ) {
    const item = items.get(number)
    if (!item) {
      missing.push(`#${number}`)
      continue
    }
    try {
      if (item.status !== wanted[number]) await deps.patch(item.id, wanted[number])
      next[number] = wanted[number]
      changed.push(`#${number} ${wanted[number]}`)
    } catch (error) {
      const why = (error instanceof Error ? error.message : String(error)).replaceAll(/\s+/g, ' ')
      failed.push(`#${number}: ${why}`)
    }
  }
  mkdirSync(deps.dir, { recursive: true })
  const temp = `${path}.${process.pid}.tmp`
  writeFileSync(temp, JSON.stringify(next))
  renameSync(temp, path)

  const out = [
    `board-sync: ${changed.length} of ${differ.length} items synced${changed.length ? `: ${changed.join(', ')}` : ''}`,
  ]
  if (missing.length) out.push(`no board item for ${missing.join(', ')}`)
  if (failed.length) out.push(`failed: ${failed.join('; ')}`)
  return { output: out.join('\n'), code: failed.length ? 1 : 0 }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const { output, code } = await boardSync()
  console.log(output)
  process.exit(code)
}
