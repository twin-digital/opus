// Samples the resources of this container (cgroup v2) once a minute and appends one CSV line to resources.csv.
// A log whose header is the start of HEADER gets the added columns when the logger starts, with empty cells in its rows.
// Stop a running logger before you start one with more columns: its lines do not fit the new header.
import {
  appendFileSync,
  existsSync,
  mkdirSync,
  readFileSync,
  readdirSync,
  statfsSync,
  renameSync,
  statSync,
  writeFileSync,
} from 'node:fs'
import { constants } from 'node:os'
import { dirname, join } from 'node:path'
import { slotLockNames } from './limits.mjs'
import { STATE_DIR as dir } from './state-dir.mjs'

const out = join(dir, 'resources.csv')
// The reason of each stop goes to resource-log.out: a signal, or the error.
const reason = (text) => {
  try {
    appendFileSync(join(dir, 'resource-log.out'), `${new Date().toISOString()} resource-log stopped: ${text}\n`)
  } catch {}
}
for (const signal of ['SIGTERM', 'SIGINT', 'SIGHUP']) {
  process.on(signal, () => {
    reason(signal)
    process.exit(128 + constants.signals[signal])
  })
}
const onFault = (error) => {
  reason(
    `error: ${String(error.stack ?? error)
      .split('\n')
      .slice(0, 2)
      .join(' ')}`,
  )
  process.exit(1)
}
process.on('uncaughtException', onFault)
process.on('unhandledRejection', onFault)
// WISHEM_CGROUP_DIR sets the cgroup folder. Only a test sets it.
const CG = process.env.WISHEM_CGROUP_DIR || '/sys/fs/cgroup'
// WISHEM_LOCK_DIR sets the folder of the lock files (default /tmp), as for heavy.mjs. Only a test sets it.
const LOCKS = slotLockNames().map((name) => join(process.env.WISHEM_LOCK_DIR || '/tmp', name))
const HEAVY = /vitest|tsc|eslint|turbo|tsdown|playwright|godot|docker/
const intervalMs = Number(process.argv[2] ?? 60000)
if (!(Number.isFinite(intervalMs) && intervalMs > 0)) {
  console.error('Usage: node resource-log.mjs [interval-ms]  (interval-ms: a positive number, default 60000)')
  process.exit(2)
}
const MB = 1024 * 1024
const GB = 1024 * MB
// WISHEM_DISK_DIR sets the folder whose file system the disk columns give. Only a test sets it.
const DISK_DIR = process.env.WISHEM_DISK_DIR || '/workspace'
const disk = () => {
  const { blocks, bfree, bavail, bsize } = statfsSync(DISK_DIR)
  const used = ((blocks - bfree) * bsize) / GB
  const avail = (bavail * bsize) / GB
  return [used.toFixed(1), avail.toFixed(1), ((100 * used) / (used + avail)).toFixed(1)]
}
// Add a column only at the end: readers use the names or the positions of the columns.
const HEADER =
  'time,mem_mb,mem_max_mb,mem_pct,anon_mb,file_mb,swap_mb,cpu_cores_used,cpu_quota_cores,cpu_pct,throttled_pct,mem_psi_some10,cpu_psi_some10,mem_max_events,oom_kills,heavy_lock_held,heavy_procs,node_procs,cpu_psi_some60,cpu_psi_full60,mem_psi_some60,mem_psi_full60,disk_used_gb,disk_avail_gb,disk_pct'

if (!existsSync(out)) {
  if (!existsSync(dir) && !existsSync(dirname(dir))) {
    console.error(`resource-log: the folder ${dirname(dir)} does not exist`)
    process.exit(1)
  }
  mkdirSync(dir, { recursive: true })
  appendFileSync(out, `${HEADER}\n`)
}

