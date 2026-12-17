#!/usr/bin/env node
/**
 * Scans the new part of the session log of the lead for faults (#1768). The resume hook of the lead starts it, detached.
 *
 * Usage: node lead-fault-run.mjs --log <session.jsonl> [--slice-lines <n>] [--max-slices <n>]
 *
 * The run reads the log from the saved byte offset (lead-faults/state.json), renders it to text, and starts one
 * lead-fault-scanner (haiku) for each slice. The scanner adds its candidates with `lead-fault.mjs add`. The offset is
 * saved after each slice. One run at a time (lead-faults/run.lock). Each run adds one line to lead-faults/run.log.
 * A log that does not exist yet (a new session) has nothing to scan: exit code 0. A later run of the same log reads it
 * from the start. The resume hook starts a run only at a SessionStart event, so the part of a log after the last event
 * of its session is not scanned (#2637).
 * Exit code 1: a scanner failed. Exit code 2: the log is not readable.
 */
import {
  appendFileSync,
  closeSync,
  existsSync,
  mkdirSync,
  openSync,
  readFileSync,
  readSync,
  rmSync,
  statSync,
  writeFileSync,
  writeSync,
} from 'node:fs'
import { join } from 'node:path'
import { now, writeAtomic } from './control-lib.mjs'
import { FAULTS, POOL, promptOf, runClaude, SCAN_DIR, SLICE_LINES, slicesOf } from './lead-fault-lib.mjs'

const args = process.argv.slice(2)
const option = (name, fallback) => (args.includes(name) ? args[args.indexOf(name) + 1] : fallback)
const log = option('--log')
const sliceLines = Number(option('--slice-lines', SLICE_LINES))
const maxSlices = Number(option('--max-slices', 16))
const cli = new URL('./lead-fault.mjs', import.meta.url).pathname
const LOCK = join(FAULTS, 'run.lock')
const STATE = join(FAULTS, 'state.json')
const record = (text) => appendFileSync(join(FAULTS, 'run.log'), `${now()} ${text}\n`)
const poolLines = () => (existsSync(POOL) ? readFileSync(POOL, 'utf8').split('\n').filter(Boolean).length : 0)

if (!log || !(sliceLines > 0) || !(maxSlices > 0)) {
  console.error('usage: node lead-fault-run.mjs --log <session.jsonl> [--slice-lines <n>] [--max-slices <n>]')
  process.exit(2)
}
mkdirSync(FAULTS, { recursive: true })

const alive = (pid) => {
  try {
    process.kill(pid, 0)
    return true
  } catch (error) {
    return error.code === 'EPERM'
  }
}
const lock = () => {
  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      const fd = openSync(LOCK, 'wx')
      writeSync(fd, String(process.pid))
      closeSync(fd)
      return true
    } catch {
      const pid = Number(readFileSync(LOCK, 'utf8'))
      if (pid && alive(pid)) return false
      rmSync(LOCK, { force: true })
    }
  }
  return false
}
if (!lock()) {
  console.log('a run is active: no new run')
  process.exit(0)
}

let code = 0
try {
  const state = existsSync(STATE) ? JSON.parse(readFileSync(STATE, 'utf8')) : { logs: {} }
  let size
  try {
    const info = statSync(log)
    if (!info.isFile()) throw new Error('not a file')
    size = info.size
  } catch (error) {
    if (error.code === 'ENOENT') {
      record(`log=${log} not written yet: nothing to scan`)
      rmSync(LOCK, { force: true })
      process.exit(code)
    }
    console.error(`ERROR the log is not readable: ${error.message}`)
    record(`ERROR the log is not readable: ${log}`)
    process.exit((code = 2))
  }
  const saved = state.logs[log] ?? 0
  const from = saved > size ? 0 : saved
  const buffer = Buffer.alloc(size - from)
  const fd = openSync(log, 'r')
  try {
    readSync(fd, buffer, 0, buffer.length, from)
  } finally {
    closeSync(fd)
  }
  const { slices, errors, end } = slicesOf(buffer, from, sliceLines)
  const save = (offset) => {
    state.logs[log] = offset
    writeAtomic(STATE, `${JSON.stringify(state, null, 2)}\n`)
  }
  const before = poolLines()
  const prompt = promptOf('lead-fault-scanner').replaceAll('{{ADD}}', `node ${cli} add`)
  let done = 0
  let failure = ''
  for (const slice of slices.slice(0, maxSlices)) {
    const file = join(SCAN_DIR, `slice-${process.pid}-${done + 1}.txt`)
    mkdirSync(SCAN_DIR, { recursive: true })
    writeFileSync(file, `${slice.text}\n`)
    const result = runClaude({
      model: 'haiku',
      tools: 'Read,Bash',
      allowed: `Read,Bash(node ${cli} add *)`,
      prompt: `${prompt}\nSlice file: ${file}\n`,
    })
    rmSync(file, { force: true })
    if (!result.ok) {
      failure = ` scanner failed (${result.detail})`
      code = 1
      break
    }
    save(slice.end)
    done++
  }
  if (!failure && done === slices.length) save(end)
  record(
    `log=${log} from=${from} to=${state.logs[log] ?? from} size=${size} slices=${done}/${slices.length} candidates=${poolLines() - before} bad-lines=${errors}${failure}`,
  )
} finally {
  rmSync(LOCK, { force: true })
}
process.exit(code)
