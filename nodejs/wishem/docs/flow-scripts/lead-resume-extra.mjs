#!/usr/bin/env node
// The text that the resume hook of the lead adds for the two-agent model: the mail rule, the mail that waits,
// the due items, and the standing rules of the owner for the lead.
import { dueLines } from './due.mjs'
import { rulesFor } from './control-lib.mjs'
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
    ...dueLines(false),
    'Standing rules of the owner for the lead (control/rules/):',
    ...rulesFor('lead').map((rule) => `- ${rule.meta.id} ${rule.meta.title}: ${rule.body.replace(/\s*\n\s*/g, ' ')}`),
    ...workLines(),
  ].join('\n')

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
