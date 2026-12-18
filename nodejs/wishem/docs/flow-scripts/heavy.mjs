// Usage: node heavy.mjs <command> [<argument>...]
// Runs a heavy command (lint, type check, test, build) in a free slot. After 140 seconds it sends SIGTERM to the process
// group of the command, and after 10 more seconds SIGKILL. A run that the time limit ends exits 124.
// Under heavy.mjs the 10 seconds apply. The 15 seconds of `CHILD_GRACE_MS` in browser-server.ts do not fire.
// When the command ends, each process that the run started and that is still alive (also a process that left the
// process group) gets SIGTERM, and after the same wait of 10 seconds SIGKILL. Such a process holds a port or the lock.
// The run adds its ID to the list in the variable WISHEM_HEAVY_RUN, which a child process inherits. A nested run keeps
// the IDs of the outer runs, so the sweep of an outer run also ends the leftovers of an inner run.
// The number of slots: `heavySlots` of /workspace/.agent/wishem/control/limits.json is the maximum, and the file
// /workspace/.agent/wishem/heavy-slots can give a lower number. With no `heavySlots`, the file applies (default 2, at most 10).
// Sets TURBO_CONCURRENCY from /workspace/.agent/wishem/turbo-concurrency (default 4, at most 8), if it is not set.
// Sets VITEST_MAX_WORKERS to the CPU count divided by the number of slots, rounded down, at least 1 and at most 8, if it is not set.
// A command with --maxWorkers or --no-file-parallelism gets no limit from this script, except a light run (below).
// A light run takes a light lane, not a slot. Its command has exactly this form (see isLightRun):
// `[env K=V...] [timeout N] [pnpm [--filter <package>] exec | npx] vitest run [-t, --reporter, --bail=N, --silent,
// --coverage, --maxWorkers 1|2] <one existing test file>`. Each other command takes a slot.
// A light run gets VITEST_MAX_WORKERS 2, or the caller value when it is 1 or 2. There are LIGHT_LANES (3) light locks.
// When the processes of the cgroup hold more than LIGHT_MEMORY_PCT (80) percent of its memory, the run takes a slot.
// The log shows the slot `light`, or `light-busy` when no lane was free.
// A slot run that starts turbo (or a root pnpm script that starts turbo) gets `--concurrency=<n>` before `--`, unless it has its own: `testWorkers` of limits.json, or 1
// when a task is lint or typecheck. With no `testWorkers`, the command gets no flag.
// A request that finds each slot (or light lane) busy, or the anon memory at or above `stops.anonPct` of limits.json, waits in a
// queue, first in, first out, at most QUEUE_WAIT_MS (100 seconds). Only the first request of the queue tries a slot, and it checks
// the anon memory before each try. When the limit ends, it exits 75 with no run. With the default limits, one call lasts at most 250 seconds (100 + 140 + 10), except for a unit-test part (below).
// A full test suite of a package (a test task or `vitest` with no named test file) waits while the `cpu_pct` of the last
// row of resources.csv is above CPU_STOP_PCT (85) percent. The row must be at most CPU_ROW_AGE_MS (180 seconds) old; with no
// fresh row there is no wait. The request waits before it joins the queue, so a run of named files can start first.
// The CPU wait and the queue wait share one deadline of QUEUE_WAIT_MS from the start. At the deadline the call exits 75 with no run
// and logs the slot `cpu-busy`. A run with a named test file (also `file:12`), `--grep`, or `--project` is not a full test suite.
// A retry gets a new ticket at the end of the queue. A unit-test part with WISHEM_HEAVY_PLACE=<hex key> keeps its place instead:
// the file wishem-place-<key> in the folder of the locks holds the time of its first ticket. A call with the same key within
// 5 minutes of the last call reuses that time. While the unit lock is free, a later unit-test part waits for such a place. A ticket file in WISHEM_LOCK_DIR marks each waiting request;
// a ticket of a process that ended is ignored.
// A unit-test part of check-change.mjs sets WISHEM_HEAVY_UNIT=1. Its time limit is 540 seconds, not 140 seconds, and it
// holds the lock wishem-unit.lock together with its slot, so one such part runs on the machine at a time. A second one
// waits in the queue. While that lock is held, the queue skips the tickets of unit-test parts. The command does not get
// the variable. The kernel releases the lock when the processes of the run end.
// WISHEM_LOCK_DIR sets the folder of the lock files (default /tmp). Only a test sets it.
// WISHEM_HEAVY_WAIT_MS sets the queue limit in milliseconds (at least 1000). check-change.mjs and finish-change.mjs set it; a test sets it.
// WISHEM_HEAVY_CPU_WAIT_MARK is the path of a file that the run creates when it first waits for the CPU. Only a test sets it.
// WISHEM_HEAVY_TIMEOUT_MS and WISHEM_HEAVY_KILL_MS set the two waits (default 140000 and 10000). A test sets them.
// A UI test run with a long wait sets WISHEM_HEAVY_TIMEOUT_MS (see ../flow/limits.md).
// A UI run (`test:ui`, `test:ui:update`, `playwright test`, or a shell string with one) with no spec file, no --grep (-g), and
// no --project is a full UI run. It runs only through check-change.mjs (the gate and the sweep): it sets WISHEM_UI_GATE=1 for each part.
// Any other call exits 2 with no run and no slot, and logs the slot `refused`.
// Each call appends one line to /workspace/.agent/wishem/heavy-log.csv. A run whose time limit timer fired more than
// 30 seconds late (the host stopped) has its run_ms reduced by the delay, and one more line with the slot `stopped` and the delay as run_ms.
import { spawn, spawnSync } from 'node:child_process'
import { randomBytes } from 'node:crypto'
import {
  appendFileSync,
  existsSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  rmSync,
  statSync,
  writeFileSync,
} from 'node:fs'
import { availableParallelism } from 'node:os'
import { dirname, join } from 'node:path'
import { heavySlotCount, heavyTimeoutMs, loadLimits, limitsFile, slotLockNames, testWorkerCount } from './limits.mjs'
import { STATE_DIR as STATE } from './state-dir.mjs'

