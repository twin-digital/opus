import { spawn } from 'node:child_process'
import { createHash } from 'node:crypto'
import { closeSync, openSync, writeSync } from 'node:fs'
import { readFile } from 'node:fs/promises'
import { join } from 'node:path'
import type { CliIo } from './cli.js'
import { RunError } from './config.js'
import { readRun, readVision } from './run.js'
import { endRun, readState, realClock, runStatus, type Clock } from './submit.js'

const PRIVATE = 'private'
const WINDOW_MS = 300_000
const STOP_GRACE_MS = 10_000
const STOPPED_CODE = 4
const PICTURE = /\.(?:png|jpe?g|gif|webp)$/i
const REFUSAL = /permission|denied|haven't granted/i
const NO_PREFLIGHT = 'the run has no passing preflight; run preflight first.'
const NO_WORK = 'the run has no work folder; make the run again with init.'

/**
 * A `Read` call that the output of the Claude command showed. `refused` is set when a refusal was given for it.
 */
export interface ReadCall {
  id: string
  file: string
  refused?: boolean
}

/**
 * A refused Read: the file, and whether its name has a picture extension.
 */
export type Refusal = { file: string; picture: boolean } | undefined

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value)

const textOf = (content: unknown): string => {
  if (typeof content === 'string') {
    return content
  }
  if (Array.isArray(content)) {
    return content
      .map((part) => (isRecord(part) && part.type === 'text' && typeof part.text === 'string' ? part.text : ''))
      .join('')
  }
  return ''
}

const parts = (line: string): Record<string, unknown> | undefined => {
  try {
    const parsed: unknown = JSON.parse(line)
    return isRecord(parsed) ? parsed : undefined
  } catch {
    return undefined
  }
}

const contentOf = (record: Record<string, unknown>): unknown[] => {
  const { message } = record
  return isRecord(message) && Array.isArray(message.content) ? (message.content as unknown[]) : []
}

/**
 * Reads one line of the stream-json output of the Claude command. Keeps each `Read` call in `calls`. Gives the refused
 * Reads of the line: a tool result that is an error with a refusal text, and the Reads in `permission_denials` of the
 * result line that no earlier line gave. A refused Read of a file that does not exist is not a refusal.
 */
export const classifyReadRefusal = (line: string, calls: Map<string, ReadCall>): readonly NonNullable<Refusal>[] => {
  const record = parts(line)
  if (record === undefined) {
    return []
  }
  const found: NonNullable<Refusal>[] = []
  const add = (file: string): void => {
    found.push({ file, picture: PICTURE.test(file) })
  }
  if (record.type === 'assistant') {
    for (const item of contentOf(record)) {
      if (isRecord(item) && item.type === 'tool_use' && item.name === 'Read' && typeof item.id === 'string') {
        const input = item.input
        if (isRecord(input) && typeof input.file_path === 'string') {
          calls.set(item.id, { id: item.id, file: input.file_path })
        }
      }
    }
  } else if (record.type === 'user') {
    for (const item of contentOf(record)) {
      if (!isRecord(item) || item.type !== 'tool_result' || item.is_error !== true) {
        continue
      }
      const call = typeof item.tool_use_id === 'string' ? calls.get(item.tool_use_id) : undefined
      if (call !== undefined && call.refused !== true && REFUSAL.test(textOf(item.content))) {
        call.refused = true
        add(call.file)
      }
    }
  } else if (record.type === 'result' && Array.isArray(record.permission_denials)) {
    for (const denial of record.permission_denials as unknown[]) {
      if (!isRecord(denial) || denial.tool_name !== 'Read' || !isRecord(denial.tool_input)) {
        continue
      }
      const file = denial.tool_input.file_path
      const call = typeof denial.tool_use_id === 'string' ? calls.get(denial.tool_use_id) : undefined
      if (typeof file === 'string' && call?.refused !== true) {
        if (call !== undefined) {
          call.refused = true
        }
        add(file)
      }
    }
  }
  return found
}

/**
 * The prompt of the designer agent: the brief, for an open vision the section "The vision", and the section "Your files".
 */
export const designerPrompt = (
  brief: string,
  paths: { run: string; project: string; work: string },
  vision?: string,
): string =>
  [
    brief.replace(/\n+$/, ''),
    '',
    ...(vision === undefined ? [] : ['## The vision', '', vision.replace(/\n+$/, ''), '']),
    '## Your files',
    '',
    `- The game project: ${paths.project}`,
    `- Your work folder: ${paths.work}`,
    '- `wishem-driver shot <name>.png` saves a screenshot of the workbench in your work folder.',
    `- \`wishem-image-trial pictures ${paths.run}\` copies the current picture of each slot, and each output picture of each stage, to ${join(paths.work, 'pictures')}/.`,
    '- Look at each PNG file with the Read tool.',
    '- Save each screenshot and each other file in your work folder. Do not use a scratchpad folder or another folder.',
    `- \`wishem-image-trial submit ${paths.run}\` and \`wishem-image-trial status ${paths.run}\` submit the set and give the state of the run.`,
    '',
  ].join('\n')