const [oldHeader, ...oldRows] = readFileSync(out, 'utf8').split('\n').filter(Boolean)
if (HEADER.startsWith(`${oldHeader},`)) {
  const width = oldHeader.split(',').length
  const added = ','.repeat(HEADER.split(',').length - width)
  const rows = oldRows.map((row) => (row.split(',').length === width ? `${row}${added}` : row))
  writeFileSync(`${out}.tmp`, [HEADER, ...rows, ''].join('\n'))
  renameSync(`${out}.tmp`, out)
}

const read = (name) => readFileSync(join(CG, name), 'utf8').trim()
const keyed = (name) =>
  Object.fromEntries(
    read(name)
      .split('\n')
      .map((line) => line.split(' '))
      .map(([k, v]) => [k, Number(v)]),
  )
const psi = (name, kind, window) => {
  const line = read(name)
    .split('\n')
    .find((entry) => entry.startsWith(`${kind} `))
  return new RegExp(`${window}=([\\d.]+)`).exec(line ?? '')?.[1] ?? ''
}
const limit = (value) => (value === 'max' ? Number.NaN : Number(value))

// Number of heavy slots in use.
const lockHeld = () => {
  const locks = readFileSync('/proc/locks', 'utf8').split('\n')
  return LOCKS.filter((lock) => {
    if (!existsSync(lock)) return false
    const inode = statSync(lock).ino
    return locks.some((line) => !line.includes('->') && line.split(/\s+/).some((field) => field.endsWith(`:${inode}`)))
  }).length
}

const processes = () => {
  let heavy = 0
  let node = 0
  for (const pid of readdirSync('/proc')) {
    if (!/^\d+$/.test(pid)) continue
    let cmd = ''
    try {
      cmd = readFileSync(`/proc/${pid}/cmdline`, 'utf8').replaceAll('\0', ' ')
    } catch {
      continue
    }
    if (/(^|\/)node /.test(cmd)) node++
    if (HEAVY.test(cmd)) heavy++
  }
  return { heavy, node }
}

const cpuSnapshot = () => ({ at: Date.now(), ...keyed('cpu.stat') })
const maxEvents = () => keyed('memory.events').max

let last = cpuSnapshot()
let lastMaxEvents = maxEvents()
const sample = () => {
  const now = cpuSnapshot()
  const elapsedUsec = (now.at - last.at) * 1000
  const coresUsed = elapsedUsec > 0 ? (now.usage_usec - last.usage_usec) / elapsedUsec : 0
  const periods = now.nr_periods - last.nr_periods
  const throttled = periods > 0 ? (100 * (now.nr_throttled - last.nr_throttled)) / periods : 0
  last = now

  const [quota, period] = read('cpu.max').split(' ')
  const quotaCores = limit(quota) / Number(period)
  const mem = Number(read('memory.current'))
  const memMax = limit(read('memory.max'))
  const stat = keyed('memory.stat')
  const events = maxEvents()
  const { heavy, node } = processes()

  appendFileSync(
    out,
    [
      new Date().toISOString(),
      (mem / MB).toFixed(0),
      (memMax / MB).toFixed(0),
      ((100 * mem) / memMax).toFixed(1),
      (stat.anon / MB).toFixed(0),
      (stat.file / MB).toFixed(0),
      (Number(read('memory.swap.current')) / MB).toFixed(0),
      coresUsed.toFixed(2),
      quotaCores.toFixed(1),
      ((100 * coresUsed) / quotaCores).toFixed(1),
      throttled.toFixed(1),
      psi('memory.pressure', 'some', 'avg10'),
      psi('cpu.pressure', 'some', 'avg10'),
      events - lastMaxEvents,
      keyed('memory.events').oom_kill,
      lockHeld(),
      heavy,
      node,
      psi('cpu.pressure', 'some', 'avg60'),
      psi('cpu.pressure', 'full', 'avg60'),
      psi('memory.pressure', 'some', 'avg60'),
      psi('memory.pressure', 'full', 'avg60'),
      ...disk(),
    ].join(',') + '\n',
  )
  lastMaxEvents = events
}

setInterval(sample, intervalMs)
setTimeout(sample, 5000)
