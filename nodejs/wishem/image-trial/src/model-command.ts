import { spawn } from 'node:child_process'
import { randomBytes, timingSafeEqual } from 'node:crypto'
import { appendFile, mkdir, readdir, readFile, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { RunError } from './config.js'
import { readJsonLines } from './gateway.js'
import { readRun } from './run.js'

/**
 * One line of `private/model.jsonl`. A call of the model command writes a line `started` before it runs `claude`, and a
 * line `done` or `failed` after. A refusal has `refused`. The model host writes the lines of the phase `host`.
 */
export interface ModelLine {
  at: string
  phase: 'run' | 'operator' | 'host'
  model?: string
  images?: number
  status: 'started' | 'done' | 'failed' | 'refused'
  tokens?: { input: number; output: number }
  refused?: string
  answer?: number
}

const PRIVATE = 'private'
const REFUSED_CODE = 3
const OPERATOR_FILE = 'operator-token'
const NOT_CORRECT = 'The operator token is not correct.'

/**
 * The operator token of a run (`private/operator-token`, 32 hexadecimal characters, mode 0600). Writes a new token when
 * the file is missing, else keeps it.
 */
export const ensureOperatorToken = async (run: string): Promise<string> => {
  const file = join(run, PRIVATE, OPERATOR_FILE)
  const kept = (await readFile(file, 'utf8').catch(() => '')).trim()
  if (kept !== '') {
    return kept
  }
  const token = randomBytes(16).toString('hex')
  await writeFile(file, token, { mode: 0o600, flag: 'wx' }).catch((error: unknown) => {
    if ((error as { code?: string }).code !== 'EEXIST') {
      throw error
    }
  })
  return (await readFile(file, 'utf8')).trim()
}

const tokenMatches = async (run: string, given: string): Promise<boolean> => {
  const kept = Buffer.from((await readFile(join(run, PRIVATE, OPERATOR_FILE), 'utf8').catch(() => '')).trim())
  const offered = Buffer.from(given)
  return kept.length > 0 && kept.length === offered.length && timingSafeEqual(kept, offered)
}

/**
 * Reads the record of the model calls of a run.
 */
export const readModelRecord = async (run: string): Promise<readonly ModelLine[]> =>
  (await readJsonLines(join(run, PRIVATE, 'model.jsonl'))) as unknown as ModelLine[]

/**
 * The output of the model command. The default is the standard output and the standard error of the process.
 */
export interface ModelIo {
  out: (data: Buffer) => void
  err: (data: Buffer) => void
}

const processIo: ModelIo = {
  out: (data) => process.stdout.write(data),
  err: (data) => process.stderr.write(data),
}

const modelOf = (args: readonly string[]): string | undefined => {
  for (const [index, argument] of args.entries()) {
    if (argument === '--model') {
      return args[index + 1]
    }
    if (argument.startsWith('--model=')) {
      return argument.slice('--model='.length)
    }
  }
  return undefined
}

const countImages = async (folder: string): Promise<number> =>
  (await readdir(folder).catch(() => [])).filter((name) => name.toLowerCase().endsWith('.png')).length

const isTable = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value)

const count = (value: unknown): number => (typeof value === 'number' && Number.isFinite(value) ? value : 0)

/**
 * The `result` and the tokens of the JSON output of `claude`. Gives nothing for an output that is not JSON.
 */
const readOutput = (text: string): { result?: string; tokens?: { input: number; output: number } } => {
  let parsed: unknown
  try {
    parsed = JSON.parse(text)
  } catch {
    return {}
  }
  if (!isTable(parsed)) {
    return {}
  }
  const usage = isTable(parsed.usage) ? parsed.usage : undefined
  return {
    ...(typeof parsed.result === 'string' ? { result: parsed.result } : {}),
    ...(usage === undefined ?
      {}
    : {
        tokens: {
          input:
            count(usage.input_tokens) + count(usage.cache_creation_input_tokens) + count(usage.cache_read_input_tokens),
          output: count(usage.output_tokens),
        },
      }),
  }
}

interface Ended {
  code: number
  stdout: Buffer
}

/**
 * Runs `claude` with the standard input of this process and gives the output to `io` unchanged.
 */
const runClaude = (
  command: readonly string[],
  args: readonly string[],
  cwd: string,
  io: ModelIo,
  stdin: 'inherit' | 'ignore',
): Promise<Ended> =>
  new Promise((resolve) => {
    const [program = 'claude', ...lead] = command
    const chunks: Buffer[] = []
    const child = spawn(program, [...lead, ...args], { cwd, stdio: [stdin, 'pipe', 'pipe'] })
    child.stdout.on('data', (chunk: Buffer) => {
      chunks.push(chunk)
      io.out(chunk)
    })
    child.stderr.on('data', (chunk: Buffer) => {
      io.err(chunk)
    })
    child.on('error', (error) => {
      io.err(Buffer.from(`claude: ${error.message}\n`))
      resolve({ code: 1, stdout: Buffer.concat(chunks) })
    })
    child.on('close', (code, signal) => {
      resolve({ code: code ?? (signal === null ? 1 : 128), stdout: Buffer.concat(chunks) })
    })
  })