/**
 * The options of `startDesigner`. `clock`, `windowMs`, and `stopGraceMs` are for tests.
 */
export interface StartDesignerOptions {
  prompt: string
  transcript: string
  watch: boolean
  clock?: Clock
  windowMs?: number
  stopGraceMs?: number
  io?: CliIo
}

const processIo: CliIo = {
  out: (text) => process.stdout.write(text),
  err: (text) => process.stderr.write(text),
}

const PRIVATE_VARIABLES = ['WISHEM_IMAGE_TRIAL_OPERATOR', 'WISHEM_SECRETS_FILE', 'WISHEM_JUDGE_CRITERIA']

const signalGroup = (pid: number, signal: 'SIGTERM' | 'SIGKILL'): void => {
  try {
    process.kill(-pid, signal)
  } catch {
    // The group is gone.
  }
}

const groupAlive = (pid: number): boolean => {
  try {
    process.kill(-pid, 0)
    return true
  } catch (error) {
    return !(isRecord(error) && error.code === 'ESRCH')
  }
}

/**
 * The process of a watched designer has ended. A run with no end gets the end `designer-exit`. A limit end is written
 * first, so a run past a limit keeps it.
 */
const endAtExit = async (run: string, clock: Clock, io: CliIo): Promise<void> => {
  try {
    if ((await runStatus(run, { clock })).ended === undefined) {
      await endRun(run, { why: 'designer-exit', at: new Date(clock.now()).toISOString() }, { clock })
    }
  } catch (error) {
    io.err(`designer: the end was not written: ${error instanceof Error ? error.message : String(error)}\n`)
  }
}

/**
 * Starts the Claude command for the designer agent in its own process group and waits for its end. Writes each output
 * line to `transcript` (mode 0600, new file). With `watch`, the first refused Read of a picture in the first
 * `windowMs` ends the run (`read-denied`), stops the process group, and gives the code 4 and the file in `refused`.
 * With `watch`, the end of the process ends a run that has no end (`designer-exit`).
 * Rejects with a `RunError` when the run has no work folder or the transcript exists.
 */
