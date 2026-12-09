// Usage: node --test board-sync.test.mjs
import assert from 'node:assert/strict'
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { after, test } from 'node:test'
import { boardSync, wantedStatuses } from './board-sync.mjs'

const temps = []
after(() => {
  for (const dir of temps) rmSync(dir, { recursive: true, force: true })
})

const SNAPSHOT = { current: [{ number: 11 }, { number: 12 }], closed: [{ number: 13 }] }

// `board` maps an issue to `{ id, status }`. `points` is the GraphQL budget that is left.
const make = ({
  snapshot = SNAPSHOT,
  synced,
  board = {},
  points = 4000,
  milestones = [],
  reviews = [],
  issues = {},
} = {}) => {
  const dir = mkdtempSync(join(tmpdir(), 'board-sync-test-'))
  temps.push(dir)
  if (synced) writeFileSync(join(dir, 'board-synced.json'), JSON.stringify(synced))
  const calls = []
  const closes = []
  const deps = {
    dir,
    readSnapshot: () => snapshot,
    readPoints: () => points,
    readItems: () =>
      Object.entries(board).map(([number, item]) => ({ id: item.id, number: Number(number), status: item.status })),
    patch: (id, status) => calls.push([id, status]),
    readMilestones: () => milestones,
    readClosedReviews: () => reviews,
    readIssue: (number) => issues[number] ?? { state: 'closed' },
    closeIssue: (number) => closes.push(`issue ${number}`),
    closeMilestone: (number) => closes.push(`milestone ${number}`),
  }
  const saved = () => JSON.parse(readFileSync(join(dir, 'board-synced.json'), 'utf8'))
  return { deps, calls, saved, closes }
}

test('derives progress for an issue in work and done for a closed issue', () => {
  assert.deepEqual(wantedStatuses(SNAPSHOT), { 11: 'progress', 12: 'progress', 13: 'done' })
})

test('changes only the items that differ from the last synced status', async () => {
  const { deps, calls, saved } = make({
    synced: { 11: 'progress', 12: 'todo' },
    board: {
      11: { id: 'A', status: 'progress' },
      12: { id: 'B', status: 'todo' },
      13: { id: 'C', status: 'progress' },
    },
  })
  const result = await boardSync(deps)
  assert.deepEqual(calls, [
    ['B', 'progress'],
    ['C', 'done'],
  ])
  assert.deepEqual(saved(), { 11: 'progress', 12: 'progress', 13: 'done' })
  assert.equal(result.code, 0)
})

test('makes no call when each status is synced', async () => {
  const { deps, calls } = make({ synced: { 11: 'progress', 12: 'progress', 13: 'done' } })
  let reads = 0
  deps.readItems = () => {
    reads++
    return []
  }
  const result = await boardSync(deps)
  assert.deepEqual(calls, [])
  assert.equal(reads, 0)
  assert.match(result.output, /nothing to sync/)
})

test('does not write an item that already has the wanted status on the board', async () => {
  const { deps, calls, saved } = make({
    synced: {},
    board: { 11: { id: 'A', status: 'progress' }, 12: { id: 'B', status: 'todo' }, 13: { id: 'C', status: 'done' } },
  })
  await boardSync(deps)
  assert.deepEqual(calls, [['B', 'progress']])
  assert.deepEqual(saved(), { 11: 'progress', 12: 'progress', 13: 'done' })
})

test('skips the run when fewer than 500 GraphQL points are left', async () => {
  const { deps, calls } = make({ points: 499, board: { 11: { id: 'A', status: 'todo' } } })
  const result = await boardSync(deps)
  assert.deepEqual(calls, [])
  assert.match(result.output, /skipped: 499 GraphQL points left/)
  assert.equal(result.code, 0)
})

test('runs with exactly 500 GraphQL points', async () => {
  const { deps, calls } = make({ points: 500, board: { 11: { id: 'A', status: 'todo' } } })
  await boardSync(deps)
  assert.deepEqual(calls, [['A', 'progress']])
})

