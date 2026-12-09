#!/usr/bin/env node
// The `SubagentStop` hook of the lead session. It reads the hook input from stdin and writes one `returned` work event
// with the agent id (`agent_id`). It prints nothing and always exits 0. A fault goes to `control/hook-errors.log`.
// The file `control/hook-off` makes it do nothing.
import { appendFileSync, existsSync, mkdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { appendEvent } from './work-events.mjs'

const STATE = process.env.WISHEM_STATE_DIR ?? '/workspace/.agent/wishem'
const CONTROL = join(STATE, 'control')

try {
  if (!existsSync(join(CONTROL, 'hook-off'))) {
    const input = JSON.parse(readFileSync(0, 'utf8'))
    if (typeof input?.agent_id !== 'string' || input.agent_id === '')
      throw new Error('the SubagentStop input has no agent id')
    appendEvent(STATE, {
      ev: 'returned',
      agent: input.agent_id,
      tool_use_id: typeof input.tool_use_id === 'string' && input.tool_use_id !== '' ? input.tool_use_id : undefined,
      by: 'subagent-stop-hook',
    })
  }
} catch (error) {
  try {
    const text = (error instanceof Error ? error.message : String(error)).replaceAll(/\s+/g, ' ')
    mkdirSync(CONTROL, { recursive: true })
    appendFileSync(join(CONTROL, 'hook-errors.log'), `${new Date().toISOString()} subagent-stop-hook: ${text}\n`)
  } catch {}
}
