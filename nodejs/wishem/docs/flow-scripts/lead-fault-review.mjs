#!/usr/bin/env node
/**
 * Starts one lead-fault-reviewer (sonnet) for a pool file that `lead-fault.mjs rotate` moved (#1768).
 *
 * Usage: node lead-fault-review.mjs <lead-faults/done/pool-<UTC>.jsonl>
 *
 * The reviewer reads a copy of the file in the dedicated folder. The notes go to lead-faults/done/notes-<UTC>.md and
 * to the output; the last output line is the path of the notes. The reviewer posts nothing.
 * Exit code 1: the reviewer failed. Exit code 2: the file is not readable.
 */
import { copyFileSync, existsSync, mkdirSync, rmSync } from 'node:fs'
import { basename, join } from 'node:path'
import { writeAtomic } from './control-lib.mjs'
import { DONE, promptOf, runClaude, SCAN_DIR } from './lead-fault-lib.mjs'

const [moved] = process.argv.slice(2)
if (!moved || !existsSync(moved)) {
  console.error('usage: node lead-fault-review.mjs <pool file that rotate moved>')
  process.exit(2)
}
mkdirSync(SCAN_DIR, { recursive: true })
const copy = join(SCAN_DIR, `review-${process.pid}-${basename(moved)}`)
copyFileSync(moved, copy)
const result = runClaude({
  model: 'sonnet',
  tools: 'Read',
  allowed: 'Read',
  prompt: `${promptOf('lead-fault-reviewer')}\nPool file: ${copy}\n`,
})
rmSync(copy, { force: true })
if (!result.ok) {
  console.error(`reviewer failed (${result.detail})`)
  process.exit(1)
}
mkdirSync(DONE, { recursive: true })
const notes = join(
  DONE,
  basename(moved)
    .replace(/^pool-/, 'notes-')
    .replace(/\.jsonl$/, '.md'),
)
writeAtomic(notes, `${result.out.trim()}\n`)
console.log(`${result.out.trim()}\n${notes}`)