test('keeps the last synced status of an item that failed, and reports the failure', async () => {
  const { deps, saved } = make({
    synced: { 11: 'todo', 12: 'todo' },
    board: { 11: { id: 'A', status: 'todo' }, 12: { id: 'B', status: 'todo' }, 13: { id: 'C', status: 'progress' } },
  })
  deps.patch = (id) => {
    if (id === 'B') throw new Error('boom')
  }
  const result = await boardSync(deps)
  assert.equal(result.code, 1)
  assert.match(result.output, /#12.*boom/)
  assert.deepEqual(saved(), { 11: 'progress', 12: 'todo', 13: 'done' })
})

test('reports an issue that has no board item, and does not record it', async () => {
  const { deps, saved } = make({ board: { 11: { id: 'A', status: 'todo' } } })
  const result = await boardSync(deps)
  assert.match(result.output, /no board item for #12, #13/)
  assert.deepEqual(saved(), { 11: 'progress' })
})

test('stops with no snapshot', async () => {
  const { deps, calls } = make({ snapshot: null })
  const result = await boardSync(deps)
  assert.deepEqual(calls, [])
  assert.equal(result.code, 1)
  assert.match(result.output, /no snapshot/)
})

test('does not set Done for an issue that closed as not planned', () => {
  const snapshot = {
    current: [],
    closed: [
      { number: 13, reason: 'not_planned' },
      { number: 14, reason: 'completed' },
    ],
  }
  assert.deepEqual(wantedStatuses(snapshot), { 14: 'done' })
})

// A failed GitHub read prints one line, gives exit code 1, and leaves the synced file as it was.
for (const step of ['readSnapshot', 'readPoints', 'readItems']) {
  test(`a failed ${step} gives one line and exit code 1, and keeps the synced file`, async () => {
    const { deps, calls, saved } = make({ synced: { 11: 'todo' }, board: { 11: { id: 'A', status: 'todo' } } })
    deps[step] = () => {
      throw new Error(`Command failed: gh api rate_limit\nHTTP 502\n${'    at frame\n'.repeat(20)}`)
    }
    const result = await boardSync(deps)
    assert.equal(result.code, 1)
    assert.equal(result.output.split('\n').length, 1)
    assert.match(result.output, /^board-sync: skipped: Command failed: gh api rate_limit/)
    assert.deepEqual(calls, [])
    assert.deepEqual(saved(), { 11: 'todo' })
  })
}

const REVIEW = (name) => ({ number: 900, title: `Review: the milestone ${name}` })
const DONE = { current: [], closed: [] }

test('closes a milestone with no open issue when its review issue is closed', async () => {
  const { deps, closes } = make({
    snapshot: DONE,
    milestones: [{ number: 26, title: '[WSH] Assets', open_issues: 0, description: '' }],
    reviews: [REVIEW('Assets')],
  })
  const result = await boardSync(deps)
  assert.deepEqual(closes, ['milestone 26'])
  assert.match(result.output, /close-milestones: closed M26/)
  assert.equal(result.code, 0)
})

test('keeps a milestone open when its review issue is open or missing', async () => {
  const { deps, closes } = make({
    snapshot: DONE,
    milestones: [
      { number: 26, title: '[WSH] Assets', open_issues: 0 },
      { number: 28, title: '[WSH] Tasks', open_issues: 0 },
    ],
    reviews: [REVIEW('Token use')],
  })
  const result = await boardSync(deps)
  assert.deepEqual(closes, [])
  assert.doesNotMatch(result.output, /closed M/)
})

test('keeps a milestone open when an issue that is not its marker issue is open', async () => {
  const { deps, closes } = make({
    snapshot: DONE,
    milestones: [
      { number: 26, title: '[WSH] Assets', open_issues: 2, description: 'Marker issue: #894.' },
      { number: 28, title: '[WSH] Tasks', open_issues: 1, description: 'Marker issue: #895.' },
    ],
    reviews: [REVIEW('Assets'), REVIEW('Tasks')],
    issues: { 894: { state: 'open', milestone: 26 }, 895: { state: 'closed', milestone: 28 } },
  })
  await boardSync(deps)
  assert.deepEqual(closes, [])
})

test('closes the open marker issue, then the milestone, when only the marker issue is open', async () => {
  const { deps, closes } = make({
    snapshot: DONE,
    milestones: [{ number: 26, title: '[WSH] Assets', open_issues: 1, description: 'x. Marker issue: #894.' }],
    reviews: [REVIEW('Assets')],
    issues: { 894: { state: 'open', milestone: 26 } },
  })
  await boardSync(deps)
  assert.deepEqual(closes, ['issue 894', 'milestone 26'])
})

test('the close check runs when the board has nothing to sync and when the budget is low', async () => {
  const milestones = [{ number: 26, title: '[WSH] Assets', open_issues: 0 }]
  const quiet = make({ snapshot: DONE, milestones, reviews: [REVIEW('Assets')] })
  assert.match((await boardSync(quiet.deps)).output, /nothing to sync/)
  assert.deepEqual(quiet.closes, ['milestone 26'])
  const low = make({ points: 10, milestones, reviews: [REVIEW('Assets')] })
  assert.match((await boardSync(low.deps)).output, /GraphQL points left/)
  assert.deepEqual(low.closes, ['milestone 26'])
})

test('a failed read of the milestones gives a line and exit code 1, and the board sync still runs', async () => {
  const { deps, calls } = make({ board: { 11: { id: 'A', status: 'todo' }, 12: { id: 'B', status: 'todo' } } })
  deps.readMilestones = () => {
    throw new Error('gh: HTTP 502')
  }
  const result = await boardSync(deps)
  assert.equal(calls.length, 2)
  assert.match(result.output, /close-milestones: failed: gh: HTTP 502/)
  assert.equal(result.code, 1)
})

test('a closed review issue with the reason not_planned does not count', async () => {
  const { deps, closes } = make({
    snapshot: DONE,
    milestones: [{ number: 26, title: '[WSH] Assets', open_issues: 0 }],
    reviews: [{ ...REVIEW('Assets'), state_reason: 'not_planned' }],
  })
  await boardSync(deps)
  assert.deepEqual(closes, [])
})

test('a marker issue of another milestone does not count as the marker issue', async () => {
  const { deps, closes } = make({
    snapshot: DONE,
    milestones: [{ number: 26, title: '[WSH] Assets', open_issues: 1, description: 'Marker issue: #894.' }],
    reviews: [REVIEW('Assets')],
    issues: { 894: { state: 'open', milestone: 28 } },
  })
  await boardSync(deps)
  assert.deepEqual(closes, [])
})

test('a failed close names the milestones that the run already closed', async () => {
  const { deps } = make({
    snapshot: DONE,
    milestones: [
      { number: 26, title: '[WSH] Assets', open_issues: 0 },
      { number: 32, title: '[WSH] Token use', open_issues: 0 },
    ],
    reviews: [REVIEW('Assets'), REVIEW('Token use')],
  })
  deps.closeMilestone = (number) => {
    if (number === 32) throw new Error('gh: HTTP 502')
  }
  const result = await boardSync(deps)
  assert.match(result.output, /close-milestones: closed M26; failed: gh: HTTP 502/)
  assert.equal(result.code, 1)
})
