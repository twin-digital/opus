import { join } from 'node:path'
import { parseArgs } from 'node:util'
import { calibrate, formatCalibration } from './calibrate.js'
import { runBaseline, formatBaseline, type BaselineOptions } from './baseline.js'
import { compareBaseline } from './compare-baseline.js'
import { compareRuns } from './compare.js'
import { RunError } from './config.js'
import { runDesigner } from './designer.js'
import { evaluateRun } from './evaluate.js'
import { startGateway } from './gateway.js'
import { formatMeasures, measureRun, writeMeasures } from './measures.js'
import { copyPictures } from './pictures.js'
import { preflight, type Colour } from './preflight.js'
import { initRun, readRun, startRun } from './run.js'
import { scanTranscript } from './scan.js'
import { formatResult, formatStatus, NotQuiet, runStatus, submit, type SubmitOptions } from './submit.js'

export interface CliIo {
  out: (text: string) => void
  err: (text: string) => void
}

export const USAGE = `usage:
  wishem-image-trial init <run> --project <copy> --config <file> --brief <file> --criteria <file> [--vision <file>]
  wishem-image-trial start <run>
  wishem-image-trial gateway <run> [--port <n>] [--image-service <url>]
  wishem-image-trial submit <run>
  wishem-image-trial status <run>
  wishem-image-trial pictures <run>
  wishem-image-trial preflight <run>
  wishem-image-trial designer <run>
  wishem-image-trial measures <run>
  wishem-image-trial evaluate <run> [--image-service <url>]
  wishem-image-trial baseline <run> [--image-service <url>]
  wishem-image-trial compare <run> <run> [<run> ...]
  wishem-image-trial compare <run> --baseline
  wishem-image-trial calibrate <run> --pictures <folder>
  wishem-image-trial scan <run> --transcript <file> --path <path> [--path <path> ...]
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
  submit?: SubmitOptions
  baseline?: BaselineOptions
  preflight?: { driver?: string; colour?: Colour }
  /**
   * Ends the command `gateway`. The default is `SIGTERM` or `SIGINT`.
   */
  stop?: Promise<void>
}

const signalled = (): Promise<void> =>
  new Promise((resolve) => {
    process.once('SIGTERM', resolve)
    process.once('SIGINT', resolve)
  })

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
        vision: { type: 'string' },
        port: { type: 'string' },
        'image-service': { type: 'string' },
        pictures: { type: 'string' },
        transcript: { type: 'string' },
        path: { type: 'string', multiple: true },
        baseline: { type: 'boolean' },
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
        ...(parsed.values.vision === undefined ? {} : { vision: parsed.values.vision }),
        repo: options.repo,
      })
      io.out(`init: ${run}\n`)
      return 0
    }
    if (command === 'gateway' && count === 2) {
      const portText = parsed.values.port
      const port = portText === undefined ? undefined : Number(portText)
      if (port !== undefined && (!Number.isInteger(port) || port < 0 || port > 65_535)) {
        io.err(USAGE)
        return 2
      }
      const stopped = options.stop ?? signalled()
      const gateway = await startGateway({
        run,
        ...(port === undefined ? {} : { port }),
        ...(parsed.values['image-service'] === undefined ? {} : { imageService: parsed.values['image-service'] }),
      })
      io.out(`gateway: listening at ${gateway.url}\n`)
      await stopped
      await gateway.close()
      return 0
    }
    if (command === 'start' && count === 2) {
      const startedAt = await startRun(run, { clock: options.clock })
      io.out(`start: ${run} at ${startedAt}\n`)
      return 0
    }
    if (command === 'submit' && count === 2) {
      io.out(`${formatResult(await submit(run, options.submit)).join('\n')}\n`)
      return 0
    }
    if (command === 'pictures' && count === 2) {
      const { files, lines } = await copyPictures(run)
      io.out(
        `${[...lines, `pictures: ${String(files.length)} files in ${join((await readRun(run)).work ?? '', 'pictures')}`].join('\n')}\n`,
      )
      return 0
    }
    if (command === 'preflight' && count === 2) {
      return (await preflight(run, { ...options.preflight, io })).pass ? 0 : 1
    }
    if (command === 'designer' && count === 2) {
      return await runDesigner(run, { io })
    }
    if (command === 'measures' && count === 2) {
      const measures = await measureRun(run)
      await writeMeasures(run, measures)
      io.out(`${formatMeasures(measures).join('\n')}\n`)
      return 0
    }
    if (command === 'evaluate' && count === 2) {
      const imageService = parsed.values['image-service']
      const arm = { ...(imageService === undefined ? {} : { imageService }), ...options.baseline }
      io.out(`${(await evaluateRun(run, options.submit, arm)).summary}\n`)
      return 0
    }
    if (command === 'baseline' && count === 2) {
      const imageService = parsed.values['image-service']
      const { result } = await runBaseline(run, {
        ...(imageService === undefined ? {} : { imageService }),
        ...options.baseline,
      })
      io.out(`${formatBaseline(result).join('\n')}\n`)
      return 0
    }
    if (command === 'compare' && count === 2 && parsed.values.baseline === true) {
      io.out(await compareBaseline(run))
      return 0
    }
    if (command === 'compare' && count >= 3) {
      io.out(await compareRuns(parsed.positionals.slice(1)))
      return 0
    }
    if (command === 'calibrate' && count === 2 && parsed.values.pictures !== undefined) {
      io.out(`${formatCalibration(await calibrate(run, parsed.values.pictures)).join('\n')}\n`)
      return 0
    }
    if (command === 'scan' && count === 2) {
      const paths = parsed.values.path ?? []
      if (parsed.values.transcript === undefined || paths.length === 0) {
        io.err(USAGE)
        return 2
      }
      const { count: tries } = await scanTranscript({ run, transcript: parsed.values.transcript, paths })
      io.out(`scan: ${String(tries)} tries\n`)
      return 0
    }
    if (command === 'status' && count === 2) {
      io.out(
        `${formatStatus(await runStatus(run, options.submit?.clock === undefined ? {} : { clock: options.submit.clock })).join('\n')}\n`,
      )
      return 0
    }
  } catch (error) {
    if (error instanceof NotQuiet) {
      io.err(`${command}: ${error.message}\n`)
      return 2
    }
    if (error instanceof RunError) {
      io.err(error.raw ? `${error.message}\n` : `${command}: ${error.message}\n`)
      return 1
    }
    throw error
  }
  io.err(USAGE)
  return 2
}