/**
 * One model call of a run. Refuses with 3 (and a line with the reason) when the run has not started, the time ended, or
 * the safety stop is reached (a `modelCalls` of `null` has no safety stop). Else it runs `claude` and ends with its
 * exit code. A call with the operator token passes the three limits and has the phase `operator`; a wrong token gives 3.
 * `claude`, `clock`, `io`, and `stdin` are for tests.
 */
export const runModelCommand = async (options: {
  run: string
  args: readonly string[]
  cwd: string
  claude?: readonly string[]
  clock?: () => number
  io?: ModelIo
  stdin?: 'inherit' | 'ignore'
  operator?: string
}): Promise<number> => {
  const io = options.io ?? processIo
  const clock = options.clock ?? Date.now
  const facts = await readRun(options.run)
  const folder = join(options.run, PRIVATE)
  const recordFile = join(folder, 'model.jsonl')
  const state = (await readJsonFile(join(folder, 'state.json'))) as { startedAt?: string } | null
  const record = await readModelRecord(options.run)
  const append = (line: ModelLine) => appendFile(recordFile, `${JSON.stringify(line)}\n`, { mode: 0o600 })
  const stamp = () => new Date(clock()).toISOString()
  const model = modelOf(options.args)
  const calls = record.filter(({ phase, status }) => phase === 'run' && status === 'started').length

  const operator = options.operator !== undefined && options.operator !== ''
  let reason: string | undefined
  if (operator) {
    if (!(await tokenMatches(options.run, options.operator ?? ''))) {
      await append({ at: stamp(), phase: 'operator', status: 'refused', refused: NOT_CORRECT })
      io.err(Buffer.from(`${NOT_CORRECT}\n`))
      return REFUSED_CODE
    }
  } else if (state?.startedAt === undefined) {
    reason = 'The run has not started.'
  } else if (clock() - Date.parse(state.startedAt) > facts.limits.minutes * 60_000) {
    reason = 'The time of the run ended.'
  } else if (facts.limits.modelCalls !== null && calls >= facts.limits.modelCalls) {
    reason = `The safety stop of the model calls is ${String(facts.limits.modelCalls)}.`
  }
  if (reason !== undefined) {
    await append({ at: stamp(), phase: 'run', status: 'refused', refused: reason })
    io.err(Buffer.from(`${reason}\n`))
    return REFUSED_CODE
  }

  const images = await countImages(options.cwd)
  const base = { phase: operator ? 'operator' : 'run', ...(model === undefined ? {} : { model }), images } as const
  await append({ at: stamp(), ...base, status: 'started' })
  const ended = await runClaude(
    options.claude ?? [process.env.WISHEM_IMAGE_TRIAL_CLAUDE ?? 'claude'],
    options.args,
    options.cwd,
    io,
    options.stdin ?? 'inherit',
  )

  const { result, tokens } = readOutput(ended.stdout.toString('utf8'))
  const number = record.filter(({ status }) => status === 'started').length + 1
  let answer: number | undefined
  if (result !== undefined) {
    await mkdir(join(folder, 'model'), { recursive: true, mode: 0o700 })
    await writeFile(
      join(folder, 'model', `${String(number)}.json`),
      `${JSON.stringify({ ...(model === undefined ? {} : { model }), images, result })}\n`,
      { mode: 0o600 },
    )
    answer = number
  }
  await append({
    at: stamp(),
    ...base,
    status: ended.code === 0 ? 'done' : 'failed',
    ...(tokens === undefined ? {} : { tokens }),
    ...(answer === undefined ? {} : { answer }),
  })
  return ended.code
}

const readJsonFile = async (file: string): Promise<unknown> => {
  const text = await readFile(file, 'utf8').catch(() => null)
  return text === null ? null : (JSON.parse(text) as unknown)
}

/**
 * The bin: one call with the environment of the workbench of the run. Gives the exit code.
 */
export const runModelBin = async (argv: string[]): Promise<number> => {
  const run = process.env.WISHEM_IMAGE_TRIAL_RUN
  if (run === undefined || run === '') {
    process.stderr.write('model: WISHEM_IMAGE_TRIAL_RUN is not set.\n')
    return 1
  }
  try {
    return await runModelCommand({
      run,
      args: argv,
      cwd: process.cwd(),
      operator: process.env.WISHEM_IMAGE_TRIAL_OPERATOR,
    })
  } catch (error) {
    if (error instanceof RunError) {
      process.stderr.write(`model: ${error.message}\n`)
      return 1
    }
    throw error
  }
}
