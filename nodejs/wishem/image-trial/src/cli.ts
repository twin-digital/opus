import { parseArgs } from 'node:util'
import { RunError } from './config.js'
import { initRun, startRun } from './run.js'

export interface CliIo {
  out: (text: string) => void
  err: (text: string) => void
}

export const USAGE = `usage:
  wishem-image-trial init <run> --project <copy> --config <file> --brief <file> --criteria <file>
  wishem-image-trial start <run>
`

const processIo: CliIo = {
  out: (text) => process.stdout.write(text),
  err: (text) => process.stderr.write(text),
}

/**
 * The options of the command line. `repo` and `clock` are for tests.
 */
export interface CliOptions {
  io?: CliIo
  repo?: string
  clock?: () => number
}

/**
 * Runs one command. Gives the exit code: 0 done, 1 a fault of the run, 2 a wrong command line.
 */
export const runCli = async (argv: string[], options: CliOptions = {}): Promise<number> => {
  const io = options.io ?? processIo
  let parsed
  try {
    parsed = parseArgs({
      args: argv,
      allowPositionals: true,
      options: {
        project: { type: 'string' },
        config: { type: 'string' },
        brief: { type: 'string' },
        criteria: { type: 'string' },
      },
    })
  } catch {
    io.err(USAGE)
    return 2
  }
  const [command, run] = parsed.positionals
  const count = parsed.positionals.length
  const { project, config, brief, criteria } = parsed.values
  try {
    if (command === 'init' && count === 2) {
      if (project === undefined || config === undefined || brief === undefined || criteria === undefined) {
        io.err(USAGE)
        return 2
      }
      await initRun({
        run,
        project,
        config,
        brief,
        criteria,
        repo: options.repo,
      })
      io.out(`init: ${run}\n`)
      return 0
    }
    if (command === 'start' && count === 2) {
      const startedAt = await startRun(run, { clock: options.clock })
      io.out(`start: ${run} at ${startedAt}\n`)
      return 0
    }
  } catch (error) {
    if (error instanceof RunError) {
      io.err(error.raw ? `${error.message}\n` : `${command}: ${error.message}\n`)
      return 1
    }
    throw error
  }
  io.err(USAGE)
  return 2
}
