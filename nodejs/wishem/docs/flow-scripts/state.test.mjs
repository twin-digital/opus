// Usage: node --test state.test.mjs
import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { chmodSync, copyFileSync, mkdirSync, mkdtempSync, utimesSync, writeFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { test } from 'node:test'
import { testFolder } from './test-folders.mjs'

const base = resolve(testFolder('state-test-'))

// A fake `gh`. `pages` maps a part of a REST path to its pages. Without `--paginate`, it gives page 1 only.
const fakeGh = ({ pages, board }) => `#!/usr/bin/env node
const args = process.argv.slice(2)
const pages = ${JSON.stringify(pages)}
const board = ${JSON.stringify(board)}
const fail = (text) => { process.stderr.write(text + '\\n'); process.exit(1) }
const limit = { limit: 5000, remaining: 0, reset: 3600 }
if (args[1] === 'rate_limit') {
  console.log(JSON.stringify(limit))
} else if (args[1] === 'graphql') {
  console.log(JSON.stringify({ data: { rateLimit: { ...limit, resetAt: '1970-01-01T01:00:00Z' } } }))
} else if (args.some((arg) => arg.startsWith('orgs/twin-digital/projectsV2/6/items?'))) {
  if (typeof board === 'string') fail(board)
  // REST gives the Status value only when the request names its field.
  const named = args.some((arg) => arg.includes('fields[]=451429469'))
  for (const page of args.includes('--paginate') ? board : board.slice(0, 1)) {
    for (const item of page) console.log(JSON.stringify(named ? item : { ...item, fields: [] }))
  }
} else if (args[0] === 'api') {
  const path = args.find((arg) => arg.startsWith('repos/'))
  const jq = args[args.indexOf('--jq') + 1]
  const key = Object.keys(pages).find((part) => path.includes(part))
  if (key === undefined) {
    if (jq === '[.labels[].name]') console.log('[]')
    else fail('gh: no fake for ' + path)
  } else if (typeof pages[key] === 'string') fail(pages[key])
  else {
    for (const page of args.includes('--paginate') ? pages[key] : pages[key].slice(0, 1)) {
      const field = /^\\.(\\w*)\\[\\]/.exec(jq)[1]
      for (const item of field === '' ? page : page[field]) {
        console.log(jq.endsWith('@json') ? JSON.stringify(item) : '- #' + item.number + ' ' + item.title)
      }
    }
  }
} else fail('GraphQL: API rate limit already exceeded')
`

const pull = (number, sha) => ({
  number,
  title: `feat(wishem): change ${number}`,
  draft: false,
  head: { ref: 'x', sha },
})
const check = (name, conclusion) => ({ name, status: conclusion === null ? 'in_progress' : 'completed', conclusion })
const checks = (...pagesOfRuns) => pagesOfRuns.map((runs) => ({ check_runs: runs }))
const noStatus = [{ statuses: [] }]
const defaults = {
  'milestones?': [[]],
  'assignee=': [[]],
  'milestone=33': [[]],
  'pulls?': [[]],
  'issues/521/comments': [[]],
}

const state = ({
  pages = {},
  board = [[]],
  git = '#!/bin/sh\n',
  snapshot,
  milestones,
  log,
  limits,
  now,
  mail,
  lead,
} = {}) => {
  const bin = mkdtempSync(join(base, 'bin-'))
  if (milestones) {
    mkdirSync(join(bin, 'control'), { recursive: true })
    writeFileSync(join(bin, 'control/milestones.json'), JSON.stringify(milestones))
  }
  const files = { gh: fakeGh({ pages: { ...defaults, ...pages }, board }), git, pgrep: '#!/bin/sh\n' }
  for (const [name, text] of Object.entries(files)) {
    writeFileSync(join(bin, name), text)
    chmodSync(join(bin, name), 0o755)
  }
  if (log !== undefined) writeFileSync(join(bin, 'resources.csv'), log)
  if (limits) {
    mkdirSync(join(bin, 'control'), { recursive: true })
    writeFileSync(join(bin, 'control/limits.json'), JSON.stringify(limits))
  }
  if (snapshot) {
    mkdirSync(join(bin, 'work'))
    writeFileSync(join(bin, 'work', 'state.json'), JSON.stringify(snapshot))
  }
  for (const [reader, name, sent] of mail ?? []) {
    mkdirSync(join(bin, 'mail', `to-${reader}`), { recursive: true })
    writeFileSync(join(bin, 'mail', `to-${reader}`, `${name}.md`), `---\nid: ${name}\nsent: ${sent}\n---\ntext\n`)
  }
  const env = { ...process.env, PATH: `${bin}:${process.env.PATH}`, WISHEM_STATE_DIR: bin }
  if (lead) {
    // A fake proc folder with one live lead process, and a transcript that a tool call wrote at `lead.touched`.
    const proc = join(bin, 'proc')
    mkdirSync(join(proc, '77'), { recursive: true })
    writeFileSync(join(proc, '77', 'stat'), `77 (claude) S 1 ${Array(17).fill(0).join(' ')} 555 0`)
    mkdirSync(join(bin, 'control'), { recursive: true })
    writeFileSync(
      join(bin, 'control/lead-pids.json'),
      JSON.stringify({ sess: { pid: 77, started: lead.dead ? '1' : '555', at: AT } }),
    )
    mkdirSync(join(bin, 'projects/-workspace-opus'), { recursive: true })
    const transcript = join(bin, 'projects/-workspace-opus/sess.jsonl')
    writeFileSync(transcript, '{}\n')
    utimesSync(transcript, new Date(lead.touched), new Date(lead.touched))
    env.WISHEM_PROC_DIR = proc
    env.WISHEM_PROJECTS_DIR = join(bin, 'projects')
  }
  if (now) env.WISHEM_NOW = now
  delete env.WISHEM_LEAD_SHEET
  const result = spawnSync(process.execPath, [join(import.meta.dirname, 'state.mjs')], { encoding: 'utf8', env })
  assert.equal(result.status, 0, result.stderr)
  return result.stdout
}

test('reads each page of each REST list', () => {
  const out = state({
    pages: {
      'milestones?': [[], [{ number: 5, title: 'Page two milestone', description: 'Marker issue: #901' }]],
      'assignee=': [[], [{ number: 902, title: 'Page two question' }]],
      'milestone=33': [[], [{ number: 903, title: 'Page two break-test' }]],
      'pulls?': [[], [pull(904, 'aaa')]],
      'commits/aaa/check-runs': checks([check('one', 'success')], [check('two', 'failure')]),
      'commits/aaa/status': [{ statuses: [] }, { statuses: [{ context: 'three', state: 'error' }] }],
    },
  })
  assert.match(out, /held: M5 Page two milestone/)
  assert.match(out, /- #902 \[no type\] Page two question/)
  assert.match(out, /- #903 Page two break-test/)
  assert.match(out, /- #904 .* checks failed: two, three$/m)
})

test('gives the state of the checks of each pull request', () => {
  const draft = { ...pull(5, 'pass'), draft: true }
  const out = state({
    pages: {
      'pulls?': [[pull(1, 'pass'), pull(2, 'run'), pull(3, 'none'), pull(4, 'refused'), draft]],
      'commits/pass/check-runs': checks([check('one', 'success'), check('two', 'skipped')]),
      'commits/pass/status': noStatus,
      'commits/run/check-runs': checks([check('one', 'success')]),
      'commits/run/status': [{ statuses: [{ context: 'two', state: 'pending' }] }],
      'commits/none/check-runs': checks([]),
      'commits/none/status': noStatus,
      'commits/refused/check-runs': 'gh: Server Error (HTTP 502)',
      'commits/refused/status': noStatus,
    },
  })
  assert.match(out, /- #1 .* checks passed$/m)
  assert.match(out, /- #2 .* checks run$/m)
  assert.match(out, /- #3 .* no checks$/m)
  assert.match(out, /- #4 .* checks unknown \(error: gh: Server Error \(HTTP 502\)\)$/m)
  assert.match(out, /- #5 \(draft\) .* checks passed$/m)
})

const LEFT = 'rate limit: 0 of 5000 left, reset at 1970-01-01T01:00:00.000Z'

test('names the limit and the time of the reset when the read of the board is refused', () => {
  const refused = 'gh: API rate limit exceeded (HTTP 403)'
  const out = state({ board: refused })
  const line = `unknown: the read of the project board failed (error: GitHub REST ${LEFT}: ${refused})`
  assert.ok(out.includes(line), out)
})

const OPTIONS = { 'In Progress': 'f04b0216', Blocked: '6e1cb228', Done: 'f27ade21' }
const boardItem = (number, title, status) => ({
  content_type: 'Issue',
  content: { number, title },
  fields: [{ id: 451429469, name: 'Status', value: status ? { id: OPTIONS[status] } : null }],
})

test('lists the In Progress items and then the Blocked items from each page of the board, with no GraphQL call', () => {
  const out = state({
    board: [
      [
        boardItem(1, 'first blocked', 'Blocked'),
        boardItem(2, 'done', 'Done'),
        boardItem(3, 'first work', 'In Progress'),
      ],
      [boardItem(4, 'no status'), boardItem(5, 'second work', 'In Progress')],
    ],
  })
  const [, after] = out.split('## Project items that are not Todo and not Done\n')
  assert.equal(
    after.split('\n## ')[0].trim(),
    '- In Progress: #3 first work\n- In Progress: #5 second work\n- Blocked: #1 first blocked',
  )
  assert.doesNotMatch(out, /GraphQL/)
})

test('prints a line in place of an empty section when a REST read fails', () => {
  const refused = 'gh: API rate limit exceeded (HTTP 403)'
  const out = state({
    pages: { 'milestones?': refused, 'assignee=': refused, 'milestone=33': refused, 'pulls?': refused },
  })
  for (const what of ['open pull requests', 'milestones', 'issues that wait for the owner', 'break-test issues']) {
    assert.ok(out.includes(`unknown: the read of the ${what} failed (error: GitHub REST ${LEFT}: ${refused})`), what)
  }
})

const ago = (hours) => `${new Date(Date.now() - hours * 3_600_000).toISOString().slice(0, 16)}Z`
const note = (body) => ({ body })

test('gives the time of the next retrospective from the newest period end on Process notes', () => {
  const out = state({
    pages: {
      'issues/521/comments': [
        [note(`## Retrospective\n\n**Period end:** ${ago(30)}`), note('A note with no period.')],
        [note(`## Retrospective\n\n**Period end:** ${ago(3)}\n**Period:** text`)],
      ],
    },
  })
  assert.match(out, /^- Next retrospective at \S+Z \(the last period ended \S+Z\)\.$/m)
  assert.doesNotMatch(out, /RETROSPECTIVE DUE/)
})

test('says that a retrospective is due 8 hours after the end of the last period', () => {
  const out = state({ pages: { 'issues/521/comments': [[note(`**Period end:** ${ago(9)}`)]] } })
  assert.match(out, /^- RETROSPECTIVE DUE: the last period ended \S+Z, 9\.0 h ago\./m)
})

test('says that a retrospective is due when no comment has a period end', () => {
  const out = state({ pages: { 'issues/521/comments': [[note('**Period:** 2026-12-07 14:05 UTC to 20:40 UTC')]] } })
  assert.match(out, /^- RETROSPECTIVE DUE: no comment on #521 in 14 days has a "\*\*Period end:\*\*" line\./m)
})

test('prints a line in place of the retrospective time when the read of Process notes fails', () => {
  const out = state({ pages: { 'issues/521/comments': 'gh: Server Error (HTTP 502)' } })
  assert.match(out, /^unknown: the read of Process notes failed/m)
  assert.doesNotMatch(out, /RETROSPECTIVE DUE/)
})

test('gives each open milestone as released or held from control/milestones.json, with no read of a label', () => {
  const open = [
    { number: 45, title: '[WSH] Work' },
    { number: 23, title: '[WSH] Sprites', description: 'Marker issue: #901' },
    { number: 7, title: 'Wishem: Tools' },
  ]
  const out = state({
    pages: { 'milestones?': [open] },
    milestones: { released: [45], order: [45], paused: { 45: { since: 'x', by: 'owner' } } },
  })
  assert.match(out, /^- released: M45 \[WSH\] Work \(paused\)$/m)
  assert.match(out, /^- held: M23 \[WSH\] Sprites$/m)
  assert.match(out, /^- held: M7 Wishem: Tools$/m)
  assert.doesNotMatch(out, /autonomous:ready/)
  assert.doesNotMatch(out, /#901/)
})

test('holds each milestone and names the fault when control/milestones.json has a fault', () => {
  const out = state({ pages: { 'milestones?': [[{ number: 45, title: '[WSH] Work' }]] }, milestones: { order: 'x' } })
  assert.equal(out.match(/^ALERT /gm)?.length, 1)
  assert.match(out, /^ALERT milestone order unknown: milestones\.json: /m)
  assert.match(out, /^- held: M45 \[WSH\] Work$/m)
})

const tree = (name) => `worktree /r/.claude/worktrees/${name}\nHEAD abc\nbranch refs/heads/${name}\n`
const fakeGit = `#!/bin/sh
if [ "$1" = worktree ]; then
cat <<'LIST'
${['1556-draw-between-ticks', 'agent-abc', '1200-old', 'misc-unlisted'].map(tree).join('\n')}
LIST
else echo 0; fi
`

test('the worktree section reads the snapshot: it lists 4-digit and agent worktrees with the stage, and skips the others', () => {
  const snapshot = {
    at: Date.now(),
    current: [
      { number: 1556, stage: 'gate', worktreeNames: ['1556-draw-between-ticks'] },
      { number: 975, stage: 'build', worktreeNames: ['agent-abc'] },
    ],
    leftovers: ['1200-old'],
  }
  const out = state({ git: fakeGit, snapshot })
  assert.match(out, /1556-draw-between-ticks \[1556-draw-between-ticks\].*#1556 gate/)
  assert.match(out, /agent-abc \[agent-abc\].*#975 build/)
  assert.match(out, /1200-old \[1200-old\].*no open issue/)
  assert.doesNotMatch(out, /misc-unlisted/)
})

test('the worktree section lists each worktree and says so when there is no snapshot', () => {
  const out = state({ git: fakeGit })
  assert.match(out, /no snapshot: each worktree is listed/)
  assert.match(out, /misc-unlisted/)
  assert.match(out, /1556-draw-between-ticks/)
})

test('the worktree section treats a snapshot with no worktreeNames as no snapshot and warns', () => {
  const snapshot = { at: Date.now(), current: [{ number: 1556, stage: 'gate' }], leftovers: [] }
  const out = state({ git: fakeGit, snapshot })
  assert.match(out, /^WARNING: work\/state\.json has the old format; the worktree section lists all worktrees\.$/m)
  assert.match(out, /misc-unlisted/)
})

test('state.mjs runs from a folder that has only its own imports (the copy of the resume hook)', () => {
  const copy = mkdtempSync(join(base, 'copy-'))
  for (const name of ['state.mjs', 'state-dir.mjs', 'rate-limit.mjs'])
    copyFileSync(join(import.meta.dirname, name), join(copy, name))
  const bin = mkdtempSync(join(base, 'bin-'))
  mkdirSync(join(bin, 'work'))
  writeFileSync(join(bin, 'work', 'state.json'), JSON.stringify({ at: Date.now(), current: [], leftovers: [] }))
  for (const name of ['gh', 'git', 'pgrep']) {
    writeFileSync(join(bin, name), name === 'gh' ? fakeGh({ pages: defaults, board: [[]] }) : '#!/bin/sh\n')
    chmodSync(join(bin, name), 0o755)
  }
  const env = { ...process.env, PATH: `${bin}:${process.env.PATH}`, WISHEM_STATE_DIR: bin }
  delete env.WISHEM_LEAD_SHEET
  const result = spawnSync(process.execPath, [join(copy, 'state.mjs')], { encoding: 'utf8', env, timeout: 60_000 })
  assert.doesNotMatch(result.stderr, /ERR_MODULE_NOT_FOUND/)
  assert.equal(result.status, 0, result.stderr)
})

const LOG = (time) => `time,mem_mb\n2026-12-10T10:00:00.000Z,5\n${time},6\n`
const AT = '2026-12-10T12:00:00.000Z'

test('prints RESOURCE LOG STALE with the minutes when the last log line is older than the limit', () => {
  const out = state({ log: LOG('2026-12-10T11:50:00.000Z'), now: AT })
  assert.match(out, /^RESOURCE LOG STALE 10$/m)
})

test('prints no stale line for a fresh log, a missing log, or a limit that the age does not pass', () => {
  assert.doesNotMatch(state({ log: LOG('2026-12-10T11:58:00.000Z'), now: AT }), /RESOURCE LOG STALE/)
  assert.doesNotMatch(state({ now: AT }), /RESOURCE LOG STALE/)
  const limits = { stops: { maxLogAgeMinutes: 30 } }
  assert.doesNotMatch(state({ log: LOG('2026-12-10T11:50:00.000Z'), now: AT, limits }), /RESOURCE LOG STALE/)
  assert.match(state({ log: LOG('2026-12-10T11:20:00.000Z'), now: AT, limits }), /^RESOURCE LOG STALE 40$/m)
})

const MAIL_AT = '2026-12-10T12:00:00.000Z'

test('prints MAIL UNREAD for each mail of the concierge and of the lead that waits more than 30 minutes', () => {
  const out = state({
    now: MAIL_AT,
    mail: [
      ['lead', 'old-lead', '2026-12-10T09:00:00.000Z'],
      ['concierge', 'old-concierge', '2026-12-10T11:20:00.000Z'],
      ['lead', 'fresh-lead', '2026-12-10T11:45:00.000Z'],
    ],
  })
  assert.match(out, /^MAIL UNREAD lead old-lead 180 min$/m)
  assert.match(out, /^MAIL UNREAD concierge old-concierge 40 min$/m)
  assert.doesNotMatch(out, /fresh-lead/)
})

test('prints at most 3 MAIL UNREAD lines for each reader and then one line with the count of the rest', () => {
  const mail = Array.from({ length: 5 }, (_, index) => ['lead', `m${index}`, '2026-12-10T09:00:00.000Z'])
  const out = state({ now: MAIL_AT, mail })
  assert.equal(out.match(/^MAIL UNREAD lead m\d /gm)?.length, 3)
  assert.match(out, /^MAIL UNREAD lead 2 more$/m)
  assert.doesNotMatch(state({ now: MAIL_AT, mail: mail.slice(0, 3) }), /more/)
})

test('prints no MAIL UNREAD line for an empty mailbox', () => {
  assert.doesNotMatch(state({ now: MAIL_AT }), /MAIL UNREAD/)
})

const waitingPull = { ...pull(7, 'ok'), title: 'feat(wishem): waits' }
const passed = {
  'pulls?': [[waitingPull]],
  'commits/ok/check-runs': checks([check('one', 'success')]),
  'commits/ok/status': noStatus,
}
const busy = { at: 1, slots: { total: { milestones: { 9: [{ id: 'a', verdict: 'live' }] } } } }
const quiet = { at: 1, current: [], leftovers: [], slots: { total: { milestones: {} } } }

test('prints LEAD IDLE when the lead has no tool call for 20 minutes, no agent runs, and a pull request waits', () => {
  const out = state({ now: AT, pages: passed, snapshot: quiet, lead: { touched: '2026-12-10T11:30:00.000Z' } })
  assert.match(out, /^LEAD IDLE 30 min with no running agent while #7 waits$/m)
})

test('prints no LEAD IDLE line when a tool call is recent, an agent runs, no pull request waits, or the lead is dead', () => {
  const idle = { touched: '2026-12-10T11:30:00.000Z' }
  const cases = {
    recent: { lead: { touched: '2026-12-10T11:50:00.000Z' }, snapshot: quiet, pages: passed },
    agent: { lead: idle, snapshot: busy, pages: passed },
    'no pull request': { lead: idle, snapshot: quiet, pages: {} },
    dead: { lead: { ...idle, dead: true }, snapshot: quiet, pages: passed },
    unread: {
      lead: idle,
      snapshot: { ...quiet, slots: { total: { milestones: { 9: [{ id: 'a', verdict: 'unread' }] } } } },
      pages: passed,
    },
    draft: { lead: idle, snapshot: quiet, pages: { ...passed, 'pulls?': [[{ ...waitingPull, draft: true }]] } },
    'checks run': {
      lead: idle,
      snapshot: quiet,
      pages: { ...passed, 'commits/ok/check-runs': checks([check('one', null)]) },
    },
  }
  for (const [name, options] of Object.entries(cases))
    assert.doesNotMatch(state({ now: AT, ...options }), /LEAD IDLE/, name)
})