export const startDesigner = async (
  run: string,
  options: StartDesignerOptions,
): Promise<{ code: number; refused?: string }> => {
  const io = options.io ?? processIo
  const clock = options.clock ?? realClock
  const windowMs = options.windowMs ?? WINDOW_MS
  const stopGraceMs = options.stopGraceMs ?? STOP_GRACE_MS
  const facts = await readRun(run)
  if (facts.work === undefined) {
    throw new RunError(NO_WORK)
  }
  const args = [
    '-p',
    '--output-format',
    'stream-json',
    '--verbose',
    '--settings',
    join(run, PRIVATE, 'designer-settings.json'),
    '--setting-sources',
    '',
    '--strict-mcp-config',
    '--permission-mode',
    'dontAsk',
    '--model',
    facts.designerModel,
    '--add-dir',
    facts.project,
    '--add-dir',
    facts.work,
  ]
  const env: NodeJS.ProcessEnv = {
    ...Object.fromEntries(Object.entries(process.env).filter(([name]) => !PRIVATE_VARIABLES.includes(name))),
    WISHEM_DRIVER_PROJECT: facts.project,
  }
  let fd: number
  try {
    fd = openSync(options.transcript, 'wx', 0o600)
  } catch (error) {
    if (isRecord(error) && error.code === 'EEXIST') {
      throw new RunError('the run has a designer transcript.')
    }
    throw error
  }
  const spawnedAt = clock.now()
  const child = spawn(process.env.WISHEM_IMAGE_TRIAL_CLAUDE ?? 'claude', args, {
    cwd: facts.work,
    env,
    detached: true,
    stdio: ['pipe', 'pipe', 'pipe'],
  })
  const { pid } = child
  if (options.watch && pid !== undefined) {
    io.out(`designer: started ${String(pid)}\n`)
  }
  child.stderr.on('data', (chunk: Buffer) => {
    io.err(chunk.toString())
  })
  child.stdin.on('error', () => undefined)
  child.stdin.end(options.prompt)

  const calls = new Map<string, ReadCall>()
  let pending = ''
  let stopped: string | undefined
  let handling = false
  let endFailed = false as boolean
  const queue: Promise<void>[] = []

  const stop = async (file: string): Promise<void> => {
    const at = new Date(clock.now()).toISOString()
    let ours = false
    try {
      const kept = await endRun(run, { why: 'read-denied', at, file }, { clock })
      ours = kept.why === 'read-denied' && kept.at === at && kept.file === file
      io.err(
        ours ?
          `designer: a Read of ${file} was refused; the run ended (read-denied)\n`
        : `designer: a Read of ${file} was refused\n`,
      )
    } catch (error) {
      endFailed = true
      io.err(
        `designer: a Read of ${file} was refused; the end was not written: ${error instanceof Error ? error.message : String(error)}\n`,
      )
    } finally {
      handling = false
      if (ours) {
        stopped = file
      }
      if ((ours || endFailed) && pid !== undefined) {
        signalGroup(pid, 'SIGTERM')
        setTimeout(() => {
          if (groupAlive(pid)) {
            signalGroup(pid, 'SIGKILL')
          }
        }, stopGraceMs).unref()
      }
    }
  }

  const onLine = (line: string): void => {
    if (line === '') {
      return
    }
    writeSync(fd, `${line}\n`)
    if (!options.watch || stopped !== undefined || handling) {
      return
    }
    for (const refusal of classifyReadRefusal(line, calls)) {
      if (!refusal.picture) {
        continue
      }
      if (clock.now() - spawnedAt <= windowMs) {
        handling = true
        queue.push(stop(refusal.file))
        return
      }
      io.err(`designer: a Read of ${refusal.file} was refused\n`)
    }
  }

  child.stdout.on('data', (chunk: Buffer) => {
    pending += chunk.toString()
    const rows = pending.split('\n')
    pending = rows.pop() ?? ''
    rows.forEach(onLine)
  })

  const code = await new Promise<number>((resolve) => {
    child.on('error', (error) => {
      io.err(`claude: ${error.message}\n`)
      resolve(1)
    })
    child.on('close', (exit, signal) => {
      resolve(exit ?? (signal === null ? 1 : 128))
    })
  })
  onLine(pending)
  closeSync(fd)
  await Promise.all(queue)
  if (stopped === undefined && !endFailed && options.watch) {
    await endAtExit(run, clock, io)
  }
  if (stopped === undefined) {
    return { code: endFailed ? 1 : code }
  }
  return { code: STOPPED_CODE, refused: stopped }
}

interface PreflightRecordShape {
  pass?: boolean
  settingsSha256?: string
  model?: string
}

const passingPreflight = async (run: string, model: string): Promise<boolean> => {
  const text = await readFile(join(run, PRIVATE, 'preflight.json'), 'utf8').catch(() => undefined)
  const settings = await readFile(join(run, PRIVATE, 'designer-settings.json')).catch(() => undefined)
  if (text === undefined || settings === undefined) {
    return false
  }
  const record = parts(text) as PreflightRecordShape | undefined
  return (
    record?.pass === true &&
    record.model === model &&
    record.settingsSha256 === createHash('sha256').update(settings).digest('hex')
  )
}

/**
 * The command `designer`: checks the run, starts the designer agent with the brief and the section "Your files", and
 * gives the exit code of the Claude command, or 4 when the run monitor stopped it. Rejects with a `RunError` for a
 * refused run.
 */
export const runDesigner = async (
  run: string,
  options: Omit<StartDesignerOptions, 'prompt' | 'transcript' | 'watch'> = {},
): Promise<number> => {
  const io = options.io ?? processIo
  const facts = await readRun(run)
  if (facts.work === undefined) {
    throw new RunError(NO_WORK)
  }
  const clock = options.clock ?? realClock
  if ((await readState(run)).startedAt === undefined) {
    throw new RunError('the run has not started.')
  }
  const { ended } = await runStatus(run, { clock })
  if (ended !== undefined) {
    throw new RunError(`the run ended: ${ended.why}.`)
  }
  const transcript = join(run, PRIVATE, 'designer.jsonl')
  if (
    await readFile(transcript).then(
      () => true,
      () => false,
    )
  ) {
    throw new RunError('the run has a designer transcript.')
  }
  if (!(await passingPreflight(run, facts.designerModel))) {
    throw new RunError(NO_PREFLIGHT)
  }
  const brief = await readFile(join(run, PRIVATE, 'brief.md'), 'utf8')
  const vision = await readVision(run, facts).catch(() => {
    throw new RunError('the vision file of the run cannot be read.')
  })
  const prompt = designerPrompt(brief, { run, project: facts.project, work: facts.work }, vision)
  const result = await startDesigner(run, { ...options, io, prompt, transcript, watch: true })
  if (result.refused === undefined) {
    io.out(`designer: ended with exit code ${String(result.code)}\n`)
  }
  return result.code
}
