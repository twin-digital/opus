// Usage: node --test lead-slot-hook.test.mjs
import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import {
  appendFileSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  renameSync,
  rmSync,
  statSync,
  writeFileSync,
} from 'node:fs'
import { join, resolve } from 'node:path'
import { test } from 'node:test'
import { briefHead } from './brief-head.mjs'
import { fresh, run } from './control-fixture.mjs'
import { NO_START_HEADING, writeNoStart } from './sheet-lib.mjs'
import { testFolder } from './test-folders.mjs'

// The drain files come from this state folder; each `hook` call takes its own `deps.state`.
const DRAIN_STATE = resolve(testFolder('drain-hook-test-'))
mkdirSync(join(DRAIN_STATE, 'control'), { recursive: true })
process.env.WISHEM_STATE_DIR = DRAIN_STATE
process.env.WISHEM_PROJECTS_DIR = join(DRAIN_STATE, 'projects')
const PROC = resolve(mkdtempSync(join(DRAIN_STATE, 'proc-')))
process.env.WISHEM_PROC_DIR = PROC
const { decide, freeSlots, hook, lastBlock, lineTimes, missingLines, stopLine, throttled } =
  await import('./lead-slot-hook.mjs')
const drainLib = await import('./drain-lib.mjs')
const { drainCard } = await import('./drain-status.mjs')

test('the drain tests write no transcript outside the test state folder', () => {
  assert.ok(drainLib.transcriptFile('S1').startsWith(`${DRAIN_STATE}/`), drainLib.transcriptFile('S1'))
})

const NOW = new Date('2026-12-11T09:00:00.000Z')
const lib =
  (over = {}) =>
  () => ({
    scanAgents: () => ({ agents: [] }),
    slotView: () => ({ work: [] }),
    softCaps: () => ({ implementers: 2 }),
    ...over,
  })
const deps = (state, over = {}) => ({ state, lib: lib(), now: () => NOW, notify: () => {}, ...over })
const read = (state, file) => (existsSync(join(state, file)) ? readFileSync(join(state, file), 'utf8') : '')
const rows = (state) => read(state, 'hook-faults.csv').split('\n').filter(Boolean)

test('freeSlots takes slotView as an input and uses the lower cap', () => {
  const slotView = () => ({ work: [1] })
  assert.deepEqual(freeSlots({ agents: [], caps: { implementers: 5 }, soft: { implementers: 3 }, slotView }), {
    free: 2,
    limit: 3,
    used: 1,
  })
  assert.equal(freeSlots({ agents: [], caps: {}, soft: {}, slotView }), null)
})

test('stopLine, throttled, and decide', () => {
  const slots = { free: 1, limit: 2, used: 1 }
  for (const result of ['blocked', 'passed', 'lines-missing', 'passed-no-lines'])
    assert.equal(stopLine(result, slots, NOW), `2026-12-11T09:00:00.000Z,${result},1,1,2\n`)
  assert.equal(stopLine('blocked', { ...slots, free: 0 }, NOW), null)
  assert.equal(throttled({ unitsPerHour: 9 }, { slotDownAbove: 5 }), true)
  assert.equal(throttled({ unitsPerHour: 3 }, { slotDownAbove: 5 }), false)
  assert.equal(decide({ stop_hook_active: true }, slots), null)
  assert.ok(decide({}, slots).reason.endsWith(`A valid brief head:\n${briefHead()}`))
})

test('the stop text names R-037 and no expired rule', () => {
  const { reason } = decide({}, { free: 1, limit: 2, used: 1 })
  assert.match(reason, /Choose the work by R-037\./)
  assert.doesNotMatch(reason, /R-023|R-029|R-035/)
})