const LOG = join(STATE, 'heavy-log.csv')
const TURBO_FILE = join(STATE, 'turbo-concurrency')
const LOCK_DIR = process.env.WISHEM_LOCK_DIR || '/tmp'
export const ALL_SLOTS = slotLockNames().map((name) => join(LOCK_DIR, name))
const BUSY = 201
const UNIT = process.env.WISHEM_HEAVY_UNIT === '1'
const UNIT_LOCK = join(LOCK_DIR, 'wishem-unit.lock')
export const QUEUE_WAIT_MS = 100_000
/** A place of a unit-test part that waits across calls ends after this time with no call. */
export const PLACE_TTL_MS = 300_000
const WAIT_OVERRIDE = Number(process.env.WISHEM_HEAVY_WAIT_MS)
const QUEUE_LIMIT_MS = Number.isInteger(WAIT_OVERRIDE) && WAIT_OVERRIDE >= 1000 ? WAIT_OVERRIDE : QUEUE_WAIT_MS
const POLL_MS = 500

const command = process.argv.slice(2)
const LIGHT_WORKERS = 2
// The light lane: LIGHT_LANES runs at one time, and none above LIGHT_MEMORY_PCT percent of the memory of the cgroup.
const LIGHT_LANES = 3
const LIGHT_MEMORY_PCT = 80
const CGROUP_DIR = process.env.WISHEM_CGROUP_DIR || '/sys/fs/cgroup'
const TEST_FILE = /^(?:.*\/)?[^./][^/]*\.(test|spec)\.[cm]?[jt]sx?$/
const WORD = /^[\w@:.=%,+-]+$/
const PACKAGE = /^@?[\w-]+(\/[\w-]+)?$/

/** Gives the directory of the workspace package with this name, or undefined. */
const packageDir = (name) => {
  let root = process.cwd()
  while (!existsSync(join(root, 'pnpm-workspace.yaml')) && dirname(root) !== root) root = dirname(root)
  for (const group of ['nodejs', 'tooling']) {
    for (const first of safeList(join(root, group))) {
      for (const dir of [
        join(root, group, first),
        ...safeList(join(root, group, first)).map((x) => join(root, group, first, x)),
      ]) {
        try {
          if (JSON.parse(readFileSync(join(dir, 'package.json'), 'utf8')).name === name) return dir
        } catch {
          // No package here.
        }
      }
    }
  }
  return undefined
}
const safeList = (dir) => {
  try {
    return readdirSync(dir)
  } catch {
    return []
  }
}
const isFile = (path) => {
  try {
    return statSync(path).isFile()
  } catch {
    return false
  }
}

