#!/usr/bin/env node
/**
 * The pool of fault candidates of the lead (#1768).
 *
 * Usage:
 *   node lead-fault.mjs add --source <scan|lead> --kind <brief|ruling|dispatch|forbidden|other> --quote "<at most 200 characters>" [--note "<text>"] [--time <ISO>]
 *   node lead-fault.mjs rotate
 *
 * `add` writes one line to lead-faults/pool.jsonl. `rotate` moves the pool to lead-faults/done/pool-<UTC>.jsonl and
 * prints the new path; the next `add` makes a new pool. Exit code 2: the arguments are not correct.
 */
import { addCandidate, rotate } from './lead-fault-lib.mjs'

const [command, ...rest] = process.argv.slice(2)
const fail = (message) => {
  console.error(`lead-fault: ${message}`)
  process.exit(2)
}

if (command === 'add') {
  const fields = {}
  for (let i = 0; i < rest.length; i += 2) {
    const name = rest[i]
    if (!['--source', '--kind', '--quote', '--note', '--time'].includes(name)) fail(`unknown option ${name}`)
    if (rest[i + 1] === undefined) fail(`${name} needs a value`)
    fields[name.slice(2)] = rest[i + 1]
  }
  try {
    addCandidate(fields)
    console.log('added')
  } catch (error) {
    fail(error.message)
  }
} else if (command === 'rotate') {
  if (rest.length) fail('rotate has no option')
  console.log(rotate() ?? 'no pool file: nothing to rotate')
} else
  fail(
    'usage: lead-fault.mjs add --source <scan|lead> --kind <kind> --quote "<text>" [--note "<text>"] [--time <ISO>] | rotate',
  )
