// Starts a check of the script `A` with a code checker and prints one JSON line for each event.
// Arguments: <case> <folder> <memoryMb> <timeoutMs> <mode>. The cases are in `limit-cases.ts`.
// Modes: `check` (one check, then close), `idle` (one check, print `idle`, then wait), `abort` (one check, send SIGABRT to the process at `started`, then close), `fork` (fork the check
// process, send a check, print `sent` when the send is complete, then wait).
import { fork } from 'node:child_process'
import type { ComponentTypeDefinition } from '@thrashplay/wishem-core'
import { createCodeChecker } from '@thrashplay/wishem-agent/check/checker'
import { CASES } from './limit-cases.ts'
import { PROCESS_FILE, processArguments, processForkOptions } from './options.ts'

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
    if (mode === 'abort') {
      process.kill(pid, 'SIGABRT')
    }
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

const hold = (): void => {
  setInterval(() => undefined, 1000)
}

if (mode === 'fork') {
  const child = fork(PROCESS_FILE, processArguments(Number(memory), Number(timeout)), processForkOptions())
  print({ event: 'forked', pid: child.pid })
  const request = {
    kind: 'script',
    name: 'A',
    code: CASES[caseName] ?? '',
    sidecar,
    definitions: [definition],
    folder,
    root: folder,
    others: [],
  }
  child.send({ kind: 'check', id: 1, request }, () => {
    print({ event: 'sent' })
    hold()
  })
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
