import { parseCommand, UsageError, USAGE } from './args.js'

export interface CliIo {
  out: (text: string) => void
  err: (text: string) => void
}

const processIo: CliIo = {
  out: (text) => process.stdout.write(text),
  err: (text) => process.stderr.write(text),
}

/**
 * Runs one command and returns its exit code:
 * 0 done, 1 error or refusal, 2 the limit of `wait-reply`.
 */
export const runCli = (argv: string[], io: CliIo = processIo): Promise<number> => {
  try {
    const parsed = parseCommand(argv)
    io.err(`${parsed.command}: not implemented\n`)
    return Promise.resolve(1)
  } catch (error) {
    if (error instanceof UsageError) {
      io.err(`wishem-driver: ${error.message}\n${USAGE}`)
      return Promise.resolve(1)
    }
    throw error
  }
}