/**
 * True when the command has exactly this form: `[env K=V...] [timeout N] [pnpm [--filter <package>] exec | npx] vitest run`,
 * then only the options -t/--testNamePattern, --reporter, --bail=N, --silent, --coverage, and --maxWorkers 1|2, and the path
 * of one test file that exists.
 */
const isLightRun = (words) => {
  let at = 0
  let filter
  if (words[at] === 'env') {
    at += 1
    while (/^[A-Za-z_]\w*=/.test(words[at] ?? '') && !/^VITEST_/.test(words[at]) && WORD.test(words[at])) at += 1
  }
  if (words[at] === 'timeout' && /^\d+s?$/.test(words[at + 1] ?? '')) at += 2
  if (words[at] === 'pnpm') {
    at += 1
    if (words[at] === '--filter') {
      filter = words[at + 1]
      if (!PACKAGE.test(filter ?? '')) return false
      at += 2
    }
    if (words[at] !== 'exec') return false
    at += 1
  } else if (words[at] === 'npx') at += 1
  if (words[at] !== 'vitest' || words[at + 1] !== 'run') return false
  const rest = words.slice(at + 2)
  const files = []
  for (let index = 0; index < rest.length; index += 1) {
    const word = rest[index]
    if (word === '--silent' || word === '--coverage' || /^--bail=\d+$/.test(word)) continue
    if (/^--reporter=\w+$/.test(word) || /^--testNamePattern=./.test(word) || /^--max-?workers=[12]$/i.test(word))
      continue
    if (
      ['-t', '--testNamePattern', '--reporter'].includes(word) &&
      index + 1 < rest.length &&
      !rest[index + 1].startsWith('-')
    ) {
      index += 1
      continue
    }
    if (/^--max-?workers$/i.test(word) && /^[12]$/.test(rest[index + 1] ?? '')) {
      index += 1
      continue
    }
    if (word.startsWith('-')) return false
    files.push(word)
  }
  if (files.length !== 1 || !TEST_FILE.test(files[0])) return false
  const dir = filter === undefined ? undefined : packageDir(filter)
  return isFile(files[0]) || (dir !== undefined && isFile(join(dir, files[0])))
}

/** The share of the memory of the cgroup that processes hold (anon and shmem, not the file cache), 0 to 1. 0 when the files do not exist. */
const memoryShare = () => {
  try {
    const max = Number(readFileSync(join(CGROUP_DIR, 'memory.max'), 'utf8'))
    const stat = Object.fromEntries(
      readFileSync(join(CGROUP_DIR, 'memory.stat'), 'utf8')
        .split('\n')
        .map((line) => line.split(' ')),
    )
    return Number.isFinite(max) && max > 0 ? (Number(stat.anon) + Number(stat.shmem ?? 0)) / max : 0
  } catch {
    return 0
  }
}
const light = command.length > 0 && isLightRun(command) && memoryShare() * 100 <= LIGHT_MEMORY_PCT
if (command.length === 0) {
  console.error('usage: node heavy.mjs <command> [<argument>...]')
  process.exit(2)
}

const CPU_STOP_PCT = 85
const CPU_ROW_AGE_MS = 180_000
const TEST_TASK = /^(test(:[\w:-]+)?|vitest|--test)$/

/** True when the command runs a test task or vitest and names no test file, --grep, or --project: a full test suite. */
const isFullSuite = (words) => {
  const tokens = words.flatMap((word) => word.split(/\s+/)).filter(Boolean)
  return (
    tokens.some((word) => TEST_TASK.test(word)) && !tokens.some((word) => TEST_FILE.test(word) || SELECTOR.test(word))
  )
}

/** The `cpu_pct` of the last row of resources.csv, or undefined when the row is missing, old, or not valid. */
const cpuPct = () => {
  try {
    const [header, ...rows] = readFileSync(join(STATE, 'resources.csv'), 'utf8').trimEnd().split('\n')
    const cells = rows.at(-1)?.split(',') ?? []
    const cell = cells[header.split(',').indexOf('cpu_pct')]
    const age = Date.now() - Date.parse(cells[0])
    return cell !== undefined && cell !== '' && Number.isFinite(Number(cell)) && age <= CPU_ROW_AGE_MS ?
        Number(cell)
      : undefined
  } catch {
    return undefined
  }
}

