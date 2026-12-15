// Usage: node --test pace-check.test.mjs
import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { after, test } from 'node:test'

const { lastSoftCaps, nextCaps, stepOf, weekBand, windowBand, STEPS } = await import('./pace-check.mjs')
const { defaultDeps, migrate, paceCheck, paceRow, OLD_HEADER, PACE_HEADER } = await import('./pace-check.mjs')

const PACE = { slotDownAbove: 38, slotUpBelow: 24 }
const status = (pace, reportDue = false) => ({ pace, reportDue })
const stepsOfRow = (window) => ['ahead', 'even', 'behind', 'unknown'].map((week) => stepOf(window, week))

test('stepOf: a high window gives down, down, none, down', () => {
  assert.deepEqual(stepsOfRow('high'), ['down', 'down', 'none', 'down'])
})

test('stepOf: an on window gives down, none, up, none', () => {
  assert.deepEqual(stepsOfRow('on'), ['down', 'none', 'up', 'none'])
})

test('stepOf: a low window gives none, up, up, up', () => {
  assert.deepEqual(stepsOfRow('low'), ['none', 'up', 'up', 'up'])
})

test('STEPS holds the 12 cells that stepOf reads', () => {
  assert.deepEqual(
    Object.entries(STEPS).map(([window, row]) => [window, Object.keys(row)]),
    ['high', 'on', 'low'].map((window) => [window, ['ahead', 'even', 'behind', 'unknown']]),
  )
})

test('windowBand: a pace equal to a limit is in the middle band', () => {
  assert.deepEqual(
    [38.1, 38, 30, 24, 23.9].map((unitsPerHour) => windowBand(unitsPerHour, PACE)),
    ['high', 'on', 'on', 'on', 'low'],
  )
})

test('weekBand: a pace equal to weekBandPoints is even', () => {
  const pace = { ...PACE, weekBandPoints: 5 }
  assert.deepEqual(
    [5.1, 5, 0, -5, -5.1].map((points) => weekBand(status(points), pace)),
    ['ahead', 'even', 'even', 'even', 'behind'],
  )
})

test('weekBand: weekBandPoints is 3 by default', () => {
  assert.deepEqual(
    [3.1, 3, -3, -3.1].map((points) => weekBand(status(points), PACE)),
    ['ahead', 'even', 'even', 'behind'],
  )
})

test('weekBand: weekBandPoints 0 is not replaced by the default', () => {
  assert.equal(weekBand(status(0.1), { ...PACE, weekBandPoints: 0 }), 'ahead')
})

test('weekBand: a null pace, a due report, and a failed status are unknown', () => {
  assert.equal(weekBand(status(null), PACE), 'unknown')
  assert.equal(weekBand(status(9, true), PACE), 'unknown')
  assert.equal(weekBand(null, PACE), 'unknown')
})

test('nextCaps: each step moves each soft cap by one', () => {
  const earlier = { implementers: 3, total: 6 }
  const hard = { implementers: 5, total: 9 }
  assert.deepEqual(nextCaps(earlier, hard, 'down'), { implementers: 2, total: 5 })
  assert.deepEqual(nextCaps(earlier, hard, 'none'), { implementers: 3, total: 6 })
  assert.deepEqual(nextCaps(earlier, hard, 'up'), { implementers: 4, total: 7 })
})

test('nextCaps: up at the hard cap stays at the hard cap', () => {
  const hard = { implementers: 5, total: 9 }
  assert.deepEqual(nextCaps(hard, hard, 'up'), hard)
})

test('nextCaps: down at 0 stays at 0', () => {
  assert.deepEqual(nextCaps({ implementers: 0, total: 0 }, { implementers: 5, total: 9 }, 'down'), {
    implementers: 0,
    total: 0,
  })
})

test('nextCaps: up from 0 gives 1', () => {
  assert.deepEqual(nextCaps({ implementers: 0, total: 0 }, { implementers: 5, total: 9 }, 'up'), {
    implementers: 1,
    total: 1,
  })
})

