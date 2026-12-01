// Starts a check of the script `A` with a code checker and prints one JSON line for each event.
// Arguments: <case> <folder> <memoryMb> <timeoutMs> <mode>. The cases are in `limit-cases.ts`.
// Modes: `check` (one check, then close), `idle` (one check, print `idle`, then wait), `fork` (print the
// process ID of the check process as soon as it exists, then wait).
import { readFileSync, readdirSync } from 'node:fs'
import type { ComponentTypeDefinition } from '@thrashplay/wishem-core'
import { createCodeChecker } from '@thrashplay/wishem-agent/check/checker'
import { CASES } from './limit-cases.ts'

const [caseName = 'good', folder = '', memory = '512', timeout = '10000', mode = 'check'] = process.argv.slice(2)
const COLOR = 'ct_d85ac719-7dd0-45d8-bf98-0da9e6ab0512'
const FIELD = 'fld_694d6cb2-97e8-444e-961e-aa76744837fb'
const definition = {
  id: COLOR,
  label: 'Color',
  fields: [{ id: FIELD, label: 'color', type: 'string' }],
} as ComponentTypeDefinition
const sidecar = JSON.stringify({ componentType: COLOR, props: { color: FIELD } })

const print = (event: Record<string, unknown>): void => {
  process.stdout.write(`${JSON.stringify(event)}\n`)
}

const checker = createCodeChecker({
  memoryMb: Number(memory),
  timeoutMs: Number(timeout),
  onStarted: (pid) => {
    print({ event: 'started', pid })
  },
  onExit: (pid, code, signal) => {
    print({ event: 'exit', pid, code, signal })
  },
})

const run = async (name: string): Promise<void> => {
  try {
    const check = await checker.checkCode('script', 'A', CASES[name] ?? '', sidecar, [definition], { folder })
    print({ event: 'result', problems: check.problems.length })
  } catch (error) {
    print({ event: 'error', reason: (error as { reason?: string }).reason, message: (error as Error).message })
  }
}

const childrenOf = (parent: number): number[] =>
  readdirSync('/proc')
    .filter((entry) => /^\d+$/.test(entry))
    .filter((entry) => {
      try {
        const stat = readFileSync(`/proc/${entry}/stat`, 'utf8')
        return Number(stat.slice(stat.lastIndexOf(')') + 2).split(' ')[1]) === parent
      } catch {
        return false
      }
    })
    .map(Number)

const hold = (): void => {
  setInterval(() => undefined, 1000)
}

if (mode === 'fork') {
  void run(caseName)
  const poll = (): void => {
    const child = childrenOf(process.pid).at(0)
    if (child === undefined) {
      setImmediate(poll)
    } else {
      print({ event: 'forked', pid: child })
      hold()
    }
  }
  poll()
} else {
  await run(caseName)
  if (mode === 'idle') {
    print({ event: 'idle' })
    hold()
  } else {
    await checker.close()
    print({ event: 'done' })
    process.exit(0)
  }
}