const slotCount = () => heavySlotCount(STATE)

const turboConcurrency = () => {
  const value = existsSync(TURBO_FILE) ? Number.parseInt(readFileSync(TURBO_FILE, 'utf8'), 10) : 4
  return String(Number.isInteger(value) ? Math.min(Math.max(value, 1), 8) : 4)
}

// Writes one line: time,slot,wait_ms,run_ms,exit,slots,command
const log = (slot, waitMs, runMs, exit, slots) => {
  try {
    if (!existsSync(STATE) && !existsSync(dirname(STATE))) return
    mkdirSync(STATE, { recursive: true })
    if (!existsSync(LOG)) appendFileSync(LOG, 'time,slot,wait_ms,run_ms,exit,slots,command\n')
    const text = command.join(' ').replaceAll('"', "'").slice(0, 200)
    appendFileSync(LOG, `${new Date().toISOString()},${slot},${waitMs},${runMs},${exit},${slots},"${text}"\n`)
  } catch {
    // The log must never stop a command.
  }
}

// A narrow run: a spec or test file (also `file:12`), `--grep`/`-g`, or `--project=<name>`.
const SELECTOR = /^(--grep(=|$)|-g$|--project=.+|.*\.(spec|test)\.[cm]?[jt]sx?(:\d+)*$)/
const UI_TASK = /(^|[\s:#])test:ui(:update)?$/
const SHELLS = ['sh', 'bash', 'zsh', 'dash']
const isFullUiRun = () => {
  const shell = SHELLS.includes(command[0]?.split('/').pop() ?? '') && command.includes('-c')
  // A shell string has no narrow form.
  if (shell)
    return command.some((arg) => /\s/.test(arg) && /(^|[\s:#])test:ui(:update)?(\s|$)|\bplaywright test\b/.test(arg))
  const direct = command.findIndex((arg, at) => arg === 'playwright' && command[at + 1] === 'test')
  const ui = command.some((arg) => UI_TASK.test(arg))
  if (!ui && direct === -1) return false
  const rest = ui ? command.slice(command.indexOf('--') + 1) : command.slice(direct + 2)
  return (ui && command.indexOf('--') === -1) || !rest.some((arg) => SELECTOR.test(arg))
}
if (process.env.WISHEM_UI_GATE !== '1' && isFullUiRun()) {
  console.error(
    'heavy: a full UI run (test:ui or playwright test) is only for check-change.mjs (the gate and the sweep). Run one spec file or --grep (a test file for a node --test package): `-- <file>` or `-- --grep <name>`.',
  )
  log('refused', 0, 0, 2, 0)
  process.exit(2)
}

const TIMEOUT_MS = heavyTimeoutMs(process.env)
const KILL_MS = Number.parseInt(process.env.WISHEM_HEAVY_KILL_MS ?? '', 10) || 10_000
// A time limit timer that fires more than LATE_MS late (host stop or heavy load) gets a `stopped` row.
const LATE_MS = Number.parseInt(process.env.WISHEM_HEAVY_LATE_MS ?? '', 10) || 30_000
let skew = 0
const now = () => Date.now() + skew
let stoppedMs = 0
const RUN_ID = randomBytes(8).toString('hex')
const MARK_NAME = 'WISHEM_HEAVY_RUN'
const OUTER_IDS = (process.env[MARK_NAME] ?? '').split(',').filter(Boolean)
const MARK_VALUE = [...OUTER_IDS, RUN_ID].join(',')
const SIGNALS = { SIGHUP: 1, SIGINT: 2, SIGTERM: 15 }

/** The process IDs of the processes that carry the mark of this run, not this process. */
const markedProcesses = () => {
  const found = []
  for (const name of readdirSync('/proc')) {
    const pid = Number(name)
    if (!Number.isInteger(pid) || pid === process.pid) continue
    try {
      const entry = readFileSync(`/proc/${name}/environ`, 'latin1')
        .split('\0')
        .find((item) => item.startsWith(`${MARK_NAME}=`))
      if (
        entry
          ?.slice(MARK_NAME.length + 1)
          .split(',')
          .includes(RUN_ID)
      )
        found.push(pid)
    } catch {
      // The process ended, or it is not ours.
    }
  }
  return found
}

const signalAll = (pids, signal) => {
  for (const pid of pids) {
    try {
      process.kill(pid, signal)
    } catch {
      // The process ended.
    }
  }
}

/** The process group ID of a process, or undefined when the process ended. */
const groupOf = (pid) => {
  try {
    return Number(
      readFileSync(`/proc/${pid}/stat`, 'utf8')
        .replace(/^.*\) /, '')
        .split(' ')[2],
    )
  } catch {
    return undefined
  }
}

/** Ends each process of the run: SIGTERM, then SIGKILL after the wait. Skips the SIGTERM for a group that has it. */
const endLeftovers = async (groupSignaled, group) => {
  for (const [signal, waitMs] of [
    ['SIGTERM', KILL_MS],
    ['SIGKILL', Math.min(KILL_MS, 1000)],
  ]) {
    const pids = markedProcesses()
    if (pids.length === 0) return
    signalAll(signal === 'SIGTERM' && groupSignaled ? pids.filter((pid) => groupOf(pid) !== group) : pids, signal)
    const end = Date.now() + waitMs
    while (Date.now() < end && markedProcesses().length > 0) await delay(50)
  }
}

const delay = (ms) => new Promise((resolve) => setTimeout(resolve, ms))

/** Runs the command in the slot, in its own process group. Gives the exit code, or BUSY. */
const runInSlot = (slot, env, onAcquired = () => {}) =>
  new Promise((resolve) => {
    // The wrapper writes one byte to fd 3 when flock holds the lock, closes fd 3, and runs the command.
    const unitLock = UNIT ? [UNIT_LOCK, 'flock', '-n', '-E', String(BUSY)] : []
    const child = spawn(
      'flock',
      ['-n', '-E', String(BUSY), ...unitLock, slot, 'sh', '-c', 'echo >&3; exec 3>&-; exec "$@"', 'sh', ...command],
      {
        stdio: ['inherit', 'inherit', 'inherit', 'pipe'],
        env: { ...env, [MARK_NAME]: MARK_VALUE },
        detached: true,
      },
    )
    child.stdio[3].once('data', onAcquired)
    const signalGroup = (signal) => {
      try {
        process.kill(-child.pid, signal)
      } catch {
        // The group ended.
      }
    }
    const timerSetAt = now()
    // WISHEM_HEAVY_TEST_JUMP_MS: test only; moves now() forward after the timer is set.
    skew = Number.parseInt(process.env.WISHEM_HEAVY_TEST_JUMP_MS ?? '', 10) || 0
    let timedOut = false
    let received
    let killTimer
    const timer = setTimeout(() => {
      const late = now() - timerSetAt - TIMEOUT_MS
      if (late > LATE_MS) stoppedMs = late
      timedOut = true
      signalGroup('SIGTERM')
      killTimer = setTimeout(() => signalGroup('SIGKILL'), KILL_MS)
    }, TIMEOUT_MS)
    const forwards = Object.keys(SIGNALS).map((signal) => {
      const forward = () => {
        received ??= signal
        signalGroup(signal)
        killTimer ??= setTimeout(() => signalGroup('SIGKILL'), KILL_MS)
      }
      process.on(signal, forward)
      return [signal, forward]
    })
    const finish = async (code) => {
      clearTimeout(timer)
      if (code !== BUSY) await endLeftovers(timedOut || received !== undefined, child.pid)
      clearTimeout(killTimer)
      for (const [signal, forward] of forwards) process.off(signal, forward)
      if (timedOut) resolve(124)
      else if (received) resolve(128 + SIGNALS[received])
      else resolve(code ?? 1)
    }
    child.on('error', (error) => {
      console.error(`heavy: ${error.message}`)
      void finish(1)
    })
    child.on('exit', (code) => void finish(code))
  })

const MAX_WORKERS = 8
const slots = ALL_SLOTS.slice(0, slotCount())

/** The index of `turbo` (also after `pnpm exec`), or of the root package.json script that starts turbo (`pnpm lint`, `pnpm run test`). */
const turboAt = (words) => {
  if (words[0] !== 'pnpm') return words.indexOf('turbo')
  if (words[1] === 'exec') return words[2] === 'turbo' ? 2 : -1
  const at = words[1] === 'run' ? 2 : 1
  try {
    const scripts = JSON.parse(readFileSync(join(process.cwd(), 'package.json'), 'utf8')).scripts ?? {}
    return typeof scripts[words[at]] === 'string' && scripts[words[at]].startsWith('turbo ') ? at : -1
  } catch {
    return -1
  }
}

/** The command with `--concurrency` when it starts turbo, has no such flag, and limits.json gives `testWorkers`. */
const withConcurrency = (words) => {
  const at = turboAt(words)
  const workers = testWorkerCount(STATE)
  if (at === -1 || workers === undefined || words.some((word) => /^--concurrency(=|$)/.test(word))) return words
  const end = words.indexOf('--', at) === -1 ? words.length : words.indexOf('--', at)
  const small = words.slice(at, end).some((word) => /(^|[#:])(lint|typecheck)(:|$)/.test(word))
  return [...words.slice(0, end), `--concurrency=${small ? 1 : workers}`, ...words.slice(end)]
}
const lanes = Array.from({ length: LIGHT_LANES }, (_, index) => join(LOCK_DIR, `wishem-light-${index + 1}.lock`))
const env = { ...process.env, TURBO_CONCURRENCY: process.env.TURBO_CONCURRENCY ?? turboConcurrency() }
if (light) {
  // A light run always has at most LIGHT_WORKERS workers. The variable overrides the options of vitest.
  const own = /^\d+$/.test(env.VITEST_MAX_WORKERS ?? '') ? Number(env.VITEST_MAX_WORKERS) : LIGHT_WORKERS
  env.VITEST_MAX_WORKERS = String(Math.min(Math.max(own, 1), LIGHT_WORKERS))
}
// VITEST_MAX_WORKERS overrides the options of vitest, so a command with its own limit gets no variable.
const ownLimit = command.some((arg) => /^--(max-?workers|(no-)?file-?parallelism)(=|$)/i.test(arg))
if (!light && !ownLimit) {
  env.VITEST_MAX_WORKERS ??= String(
    Math.min(MAX_WORKERS, Math.max(1, Math.floor(availableParallelism() / slots.length))),
  )
}
if (/^\d+$/.test(env.VITEST_MAX_WORKERS ?? '') && (light || !ownLimit)) {
  // turbo strips VITEST_MAX_WORKERS in its strict mode, but passes NODE_OPTIONS, which sets it again.
  const restore = `--import=data:text/javascript,process.env.VITEST_MAX_WORKERS??=${env.VITEST_MAX_WORKERS}`
  env.NODE_OPTIONS = [env.NODE_OPTIONS, restore].filter(Boolean).join(' ')
}
delete env.WISHEM_HEAVY_UNIT
delete env.WISHEM_HEAVY_PLACE
const startedAt = Date.now()
const anonStop = light ? undefined : loadLimits(limitsFile(STATE)).limits.stops.anonPct
if (!light) command.splice(0, command.length, ...withConcurrency(command))
const start = startedAt
const deadline = start + QUEUE_LIMIT_MS
const names = light ? lanes : slots

// A full test suite waits here, before it joins the queue, while the CPU is high.
if (!light && isFullSuite(command)) {
  for (let cpu = cpuPct(); (cpu ?? 0) > CPU_STOP_PCT; cpu = cpuPct()) {
    if (process.env.WISHEM_HEAVY_CPU_WAIT_MARK) writeFileSync(process.env.WISHEM_HEAVY_CPU_WAIT_MARK, '')
    if (Date.now() >= deadline) {
      log('cpu-busy', Date.now() - start, 0, 75, slots.length)
      console.error(
        `heavy: the CPU of the container is above ${CPU_STOP_PCT} % (cpu_pct ${cpu}). A full test suite does not start. Run the same command again later, or run named test files.`,
      )
      process.exit(75)
    }
    await delay(POLL_MS)
  }
}

// The queue: one ticket file per waiting request. The ticket with the smallest name, of a live process, is first.
const queuePrefix = `wishem-queue-${light ? 'light' : 'heavy'}-`
// A unit-test part with a place key keeps its place across calls: the place file holds the time of its first ticket.
const placeKey =
  UNIT && /^[0-9a-f]{6,64}$/.test(process.env.WISHEM_HEAVY_PLACE ?? '') ? process.env.WISHEM_HEAVY_PLACE : ''
const PLACE_PREFIX = 'wishem-place-'
const placeFile = join(LOCK_DIR, `${PLACE_PREFIX}${placeKey}`)
const readPlace = (file) => {
  try {
    if (Date.now() - statSync(file).mtimeMs > PLACE_TTL_MS) return ''
    const text = readFileSync(file, 'utf8')
    return /^\d{15}$/.test(text) ? text : ''
  } catch {
    return ''
  }
}
const ticketTime = (placeKey && readPlace(placeFile)) || String(Date.now()).padStart(15, '0')
if (placeKey) writeFileSync(placeFile, ticketTime)
const ticket = join(
  LOCK_DIR,
  // The process ID is last: an older heavy.mjs reads it there.
  `${queuePrefix}${ticketTime}${UNIT ? '-unit' : ''}-${String(process.pid).padStart(8, '0')}`,
)
const leaves = Object.entries(SIGNALS).map(([signal, number]) => {
  const leave = () => process.exit(128 + number)
  process.on(signal, leave)
  return [signal, leave]
})
/** Leaves the queue: the run holds the lock, so the signals go to the command. */
const leaveQueue = () => {
  for (const [signal, leave] of leaves) process.off(signal, leave)
  rmSync(ticket, { force: true })
  if (placeKey) rmSync(placeFile, { force: true })
}
const isAlive = (pid) => {
  try {
    process.kill(pid, 0)
    return true
  } catch (error) {
    return error.code === 'EPERM'
  }
}
const isUnitLocked = () => spawnSync('flock', ['-n', '-E', String(BUSY), UNIT_LOCK, 'true']).status === BUSY
/** True when this request is the first of the queue. Removes the tickets of ended processes. */
const isFirst = () => {
  let unitBusy
  const unitHeld = () => (unitBusy ??= isUnitLocked())
  // The place of a unit-test part that is between two calls is ahead of a later unit-test part.
  if (UNIT && !unitHeld()) {
    for (const name of safeList(LOCK_DIR).filter((item) => item.startsWith(PLACE_PREFIX))) {
      const file = join(LOCK_DIR, name)
      const time = readPlace(file)
      if (file !== placeFile && time !== '' && time < ticketTime) return false
    }
  }
  for (const name of safeList(LOCK_DIR)
    .filter((item) => item.startsWith(queuePrefix))
    .sort()) {
    const pid = Number(name.split('-').at(-1))
    if (join(LOCK_DIR, name) === ticket) return true
    if (!isAlive(pid)) rmSync(join(LOCK_DIR, name), { force: true })
    else if (!(name.includes('-unit-') && unitHeld())) return false
  }
  return true
}
writeFileSync(ticket, '')
process.on('exit', () => {
  rmSync(ticket, { force: true })
  // The place stays for the next call of the part.
  if (placeKey && existsSync(placeFile)) writeFileSync(placeFile, ticketTime)
})
let memoryHigh = false
for (;;) {
  const first = isFirst()
  memoryHigh = first && !light && memoryShare() * 100 >= anonStop
  for (const [index, slot] of first && !memoryHigh ? names.entries() : []) {
    const began = now()
    const status = await runInSlot(slot, env, leaveQueue)
    if (status !== BUSY) {
      const slotName = light ? 'light' : index + 1
      log(slotName, began - start, now() - began - stoppedMs, status, slots.length)
      if (stoppedMs > 0) log('stopped', 0, stoppedMs, 0, slots.length)
      process.exit(status)
    }
  }
  if (Date.now() >= deadline) break
  await delay(POLL_MS)
}
log(light ? 'light-busy' : 'busy', Date.now() - start, 0, 75, slots.length)
// check-change.mjs reads "wishem-unit.lock is held".
if (UNIT && isUnitLocked())
  console.error(
    `heavy: waited ${Math.round((Date.now() - start) / 1000)} seconds in the queue. The lock wishem-unit.lock is held by a different unit-test part. Run the same command again.`,
  )
else if (memoryHigh)
  console.error(`heavy: the anon memory is at or above ${anonStop} %. Run the same command again later.`)
else
  console.error(
    `heavy: waited ${Math.round((Date.now() - start) / 1000)} seconds in the queue. Each ${light ? 'light lane' : 'slot'} is busy. Run the same command again.`,
  )
process.exit(75)