test('nextCaps: a cap above a lowered hard cap comes down at the step none', () => {
  assert.deepEqual(nextCaps({ implementers: 6, total: 18 }, { implementers: 3, total: 9 }, 'none'), {
    implementers: 3,
    total: 9,
  })
})

const HEADER = 'time,units_per_hour,window_hours,target,soft_implementers,soft_total,cap_implementers,cap_total,note'
const row = (implementers, total, note = '') => `2026-12-09T21:09Z,39.2,2,21,${implementers},${total},5,9,${note}`
const log = (...rows) => [HEADER, ...rows, ''].join('\n')

test('lastSoftCaps: a text with no row gives null', () => {
  assert.equal(lastSoftCaps(''), null)
  assert.equal(lastSoftCaps(log()), null)
})

test('lastSoftCaps: the last row gives the soft caps, also with commas in the note', () => {
  assert.deepEqual(lastSoftCaps(log(row(4, 8), row(3, 7, 'one less, opus, reviews'))), { implementers: 3, total: 7 })
})

test('lastSoftCaps: a last row with soft caps 0,0 gives a hold that the step none keeps', () => {
  const soft = lastSoftCaps(log(row(4, 8), '2026-12-14T02:45Z,11.3,2,10,0,0,20,20,hold'))
  assert.deepEqual(soft, { implementers: 0, total: 0 })
  assert.deepEqual(nextCaps(soft, { implementers: 20, total: 20 }, 'none'), { implementers: 0, total: 0 })
})

test('lastSoftCaps: a last row with no valid soft cap gives null', () => {
  for (const [implementers, total] of [
    ['', 7],
    [3, ''],
    ['-1', 7],
    [3, 2.5],
  ]) {
    assert.equal(lastSoftCaps(log(row(4, 8), row(implementers, total))), null, `${implementers},${total}`)
  }
})

const NEW_HEADER =
  'time,units_per_hour,window_hours,target,soft_implementers,soft_total,cap_implementers,cap_total,week_pace,window_band,week_band,step,note'

test('the headers are the earlier one and the one with the four new columns', () => {
  assert.equal(OLD_HEADER, HEADER)
  assert.equal(PACE_HEADER, NEW_HEADER)
})

test('migrate: the earlier header moves, and each row keeps its note', () => {
  const rows = [row(4, 8, 'one less, opus reviews'), row(3, 7)]
  assert.deepEqual(migrate(log(...rows)), {
    text: [
      NEW_HEADER,
      '2026-12-09T21:09Z,39.2,2,21,4,8,5,9,,,,,one less, opus reviews',
      '2026-12-09T21:09Z,39.2,2,21,3,7,5,9,,,,,',
      '',
    ].join('\n'),
  })
})

test('migrate: a text with the new header does not change', () => {
  const text = `${NEW_HEADER}\n2026-12-12T05:00Z,41.2,2,30,19,19,20,20,5.1,high,ahead,down,a, b\n`
  assert.deepEqual(migrate(text), { text })
})

test('migrate: an empty text gives the header only', () => {
  assert.deepEqual(migrate(''), { text: `${NEW_HEADER}\n` })
})

test('migrate: an unknown header gives an error', () => {
  assert.deepEqual(migrate('a,b,c\n1,2,3\n'), { error: 'pace-log.csv has an unknown header: a,b,c' })
})

test('paceRow: the columns of the header, and each new line of the note is a space', () => {
  const fields = Object.fromEntries(NEW_HEADER.split(',').map((column, index) => [column, index]))
  assert.equal(paceRow({ ...fields, note: 'a,\nb\r\nc' }), '0,1,2,3,4,5,6,7,8,9,10,11,a, b  c')
})

const scratch = mkdtempSync(join(tmpdir(), 'pace-check-test-'))
after(() => rmSync(scratch, { recursive: true, force: true }))

