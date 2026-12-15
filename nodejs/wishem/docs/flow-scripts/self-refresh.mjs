// A stale copy of the flow scripts refreshes flow-main and hands its run to the new copy.
import { spawn } from 'node:child_process'
import { join } from 'node:path'
import { FLOW_SCRIPTS } from './copy-check.mjs'
import { refreshFlowMain } from './refresh-flow-main.mjs'
import { STATE_DIR } from './state-dir.mjs'

// Set for the new copy, which then does not refresh again.
const DONE = 'WISHEM_REFRESHED'
const SIGNALS = ['SIGHUP', 'SIGINT', 'SIGTERM']

const runCopy = (script, argv) =>
  new Promise((done, fail) => {
    const child = spawn(process.execPath, [script, ...argv], {
      env: { ...process.env, [DONE]: '1' },
      stdio: 'inherit',
    })
    const forward = (signal) => child.kill(signal)
    for (const signal of SIGNALS) process.on(signal, forward)
    const end = () => {
      for (const signal of SIGNALS) process.off(signal, forward)
    }
    child.on('error', (error) => {
      end()
      fail(error)
    })
    child.on('close', (code) => {
      end()
      done(code ?? 1)
    })
  })

/**
 * Refreshes `flow-main` and runs `name` of the new copy with `argv`. The new copy writes to the output of this process.
 * Returns `{ result: { output: '', code } }` of that run, `{ failed }` with the line of a refresh that failed, or `{}`
 * in a copy that such a run started.
 */
export const selfRefresh = async (name, argv) => {
  if (process.env[DONE]) return {}
  const refresh = refreshFlowMain()
  if (refresh.code !== 0) return { failed: refresh.output }
  if (refresh.output.includes('; ')) console.error(refresh.output)
  const code = await runCopy(join(STATE_DIR, 'flow-main', FLOW_SCRIPTS, name), argv)
  return { result: { output: '', code } }
}
