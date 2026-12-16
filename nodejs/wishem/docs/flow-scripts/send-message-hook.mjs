#!/usr/bin/env node
// The `PreToolUse` hook of the lead session on the tool `SendMessage`. It refuses a message to an agent that has a
// `returned` work event of today or of the day before. It reads the hook input from stdin, prints one JSON deny object or
// nothing, and always exits 0. A fault goes to `control/hook-errors.log`, and the message passes.
// The file `control/hook-off` makes it do nothing.
import { appendFileSync, existsSync, mkdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { eventFile } from './work-events.mjs'

const STATE = process.env.WISHEM_STATE_DIR || '/workspace/.agent/wishem'
const CONTROL = join(STATE, 'control')
const DAY_MS = 24 * 60 * 60 * 1000

const hasReturned = (agent, now) =>
  [now, new Date(now.getTime() - DAY_MS)].some((day) => {
    const file = eventFile(STATE, day)
    if (!existsSync(file)) return false
    return readFileSync(file, 'utf8')
      .split('\n')
      .filter((line) => line.includes(agent))
      .map((line) => JSON.parse(line))
      .some((event) => event.ev === 'returned' && event.agent === agent)
  })

try {
  if (!existsSync(join(CONTROL, 'hook-off'))) {
    const input = JSON.parse(readFileSync(0, 'utf8'))
    const to = input?.tool_input?.to
    if (typeof to !== 'string' || to === '') throw new Error('the SendMessage input has no target')
    if (input.tool_name === 'SendMessage' && hasReturned(to, new Date())) {
      console.log(
        JSON.stringify({
          hookSpecificOutput: {
            hookEventName: 'PreToolUse',
            permissionDecision: 'deny',
            permissionDecisionReason: `Agent ${to} returned. Start a new agent with a short brief and its report file (flow/subagents.md)`,
          },
        }),
      )
    }
  }
} catch (error) {
  try {
    const text = (error instanceof Error ? error.message : String(error)).replaceAll(/\s+/g, ' ')
    mkdirSync(CONTROL, { recursive: true })
    appendFileSync(join(CONTROL, 'hook-errors.log'), `${new Date().toISOString()} send-message-hook: ${text}\n`)
  } catch {}
}