const LIMITS = {
  caps: { implementers: 20, total: 20 },
  pace: { targetUnitsPerHour: 30, slotDownAbove: 38, slotUpBelow: 24 },
}
const NOW = Date.parse('2026-12-12T05:00:42Z')

/** A state folder with `limits.json` and, when `text` is given, `pace-log.csv`. */
const stateFolder = ({ limits = LIMITS, text } = {}) => {
  const dir = mkdtempSync(join(scratch, 'state-'))
  mkdirSync(join(dir, 'control'))
  writeFileSync(join(dir, 'control', 'limits.json'), typeof limits === 'string' ? limits : JSON.stringify(limits))
  if (text !== undefined) writeFileSync(join(dir, 'pace-log.csv'), text)
  return dir
}
const readLog = (dir) => readFileSync(join(dir, 'pace-log.csv'), 'utf8')

/** The real file functions, a fixed clock, and a stub for the two measures. */
const fakeDeps = (dir, { weighted = 82.4, tokens, usage } = {}) => {
  const calls = []
  const answers = {
    'token-log.mjs': tokens ?? { code: 0, json: { total: { weighted } } },
    'usage-report.mjs': usage ?? { code: 0, json: status(5.1) },
  }
  const runJson = (script, args) => {
    calls.push([script, args])
    return answers[script]
  }
  return { calls, deps: { ...defaultDeps(), stateDir: dir, now: () => NOW, runJson } }
}

const EARLIER = `${NEW_HEADER}\n2026-12-12T04:00Z,30.0,2,30,20,20,20,20,0,on,even,none,\n`

test('paceCheck: a full run appends one row and gives one line', async () => {
  const dir = stateFolder({ text: EARLIER })
  const { calls, deps } = fakeDeps(dir)
  const result = await paceCheck({ note: 'planners c614' }, deps)
  const expected = '2026-12-12T05:00Z,41.2,2,30,19,19,20,20,5.1,high,ahead,down,planners c614'
  assert.deepEqual(result, {
    code: 0,
    out: 'pace check 2026-12-12T05:00Z: window 41.2 u/h (high: above 38), week +5.1 points (ahead: above 3), step down; soft caps 20/20 to 19/19 (hard 20/20)',
    row: expected,
  })
  assert.equal(readLog(dir), `${EARLIER}${expected}\n`)
  assert.deepEqual(calls, [
    ['token-log.mjs', ['--since', '2026-12-12T03:00:42.000Z', '--by', 'model', '--json']],
    ['usage-report.mjs', ['status', '--json']],
  ])
})

test('paceCheck: a log with no final line end gets the row on a new line', async () => {
  const dir = stateFolder({ text: EARLIER.trimEnd() })
  const { row: added } = await paceCheck({}, fakeDeps(dir).deps)
  assert.equal(readLog(dir), `${EARLIER}${added}\n`)
})

test('paceCheck: with no log, the header is new and the earlier soft caps are the hard caps', async () => {
  const dir = stateFolder({
    limits: { caps: { implementers: 4, total: 8 }, pace: { slotDownAbove: 38, slotUpBelow: 24 } },
  })
  const { row: added } = await paceCheck({}, fakeDeps(dir).deps)
  assert.equal(added, '2026-12-12T05:00Z,41.2,2,,3,7,4,8,5.1,high,ahead,down,')
  assert.equal(readLog(dir), `${NEW_HEADER}\n${added}\n`)
  assert.deepEqual(readdirSync(dir).sort(), ['control', 'pace-log.csv'])
})

test('paceCheck: the line names the limits of the bands on and behind, and of low and even', async () => {
  const behind = fakeDeps(stateFolder(), { weighted: 60, usage: { code: 0, json: status(-6.5) } })
  assert.match(
    (await paceCheck({}, behind.deps)).out,
    /window 30\.0 u\/h \(on: 24 to 38\), week -6\.5 points \(behind: below -3\), step up;/,
  )
  const even = fakeDeps(stateFolder(), { weighted: 10, usage: { code: 0, json: status(0) } })
  assert.match(
    (await paceCheck({}, even.deps)).out,
    /window 5\.0 u\/h \(low: below 24\), week 0 points \(even: -3 to 3\), step up;/,
  )
})

