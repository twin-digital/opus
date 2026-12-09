// Usage: node heavy.mjs <command> [<argument>...]
// Runs a heavy command (lint, type check, test, build) in a free slot. After 140 seconds it sends SIGTERM to the process
// group of the command, and after 10 more seconds SIGKILL. A run that the time limit ends exits 124.
// Under heavy.mjs the 10 seconds apply. The 15 seconds of `CHILD_GRACE_MS` in browser-server.ts do not fire.
// When the command ends, each process that the run started and that is still alive (also a process that left the
// process group) gets SIGTERM, and after the same wait of 10 seconds SIGKILL. Such a process holds a port or the lock.
// The run adds its ID to the list in the variable WISHEM_HEAVY_RUN, which a child process inherits. A nested run keeps
// the IDs of the outer runs, so the sweep of an outer run also ends the leftovers of an inner run.
// The number of slots: `heavySlots` of /workspace/.agent/wishem/control/limits.json is the maximum, and the file
// /workspace/.agent/wishem/heavy-slots can give a lower number. With no `heavySlots`, the file applies (default 2, at most 4).
// Sets TURBO_CONCURRENCY from /workspace/.agent/wishem/turbo-concurrency (default 4, at most 8), if it is not set.
// Sets VITEST_MAX_WORKERS to the CPU count divided by the number of slots, rounded down, at least 1 and at most 8, if it is not set.
// A command with --maxWorkers or --no-file-parallelism gets no limit from this script.
// Waits at most 15 seconds for a free slot. Exits 75 with no run when each slot stays busy; then try again.
// WISHEM_LOCK_DIR sets the folder of the lock files (default /tmp). Only a test sets it.
// WISHEM_HEAVY_TIMEOUT_MS and WISHEM_HEAVY_KILL_MS set the two waits (default 140000 and 10000). Only a test sets them.
// A UI run (`test:ui`, `test:ui:update`, `playwright test`, or a shell string with one) with no spec file, no --grep (-g), and
// no --project is a full UI run. It runs only at the gate: check-change.mjs sets WISHEM_UI_GATE=1 for a `ui` part.
// Any other call exits 2 with no run and no slot, and logs the slot `refused`.
// Each call appends one line to /workspace/.agent/wishem/heavy-log.csv.
import { spawn } from 'node:child_process'
import { randomBytes } from 'node:crypto'
import { appendFileSync, existsSync, mkdirSync, readdirSync, readFileSync } from 'node:fs'
import { availableParallelism } from 'node:os'
import { dirname, join } from 'node:path'
import { heavySlotCount } from './limits.mjs'
import { STATE_DIR as STATE } from './state-dir.mjs'

const LOG = join(STATE, 'heavy-log.csv')
const TURBO_FILE = join(STATE, 'turbo-concurrency')
const LOCK_DIR = process.env.WISHEM_LOCK_DIR || '/tmp'
export const ALL_SLOTS = ['wishem-heavy.lock', 'wishem-heavy-2.lock', 'wishem-heavy-3.lock', 'wishem-heavy-4.lock'].map(
  (name) => join(LOCK_DIR, name),
)
const BUSY = 201
const WAIT_MS = 15_000
const POLL_MS = 500

const command = process.argv.slice(2)
if (command.length === 0) {
  console.error('usage: node heavy.mjs <command> [<argument>...]')
  process.exit(2)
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
    'heavy: a full UI run (test:ui or playwright test) is only for the gate. Run one spec file or --grep (a test file for a node --test package): `-- <file>` or `-- --grep <name>`.',
  )
  log('refused', 0, 0, 2, 0)
  process.exit(2)
}

const TIMEOUT_MS = Number.parseInt(process.env.WISHEM_HEAVY_TIMEOUT_MS ?? '', 10) || 140_000
const KILL_MS = Number.parseInt(process.env.WISHEM_HEAVY_KILL_MS ?? '', 10) || 10_000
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
const runInSlot = (slot, env) =>
  new Promise((resolve) => {
    const child = spawn('flock', ['-n', '-E', String(BUSY), slot, ...command], {
      stdio: 'inherit',
      env: { ...env, [MARK_NAME]: MARK_VALUE },
      detached: true,
    })
    const signalGroup = (signal) => {
      try {
        process.kill(-child.pid, signal)
      } catch {
        // The group ended.
      }
    }
    let timedOut = false
    let received
    let killTimer
    const timer = setTimeout(() => {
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
const env = { ...process.env, TURBO_CONCURRENCY: process.env.TURBO_CONCURRENCY ?? turboConcurrency() }
// VITEST_MAX_WORKERS overrides the options of vitest, so a command with its own limit gets no variable.
const ownLimit = command.some((arg) => /^--(max-?workers|(no-)?file-?parallelism)(=|$)/i.test(arg))
if (!ownLimit) {
  env.VITEST_MAX_WORKERS ??= String(
    Math.min(MAX_WORKERS, Math.max(1, Math.floor(availableParallelism() / slots.length))),
  )
  // turbo strips VITEST_MAX_WORKERS in its strict mode, but passes NODE_OPTIONS, which sets it again.
  if (/^\d+$/.test(env.VITEST_MAX_WORKERS)) {
    const restore = `--import=data:text/javascript,process.env.VITEST_MAX_WORKERS??=${env.VITEST_MAX_WORKERS}`
    env.NODE_OPTIONS = [env.NODE_OPTIONS, restore].filter(Boolean).join(' ')
  }
}
const start = Date.now()
const deadline = start + WAIT_MS
for (;;) {
  for (const [index, slot] of slots.entries()) {
    const began = Date.now()
    const status = await runInSlot(slot, env)
    if (status !== BUSY) {
      log(index + 1, began - start, Date.now() - began, status, slots.length)
      process.exit(status)
    }
  }
  if (Date.now() >= deadline) break
  await delay(POLL_MS)
}
log('busy', Date.now() - start, 0, 75, slots.length)
console.error('heavy: each slot is busy. Run the same command again.')
process.exit(75)
