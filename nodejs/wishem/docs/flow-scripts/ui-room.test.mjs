// Usage: node --test ui-room.test.mjs
import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { hostname } from 'node:os'
import { join, resolve } from 'node:path'
import { test } from 'node:test'
import { DEFAULT_LIMITS } from './limits.mjs'
import { PREFIX, ROOM_EXIT, browserContainer, uiRoom } from './ui-room.mjs'

const NOW = Date.parse('2026-12-12T04:12:00.000Z')
const HEADER = 'time,mem_total_mb,used_mb,mem_pct,playwright,source'
const at = (ageMinutes, now = NOW) => new Date(now - ageMinutes * 60_000).toISOString()
const row = (pct, ageMinutes = 1, now = NOW) => `${at(ageMinutes, now)},3914,600,${pct},9,live`
const csvOf = (...rows) => [HEADER, ...rows].join('\n') + '\n'
const containers = (count) => Array.from({ length: count }, (_, i) => `${PREFIX}${i}`)
const room = (input) =>
  uiRoom({ names: containers(1), csv: csvOf(row('37.8')), limits: DEFAULT_LIMITS, now: NOW, ...input })

test('room gives the count, the memory, and both limits in one line', () => {
  assert.deepEqual(room(), {
    ok: true,
    reasons: [],
    count: 1,
    memPct: 37.8,
    line: 'UI-ROOM yes: 1 Playwright containers (cap 4), mem_pct 37.8 (limit 75)',
  })
})

test('as many containers as caps.uiRuns refuse the start', () => {
  const result = room({ names: containers(4) })
  assert.equal(result.ok, false)
  assert.deepEqual(result.reasons, ['4 Playwright containers run (cap 4)'])
  assert.equal(result.line, 'UI-ROOM no: 4 Playwright containers run (cap 4)')
  assert.equal(room({ names: containers(3) }).ok, true)
})

test('the cap is caps.uiRuns of the limits', () => {
  const limits = { ...DEFAULT_LIMITS, caps: { ...DEFAULT_LIMITS.caps, uiRuns: 2 } }
  assert.deepEqual(room({ names: containers(2), limits }).reasons, ['2 Playwright containers run (cap 2)'])
})

test('the own containers of the caller do not count', () => {
  const result = room({ names: containers(4), own: [`${PREFIX}2`] })
  assert.equal(result.ok, true)
  assert.equal(result.count, 3)
})

test('a driver container counts, and a container with a different name does not', () => {
  const names = [`${PREFIX}driver-a`, 'wishem-hub', 'other-wishem-playwright-a', 'wishem-playwright', '']
  assert.equal(room({ names }).count, 1)
})

test('a memory above the limit refuses the start and gives the time of the row', () => {
  const result = room({ csv: csvOf(row('81.2')) })
  assert.equal(result.ok, false)
  assert.equal(result.memPct, 81.2)
  assert.deepEqual(result.reasons, [`docker host mem_pct 81.2 above 75 at ${at(1)}`])
})

test('a memory at the limit is room', () => {
  const result = room({ names: containers(2), csv: csvOf(row('75.0')) })
  assert.equal(result.line, 'UI-ROOM yes: 2 Playwright containers (cap 4), mem_pct 75.0 (limit 75)')
})

test('only the newest row counts', () => {
  assert.equal(room({ csv: csvOf(row('99.0', 2), row('20.0')) }).ok, true)
  assert.equal(room({ csv: csvOf(row('20.0', 2), row('99.0')) + '\n' }).ok, false)
})

test('a row older than stops.maxLogAgeMinutes refuses the start', () => {
  const result = room({ csv: csvOf(row('37.8', 10)) })
  assert.deepEqual(result.reasons, ['the newest row of docker-host.csv is 10 min old (limit 3)'])
  assert.equal(room({ csv: csvOf(row('37.8', 3)) }).ok, true)
})

test('a missing file and a file with no data row refuse the start', () => {
  for (const csv of [undefined, '', `${HEADER}\n`])
    assert.deepEqual(room({ csv }).reasons, ['docker-host.csv has no row'], `csv ${JSON.stringify(csv)}`)
})

test('a row with no number in mem_pct refuses the start', () => {
  for (const pct of ['', 'n/a'])
    assert.deepEqual(room({ csv: csvOf(row(pct)) }).reasons, ['the newest row of docker-host.csv has no mem_pct'])
})

test('a row with a time that is not valid counts as old', () => {
  const result = room({ csv: csvOf('soon,3914,600,20.0,0,live') })
  assert.deepEqual(result.reasons, ['the newest row of docker-host.csv is NaN min old (limit 3)'])
})

test('the columns are found by their names', () => {
  const csv = `mem_pct,source,time\n81.2,live,${at(1)}\n`
  assert.deepEqual(room({ csv }).reasons, [`docker host mem_pct 81.2 above 75 at ${at(1)}`])
})

