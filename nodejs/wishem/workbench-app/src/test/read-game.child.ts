/**
 * Starts the workbench like call-tools.ts, and prints the length of the workbench record after each line, for the tests.
 * Usage: node read-game.child.ts --calls <file> [the options of start.ts]
 */
import { readFileSync } from 'node:fs'
import { parseArgs } from 'node:util'
import { callThroughClient, parseCalls } from '../../scripts/call-tools.ts'
import { OPTION_SPEC, optionsFromValues, runWorkbench } from '../../scripts/start.ts'

const { values } = parseArgs({ options: { ...OPTION_SPEC, calls: { type: 'string' } } })
const calls = parseCalls(readFileSync(values.calls ?? '', 'utf8'), values.calls ?? '')

await runWorkbench(optionsFromValues(values), async (workbench) => {
  await callThroughClient(workbench, calls, (line) => {
    console.log(line)
    console.log(`record ${String(workbench.hub.record().length)}`)
  })
})