test('paceCheck: a dry run gives the line and the row, and writes no file', async () => {
  const dir = stateFolder()
  const result = await paceCheck({ dryRun: true }, fakeDeps(dir).deps)
  assert.equal(result.code, 0)
  assert.match(result.out, /soft caps 20\/20 to 19\/19 \(hard 20\/20\); dry run: no row written\n/)
  assert.equal(result.out.split('\n')[1], result.row)
  assert.equal(existsSync(join(dir, 'pace-log.csv')), false)
})

test('paceCheck: a dry run does not move the earlier header', async () => {
  const dir = stateFolder({ text: log(row(3, 7)) })
  await paceCheck({ dryRun: true }, fakeDeps(dir).deps)
  assert.equal(readLog(dir), log(row(3, 7)))
})

test('paceCheck: a failure of token-log.mjs gives code 2 and no write', async () => {
  for (const tokens of [
    { code: 1, json: { total: { weighted: 1 } } },
    { code: null, json: null },
    { code: 0, json: null },
    { code: 0, json: { total: {} } },
  ]) {
    const dir = stateFolder({ text: log(row(3, 7)) })
    const result = await paceCheck({}, fakeDeps(dir, { tokens }).deps)
    assert.deepEqual(result, { code: 2, out: 'pace-check: token-log.mjs gave no weighted units' })
    assert.equal(readLog(dir), log(row(3, 7)))
  }
})

test('paceCheck: a status with no current report or a failed status gives the week band unknown', async () => {
  for (const usage of [
    { code: 3, json: status(9, true) },
    { code: 1, json: status(9) },
    { code: null, json: null },
    { code: 0, json: null },
  ]) {
    const result = await paceCheck({}, fakeDeps(stateFolder(), { usage }).deps)
    assert.equal(result.row, '2026-12-12T05:00Z,41.2,2,30,19,19,20,20,,high,unknown,down,')
    assert.match(result.out, /, week \(unknown\), step down;/)
  }
})

const badPace = [
  ['slotDownAbove', { slotDownAbove: undefined }],
  ['slotDownAbove', { slotDownAbove: '38' }],
  ['slotUpBelow', { slotUpBelow: undefined }],
  ['slotUpBelow', { slotUpBelow: 39 }],
  ['windowHours', { windowHours: 0 }],
  ['windowHours', { windowHours: 25 }],
  ['windowHours', { windowHours: null }],
  ['weekBandPoints', { weekBandPoints: -1 }],
  ['targetUnitsPerHour', { targetUnitsPerHour: '30' }],
]

test('paceCheck: a value of pace that is not valid gives code 2 and no write', async () => {
  for (const [key, change] of badPace) {
    const dir = stateFolder({ limits: { ...LIMITS, pace: { ...LIMITS.pace, ...change } }, text: log(row(3, 7)) })
    const result = await paceCheck({}, fakeDeps(dir).deps)
    const expected = { code: 2, out: `pace-check: limits.json pace.${key} is not valid` }
    assert.deepEqual(result, expected, JSON.stringify(change) ?? key)
    assert.equal(readLog(dir), log(row(3, 7)))
  }
})

test('paceCheck: a limits.json that is not a JSON object gives code 2 and no write', async () => {
  for (const limits of ['{', '[]', 'null', '7']) {
    const dir = stateFolder({ limits })
    const result = await paceCheck({}, fakeDeps(dir).deps)
    assert.deepEqual(result, { code: 2, out: 'pace-check: limits.json is not a JSON object' }, limits)
    assert.equal(existsSync(join(dir, 'pace-log.csv')), false)
  }
})

