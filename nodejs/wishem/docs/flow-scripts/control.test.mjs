// Usage: node --test control.test.mjs
import assert from 'node:assert/strict'
import { existsSync, mkdirSync, readdirSync, readFileSync, rmSync, utimesSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { test } from 'node:test'
import { fresh, run } from './control-fixture.mjs'

const control = (dir, ...args) => run(dir, 'control.mjs', args)
const RULE_HEAD = ['rule-add', '--title', 'ports of the owner', '--to', 'brief', '--roles', 'fixer, implementer']
const RULE = [...RULE_HEAD, '--source', 'owner', '--by', 'concierge', 'Use no port from 4771 to 4773.']
const limits = (dir) => JSON.parse(readFileSync(join(dir, 'control/limits.json'), 'utf8'))

test('a rule goes to its roles only, and the change is logged with a note that waits', () => {
  const dir = fresh()
  const add = control(dir, ...RULE)
  assert.match(add.out, /^R-001 written: .*R-001-ports-of-the-owner\.md; note queued$/)
  assert.match(
    control(dir, 'rules', '--role', 'fixer').out,
    /R-001 ports of the owner: Use no port from 4771 to 4773\./,
  )
  assert.equal(control(dir, 'rules', '--role', 'ruling').out, 'no rule for the role ruling')
  assert.match(control(dir, 'rules').out, /^R-001 \[brief; fixer,implementer; until none\] ports of the owner$/)
  assert.match(
    control(dir, 'rule', 'R-001').out,
    /title: ports of the owner[\s\S]*\n\nUse no port from 4771 to 4773\.$/,
  )
  assert.match(
    readFileSync(join(dir, 'control/changes.log'), 'utf8'),
    /concierge: rule R-001 added: ports of the owner/,
  )
  assert.equal(readdirSync(join(dir, 'control/pending-notes')).length, 1)
})

test('a rule past its until time does not apply, and an expired rule keeps its id reserved', () => {
  const dir = fresh()
  control(dir, ...RULE.slice(0, -1), '--until', '2020-01-01T00:00Z', 'Old text.')
  assert.equal(control(dir, 'rules', '--role', 'fixer').out, 'no rule for the role fixer')
  assert.equal(control(dir, 'rule-expire', 'R-001', '--by', 'concierge').code, 0)
  assert.ok(existsSync(join(dir, 'control/rules/expired/R-001-ports-of-the-owner.md')))
  assert.match(control(dir, ...RULE).out, /^R-002 written/)
})

test('a rule for the lead is in the block of the lead and in no brief', () => {
  const dir = fresh()
  control(
    dir,
    'rule-add',
    '--title',
    'the pace',
    '--to',
    'lead',
    '--source',
    'owner',
    '--by',
    'owner',
    'Keep the pace.',
  )
  assert.equal(control(dir, 'rules', '--lead').out, '- R-001 the pace: Keep the pace.')
  assert.equal(control(dir, 'rules', '--role', 'fixer').out, 'no rule for the role fixer')
})

test('check finds a file that does not parse, a bad value, and an id in two files', () => {
  const dir = fresh()
  assert.equal(control(dir, 'check').out, 'CONTROL ok')
  control(dir, ...RULE)
  const rule = readFileSync(join(dir, 'control/rules/R-001-ports-of-the-owner.md'), 'utf8')
  writeFileSync(join(dir, 'control/rules/R-001-copy.md'), rule.replace('to: brief', 'to: nobody'))
  writeFileSync(join(dir, 'control/due/broken.md'), 'no frontmatter')
  const check = control(dir, 'check')
  assert.equal(check.code, 1)
  assert.match(check.out, /to is not one of/)
  assert.match(check.out, /the id R-001 is also in/)
  assert.match(check.out, /broken\.md: no frontmatter/)
})

test('a limit keeps its type, and a value that is not a number is refused', () => {
  const dir = fresh()
  assert.match(control(dir, 'limit', 'caps.total', '8', '--by', 'owner').out, /^caps\.total: 9 -> 8; note queued$/)
  assert.equal(limits(dir).caps.total, 8)
  assert.equal(control(dir, 'limit', 'caps.total', 'many', '--by', 'owner').code, 1)
  assert.equal(control(dir, 'limit', 'caps.none', '1', '--by', 'owner').code, 1)
  assert.equal(limits(dir).caps.total, 8)
})

test('a write with no --by changes nothing', () => {
  const dir = fresh()
  assert.equal(control(dir, 'limit', 'caps.total', '7').code, 1)
  assert.equal(limits(dir).caps.total, 9)
  assert.equal(control(dir, ...RULE_HEAD, '--source', 'owner', 'A text.').code, 1)
  assert.deepEqual(readdirSync(join(dir, 'control/rules')), [])
  assert.equal(control(dir, 'switch', 'hold', 'on').code, 1)
  assert.ok(!existsSync(join(dir, 'control/hold')))
  assert.ok(!existsSync(join(dir, 'control/changes.log')))
})

test('a switch is a file, and each change of it is logged', () => {
  const dir = fresh()
  assert.equal(control(dir, 'switch', 'hold', 'on', '--by', 'concierge').out, 'hold on; note queued')
  assert.ok(existsSync(join(dir, 'control/hold')))
  assert.equal(control(dir, 'switch', 'hold', 'off', '--by', 'concierge').out, 'hold off; note queued')
  assert.ok(!existsSync(join(dir, 'control/hold')))
  assert.equal(control(dir, 'switch', 'other', 'on', '--by', 'concierge').code, 1)
  assert.equal(control(dir, 'switch', 'hold', 'maybe', '--by', 'concierge').code, 1)
  assert.match(readFileSync(join(dir, 'control/changes.log'), 'utf8'), /switch hold on\n.*switch hold off\n$/)
})

test('a note with a local path, an address, or a key is refused', () => {
  const dir = fresh()
  const key = `ghp_${'a1b2'.repeat(4)}`
  for (const text of ['see /workspace/x/y', 'the address 192.0.2.12 is down', `token ${key}`]) {
    const result = control(dir, 'note', text)
    assert.equal(result.code, 1, text)
    assert.match(result.out, /^note refused: the note holds /)
  }
  const fit = 'Owner rule: cap 8 (see nodejs/wishem/docs/flow-scripts/dispatch-check.mjs).'
  assert.equal(control(dir, 'note', fit).out, 'note queued')
  assert.equal(control(dir, 'notes-flush').out, 'notes posted 0, left 1')
})

test('commit records a change that was made by hand, and refuses a folder with a fault', () => {
  const dir = fresh()
  assert.equal(control(dir, 'commit', '--by', 'concierge', 'due item pace: every 4h').out, 'note queued')
  writeFileSync(join(dir, 'control/due/broken.md'), 'no frontmatter')
  const bad = control(dir, 'commit', '--by', 'concierge', 'a second change')
  assert.equal(bad.code, 1)
  assert.match(bad.err, /the control folder has faults/)
  assert.doesNotMatch(readFileSync(join(dir, 'control/changes.log'), 'utf8'), /a second change/)
})

test('a command that does not exist prints the usage', () => {
  const result = control(fresh(), 'nothing')
  assert.equal(result.code, 1)
  assert.match(result.err, /^control\.mjs: usage: /)
})

test('rules --role gives the role as role.mjs gives it for the hook', () => {
  const dir = fresh()
  control(dir, ...RULE)
  assert.match(control(dir, 'rules', '--role', 'implementer').out, /R-001 ports of the owner/)
  assert.equal(control(dir, 'rules', '--role', 'diagnosis').out, 'no rule for the role diagnosis')
})

test('check prints one line for each number that differs from the flow file, and it stays ok', () => {
  const dir = fresh()
  control(dir, 'limit', 'caps.total', '8', '--by', 'owner')
  const check = control(dir, 'check')
  assert.equal(check.code, 0)
  assert.equal(check.out, 'CONTROL ok\nDIFFERS caps.total: limits.json gives 8, autonomous-flow.md gives 9')
  // A difference is not a fault: the next change is recorded.
  assert.equal(control(dir, 'limit', 'stops.anonPct', '80', '--by', 'owner').code, 0)
  assert.match(
    control(dir, 'check').out,
    /\nDIFFERS stops\.anonPct: limits\.json gives 80, autonomous-flow\.md gives 87$/,
  )
})
test('check finds a cap, a stop, a number of heavy slots, and a gate switch that are not valid', () => {
  const dir = fresh()
  const file = join(dir, 'control/limits.json')
  writeFileSync(file, JSON.stringify({ ...limits(dir), caps: { total: -1 }, heavySlots: 11, gates: { G1: 'off' } }))
  const check = control(dir, 'check')
  assert.equal(check.code, 1)
  assert.deepEqual(check.out.split('\n').slice(0, 3), [
    `${file}: caps.total is not a number of 0 or more`,
    `${file}: heavySlots is not a whole number from 1 to 10`,
    `${file}: gates.G1 is not true or false`,
  ])
})
test('a limit that the file does not hold starts from the default of the code', () => {
  const dir = fresh()
  assert.match(
    control(dir, 'limit', 'gates.G2', 'false', '--by', 'owner').out,
    /^gates\.G2: true -> false; note queued$/,
  )
  assert.equal(limits(dir).gates.G2, false)
  assert.match(control(dir, 'limit', 'caps.implementers', '2', '--by', 'owner').out, /^caps\.implementers: 3 -> 2;/)
  assert.deepEqual(limits(dir).caps, { total: 9, implementers: 2 })
  assert.equal(control(dir, 'limit', 'gates.G9', 'false', '--by', 'owner').code, 1)
  assert.equal(control(dir, 'limit', 'gates', 'false', '--by', 'owner').code, 1)
})
test('gates prints each gate with its values and its switch', () => {
  const dir = fresh()
  const first = control(dir, 'gates')
  assert.equal(first.code, 0)
  const line = (out, name) => out.split('\n').find((text) => text.startsWith(`${name} `))
  assert.equal(
    line(first.out, 'dispatch'),
    'dispatch (dispatch-check.mjs): caps implementers 3, total 9, fableSlots 2, milestoneSlot 1; stops anonPct 87, memoryPsi 10, minFreeGb 10, maxLogAgeMinutes 3; switch: none',
  )
  assert.match(
    line(first.out, 'heavy-slot'),
    /^heavy-slot \(heavy\.mjs\): 2 slots \(heavySlots of limits\.json: not set; file heavy-slots: none\); switch: none$/,
  )
  const uiRuns = (memPct) =>
    `ui-runs (ui-room.mjs: check-change.mjs UI parts, ui-sweep.mjs start): uiRuns 4; stops dockerMemPct ${memPct}, maxLogAgeMinutes 3; switch: none`
  assert.equal(line(first.out, 'ui-runs'), uiRuns(75))
  assert.match(line(first.out, 'hold'), /; switch control\/hold: off$/)
  assert.match(line(first.out, 'hook'), /; switch control\/hook-off: off$/)
  for (const id of ['G1', 'G2', 'G3', 'G4'])
    assert.match(line(first.out, id), new RegExp(`; switch gates\\.${id}: on$`))
  assert.match(line(first.out, 'G2'), /; old skips 0 \(lead 0, subagent 0\); /)
  control(dir, 'limit', 'caps.total', '7', '--by', 'owner')
  control(dir, 'limit', 'heavySlots', '3', '--by', 'owner')
  control(dir, 'limit', 'stops.dockerMemPct', '85', '--by', 'owner')
  control(dir, 'limit', 'gates.G3', 'false', '--by', 'owner')
  control(dir, 'switch', 'hold', 'on', '--by', 'owner')
  writeFileSync(join(dir, 'heavy-slots'), '2\n')
  writeFileSync(
    join(dir, 'control/ruling-skips.csv'),
    'time,change,by,findings,reason\na,1,lead,I1,x\nb,2,subagent,I1,y\n',
  )
  const next = control(dir, 'gates').out
  assert.match(line(next, 'dispatch'), /total 7,/)
  assert.equal(line(next, 'ui-runs'), uiRuns(85))
  assert.match(line(next, 'heavy-slot'), /: 2 slots \(heavySlots of limits\.json: 3; file heavy-slots: 2\);/)
  assert.match(line(next, 'hold'), /; switch control\/hold: ON$/)
  assert.match(line(next, 'G3'), /; switch gates\.G3: OFF$/)
  assert.match(line(next, 'G2'), /; old skips 2 \(lead 1, subagent 1\); /)
  writeFileSync(join(dir, 'control/limits.json'), '{')
  const broken = control(dir, 'gates').out
  assert.match(broken, /^FAULT limits\.json: the file is not a JSON object/)
  assert.match(line(broken, 'G1'), /; switch gates\.G1: on$/)
})

test('check finds the faults of milestones.json', () => {
  const dir = fresh()
  writeFileSync(
    join(dir, 'control/milestones.json'),
    JSON.stringify({ released: [2, 2], order: [1, 1, 'x'], paused: { a: {} } }),
  )
  const check = control(dir, 'check')
  assert.equal(check.code, 1)
  assert.match(check.out, /milestones\.json: released: 2 is twice/)
  assert.match(check.out, /milestones\.json: order: 1 is twice/)
  assert.match(check.out, /milestones\.json: paused: a is not a milestone number/)
  writeFileSync(join(dir, 'control/milestones.json'), JSON.stringify({ released: [3], order: [3, 2], paused: {} }))
  assert.equal(control(dir, 'check').out, 'CONTROL ok')
})

// drain start and drain cancel
const PROC_LINE = (name, ppid, started) =>
  `1 (${name}) S ${ppid} ${Array.from({ length: 19 }, (_, i) => (i === 17 ? started : '0')).join(' ')} 0 0\n`
const drainSetup = ({ session = 'S1', process = true, transcript = true, event = true } = {}) => {
  const dir = fresh()
  const proc = join(dir, 'proc')
  const projects = join(dir, 'projects')
  mkdirSync(join(proc, '100'), { recursive: true })
  writeFileSync(join(proc, '100/stat'), PROC_LINE('claude', 1, '5000'))
  mkdirSync(join(projects, '-workspace-opus'), { recursive: true })
  if (transcript) writeFileSync(join(projects, '-workspace-opus', `${session}.jsonl`), '{}\n')
  mkdirSync(join(dir, 'work'), { recursive: true })
  if (event)
    writeFileSync(
      join(dir, 'work', `events-${new Date().toISOString().slice(0, 10)}.jsonl`),
      `${JSON.stringify({ t: new Date().toISOString(), ev: 'dispatched', issue: 1, agent: 'A', session, parent: null })}\n`,
    )
  if (process)
    writeFileSync(
      join(dir, 'control/lead-pids.json'),
      JSON.stringify({ [session]: { pid: 100, started: '5000', at: 'x' } }),
    )
  const extra = { WISHEM_PROC_DIR: proc, WISHEM_PROJECTS_DIR: projects }
  return { dir, proc, extra, drain: (...args) => run(dir, 'control.mjs', ['drain', ...args], undefined, extra) }
}
const drainFile = (dir) => join(dir, 'control/drain.json')

test('drain start: the defaults, the session of the last lead dispatch and 4 hours', () => {
  const { dir, drain } = drainSetup()
  const start = drain('start', '--by', 'owner')
  assert.equal(start.code, 0, start.err)
  const file = JSON.parse(readFileSync(drainFile(dir), 'utf8'))
  assert.equal(file.session, 'S1')
  assert.equal(file.by, 'owner')
  assert.equal(Date.parse(file.until) - Date.parse(file.since), 4 * 3_600_000)
  assert.equal(start.out.split('\n')[0], `drain started: session S1 until ${file.until}`)
  assert.match(readFileSync(join(dir, 'control/changes.log'), 'utf8'), /owner: .*drain/)
})

test('drain start: --hours and --session', () => {
  const { dir, drain } = drainSetup({ session: 'S2', event: false })
  assert.equal(drain('start', '--by', 'lead', '--hours', '2', '--session', 'S2').code, 0)
  const file = JSON.parse(readFileSync(drainFile(dir), 'utf8'))
  assert.equal(file.session, 'S2')
  assert.equal(Date.parse(file.until) - Date.parse(file.since), 2 * 3_600_000)
})

test('drain start: --hours must be an integer from 1 to 24', () => {
  const { dir, drain } = drainSetup()
  for (const hours of ['0', '25', '1.5', 'x']) {
    assert.equal(drain('start', '--by', 'owner', '--hours', hours).code, 1, hours)
  }
  assert.equal(existsSync(drainFile(dir)), false)
})

test('drain start: --by is necessary', () => {
  const { dir, drain } = drainSetup()
  assert.equal(drain('start').code, 1)
  assert.equal(existsSync(drainFile(dir)), false)
})

test('drain start: a second drain is refused with the session, and no file changes', () => {
  const { dir, drain } = drainSetup()
  drain('start', '--by', 'owner')
  const before = readFileSync(drainFile(dir), 'utf8')
  const second = drain('start', '--by', 'owner')
  assert.equal(second.code, 1)
  assert.equal(second.err, 'control.mjs: a drain exists for the session S1: run drain status')
  assert.equal(readFileSync(drainFile(dir), 'utf8'), before)
})

test('drain start: refused with no session, no transcript, or no live process record', () => {
  const none = drainSetup({ event: false })
  const a = none.drain('start', '--by', 'owner')
  assert.equal(a.code, 1)
  assert.match(a.err, /no session/)
  const noTranscript = drainSetup({ transcript: false })
  const b = noTranscript.drain('start', '--by', 'owner')
  assert.equal(b.code, 1)
  assert.match(b.err, /S1\.jsonl/)
  const noRecord = drainSetup({ process: false })
  const c = noRecord.drain('start', '--by', 'owner')
  assert.equal(c.code, 1)
  assert.equal(
    c.err,
    'control.mjs: session S1 has no live process record: make one dispatch after the flow-main refresh',
  )
  writeFileSync(
    join(noRecord.dir, 'control/lead-pids.json'),
    JSON.stringify({ S1: { pid: 100, started: '9999', at: 'x' } }),
  )
  assert.equal(noRecord.drain('start', '--by', 'owner').code, 1)
  for (const s of [none, noTranscript, noRecord]) assert.equal(existsSync(drainFile(s.dir)), false)
})

test('drain cancel removes the file and prints the session; with no drain it is refused', () => {
  const { dir, drain } = drainSetup()
  assert.equal(drain('cancel', '--by', 'owner').code, 1)
  drain('start', '--by', 'owner')
  assert.equal(drain('cancel').code, 1)
  assert.equal(existsSync(drainFile(dir)), true)
  const cancel = drain('cancel', '--by', 'owner')
  assert.equal(cancel.code, 0, cancel.err)
  assert.equal(cancel.out.split('\n')[0], 'drain cancelled: session S1')
  assert.equal(existsSync(drainFile(dir)), false)
})

test('drain cancel removes a corrupt drain file and says so', () => {
  for (const text of ['{not json', '5', '[]', '']) {
    const { dir, drain } = drainSetup()
    mkdirSync(join(dir, 'control'), { recursive: true })
    writeFileSync(drainFile(dir), text)
    const cancel = drain('cancel', '--by', 'owner')
    assert.equal(cancel.code, 0, `${text}: ${cancel.err}`)
    assert.equal(cancel.out.split('\n')[0], 'drain cancelled: the drain file was unreadable')
    assert.equal(existsSync(drainFile(dir)), false, text)
    assert.match(readFileSync(join(dir, 'control/changes.log'), 'utf8'), /owner: .*unreadable/)
  }
})

test('drain: an unknown sub-command is refused', () => {
  const { drain } = drainSetup()
  assert.equal(drain('bogus', '--by', 'owner').code, 1)
})

// drain status and drain end
const addAgent = (dir, { id, issue, role = 'sublead', slot = 'implementation', session = 'S1' }) =>
  writeFileSync(
    join(dir, 'work', `events-${new Date().toISOString().slice(0, 10)}.jsonl`),
    `${JSON.stringify({ t: new Date().toISOString(), ev: 'dispatched', issue, agent: id, role, slot, session, parent: 1 })}\n`,
    { flag: 'a' },
  )
const addLand = (proc, pid, pr, issue) => {
  mkdirSync(join(proc, String(pid)), { recursive: true })
  writeFileSync(join(proc, String(pid), 'stat'), PROC_LINE('node', 100, String(pid)))
  writeFileSync(join(proc, String(pid), 'cmdline'), ['node', 'land.mjs', pr, '--issue', issue, ''].join('\0'))
}
const idle = (dir, minutes) => {
  const at = new Date(Date.now() - minutes * 60_000)
  utimesSync(join(dir, 'projects', '-workspace-opus', 'S1.jsonl'), at, at)
}
const rmWork = (dir) => {
  for (const name of readdirSync(join(dir, 'work'))) rmSync(join(dir, 'work', name))
}
const started = () => {
  const setup = drainSetup()
  assert.equal(setup.drain('start', '--by', 'owner').code, 0)
  rmWork(setup.dir)
  return setup
}

test('drain status: no drain', () => {
  const { drain } = drainSetup()
  assert.deepEqual(drain('status'), { code: 0, out: 'no drain', err: '' })
})

test('drain status: the outgoing session reaches done with a fresh transcript by the second status', () => {
  const { dir, drain } = started()
  const file = drainFile(dir)
  assert.match(drain('status').out, /^DRAIN active /)
  const first = JSON.parse(readFileSync(file, 'utf8'))
  assert.ok(first.emptySince)
  first.emptySince = new Date(Date.now() - 25 * 60_000).toISOString()
  writeFileSync(file, JSON.stringify(first))
  idle(dir, 0)
  assert.match(drain('status').out, /^DRAIN done /)
})

test('drain status: a live agent clears emptySince', () => {
  const { dir, drain } = started()
  drain('status')
  addAgent(dir, { id: 'a1b2', issue: 2087 })
  drain('status')
  assert.equal(JSON.parse(readFileSync(drainFile(dir), 'utf8')).emptySince, undefined)
})

test('drain status: the state line, one line for each agent and land run, and STOP NOW', () => {
  const { dir, proc, drain } = started()
  const head = drain('status').out.split('\n')
  assert.match(head[0], /^DRAIN active session S1 since \S+Z until \S+Z$/)
  addAgent(dir, { id: 'a1b2', issue: 2087 })
  addLand(proc, 200, '55', '2064')
  const lines = drain('status').out.split('\n')
  assert.ok(lines.includes('agent sublead a1b2 #2087 implementation'), lines.join('|'))
  assert.ok(lines.includes('land #2064'))
  assert.ok(!lines.includes('STOP NOW'))
  assert.equal(drain('end', '--by', 'lead', '--now').code, 0)
  assert.equal(drain('status').out.split('\n').at(-1), 'STOP NOW')
})

test('drain status: done, past-limit, and dead', () => {
  const { dir, proc, drain } = started()
  assert.match(drain('status').out, /^DRAIN active/)
  idle(dir, 25)
  assert.match(drain('status').out, /^DRAIN done/)
  const file = JSON.parse(readFileSync(drainFile(dir), 'utf8'))
  writeFileSync(drainFile(dir), JSON.stringify({ ...file, until: '2020-01-01T00:00:00Z' }))
  assert.match(drain('status').out, /^DRAIN done/)
  idle(dir, 1)
  assert.match(drain('status').out, /^DRAIN past-limit/)
  writeFileSync(join(proc, '100/stat'), PROC_LINE('claude', 1, '6000'))
  assert.match(drain('status').out, /^DRAIN dead/)
})

test('drain status: a bad drain file ends with exit code 1', () => {
  const { dir, drain } = drainSetup()
  writeFileSync(drainFile(dir), '{nope')
  assert.equal(drain('status').code, 1)
})

test('drain end: refused with a live agent or a land run, which are named, with --now in the text', () => {
  const { dir, proc, drain } = started()
  addAgent(dir, { id: 'a1b2', issue: 2087 })
  addLand(proc, 200, '55', '2064')
  const end = drain('end', '--by', 'lead')
  assert.equal(end.code, 1)
  assert.match(end.err, /^control\.mjs: the drain has 1 live agent and 1 land run: wait, or give --now/)
  assert.match(end.err, /agent sublead a1b2 #2087 implementation/)
  assert.match(end.err, /land #2064/)
  assert.equal(existsSync(drainFile(dir)), true)
  assert.equal(drain('end').code, 1)
})

test('drain end: moves the file to drain-done when no agent and no land run is live', () => {
  const { dir, drain } = started()
  const file = readFileSync(drainFile(dir), 'utf8')
  const since = JSON.parse(file).since
  const end = drain('end', '--by', 'lead')
  assert.equal(end.code, 0, end.err)
  assert.match(end.out.split('\n')[0], /^drain ended: session S1$/)
  assert.equal(existsSync(drainFile(dir)), false)
  assert.equal(readFileSync(join(dir, 'control/drain-done', `${since}.json`), 'utf8'), file)
  assert.match(readFileSync(join(dir, 'control/changes.log'), 'utf8'), /lead: drain ended/)
  assert.equal(drain('end', '--by', 'lead').code, 1)
})

test('drain end: a dead drain with a claim ends with no refusal', () => {
  const { dir, proc, drain } = started()
  addAgent(dir, { id: 'a1b2', issue: 2087 })
  writeFileSync(join(proc, '100/stat'), PROC_LINE('claude', 1, '6000'))
  assert.equal(drain('end', '--by', 'lead').code, 0)
  assert.equal(existsSync(drainFile(dir)), false)
})

test('drain end --now sets stop and keeps the file; the stop time is kept by a second call', () => {
  const { dir, drain } = started()
  addAgent(dir, { id: 'a1b2', issue: 2087 })
  const now = drain('end', '--by', 'lead', '--now')
  assert.equal(now.code, 0, now.err)
  const file = JSON.parse(readFileSync(drainFile(dir), 'utf8'))
  assert.ok(Math.abs(Date.parse(file.stop) - Date.now()) < 60_000)
  assert.equal(file.session, 'S1')
  assert.match(readFileSync(join(dir, 'control/changes.log'), 'utf8'), /lead: drain stop now/)
  assert.equal(drain('end', '--now').code, 1)
})
