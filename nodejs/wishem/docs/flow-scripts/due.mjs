#!/usr/bin/env node
// The due items of the control folder. Usage: node due.mjs <command>
//   list                     each item with its last time and its next time
//   lines [--mark]           one line for each item that is due; with --mark, at most one time in 30 minutes for each item
//                            without --mark, first one line for each open bug `UI sweep fails on main at <sha>`
//   start <id> [--by <who>]  record that the work on the item started; the Stop hook of the lead then lets a stop pass for an overdue item
//   done <id> [--by <who>] [--step2 <text>]   record that the item was done; board-sync needs the step-2 result; a one-time item (at) moves to due/done/
import { isMain } from './main-guard.mjs'
import { dueEvent, dueStatus, finishDue } from './control-lib.mjs'
import { execGh } from './rate-limit.mjs'

const SHOW_EVERY_MS = 30 * 60_000
const [command, ...rest] = process.argv.slice(2)
const flagAt = rest.indexOf('--by')
const by = flagAt >= 0 ? rest[flagAt + 1] : 'lead'
const step2At = rest.indexOf('--step2')
const step2Text = step2At >= 0 ? (rest[step2At + 1] ?? '--') : '--'
const step2 = step2Text.startsWith('--') ? '' : step2Text.trim()
const hours = (ms) => `${(ms / 3_600_000).toFixed(1)} h`
const stamp = (ms) => (ms === 0 ? 'never' : new Date(ms).toISOString().slice(0, 16) + 'Z')

/** Returns the lines of the due items. With `mark`, an item that was shown in the last 30 minutes gives no line. */
export const dueLines = (mark = false, at = Date.now()) =>
  dueStatus(at)
    .filter((item) => item.due && !(mark && at - item.shown < SHOW_EVERY_MS))
    .map((item) => {
      if (mark) dueEvent(item.id, 'shown', 'hook', item.meta.since)
      return `DUE ${item.id} (${item.done === 0 ? 'never done' : `${hours(at - item.done)} since the last time`}): ${item.file}`
    })

const ghText = (args) =>
  execGh(args, {
    env: { ...process.env, GH_ORG: 'twin-digital' },
    encoding: 'utf8',
    stdio: ['ignore', 'pipe', 'pipe'],
    timeout: 30_000,
  })

/** Returns one line for each open bug of a failed full UI run of `main` (owner rule R-052). */
export const sweepBugLines = (gh = ghText) => {
  try {
    return gh([
      'api',
      '-X',
      'GET',
      'repos/twin-digital/opus/issues',
      '-f',
      'state=open',
      '-f',
      'labels=app:wishem',
      '-f',
      'per_page=100',
      '--paginate',
      '--jq',
      '.[] | select(.title | startswith("UI sweep fails on main at ")) | "\\(.number)\\t\\(.title)"',
    ])
      .split('\n')
      .filter(Boolean)
      .map((row) => {
        const [number, title] = row.split('\t')
        return `FIRST WORK (R-052): #${number} ${title}. Start a fixer now, or in the next free slot, before each milestone item.`
      })
  } catch (error) {
    return [`unknown: the read of the UI sweep bugs failed (${String(error.message).split('\n')[0]})`]
  }
}

if (isMain(import.meta.url)) {
  if (command === 'list') {
    for (const item of dueStatus())
      console.log(
        `${
          item.due ? 'DUE '
          : item.on ? 'ok  '
          : 'off '
        }${item.id}: ${item.meta.every ? `every ${item.meta.every}` : `at ${item.meta.at}`}; last ${stamp(item.done)}; next ${stamp(item.next)}`,
      )
  } else if (command === 'lines') {
    const mark = rest.includes('--mark')
    for (const line of [...(mark || process.env.WISHEM_NO_GITHUB ? [] : sweepBugLines()), ...dueLines(mark)])
      console.log(line)
  } else if (command === 'start' && rest[0] && dueStatus().some((item) => item.id === rest[0])) {
    dueEvent(rest[0], 'start', by, dueStatus().find((item) => item.id === rest[0])?.meta.since)
    console.log(`${rest[0]} started`)
  } else if (command === 'done' && rest[0] && dueStatus().some((item) => item.id === rest[0])) {
    if (rest[0] === 'board-sync' && !step2) {
      console.error('board-sync needs the step-2 result: --step2 <text>')
      process.exit(1)
    }
    finishDue(rest[0], by, step2)
    console.log(`${rest[0]} done`)
  } else {
    console.error(
      'usage: node due.mjs <list | lines [--mark] | start <id> [--by <who>] | done <id> [--by <who>] [--step2 <text>]> (the id must be a due item)',
    )
    process.exit(1)
  }
}