test('paceCheck: windowHours sets the start of the window and the division', async () => {
  const dir = stateFolder({ limits: { ...LIMITS, pace: { ...LIMITS.pace, windowHours: 0.5 } } })
  const { calls, deps } = fakeDeps(dir, { weighted: 15 })
  const result = await paceCheck({}, deps)
  assert.equal(calls[0][1][1], '2026-12-12T04:30:42.000Z')
  assert.match(result.row, /^2026-12-12T05:00Z,30\.0,0\.5,30,/)
})

test('paceCheck: a file with the earlier header gets the new header and the new row', async () => {
  const dir = stateFolder({
    limits: { ...LIMITS, caps: { implementers: 4, total: 8 } },
    text: `${OLD_HEADER}\n2026-12-09T21:09Z,39.2,2,21,3,7,5,9,one less, opus\n`,
  })
  const { row: added } = await paceCheck({}, fakeDeps(dir, { weighted: 0, usage: { code: 3, json: null } }).deps)
  assert.equal(readLog(dir), `${NEW_HEADER}\n2026-12-09T21:09Z,39.2,2,21,3,7,5,9,,,,,one less, opus\n${added}\n`)
  assert.equal(added, '2026-12-12T05:00Z,0.0,2,30,4,8,4,8,,low,unknown,up,')
  assert.deepEqual(readdirSync(dir).sort(), ['control', 'pace-log.csv'])
})

test('paceCheck: an unknown header gives code 2 and leaves the file as it is', async () => {
  const dir = stateFolder({ text: 'a,b,c\n' })
  const result = await paceCheck({}, fakeDeps(dir).deps)
  assert.deepEqual(result, { code: 2, out: 'pace-check: pace-log.csv has an unknown header: a,b,c' })
  assert.equal(readLog(dir), 'a,b,c\n')
})

/** One run from `soft` earlier caps. Gives the step and the new soft caps of the row. */
const capsOfRun = async (soft, { weighted = 10, week = 5.1, hard = LIMITS.caps } = {}) => {
  const dir = stateFolder({
    limits: { ...LIMITS, caps: hard },
    text: `${NEW_HEADER}\n2026-12-12T04:00Z,5.0,2,30,${soft},20,20,0,low,ahead,none,\n`,
  })
  const { row: added } = await paceCheck({}, fakeDeps(dir, { weighted, usage: { code: 0, json: status(week) } }).deps)
  const cells = added.split(',')
  return `${cells[11]} ${cells[4]},${cells[5]}`
}

test('paceCheck: a low window with the week ahead raises soft caps of 0/0 to 2/2', async () => {
  assert.equal(await capsOfRun('0,0'), 'none 2,2')
  assert.equal(await capsOfRun('1,5'), 'none 2,5')
})

test('paceCheck: a low window keeps two slots open in each week band', async () => {
  assert.equal(await capsOfRun('0,0', { week: 0 }), 'up 2,2')
  assert.equal(await capsOfRun('0,0', { week: -5 }), 'up 2,2')
  assert.equal(await capsOfRun('0,0', { week: null }), 'up 2,2')
})

test('paceCheck: two slots do not lower higher soft caps or pass the hard caps', async () => {
  assert.equal(await capsOfRun('5,9'), 'none 5,9')
  assert.equal(await capsOfRun('0,0', { hard: { implementers: 1, total: 4 } }), 'none 1,2')
})

test('paceCheck: a window that is not low keeps soft caps of 0/0 with the week ahead', async () => {
  assert.equal(await capsOfRun('0,0', { weighted: 60 }), 'down 0,0')
  assert.equal(await capsOfRun('0,0', { weighted: 90 }), 'down 0,0')
})

