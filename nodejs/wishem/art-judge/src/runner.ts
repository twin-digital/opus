import { spawn } from 'node:child_process'
import { mkdtemp, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { ClaudeMissingError } from './errors.js'

export type ModelRunner = (request: { prompt: string; images: readonly Uint8Array[]; model: string }) => Promise<string>

const TIMEOUT_MS = 180_000
const STOP_MS = 5_000
const TAIL = 300

const INSTALL = 'Install Claude Code (https://code.claude.com) and log in with `claude`.'

const tail = (text: string) => text.trim().slice(-TAIL)

const imageName = (index: number) => `${String.fromCharCode(97 + index)}.png`

const claudeArguments = (prompt: string, model: string) => [
  '-p',
  prompt,
  '--model',
  model,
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

const killers = new Set<() => void>()
const pending = new Set<Promise<unknown>>()

let stopped = false

/**
 * Stops each running model process (the whole group) and waits until each temporary folder is removed. Later
 * requests fail at once.
 */
export const stopModelRuns = async (): Promise<void> => {
  stopped = true
  for (const kill of killers) {
    kill()
  }
  await Promise.allSettled([...pending])
}

const execute = (command: readonly string[], args: string[], cwd: string, timeoutMs: number, stopMs: number) =>
  new Promise<string>((resolve, reject) => {
    const [program, ...fixed] = command
    const child = spawn(program, [...fixed, ...args], {
      cwd,
      detached: true,
      stdio: ['ignore', 'pipe', 'pipe'],
    })
    let stdout = ''
    let stderr = ''
    let timedOut = false
    let hardTimer: NodeJS.Timeout | undefined
    const killGroup = (signal: NodeJS.Signals) => {
      try {
        if (child.pid !== undefined) {
          process.kill(-child.pid, signal)
        }
      } catch {
        // The group has ended already.
      }
    }
    const kill = () => {
      killGroup('SIGKILL')
    }
    killers.add(kill)
    const softTimer = setTimeout(() => {
      timedOut = true
      killGroup('SIGTERM')
      hardTimer = setTimeout(() => {
        killGroup('SIGKILL')
      }, stopMs)
    }, timeoutMs)
    const clear = () => {
      killers.delete(kill)
      clearTimeout(softTimer)
      clearTimeout(hardTimer)
    }
    child.stdout.on('data', (chunk: Buffer) => (stdout += chunk.toString()))
    child.stderr.on('data', (chunk: Buffer) => (stderr += chunk.toString()))
    child.once('error', (error: NodeJS.ErrnoException) => {
      clear()
      reject(error.code === 'ENOENT' ? new ClaudeMissingError(`${program}: not found. ${INSTALL}`) : error)
    })
    child.once('close', (code, signal) => {
      clear()
      killGroup('SIGKILL')
      if (timedOut) {
        reject(new Error(`timeout after ${timeoutMs} ms`))
      } else if (code !== 0) {
        reject(new Error(`exit code ${code ?? signal ?? 'unknown'}: ${tail(stderr) || tail(stdout)}`))
      } else {
        resolve(stdout)
      }
    })
  })

const resultOf = (stdout: string): string => {
  let parsed: unknown
  try {
    parsed = JSON.parse(stdout)
  } catch {
    throw new Error(`the output is not JSON: ${tail(stdout)}`)
  }
  const { result, is_error: failed } = (parsed ?? {}) as { result?: unknown; is_error?: unknown }
  if (failed === true || typeof result !== 'string') {
    throw new Error(`no result: ${tail(typeof result === 'string' ? result : stdout)}`)
  }
  return result
}

/**
 * Makes the runner of the Claude command (`claude -p`). Each request runs in a new temporary folder that holds
 * the images as `a.png`, `b.png`, and so on, and the folder is removed at the end. The process runs with `--safe-mode`, so it loads no CLAUDE.md, rules, memory, hooks, or plugins of the user. The `Read` tool reads only the files of the temporary folder (`Read(./**)`, `--restricted`). The environment variable
 * `WISHEM_ART_JUDGE_CLAUDE` replaces the command with one program path.
 */
export const createClaudeRunner =
  ({
    command,
    timeoutMs = TIMEOUT_MS,
    stopMs = STOP_MS,
  }: { command?: readonly string[]; timeoutMs?: number; stopMs?: number } = {}): ModelRunner =>
  async ({ prompt, images, model }) => {
    const fromEnvironment = process.env.WISHEM_ART_JUDGE_CLAUDE
    const program = command ?? [fromEnvironment === undefined || fromEnvironment === '' ? 'claude' : fromEnvironment]
    if (stopped) {
      throw new Error('stopped')
    }
    const folder = await mkdtemp(join(tmpdir(), 'claude-'))
    const work = (async () => {
      try {
        await Promise.all(images.map((bytes, index) => writeFile(join(folder, imageName(index)), bytes)))
        return resultOf(await execute(program, claudeArguments(prompt, model), folder, timeoutMs, stopMs))
      } finally {
        await rm(folder, { recursive: true, force: true })
      }
    })()
    pending.add(work)
    try {
      return await work
    } finally {
      pending.delete(work)
    }
  }
