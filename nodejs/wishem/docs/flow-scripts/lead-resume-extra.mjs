#!/usr/bin/env node
// The text that the resume hook of the lead adds for the two-agent model: the mail rule, the mail that waits,
// the line of the flow scripts, the due items, and the standing rules of the owner for the lead.
import { execFileSync } from 'node:child_process'
import { dueLines } from './due.mjs'
import { STATE_DIR, rulesFor } from './control-lib.mjs'
import { mailLine } from './mail-lib.mjs'
import { readSnapshot, refreshInBackground, snapshotLines } from './work-lib.mjs'

const mail = new URL('./mail.mjs', import.meta.url).pathname
/** Returns the block for the lead. */
export const leadExtra = () =>
  [
    '--- CONTROL AND MAIL (owner rule, 2026-12-09: the two-agent model) ---',
    `The owner talks with the concierge, not in this terminal. Send with: node ${mail} send --from lead --to concierge --kind <question|notice|answer|request> [--priority now] "<at most 15 lines>". Each mail to the concierge also sends a notice to the phone of the owner; do not send a second notice for it.`,
    'A question about operation (caps, pace, usage, resources, a restart, a trial, a credential stall) goes by mail, with no Question issue. A product question keeps its Question issue, plus one mail that names it.',
    mailLine('lead') || 'No mail waits for the lead.',
    flowLine(),
    ...dueLines(false),
    'Standing rules of the owner for the lead (control/rules/):',
    ...rulesFor('lead').map((rule) => `- ${rule.meta.id} ${rule.meta.title}: ${rule.body.replace(/\s*\n\s*/g, ' ')}`),
    ...workLines(),
  ].join('\n')

// The FLOW SCRIPTS line from the flow-copies.mjs of flow-main (a child process). A failure gives one line.
const flowLine = () => {
  try {
    const script = `${STATE_DIR}/flow-main/nodejs/wishem/docs/flow-scripts/flow-copies.mjs`
    return execFileSync(process.execPath, [script, '--line'], {
      encoding: 'utf8',
      timeout: 15000,
      stdio: ['ignore', 'pipe', 'pipe'],
    }).trim()
  } catch (error) {
    return `(flow scripts: not read: ${faultCause(error)})`
  }
}

/** Returns the cause of a failed child on one line: the time limit, the error line, the first line, or the exit code. */
export const faultCause = (error) => {
  if (error.code === 'ETIMEDOUT' || (error.killed && error.signal)) return 'timed out after 15 s'
  const lines = String(error.stderr || '')
    .split('\n')
    .map((line) => line.trim())
    .filter(Boolean)
  const cause = lines.find((line) => /^\w*Error\b/.test(line)) ?? lines[0]
  if (cause) return cause
  if (error.status != null) return `exit code ${error.status} with no message`
  return String(error.message).trim().split('\n')[0]
}

// The work snapshot (worktrees and pull requests). A failure gives one line.
const workLines = () => {
  try {
    refreshInBackground()
    return [
      'Work state (node ' +
        new URL('./work-state.mjs', import.meta.url).pathname +
        ' lines; derived, not a record that you write):',
      ...snapshotLines(readSnapshot(), { all: true, max: 25 }),
    ]
  } catch (error) {
    return [`(work state: not read: ${error.message})`]
  }
}

if (import.meta.url === `file://${process.argv[1]}`) console.log(leadExtra())