/** Runs the command with each path of the run in one fixture folder. */
const runCommand = (dir, args = []) => {
  mkdirSync(join(dir, 'home', '.claude', 'projects'), { recursive: true })
  return spawnSync(process.execPath, [join(import.meta.dirname, 'pace-check.mjs'), ...args], {
    encoding: 'utf8',
    timeout: 20_000,
    killSignal: 'SIGKILL',
    env: {
      ...process.env,
      HOME: join(dir, 'home'),
      WISHEM_STATE_DIR: dir,
      WISHEM_UTILIZATION_FILE: join(dir, 'utilization.csv'),
      WISHEM_NOW: undefined,
    },
  })
}

test('the command measures, prints one line, and writes the log', { timeout: 40_000 }, () => {
  const dir = stateFolder()
  const run = runCommand(dir, ['--note', 'first run'])
  assert.equal(run.stderr, '')
  assert.equal(run.status, 0)
  assert.match(
    run.stdout,
    /^pace check \d{4}-\d\d-\d\dT\d\d:\d\dZ: window 0\.0 u\/h \(low: below 24\), week \(unknown\), step up; soft caps 20\/20 to 20\/20 \(hard 20\/20\)\n$/,
  )
  const lines = readLog(dir).split('\n')
  assert.equal(lines[0], NEW_HEADER)
  assert.match(lines[1], /^[^,]+,0\.0,2,30,20,20,20,20,,low,unknown,up,first run$/)
  assert.equal(lines.length, 3)
})

test('the command ends with code 2 and one line on stderr for a fault or a bad argument', { timeout: 40_000 }, () => {
  const dir = stateFolder({ text: 'a,b,c\n' })
  const fault = runCommand(dir)
  assert.deepEqual(
    [fault.status, fault.stdout, fault.stderr],
    [2, '', 'pace-check: pace-log.csv has an unknown header: a,b,c\n'],
  )
  const argument = runCommand(dir, ['--dryrun'])
  assert.deepEqual(
    [argument.status, argument.stdout, argument.stderr],
    [2, '', 'usage: node pace-check.mjs [--dry-run] [--note <text>]\n'],
  )
  assert.equal(readLog(dir), 'a,b,c\n')
})

const RECENT = `${NEW_HEADER}\n2026-12-12T03:00Z,30.0,2,30,20,20,20,20,0,on,even,none,\n2026-12-12T04:30Z,30.0,2,30,20,20,20,20,0,on,even,none,\n`

test('paceCheck: a live run within 60 minutes of the last row changes no cap and names the last run', async () => {
  const dir = stateFolder({ text: RECENT })
  const { calls, deps } = fakeDeps(dir)
  const result = await paceCheck({}, deps)
  assert.deepEqual(result, {
    code: 0,
    out: 'pace check skipped: the last live run was at 2026-12-12T04:30Z, less than 60 minutes before 2026-12-12T05:00Z; no cap changed',
  })
  assert.equal(readLog(dir), RECENT)
  assert.deepEqual(calls, [])
})

test('paceCheck: a live run 60 minutes after the last row writes a row', async () => {
  const dir = stateFolder({ text: `${NEW_HEADER}\n2026-12-12T04:00Z,30.0,2,30,20,20,20,20,0,on,even,none,\n` })
  const result = await paceCheck({}, fakeDeps(dir).deps)
  assert.ok(result.row)
  assert.equal(readLog(dir).split('\n').length, 4)
})

test('paceCheck: a dry run within 60 minutes of the last row is not blocked and writes no file', async () => {
  const dir = stateFolder({ text: RECENT })
  const result = await paceCheck({ dryRun: true }, fakeDeps(dir).deps)
  assert.match(result.out, /dry run: no row written/)
  assert.equal(readLog(dir), RECENT)
})

test('the command exits 0 and prints the guard text for a second run within the hour', { timeout: 40_000 }, () => {
  const dir = stateFolder()
  assert.equal(runCommand(dir).status, 0)
  const second = runCommand(dir)
  assert.equal(second.status, 0)
  assert.match(second.stdout, /^pace check skipped: the last live run was at \d{4}-.*no cap changed\n$/)
  assert.equal(readLog(dir).split('\n').length, 3)
})
