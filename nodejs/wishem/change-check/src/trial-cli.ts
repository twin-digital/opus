import { resolve } from 'node:path'
import { parseArgs } from 'node:util'
import { done, start, status, type TrialClock } from './trial-commands.js'
import { TrialError } from './trial-requests.js'

export interface CliIo {
  out: (text: string) => void
  err: (text: string) => void
}

export const USAGE = `usage:
  wishem-change-trial start <run folder> --project <copy> [--requests <file>] [--wishem <command>] [--driver <command>] [--test-limit <s>]
  wishem-change-trial done <run folder>
  wishem-change-trial status <run folder>
`

const processIo: CliIo = {
  out: (text) => process.stdout.write(text),
  err: (text) => process.stderr.write(text),
}

const realClock: TrialClock = {
  now: () => Date.now(),
  sleep: (ms) =>
    new Promise<void>((finish) => {
      setTimeout(finish, ms)
    }),
}

export interface CliOptions {
  io?: CliIo
  clock?: TrialClock
  quietMs?: number
  quietLimitMs?: number
  pollMs?: number
}

const need = (value: string | undefined, name: string): string => {
  if (value === undefined) {
    throw new TrialError(`start needs ${name}`)
  }
  return value
}

const positive = (value: string | undefined): number | undefined => {
  if (value === undefined) {
    return undefined
  }
  const number = /^\d+$/.test(value) ? Number(value) : 0
  if (number <= 0) {
    throw new TrialError('--test-limit needs a whole number of seconds above 0')
  }
  return number
}

/**
 * Runs one command. Gives the exit code: 0 done, 1 refusal or error, 2 the workbench still writes a picture.
 */
export const runCli = async (argv: string[], options: CliOptions = {}): Promise<number> => {
  const io = options.io ?? processIo
  const clock = options.clock ?? realClock
  try {
    const { positionals, values } = parseArgs({
      args: argv,
      allowPositionals: true,
      options: {
        project: { type: 'string' },
        requests: { type: 'string' },
        wishem: { type: 'string' },
        driver: { type: 'string' },
        'test-limit': { type: 'string' },
      },
    })
    const [command, run] = positionals
    if (positionals.length !== 2 || !['start', 'done', 'status'].includes(command)) {
      io.err(USAGE)
      return 1
    }
    const folder = resolve(run)
    const reply =
      command === 'start' ?
        start(
          folder,
          {
            project: resolve(need(values.project, '--project')),
            requests: values.requests === undefined ? undefined : resolve(values.requests),
            wishem: values.wishem,
            driver: values.driver,
            testLimit: positive(values['test-limit']),
          },
          clock,
        )
      : command === 'done' ?
        await done(
          folder,
          { quietMs: options.quietMs, quietLimitMs: options.quietLimitMs, pollMs: options.pollMs },
          clock,
        )
      : status(folder, clock)
    io.out(reply.out)
    return reply.exitCode
  } catch (error) {
    if (error instanceof TrialError) {
      io.err(`wishem-change-trial: ${error.message}\n`)
    } else {
      io.err(`${USAGE}${error instanceof Error ? error.message : String(error)}\n`)
    }
    return 1
  }
}
