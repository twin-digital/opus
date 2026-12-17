// Usage: node --test resource-log.test.mjs
import assert from 'node:assert/strict'
import { spawn, spawnSync } from 'node:child_process'
import { existsSync, mkdtempSync, statfsSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { after, test } from 'node:test'
import { slotLockNames } from './limits.mjs'

const script = join(import.meta.dirname, 'resource-log.mjs')
const base = mkdtempSync(join(tmpdir(), 'resource-log-test-'))
const started = []
after(() => {
  for (const child of started) child.kill('SIGKILL')
  rmSync(base, { recursive: true, force: true })
})

const OLD_HEADER =
  'time,mem_mb,mem_max_mb,mem_pct,anon_mb,file_mb,swap_mb,cpu_cores_used,cpu_quota_cores,cpu_pct,throttled_pct,mem_psi_some10,cpu_psi_some10,mem_max_events,oom_kills,heavy_lock_held,heavy_procs,node_procs'
const DISK = ['disk_used_gb', 'disk_avail_gb', 'disk_pct']
const ADDED = ['cpu_psi_some60', 'cpu_psi_full60', 'mem_psi_some60', 'mem_psi_full60', ...DISK]
const OLD_ROW = '2026-11-28T03:33:02.646Z,10234,10240,99.9,8209,944,0,7.27,8.0,90.9,49.0,0.00,4.28,420,0,1,10,36'

/** Runs the logger until its first sample, and gives the lines of the log. */
const firstSample = async (before, env = {}) => {
  const state = mkdtempSync(join(base, 'state-'))
  const log = join(state, 'resources.csv')
  if (before !== undefined) writeFileSync(log, before)
  const child = spawn(process.execPath, [script], {
    env: { ...process.env, WISHEM_STATE_DIR: state, ...env },
    stdio: 'inherit',
  })
  started.push(child)
  const count = before === undefined ? 2 : before.trim().split('\n').length + 1
  const end = Date.now() + 20_000
  let lines = []
  while (lines.length < count && Date.now() < end) {
    await new Promise((resolve) => setTimeout(resolve, 200))
    try {
      lines = readFileSync(log, 'utf8').trim().split('\n')
    } catch {
      // The logger has not written the file.
    }
  }
  child.kill('SIGKILL')
  assert.equal(lines.length, count)
  return lines
}

test('a new log has the avg60 and disk columns at its end, with a value in each', async () => {
  const [header, row] = await firstSample()
  assert.equal(header, `${OLD_HEADER},${ADDED.join(',')}`)
  const cells = row.split(',')
  assert.equal(cells.length, header.split(',').length)
  for (const cell of cells.slice(-ADDED.length)) assert.match(cell, /^\d+\.\d$|^\d+\.\d\d$/)
})

test('a log with the header that has no avg60 and disk columns gets them, and keeps its rows', async () => {
  const [header, old, added] = await firstSample(`${OLD_HEADER}\n${OLD_ROW}\n`)
  assert.equal(header, `${OLD_HEADER},${ADDED.join(',')}`)
  assert.equal(old, `${OLD_ROW},,,,,,,`)
  assert.equal(added.split(',').length, header.split(',').length)
})

test('each pressure column holds the value of its file, line, and window', async () => {
  const cgroup = mkdtempSync(join(base, 'cgroup-'))
  const pressure = (first) =>
    [
      `some avg10=${first}.10 avg60=${first}.60 avg300=0.00 total=0`,
      `full avg10=${first + 1}.10 avg60=${first + 1}.60 avg300=0.00 total=0`,
    ].join('\n')
  for (const [name, text] of Object.entries({
    'cpu.max': '100000 100000',
    'cpu.stat': 'usage_usec 0\nnr_periods 0\nnr_throttled 0',
    'cpu.pressure': pressure(1),
    'memory.current': '0',
    'memory.max': '1048576',
    'memory.stat': 'anon 0\nfile 0',
    'memory.swap.current': '0',
    'memory.events': 'max 0\noom_kill 0',
    'memory.pressure': pressure(3),
  })) {
    writeFileSync(join(cgroup, name), `${text}\n`)
  }
  const [header, row] = await firstSample(undefined, { WISHEM_CGROUP_DIR: cgroup })
  const cells = row.split(',')
  const pressureCells = header
    .split(',')
    .flatMap((name, index) => (name.includes('_psi_') ? [[name, cells[index]]] : []))
  assert.deepEqual(Object.fromEntries(pressureCells), {
    mem_psi_some10: '3.10',
    cpu_psi_some10: '1.10',
    cpu_psi_some60: '1.60',
    cpu_psi_full60: '2.60',
    mem_psi_some60: '3.60',
    mem_psi_full60: '4.60',
  })
})

test('the disk columns give the used, the available, and the percent of the file system of the disk folder', async () => {
  const folder = mkdtempSync(join(base, 'disk-'))
  const [header, row] = await firstSample(undefined, { WISHEM_DISK_DIR: folder })
  const cells = row.split(',')
  const cell = (name) => cells[header.split(',').indexOf(name)]
  assert.deepEqual(header.split(',').slice(-3), DISK)
  const GB = 1024 ** 3
  const { blocks, bfree, bavail, bsize } = statfsSync(folder)
  const used = Number(cell('disk_used_gb'))
  const avail = Number(cell('disk_avail_gb'))
  const pct = Number(cell('disk_pct'))
  for (const name of DISK) assert.match(cell(name), /^\d+\.\d$/, name)
  assert.ok(Math.abs(used - (blocks - bfree) * (bsize / GB)) < 1, 'used')
  assert.ok(Math.abs(avail - bavail * (bsize / GB)) < 1, 'avail')
  assert.ok(Math.abs(pct - (100 * used) / (used + avail)) < 0.5, 'pct')
})

/** Starts the logger, waits for its log file, and returns the child, the state folder, and the exit promise. */
const startLogger = async (env = {}) => {
  const state = mkdtempSync(join(base, 'state-'))
  const child = spawn(process.execPath, [script], {
    env: { ...process.env, WISHEM_STATE_DIR: state, ...env },
    stdio: 'ignore',
  })
  started.push(child)
  const exit = new Promise((resolve) => child.on('exit', (code, signal) => resolve({ code, signal })))
  const end = Date.now() + 20_000
  while (!existsSync(join(state, 'resources.csv')) && Date.now() < end)
    await new Promise((resolve) => setTimeout(resolve, 50))
  return { child, exit, out: join(state, 'resource-log.out') }
}

test('a signal that stops the logger gives its name in resource-log.out', async () => {
  const { child, exit, out } = await startLogger()
  child.kill('SIGTERM')
  const result = await Promise.race([exit, new Promise((_, no) => setTimeout(() => no(new Error('no exit')), 15_000))])
  assert.notEqual(result.signal, 'SIGKILL')
  assert.equal(result.code, 143)
  assert.match(readFileSync(out, 'utf8'), /^\S+ resource-log stopped: SIGTERM$/m)
})

test('an error that stops the logger gives its message in resource-log.out', async () => {
  const cgroup = mkdtempSync(join(base, 'cgroup-'))
  const { exit, out } = await startLogger({ WISHEM_CGROUP_DIR: cgroup })
  const result = await Promise.race([exit, new Promise((_, no) => setTimeout(() => no(new Error('no exit')), 15_000))])
  assert.notEqual(result.code, 0)
  assert.match(readFileSync(out, 'utf8'), /^\S+ resource-log stopped: error: .*cpu\.stat/m)
})

test('heavy_lock_held counts the held locks of slots above 4', async () => {
  const lockDir = mkdtempSync(join(base, 'locks-'))
  const holders = []
  try {
    for (const name of [slotLockNames()[4], slotLockNames()[9]]) {
      const ready = join(lockDir, `${name}.ready`)
      const holder = spawn('flock', [join(lockDir, name), 'sh', '-c', `touch ${ready}; sleep 60`], {
        detached: true,
        stdio: 'ignore',
      })
      holders.push(holder)
      const end = Date.now() + 10_000
      while (!existsSync(ready) && Date.now() < end) await new Promise((resolve) => setTimeout(resolve, 50))
      assert.ok(existsSync(ready), `${name} is held`)
    }
    const [header, row] = await firstSample(undefined, { WISHEM_LOCK_DIR: lockDir })
    assert.equal(row.split(',')[header.split(',').indexOf('heavy_lock_held')], '2')
  } finally {
    for (const holder of holders) {
      try {
        process.kill(-holder.pid, 'SIGKILL')
      } catch {
        // The holder has ended.
      }
    }
  }
})

test('an argument that is not a positive number starts no logger and writes no row', () => {
  const before = `${OLD_HEADER}\n${OLD_ROW}\n`
  for (const argument of ['--help', 'abc', '', '0', '-1', 'NaN', 'Infinity']) {
    const state = mkdtempSync(join(base, 'state-'))
    const log = join(state, 'resources.csv')
    writeFileSync(log, before)
    // A logger that starts is killed at the timeout, and then its status is null.
    const result = spawnSync(process.execPath, [script, argument], {
      env: { ...process.env, WISHEM_STATE_DIR: state },
      encoding: 'utf8',
      timeout: 10_000,
      killSignal: 'SIGKILL',
    })
    assert.equal(result.status, 2, `exit code for '${argument}'`)
    assert.match(result.stderr, /^Usage: node resource-log\.mjs \[interval-ms\]/)
    assert.equal(readFileSync(log, 'utf8'), before)
  }
})
