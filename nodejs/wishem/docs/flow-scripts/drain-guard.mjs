#!/usr/bin/env node
// PreToolUse guard of the outgoing lead during a drain (design: openspec change 2101-lead-handover, D8).
// Usage: node drain-guard.mjs < hook-input.json. It refuses, in the drain session only, an edit of the lead sheet
// and each Bash command that writes the sheet, reads or acks mail as lead, marks a due item done, or runs
// land.mjs, dispatch-check.mjs, or sheet.mjs row|add|drop|no-start|line|append.
// After `drain end` the rules stay on while the process of the outgoing session runs.
// With no drain that applies, a different session, or a fault: no output and exit code 0.
// Each refusal adds one row (hook drain-guard, class correct) to hook-faults.csv.
import { realpathSync } from 'node:fs'
import { basename, dirname, join, resolve } from 'node:path'
import { endedSession } from './drain-lib.mjs'
import { applies, DRAIN_CARD_FILE, drainStatus } from './drain-status.mjs'
import { appendFault } from './hook-faults.mjs'
import { isMain } from './main-guard.mjs'
import { STATE_DIR } from './state-dir.mjs'

const EDIT_TOOLS = ['Edit', 'Write', 'MultiEdit', 'NotebookEdit']
const REASON_PREFIX = 'drain-guard: refused: the outgoing lead '

const BASH_RULES = [
  {
    test: (c) => /mail\.mjs\b/.test(c) && /\b(read|ack)\b/.test(c) && /--as(\s+|=)["']?lead\b/.test(c),
    what: 'does not read or ack mail to lead',
  },
  { test: (c) => /due\.mjs\s+done\b/.test(c), what: 'does not mark a due item done' },
  { test: (c) => /\bland\.mjs\b/.test(c), what: 'does not run land.mjs' },
  { test: (c) => /\bdispatch-check\.mjs\b/.test(c), what: 'does not run dispatch-check.mjs' },
  { test: (c) => /sheet\.mjs\s+(row|add|drop|no-start|line|append)\b/.test(c), what: 'does not write the lead sheet' },
  {
    test: (c) => /lead\.md/.test(c) && /(>|\btee\b|\bsed\s+-\S*i|\bmv\b|\bcp\b|\brm\b)/.test(c),
    what: 'does not write the lead sheet',
  },
]

/** The real path of `file`; a file that does not exist gets the real path of its folder. */
const realPath = (file) => {
  const full = resolve(file)
  try {
    return realpathSync(full)
  } catch {
    try {
      return join(realpathSync(dirname(full)), basename(full))
    } catch {
      return full
    }
  }
}

/** The reason of a refusal of `input`, or `null`. */
export const refusal = (input) => {
  const tool = input?.tool_name
  const args = input?.tool_input ?? {}
  let what = null
  if (EDIT_TOOLS.includes(tool)) {
    const file = args.file_path ?? args.notebook_path
    if (typeof file === 'string' && realPath(file) === realPath(join(STATE_DIR, 'lead.md'))) {
      what = 'does not write the lead sheet'
    }
  } else if (tool === 'Bash' && typeof args.command === 'string') {
    what = BASH_RULES.find((rule) => rule.test(args.command))?.what ?? null
  }
  return what === null ? null : `${REASON_PREFIX}${what}. Follow the drain card: ${DRAIN_CARD_FILE}.`
}

/** The hook answer for `input`, or `null` to permit. */
export const hook = (
  input,
  status = drainStatus(),
  ended = status ? undefined : endedSession({ proc: process.env.WISHEM_PROC_DIR ?? '/proc' }),
) => {
  const session = input?.session_id
  const live = applies(status) && session === status.drain.session
  if (!live && (ended === undefined || session !== ended)) return null
  const reason = refusal(input)
  if (reason === null) return null
  return {
    hookSpecificOutput: { hookEventName: 'PreToolUse', permissionDecision: 'deny', permissionDecisionReason: reason },
  }
}

const readStdin = async () => {
  const chunks = []
  for await (const chunk of process.stdin) chunks.push(chunk)
  return Buffer.concat(chunks).toString('utf8')
}

if (isMain(import.meta.url)) {
  try {
    const answer = hook(JSON.parse(await readStdin()))
    if (answer !== null) {
      console.log(JSON.stringify(answer))
      appendFault(STATE_DIR, {
        hook: 'drain-guard',
        kind: 'correct',
        reason: answer.hookSpecificOutput.permissionDecisionReason,
      })
    }
  } catch {}
  process.exitCode = 0
}