test('a docker error refuses the start', () => {
  const result = room({ names: new Error('Cannot connect to the Docker daemon') })
  assert.equal(result.ok, false)
  assert.equal(result.count, undefined)
  assert.deepEqual(result.reasons, ['docker ps failed: Cannot connect to the Docker daemon'])
})

test('the line holds each reason that applies', () => {
  const result = room({ names: containers(5), csv: csvOf(row('90.0')) })
  assert.equal(
    result.line,
    `UI-ROOM no: 5 Playwright containers run (cap 4); docker host mem_pct 90.0 above 75 at ${at(1)}`,
  )
})

test('browserContainer gives the name that browser-server.ts gives', () => {
  const hash = createHash('sha1').update(`${hostname()}:/work/p`).digest('hex').slice(0, 8)
  assert.equal(browserContainer('/work/p'), `wishem-playwright-${hash}`)
  assert.equal(ROOM_EXIT, 75)
})

const SCRIPT = join(import.meta.dirname, 'ui-room.mjs')
const PRINT = (names) => names.map((name) => `echo '${name}'`).join('\n') || ':'

/** A state folder and a `PATH` folder in `.superpowers/`. `docker` is the body of the fake `docker`, if any. */
const world = (t, { docker = PRINT(containers(1)), pct = '37.8', limits } = {}) => {
  mkdirSync('.superpowers', { recursive: true })
  const dir = resolve(mkdtempSync(join('.superpowers', 'ui-room-test-')))
  t.after(() => rmSync(dir, { recursive: true, force: true }))
  mkdirSync(join(dir, 'bin'))
  mkdirSync(join(dir, 'control'))
  if (limits !== undefined) writeFileSync(join(dir, 'control/limits.json'), JSON.stringify(limits))
  writeFileSync(join(dir, 'docker-host.csv'), csvOf(row(pct, 0, Date.now())))
  if (docker !== null) {
    const guard = '[ "$*" = "ps --format {{.Names}}" ] || exit 9'
    writeFileSync(join(dir, 'bin/docker'), `#!/bin/sh\n${guard}\n${docker}\n`, { mode: 0o755 })
  }
  const cli = (...args) => {
    const env = { ...process.env, PATH: join(dir, 'bin'), WISHEM_STATE_DIR: dir }
    const result = spawnSync(process.execPath, [SCRIPT, ...args], { encoding: 'utf8', env, timeout: 10_000 })
    return { code: result.status, out: result.stdout, err: result.stderr }
  }
  return { cli }
}
const LIMIT = { timeout: 60_000 }

test('check prints one line and exits 0 when there is room', LIMIT, (t) => {
  assert.deepEqual(world(t).cli('check'), {
    code: 0,
    out: 'UI-ROOM yes: 1 Playwright containers (cap 4), mem_pct 37.8 (limit 75)\n',
    err: '',
  })
})

test('check exits 75 with one line when there is no room', LIMIT, (t) => {
  const result = world(t, { docker: PRINT(containers(4)) }).cli('check')
  assert.deepEqual(result, { code: 75, out: 'UI-ROOM no: 4 Playwright containers run (cap 4)\n', err: '' })
})

test('check does not count each --own container', LIMIT, (t) => {
  const { cli } = world(t, { docker: PRINT(containers(5)) })
  const result = cli('check', '--own', `${PREFIX}0`, '--own', `${PREFIX}1`)
  assert.equal(result.code, 0, result.out)
  assert.match(result.out, /^UI-ROOM yes: 3 Playwright containers/)
})

test('a usage error exits 2 with no line on stdout', LIMIT, (t) => {
  const { cli } = world(t)
  for (const args of [
    ['check', '--own'],
    ['check', '--own', '--own'],
  ])
    assert.deepEqual(cli(...args), { code: 2, out: '', err: 'ui-room: --own needs a container name\n' })
  for (const args of [[], ['status'], ['check', '--all']])
    assert.deepEqual(cli(...args), { code: 2, out: '', err: 'usage: node ui-room.mjs check [--own <name>]...\n' })
})

test('a docker that ends with an error refuses with its first line', LIMIT, (t) => {
  const docker = "echo 'Cannot connect to the Docker daemon' >&2\necho 'second line' >&2\nexit 1"
  const result = world(t, { docker }).cli('check')
  assert.equal(result.code, 75)
  assert.equal(result.out, 'UI-ROOM no: docker ps failed: Cannot connect to the Docker daemon\n')
})

test('a computer with no docker command refuses', LIMIT, (t) => {
  const result = world(t, { docker: null }).cli('check')
  assert.equal(result.code, 75)
  assert.match(result.out, /^UI-ROOM no: docker ps failed: .*ENOENT\n$/)
})

test('check reads the limits of control/limits.json', LIMIT, (t) => {
  assert.equal(world(t, { pct: '80.0' }).cli('check').code, 75)
  const result = world(t, { pct: '80.0', limits: { stops: { dockerMemPct: 85 } } }).cli('check')
  assert.equal(result.out, 'UI-ROOM yes: 1 Playwright containers (cap 4), mem_pct 80.0 (limit 85)\n')
})
