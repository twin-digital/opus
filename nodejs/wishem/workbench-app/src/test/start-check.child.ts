// Starts the workbench like call-tools.ts, and prints the events of the code check process, for the tests.
// Usage: node start-check.child.ts --calls <file> [--check-limit <ms>] [the options of start.ts]
// Lines: `started <pid>` when a check starts in a process, `exit <pid> <signal or code>` after the exit of a process.
import { readFileSync } from 'node:fs'
import { parseArgs } from 'node:util'
import { callThroughClient, parseCalls } from '../../scripts/call-tools.ts'
import { OPTION_SPEC, optionsFromValues, runWorkbench } from '../../scripts/start.ts'

const { values } = parseArgs({
  options: { ...OPTION_SPEC, calls: { type: 'string' }, 'check-limit': { type: 'string' } },
})
const limit = values['check-limit']
const calls = parseCalls(readFileSync(values.calls ?? '', 'utf8'), values.calls ?? '')

await runWorkbench(
  {
    ...optionsFromValues(values),
    checker: {
      ...(limit === undefined ? {} : { timeoutMs: Number(limit) }),
      onStarted: (pid) => {
        console.log(`started ${String(pid)}`)
      },
      onExit: (pid, code, signal) => {
        console.log(`exit ${String(pid)} ${signal ?? String(code)}`)
      },
    },
  },
  async (workbench) => {
    await callThroughClient(workbench, calls, (line) => {
      console.log(line)
    })
  },
)
