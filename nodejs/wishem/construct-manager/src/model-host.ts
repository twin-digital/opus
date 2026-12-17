import { spawn } from 'node:child_process'
import { appendFile, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { ModelCommandError, criteriaMarkOf, scrubNote } from '@thrashplay/wishem-scripts'
import type { ModelAnswer, ModelRequest } from '@thrashplay/wishem-scripts'

const MARKER = '{{criteria}}'
const LIMIT_MS = 120_000
const MAX_IMAGES = 26
const TAIL = 300
const REFUSAL_EXIT = 3

const MISSING = 'The Claude command is not on the path. Install Claude Code and log in with claude.'
const STOPPED = 'The task was stopped.'

/**
 * A refusal of the host or of a model command (the exit code 3). The run fails with its text.
 */
export class ModelRefusedError extends Error {
  constructor(message: string) {
    super(message)
    this.name = 'ModelRefusedError'
  }
}

export interface ModelHostOptions {
  /**
   * The program and its fixed arguments. Default: `WISHEM_MODEL_COMMAND`, or `claude`.
   */
  command?: readonly string[]
  /**
   * The text of the criteria, with no line break.
   */
  criteria?: string
  /**
   * The system texts that hold the marker `{{criteria}}`.
   */
  fixedTexts?: readonly string[]
  /**
   * `off` turns off the word-for-word scrub of the JSON strings of a model answer. Default: `on`.
   */
  leakCheck?: 'on' | 'off'
  /**
   * The file of the model log. With no value, the host writes no log.
   */
  log?: string
  /**
   * The variables that the command gets besides the environment of the process.
   */
  env?: Readonly<Record<string, string>>
  /**
   * The limit of one ask. Default: 120 seconds.
   */
  timeoutMs?: number
}

export interface ModelHost {
  readonly criteriaMark: string
  ask(request: ModelRequest, signal?: AbortSignal): Promise<ModelAnswer>
  stop(): Promise<void>
}

interface Outcome {
  code: number | null
  stdout: string
  stderr: string
  timedOut: boolean
}

const tail = (text: string): string => text.trim().slice(-TAIL)

const imageName = (index: number): string => `${String.fromCharCode(97 + index)}.png`

const claudeArguments = (prompt: string, request: ModelRequest): string[] => [
  '-p',
  prompt,
  '--model',
  request.model,
  '--system-prompt',
  request.system,
  '--output-format',
  'json',
  '--no-session-persistence',
  '--tools',
  'Read',
  '--allowedTools',
  'Read(./**)',
  '--permission-mode',
  'dontAsk',
  '--restricted',
  '--strict-mcp-config',
  '--disable-slash-commands',
  '--safe-mode',
]

const promptOf = (text: string, count: number): string => {
  if (count === 0) {
    return text
  }
  const names = Array.from({ length: count }, (_, index) => imageName(index)).join(', ')
  return `${text}\n\nThe pictures are the files ${names} in this order. Read each one.`
}

/**
 * Reads the file of the criteria and replaces each line break and each run of white space with one space.
 */
export const readCriteriaFile = async (file: string): Promise<string> =>
  (await readFile(file, 'utf8')).replace(/\s+/g, ' ').trim()

/**
 * Makes the model host: it runs the Claude command for each ask, in a new temporary folder that holds the
 * pictures, and puts the criteria in place of the marker of a fixed system text. The command runs in its own
 * process group, with the login of the user. The host never gives the criteria to a log or to an error.
 */
export const createModelHost = (options: ModelHostOptions = {}): ModelHost => {
  const { criteria, fixedTexts = [], leakCheck = 'on', log, env = {}, timeoutMs = LIMIT_MS } = options
  const hasCriteria = criteria !== undefined && criteria !== ''
  const killers = new Set<() => void>()
  const pending = new Set<Promise<unknown>>()
  let stopped = false

  const programOf = (): readonly string[] => {
    if (options.command !== undefined) {
      return options.command
    }
    const fromEnvironment = process.env.WISHEM_MODEL_COMMAND
    return [fromEnvironment === undefined || fromEnvironment === '' ? 'claude' : fromEnvironment]
  }

  // Removes the criteria from a text that comes from the command.
  const scrub = (text: string): string =>
    hasCriteria ?
      [criteria, JSON.stringify(criteria).slice(1, -1)].reduce((out, form) => out.split(form).join('[criteria]'), text)
    : text

  // Removes each 5-word run of the criteria from each JSON string of a model answer.
  const scrubAnswer = (text: string): string => {
    const whole = scrub(text)
    if (!hasCriteria || leakCheck === 'off') {
      return whole
    }
    return whole.replace(/"(?:[^"\\]|\\.)*"/g, (literal) => {
      try {
        const value = JSON.parse(literal) as string
        const clean = scrubNote(value, criteria)
        return clean === value ? literal : JSON.stringify(clean)
      } catch {
        return `"${scrubNote(literal.slice(1, -1), criteria)}"`
      }
    })
  }

  const writeLog = async (model: string, reason: string): Promise<void> => {
    if (log === undefined || log === '') {
      return
    }
    const line = { time: new Date().toISOString(), model, status: 'refused', reason }
    await appendFile(log, `${JSON.stringify(line)}\n`)
  }

  const resolveSystem = async (request: ModelRequest): Promise<string> => {
    const fixed = fixedTexts.includes(request.system)
    if (request.text.includes(MARKER) || (!fixed && request.system.includes(MARKER))) {
      await writeLog(request.model, 'criteria-refused')
      throw new ModelRefusedError('The criteria marker is not in a fixed text.')
    }
    if (!fixed) {
      return request.system
    }
    if (!hasCriteria) {
      throw new ModelRefusedError('The model service has no criteria.')
    }
    return request.system.split(MARKER).join(criteria)
  }

  const execute = (
    program: readonly string[],
    args: string[],
    cwd: string,
    signal: AbortSignal | undefined,
  ): Promise<Outcome> =>
    new Promise((resolve, reject) => {
      const [file, ...fixed] = program
      const child = spawn(file, [...fixed, ...args], {
        cwd,
        detached: true,
        env: { ...process.env, ...env },
        stdio: ['ignore', 'pipe', 'pipe'],
      })
      let stdout = ''
      let stderr = ''
      let timedOut = false
      let aborted = false
      const killGroup = () => {
        try {
          if (child.pid !== undefined) {
            process.kill(-child.pid, 'SIGKILL')
          }
        } catch {
          // The group has ended already.
        }
      }
      const onAbort = () => {
        aborted = true
        killGroup()
      }
      const timer = setTimeout(() => {
        timedOut = true
        killGroup()
      }, timeoutMs)
      const clear = () => {
        killers.delete(onAbort)
        clearTimeout(timer)
        signal?.removeEventListener('abort', onAbort)
      }
      killers.add(onAbort)
      signal?.addEventListener('abort', onAbort)
      child.stdout.on('data', (chunk: Buffer) => (stdout += chunk.toString()))
      child.stderr.on('data', (chunk: Buffer) => (stderr += chunk.toString()))
      child.once('error', (error: NodeJS.ErrnoException) => {
        clear()
        reject(error.code === 'ENOENT' ? new Error(MISSING) : error)
      })
      child.once('close', (code) => {
        clear()
        killGroup()
        if (aborted) {
          reject(new Error(STOPPED))
        } else {
          resolve({ code, stdout, stderr, timedOut })
        }
      })
    })

  const answerOf = (outcome: Outcome): ModelAnswer => {
    const fail = (reason: string) => new ModelCommandError(`The model command failed: ${tail(scrub(reason))}`)
    if (outcome.timedOut) {
      throw new ModelCommandError('The model command did not answer in 120 seconds.')
    }
    if (outcome.code === REFUSAL_EXIT) {
      const first = scrub(outcome.stderr.trim().split('\n')[0] ?? '')
      throw new ModelRefusedError(first === '' ? 'The model command refused the ask.' : first)
    }
    if (outcome.code !== 0) {
      throw fail(outcome.stderr || outcome.stdout)
    }
    let parsed: unknown
    try {
      parsed = JSON.parse(outcome.stdout)
    } catch {
      throw fail(outcome.stderr || outcome.stdout)
    }
    const { result, is_error: failed, usage } = (parsed ?? {}) as Record<string, unknown>
    if (failed === true || typeof result !== 'string') {
      throw fail(outcome.stderr || (typeof result === 'string' ? result : outcome.stdout))
    }
    const counts = (usage ?? {}) as Record<string, unknown>
    const count = (key: string) => (typeof counts[key] === 'number' ? counts[key] : 0)
    const tokens =
      count('input_tokens') +
      count('cache_creation_input_tokens') +
      count('cache_read_input_tokens') +
      count('output_tokens')
    return { text: scrubAnswer(result), tokens }
  }

  const run = async (request: ModelRequest, signal: AbortSignal | undefined): Promise<ModelAnswer> => {
    if (request.images.length > MAX_IMAGES) {
      throw new Error(`A model ask holds at most ${MAX_IMAGES} pictures.`)
    }
    const system = await resolveSystem(request)
    const folder = await mkdtemp(join(tmpdir(), 'wishem-model-'))
    try {
      await Promise.all(request.images.map((bytes, index) => writeFile(join(folder, imageName(index)), bytes)))
      if (stopped || signal?.aborted === true) {
        throw new Error(STOPPED)
      }
      const prompt = promptOf(request.text, request.images.length)
      const outcome = await execute(programOf(), claudeArguments(prompt, { ...request, system }), folder, signal)
      return answerOf(outcome)
    } finally {
      await rm(folder, { recursive: true, force: true })
    }
  }

  return {
    criteriaMark: hasCriteria ? criteriaMarkOf(criteria) : 'none',
    ask: async (request, signal) => {
      if (stopped || signal?.aborted === true) {
        throw new Error(STOPPED)
      }
      const work = run(request, signal)
      pending.add(work)
      try {
        return await work
      } finally {
        pending.delete(work)
      }
    },
    stop: async () => {
      stopped = true
      for (const kill of killers) {
        kill()
      }
      await Promise.allSettled([...pending])
    },
  }
}