test('a first stop with a free slot blocks and adds one stop row', async () => {
  const state = fresh()
  const out = await hook({}, deps(state))
  assert.equal(out.decision, 'block')
  assert.ok(out.reason.startsWith('2 implementation slot(s) are free'))
  assert.ok(out.reason.endsWith(`\nA valid brief head:\n${briefHead()}`))
  assert.ok(out.reason.includes('The dispatch hook runs the check with the line `Check:` of the brief.'))
  assert.ok(!out.reason.includes('dispatch-check.mjs first'))
  const lines = rows(state)
  assert.equal(lines.length, 2)
  assert.match(lines[1], /^2026-12-11T09:00:00\.000Z,lead-slot-hook,stop,"2 implementation slot\(s\) are free/)
  assert.match(read(state, 'lead-stops.csv'), /blocked,2,0,2\n$/)
})

test('a second stop passes with no fault row', async () => {
  const state = fresh()
  assert.equal(await hook({ stop_hook_active: true }, deps(state)), null)
  assert.equal(rows(state).length, 0)
  assert.match(read(state, 'lead-stops.csv'), /passed,2,0,2\n$/)
})

test('no free slot gives no block and no row', async () => {
  const state = fresh()
  const full = lib({ slotView: () => ({ work: [1, 2] }) })
  assert.equal(await hook({}, deps(state, { lib: full })), null)
  assert.equal(rows(state).length, 0)
  assert.equal(read(state, 'lead-stops.csv'), '')
})

test('hold and hook-off give nothing', async () => {
  for (const name of ['hold', 'hook-off']) {
    const state = fresh()
    writeFileSync(join(state, 'control', name), '')
    assert.equal(await hook({}, deps(state)), null)
    assert.equal(rows(state).length, 0)
  }
})

test('a throttled pace gives nothing', async () => {
  const state = fresh()
  writeFileSync(join(state, 'control/limits.json'), JSON.stringify({ caps: {}, pace: { slotDownAbove: 5 } }))
  const hot = lib({ softCaps: () => ({ implementers: 2, unitsPerHour: 9 }) })
  assert.equal(await hook({}, deps(state, { lib: hot })), null)
  assert.equal(rows(state).length, 0)
})

test('a lib that throws gives one error line and no block', async () => {
  const state = fresh()
  const bad = () => {
    throw new Error('lib missing')
  }
  assert.equal(await hook({}, deps(state, { lib: bad })), null)
  assert.equal(rows(state).length, 0)
  const log = read(state, 'control/hook-errors.log').trim().split('\n')
  assert.equal(log.length, 1)
  assert.match(log[0], /lead-slot-hook: lib missing$/)
})

test('a second stop with the stop-ping file calls notify; a first stop does not', async () => {
  const state = fresh()
  writeFileSync(join(state, 'control/stop-ping'), '')
  const sent = []
  const notify = (...args) => sent.push(args)
  await hook({}, deps(state, { notify }))
  assert.equal(sent.length, 0)
  await hook({ stop_hook_active: true }, deps(state, { notify }))
  assert.equal(sent.length, 1)
  assert.match(sent[0][0], /stopped twice with 2 of 2/)
})

test('the script blocks with the stub agents-lib of the state folder', () => {
  const state = fresh()
  mkdirSync(join(state, 'tools'))
  writeFileSync(
    join(state, 'tools/agents-lib.mjs'),
    'export const scanAgents=()=>({agents:[]});export const slotView=()=>({work:[]});export const softCaps=()=>({implementers:2})',
  )
  const result = run(state, 'lead-slot-hook.mjs', [], '{}')
  assert.equal(result.code, 0, result.err)
  const out = JSON.parse(result.out)
  assert.equal(out.decision, 'block')
  assert.ok(out.reason.endsWith(briefHead()))
  assert.match(rows(state)[1], /,lead-slot-hook,stop,"2 implementation slot/)
})

const limitsWith = (state, caps) =>
  writeFileSync(join(state, 'control/limits.json'), JSON.stringify({ caps, pace: {} }))
const agentsOf = (work, fable, other) => ({
  work: Array(work).fill(1),
  fable: Array(fable).fill(1),
  other: Array(other).fill(1),
})

test('free implementer slots and a full total give no block and no row', async () => {
  const state = fresh()
  limitsWith(state, { implementers: 4, total: 6, fableSlots: 2 })
  const full = lib({ softCaps: () => ({ implementers: 4 }), slotView: () => agentsOf(3, 2, 1) })
  assert.equal(await hook({}, deps(state, { lib: full })), null)
  assert.equal(rows(state).length, 0)
  assert.equal(read(state, 'lead-stops.csv'), '')
})

test('free implementer slots and room in the total block', async () => {
  const state = fresh()
  limitsWith(state, { implementers: 4, total: 7, fableSlots: 2 })
  const room = lib({ softCaps: () => ({ implementers: 4 }), slotView: () => agentsOf(3, 2, 1) })
  const out = await hook({}, deps(state, { lib: room }))
  assert.equal(out.decision, 'block')
  assert.ok(out.reason.startsWith('1 implementation slot(s) are free (3 of 4'))
})

test('a free Fable slot and a full total give no block', async () => {
  const state = fresh()
  limitsWith(state, { implementers: 4, total: 6, fableSlots: 2 })
  const full = lib({ softCaps: () => ({ implementers: 4 }), slotView: () => agentsOf(4, 1, 1) })
  assert.equal(await hook({}, deps(state, { lib: full })), null)
  assert.equal(rows(state).length, 0)
})

test('the total room limits the free count', () => {
  const slotView = () => agentsOf(1, 1, 1)
  const slots = freeSlots({ agents: [], caps: { implementers: 4, total: 5 }, soft: {}, slotView })
  assert.equal(slots.free, 2)
  assert.equal(freeSlots({ agents: [], caps: { implementers: 4, total: 3 }, soft: {}, slotView }).free, 0)
})

test('the children of a sublead count in the total', async () => {
  const state = fresh()
  limitsWith(state, { implementers: 4, total: 7 })
  const sub = { children: [1] }
  const view = { work: [sub, sub, sub], fable: [], other: [1] }
  assert.equal(
    freeSlots({ agents: [], caps: { implementers: 4, total: 7 }, soft: { implementers: 4 }, slotView: () => view })
      .free,
    0,
  )
  const full = lib({ softCaps: () => ({ implementers: 4 }), slotView: () => view })
  assert.equal(await hook({}, deps(state, { lib: full })), null)
  assert.equal(rows(state).length, 0)
})

const CLOCK = new Date('2026-12-12T09:03:10.000Z')
const iso = (map) => Object.fromEntries([...map].map(([n, d]) => [n, d.toISOString()]))

test('lineTimes reads one milestone and a time for each line', () => {
  assert.deepEqual(iso(lineTimes('- M45: 09:02Z no work\n', CLOCK)), { 45: '2026-12-12T09:02:00.000Z' })
  assert.deepEqual(iso(lineTimes('- M45: 2026-12-12T08:30:15Z x\n- M51: 2026-12-12T08:31:00.250Z y', CLOCK)), {
    45: '2026-12-12T08:30:15.000Z',
    51: '2026-12-12T08:31:00.250Z',
  })
  assert.deepEqual(iso(lineTimes('- M45: 08:00Z a\n- M45: 09:01Z b\n- M45: 08:30Z c', CLOCK)), {
    45: '2026-12-12T09:01:00.000Z',
  })
})

test('lineTimes ignores a combined line and a line with no time', () => {
  assert.equal(lineTimes('- 01:05Z No start more: M51 M50 M45 wait', CLOCK).size, 0)
  assert.equal(lineTimes('- M51 M50: 09:01Z wait', CLOCK).size, 0)
  assert.equal(lineTimes('- M45: no time here', CLOCK).size, 0)
  assert.equal(lineTimes('', CLOCK).size, 0)
})

test('lineTimes reads a short time after the clock as of the day before', () => {
  const now = new Date('2026-12-12T00:01:00.000Z')
  assert.deepEqual(iso(lineTimes('- M45: 23:59Z x', now)), { 45: '2026-12-11T23:59:00.000Z' })
})

test('lastBlock gives null with no blocked row', () => {
  assert.equal(lastBlock(''), null)
  assert.equal(lastBlock(undefined), null)
  assert.equal(lastBlock('time,result,free,used,limit\n'), null)
  assert.equal(lastBlock('time,result,free,used,limit\n2026-12-12T09:00:00.000Z,passed,1,1,2\n'), null)
})

test('lastBlock gives the last block and the lines-missing rows after it', () => {
  const csv = [
    'time,result,free,used,limit',
    '2026-12-12T08:00:00.000Z,blocked,2,0,2',
    '2026-12-12T08:01:00.000Z,lines-missing,2,0,2',
    '2026-12-12T08:02:00.000Z,passed,2,0,2',
    '2026-12-12T09:00:30.000Z,blocked,2,0,2',
    '2026-12-12T09:01:00.000Z,lines-missing,2,0,2',
    '',
  ].join('\n')
  const block = lastBlock(csv)
  assert.equal(block.time.toISOString(), '2026-12-12T09:00:30.000Z')
  assert.equal(block.linesMissing, 1)
})

test('missingLines names each released milestone with no fresh line, in the order of released', () => {
  const block = new Date('2026-12-12T09:00:30.000Z')
  const t = (hm) => new Date(`2026-12-12T${hm}:00.000Z`)
  assert.deepEqual(
    missingLines({
      released: [45, 51],
      times: new Map([
        [45, t('09:01')],
        [51, t('09:00')],
      ]),
      block,
    }),
    [],
  )
  assert.deepEqual(
    missingLines({
      released: [45, 51],
      times: new Map([
        [45, t('09:01')],
        [51, t('08:40')],
      ]),
      block,
    }),
    [51],
  )
  assert.deepEqual(missingLines({ released: [51, 45, 49], times: new Map([[49, t('09:05')]]), block }), [51, 45])
  assert.deepEqual(missingLines({ released: [], times: new Map(), block }), [])
})

test('missingLines asks for no line for a paused milestone', () => {
  const block = new Date('2026-12-12T09:00:30.000Z')
  assert.deepEqual(missingLines({ released: [10, 45, 51], times: new Map(), block, paused: [10, 51] }), [45])
  assert.deepEqual(missingLines({ released: [10], times: new Map(), block, paused: [10] }), [])
})

const SHEET = join(import.meta.dirname, 'sheet.mjs')
const LINES = { missing: [49, 51], block: new Date('2026-12-12T09:00:30.000Z'), linesMissing: 0 }
const SLOTS = { free: 1, limit: 2, used: 1 }

test('decide: a stop after a block names the missing lines', () => {
  const out = decide({ stop_hook_active: true }, SLOTS, LINES)
  assert.equal(out.decision, 'block')
  assert.equal(
    out.reason,
    `No-start lines are missing in lead.md for M49, M51 (not older than 09:00Z of the block). Dispatch work into a free slot, or run \`node ${SHEET} no-start 49 "<reason>" 51 "<reason>"\`; then end the turn. Do not edit these lines by hand.`,
  )
  assert.ok(decide({ stop_hook_active: true }, SLOTS, { ...LINES, linesMissing: 1 }))
})

test('decide: a stop after a block passes with no gap, at the bound, with no check, or with no slot', () => {
  const input = { stop_hook_active: true }
  assert.equal(decide(input, SLOTS, { ...LINES, missing: [] }), null)
  assert.equal(decide(input, SLOTS, { ...LINES, linesMissing: 2 }), null)
  assert.equal(decide(input, SLOTS, null), null)
  assert.equal(decide(input, { ...SLOTS, free: 0 }, LINES), null)
})

test('decide: the first block shows the form of a no-start line and keeps the brief head', () => {
  const { reason } = decide({}, SLOTS, null)
  assert.ok(reason.includes(`run \`node ${SHEET} no-start <number> "<reason>" [<number> "<reason>"]...\``))
  assert.ok(reason.includes('Do not edit these lines by hand.'))
  assert.ok(reason.includes('in the order of control/milestones.json'))
  assert.ok(reason.endsWith(`A valid brief head:\n${briefHead()}`))
})

const T = '2026-12-12T09:00:30.000Z'
const CSV_HEAD = 'time,result,free,used,limit\n'
const lastRow = (state) => read(state, 'lead-stops.csv').trim().split('\n').at(-1)
const setup = (state, { released = [45, 51], sheet, csv = `${CSV_HEAD}${T},blocked,2,0,2\n` } = {}) => {
  writeFileSync(join(state, 'control/milestones.json'), JSON.stringify({ released, order: [51], paused: {} }))
  if (sheet != null) writeFileSync(join(state, 'lead.md'), sheet)
  if (csv != null) writeFileSync(join(state, 'lead-stops.csv'), csv)
}
const block = (lines) => `# Lead\n\n${NO_START_HEADING}\n\n${lines}`
const later = (state, over = {}) => deps(state, { now: () => CLOCK, ...over })
const ACTIVE = { stop_hook_active: true }

test('hook: all lines present passes with the row passed', async () => {
  const state = fresh()
  setup(state, { sheet: block('- M45: 09:01Z a\n- M51: 09:00Z b\n') })
  assert.equal(await hook(ACTIVE, later(state)), null)
  assert.match(lastRow(state), /^2026-12-12T09:03:10\.000Z,passed,2,0,2$/)
  assert.equal(rows(state).length, 0)
})

test('hook: a missing line blocks with the row lines-missing and one stop fault row', async () => {
  const state = fresh()
  setup(state, { sheet: block('- M45: 09:01Z a\n- M51: 08:40Z b\n') })
  const out = await hook(ACTIVE, later(state))
  assert.equal(out.decision, 'block')
  assert.match(out.reason, /for M51 \(/)
  assert.doesNotMatch(out.reason, /M45/)
  assert.match(lastRow(state), /,lines-missing,2,0,2$/)
  const faults = rows(state)
  assert.equal(faults.length, 2)
  assert.match(faults[1], /,lead-slot-hook,stop,"No-start lines are missing/)
})

test('hook: two lines-missing rows after the block give passed-no-lines and no fault row', async () => {
  const state = fresh()
  const csv = `${CSV_HEAD}${T},blocked,2,0,2\n2026-12-12T09:01:00.000Z,lines-missing,2,0,2\n2026-12-12T09:02:00.000Z,lines-missing,2,0,2\n`
  setup(state, { sheet: block('- M45: 09:01Z a\n'), csv })
  assert.equal(await hook(ACTIVE, later(state)), null)
  assert.match(lastRow(state), /,passed-no-lines,2,0,2$/)
  assert.equal(rows(state).length, 0)
})

test('hook: a stop sequence blocks at most 3 times in a row', async () => {
  const state = fresh()
  setup(state, { sheet: '', csv: null })
  assert.equal((await hook({}, later(state))).decision, 'block')
  assert.equal((await hook(ACTIVE, later(state))).decision, 'block')
  assert.equal((await hook(ACTIVE, later(state))).decision, 'block')
  assert.equal(await hook(ACTIVE, later(state)), null)
  assert.deepEqual(
    read(state, 'lead-stops.csv')
      .trim()
      .split('\n')
      .slice(1)
      .map((row) => row.split(',')[1]),
    ['blocked', 'lines-missing', 'lines-missing', 'passed-no-lines'],
  )
})

test('hook: a fault of the line check passes with the row passed and one error line', async () => {
  const faults = {
    'lead.md missing': { sheet: undefined, msg: /lead\.md/ },
    'no released array': { sheet: '', released: null, msg: /released/ },
    'no blocked row': { sheet: '', csv: `${CSV_HEAD}${T},passed,2,0,2\n`, msg: /blocked/ },
  }
  for (const [name, f] of Object.entries(faults)) {
    const state = fresh()
    setup(state, { sheet: f.sheet, csv: f.csv })
    if (f.released === null) writeFileSync(join(state, 'control/milestones.json'), '{"order":[]}')
    assert.equal(await hook(ACTIVE, later(state)), null, name)
    assert.match(lastRow(state), /,passed,2,0,2$/, name)
    const log = read(state, 'control/hook-errors.log').trim().split('\n')
    assert.equal(log.length, 1, name)
    assert.match(log[0], /^2026-12-12T09:03:10\.000Z lead-slot-hook: /, name)
    assert.match(log[0], f.msg, name)
    assert.equal(rows(state).length, 0, name)
  }
})

test('hook: bad milestones.json text is a fault that passes', async () => {
  const state = fresh()
  setup(state, { sheet: '' })
  writeFileSync(join(state, 'control/milestones.json'), '{')
  assert.equal(await hook(ACTIVE, later(state)), null)
  assert.match(lastRow(state), /,passed,2,0,2$/)
  assert.equal(read(state, 'control/hook-errors.log').trim().split('\n').length, 1)
})

test('hook: an empty released list passes with the row passed and no error line', async () => {
  const state = fresh()
  setup(state, { released: [], sheet: '' })
  assert.equal(await hook(ACTIVE, later(state)), null)
  assert.match(lastRow(state), /,passed,2,0,2$/)
  assert.equal(read(state, 'control/hook-errors.log'), '')
})

test('hook: a stop after a block with no free slot reads no file and writes no row', async () => {
  const state = fresh()
  const full = lib({ slotView: () => ({ work: [1, 2] }) })
  assert.equal(await hook(ACTIVE, later(state, { lib: full })), null)
  assert.equal(read(state, 'lead-stops.csv'), '')
  assert.equal(read(state, 'control/hook-errors.log'), '')
})

test('hook: the second block of lines replaces the first', async () => {
  const state = fresh()
  const first = writeNoStart(
    '# Lead\n',
    [
      [45, 'a'],
      [51, 'b'],
    ],
    new Date('2026-12-12T08:00:00.000Z'),
  )
  const second = writeNoStart(
    first,
    [
      [45, 'c'],
      [51, 'd'],
    ],
    new Date('2026-12-12T09:01:00.000Z'),
  )
  setup(state, { sheet: second })
  assert.equal(second.split('\n').filter((line) => line.startsWith('- M')).length, 2)
  assert.equal(await hook(ACTIVE, later(state)), null)
  assert.match(lastRow(state), /,passed,2,0,2$/)
})

test('hook: a stop after a block passes with lines for the unpaused milestones only', async () => {
  const state = fresh()
  setup(state, { released: [10, 45, 51], sheet: block('- M45: 09:01Z a\n- M51: 09:00Z b\n') })
  milestones(state, [10, 45, 51], { 10: {} })
  assert.equal(await hook(ACTIVE, later(state)), null)
  assert.match(lastRow(state), /,passed,2,0,2$/)
  milestones(state, [10, 45, 51], { 10: {}, 51: {} })
  setup(state, { released: [10, 45, 51], sheet: block('- M45: 09:01Z a\n') })
  milestones(state, [10, 45, 51], { 10: {}, 51: {} })
  assert.equal(await hook(ACTIVE, later(state)), null)
  setup(state, { released: [10, 45, 51], sheet: block('') })
  milestones(state, [10, 45, 51], { 10: {} })
  assert.match((await hook(ACTIVE, later(state))).reason, /M45, M51/)
})

test('hook: a line outside the no-start block does not count', async () => {
  const state = fresh()
  setup(state, { released: [45], sheet: `- M45: 09:01Z stray\n${block('')}## Next\n- M45: 09:02Z stray\n` })
  assert.equal((await hook(ACTIVE, later(state))).decision, 'block')
})

test('hook: 50 blocks leave lead.md at the same size as one block', { timeout: 120_000 }, async () => {
  const state = fresh()
  setup(state, { sheet: '# Lead\nUpdated: 2026-01-01 00:00 UTC.\n', csv: null })
  const sheet = join(state, 'lead.md')
  const sizes = []
  for (let at = 0; at < 50; at += 1) {
    // A new slot count in each round, so each first stop blocks.
    const work = Array(at % 2).fill(1)
    const real = deps(state, { now: () => new Date(), lib: lib({ slotView: () => ({ work }) }) })
    assert.equal((await hook({}, real)).decision, 'block')
    const written = spawnSync(process.execPath, [SHEET, 'no-start', '45', 'held', '51', 'held'], {
      encoding: 'utf8',
      env: { ...process.env, WISHEM_LEAD_SHEET: sheet },
      timeout: 10_000,
    })
    assert.equal(written.status, 0, written.stderr)
    assert.equal(await hook(ACTIVE, real), null)
    assert.match(lastRow(state), /,passed,\d,\d,2$/)
    sizes.push(statSync(sheet).size)
  }
  assert.equal(sizes[49], sizes[0])
})

// --- the drain step (D7) ---
const startDrain = (extra = {}) => {
  mkdirSync(join(PROC, '100'), { recursive: true })
  const rest = Array.from({ length: 19 }, (_, i) => (i === 17 ? '5000' : '0'))
  writeFileSync(join(PROC, '100', 'stat'), `100 (claude) S 1 ${rest.join(' ')} 0 0\n`)
  drainLib.writeDrain({
    session: 'S1',
    since: '2026-12-12T10:00:00Z',
    until: '2999-01-01T00:00:00Z',
    by: 'owner',
    ...extra,
  })
  writeFileSync(drainLib.LEAD_PIDS_FILE, JSON.stringify({ S1: { pid: 100, started: '5000', at: 'x' } }))
  const transcript = drainLib.transcriptFile('S1')
  mkdirSync(join(transcript, '..'), { recursive: true })
  writeFileSync(transcript, '{}\n')
}
const stopDrain = () => drainLib.writeDrain(null)

test('drain: the first stop of the drain session blocks with the card and sets cardGiven; the second passes', async () => {
  const state = fresh()
  startDrain()
  try {
    const first = await hook({ session_id: 'S1' }, deps(state))
    assert.equal(first.decision, 'block')
    assert.equal(first.reason, drainCard())
    assert.ok(drainLib.readDrain().cardGiven)
    assert.equal(await hook({ session_id: 'S1', stop_hook_active: true }, deps(state)), null)
    assert.equal(await hook({ session_id: 'S1' }, deps(state)), null)
  } finally {
    stopDrain()
  }
})

test('drain: after drain end the stop of the outgoing session passes with no card, no block, and no row', async () => {
  const state = fresh()
  startDrain({ cardGiven: 'x' })
  const done = join(DRAIN_STATE, 'control', 'drain-done')
  mkdirSync(done, { recursive: true })
  renameSync(drainLib.DRAIN_FILE, join(done, '2026-12-12T10:00:00Z.json'))
  try {
    assert.equal(await hook({ session_id: 'S1' }, deps(state)), null)
    assert.equal(read(state, 'lead-stops.csv'), '')
    const other = await hook({ session_id: 'S2' }, deps(state))
    assert.ok(other.reason.startsWith('2 implementation slot(s) are free'))
  } finally {
    rmSync(done, { recursive: true, force: true })
  }
})

test('drain: no row in lead-stops.csv and no fault row', async () => {
  const state = fresh()
  startDrain()
  try {
    await hook({ session_id: 'S1' }, deps(state))
    await hook({ session_id: 'S1' }, deps(state))
    assert.equal(read(state, 'lead-stops.csv'), '')
    assert.equal(read(state, 'hook-faults.csv'), '')
  } finally {
    stopDrain()
  }
})

test('drain: a different session acts as before', async () => {
  const state = fresh()
  startDrain()
  try {
    const out = await hook({ session_id: 'S2' }, deps(state))
    assert.ok(out.reason.startsWith('2 implementation slot(s) are free'))
    assert.match(read(state, 'lead-stops.csv'), /blocked,2,0,2\n$/)
    assert.equal(drainLib.readDrain().cardGiven, undefined)
  } finally {
    stopDrain()
  }
})

test('drain: a drain that does not apply (dead process) leaves the stop as before', async () => {
  const state = fresh()
  startDrain()
  writeFileSync(drainLib.LEAD_PIDS_FILE, JSON.stringify({}))
  try {
    const out = await hook({ session_id: 'S1' }, deps(state))
    assert.ok(out.reason.startsWith('2 implementation slot(s) are free'))
  } finally {
    stopDrain()
  }
})

const noSlotState = () => {
  const state = fresh()
  mkdirSync(join(state, 'tools'))
  writeFileSync(
    join(state, 'tools/agents-lib.mjs'),
    'export const scanAgents=()=>({agents:[]});export const slotView=()=>({work:[]});export const softCaps=()=>({implementers:0})',
  )
  return state
}
const SINCE = '2026-01-01T00:00Z'
const dueItem = (state, every = '1h') =>
  writeFileSync(
    join(state, 'control/due/retro.md'),
    `---\nid: retro\nevery: ${every}\non: true\nsince: ${SINCE}\n---\nDo it.\n`,
  )
const stamp = (state, event, agoMs) =>
  appendFileSync(
    join(state, 'control/due-log.jsonl'),
    `${JSON.stringify({ id: 'retro', event, at: new Date(Date.now() - agoMs).toISOString(), by: 'lead', since: SINCE })}\n`,
  )
const HOUR = 3_600_000

test('an overdue due item with no start record blocks a stop, also after a block', () => {
  const state = noSlotState()
  dueItem(state)
  stamp(state, 'done', 3 * HOUR)
  for (const input of ['{}', '{"stop_hook_active":true}']) {
    const result = run(state, 'lead-slot-hook.mjs', [], input)
    assert.equal(result.code, 0, result.err)
    const out = JSON.parse(result.out)
    assert.equal(out.decision, 'block')
    assert.match(out.reason, /overdue.*no start record: retro \(.*control\/due\/retro\.md\)/)
    assert.match(out.reason, /due\.mjs start <id>/)
  }
})

test('a started due item, a late item inside its interval, and an item that is done do not block a stop', () => {
  const state = noSlotState()
  dueItem(state)
  stamp(state, 'done', 3 * HOUR)
  stamp(state, 'start', HOUR)
  assert.equal(run(state, 'lead-slot-hook.mjs', [], '{}').out, '')
  const second = noSlotState()
  dueItem(second)
  stamp(second, 'done', 1.5 * HOUR)
  assert.equal(run(second, 'lead-slot-hook.mjs', [], '{}').out, '')
  const third = noSlotState()
  dueItem(third)
  stamp(third, 'done', 3 * HOUR)
  stamp(third, 'done', 10_000)
  assert.equal(run(third, 'lead-slot-hook.mjs', [], '{}').out, '')
})

test('a start record of an earlier cycle does not count', () => {
  const state = noSlotState()
  dueItem(state)
  stamp(state, 'start', 6 * HOUR)
  stamp(state, 'done', 5 * HOUR)
  assert.equal(JSON.parse(run(state, 'lead-slot-hook.mjs', [], '{}').out).decision, 'block')
})

const stateWith = (since, body = 'Do it.') => {
  const state = noSlotState()
  writeFileSync(
    join(state, 'control/due/retro.md'),
    `---\nid: retro\nevery: 1h\non: true\nsince: ${since}\n---\n${body}\n`,
  )
  return state
}
const isoAgo = (ms) => new Date(Date.now() - ms).toISOString().replace(/\.\d+Z$/, 'Z')

test('an item with no done record is late from its creation: it blocks after 3 h and not after 30 min', () => {
  const old = JSON.parse(run(stateWith(isoAgo(3 * HOUR)), 'lead-slot-hook.mjs', [], '{}').out)
  assert.equal(old.decision, 'block')
  assert.match(old.reason, /no start record: retro/)
  assert.equal(run(stateWith(isoAgo(HOUR / 2)), 'lead-slot-hook.mjs', [], '{}').out, '')
})

test('an overdue every item that says "For the concierge only" does not block the lead', () => {
  const state = stateWith(isoAgo(3 * HOUR), 'For the concierge only. Do it.')
  assert.equal(run(state, 'lead-slot-hook.mjs', [], '{}').out, '')
})

// The slot rules of `slotView` of the state folder that these tests use.
const realView = (agents) => {
  const live = agents.filter((agent) => agent.status !== 'ended')
  const top = live
    .filter((agent) => agent.depth <= 1 || !live.some((parent) => parent.id === agent.parent))
    .map((agent) => ({ ...agent, children: live.filter((child) => child.parent === agent.id) }))
  return { work: top.filter((agent) => agent.role !== 'reviewer'), fable: [], other: [] }
}
const sublead = { id: 's', role: 'sublead', depth: 1, parent: null, status: 'ended' }
const child = (status) => ({ id: 'c', role: 'reviewer', depth: 2, parent: 's', status })

test('an ended sublead holds its slot while one of its subagents runs', () => {
  const slotsOf = (agents) => freeSlots({ agents, caps: {}, soft: { implementers: 2 }, slotView: realView })
  for (const status of ['running', 'silent', 'shell']) assert.equal(slotsOf([sublead, child(status)]).used, 1, status)
  assert.equal(slotsOf([sublead, child('ended')]).used, 0)
  assert.equal(slotsOf([{ ...sublead, role: 'implementer' }, child('running')]).used, 0)
})

const used = (count) => lib({ slotView: () => ({ work: Array(count).fill(1) }) })
const answered = async () => {
  const state = fresh()
  setup(state, { sheet: block('- M45: 09:01Z a\n- M51: 09:00Z b\n') })
  assert.equal(await hook(ACTIVE, later(state)), null)
  return state
}
const milestones = (state, released, paused = {}) =>
  writeFileSync(join(state, 'control/milestones.json'), JSON.stringify({ released, paused }))

test('hook: after no-start, a first stop with no change does not block', async () => {
  const state = await answered()
  for (let turn = 0; turn < 3; turn += 1) assert.equal(await hook({}, later(state)), null)
  assert.match(lastRow(state), /,passed,2,0,2$/)
  assert.equal(rows(state).length, 0)
})

test('hook: after no-start, a change of the slot count blocks again, also after it changes back', async () => {
  const state = await answered()
  assert.equal((await hook({}, later(state, { lib: used(1) }))).decision, 'block')
  assert.equal((await hook({}, later(state))).decision, 'block')
})

test('hook: after no-start, a stop with no free slot ends the pass', async () => {
  const state = await answered()
  assert.equal(await hook({}, later(state, { lib: used(2) })), null)
  assert.equal((await hook({}, later(state))).decision, 'block')
})

test('hook: after no-start, a change of the released work blocks again', async () => {
  for (const [released, paused] of [
    [[45, 51, 60], {}],
    [[45], {}],
    [[45, 51], { 45: {} }],
  ]) {
    const state = await answered()
    milestones(state, released, paused)
    assert.equal((await hook({}, later(state))).decision, 'block', JSON.stringify([released, paused]))
  }
})

test('hook: a later stop after a different block does not take a new count as answered', async () => {
  const state = await answered()
  // A stop after the block of a due item: the old lines are still fresh.
  assert.equal(await hook(ACTIVE, later(state, { lib: used(1) })), null)
  assert.equal((await hook({}, later(state, { lib: used(1) }))).decision, 'block')
})

test('hook: passed-no-lines does not stop the next demand', async () => {
  const state = fresh()
  const csv = `${CSV_HEAD}${T},blocked,2,0,2\n${T},lines-missing,2,0,2\n${T},lines-missing,2,0,2\n`
  setup(state, { sheet: block(''), csv })
  assert.equal(await hook(ACTIVE, later(state)), null)
  assert.equal((await hook({}, later(state))).decision, 'block')
})
