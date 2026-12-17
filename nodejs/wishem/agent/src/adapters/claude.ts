import { spawn } from 'node:child_process'
import { chmod, mkdtemp, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import type { AgentProblem } from '../wishes/wish-list.js'
import { createClaudeStream } from './claude-stream.js'
import { wishPrompt } from './prompt.js'
import { startGroupReaper } from './reaper.js'
import type { AgentAdapter, WishRequest } from './types.js'

/**
 * The options of the Claude adapter. Only test code sets `command`.
 */
export interface ClaudeAdapterOptions {
  /**
   * Replaces `claude`: the program and its first arguments.
   */
  command?: readonly string[]
  /**
   * The model for the `--model` argument of the command. With no model, the command has no `--model` argument.
   */
  model?: string
  /**
   * The time between `SIGTERM` and `SIGKILL` at a stop. Default 5000.
   */
  stopMs?: number
}

const NOT_INSTALLED: AgentProblem = {
  code: 'not-installed',
  message:
    'The Claude command is not installed, so the agent cannot work. Install Claude Code, log in with "claude auth login", and send the wish again.',
}

const STOPPED = { ok: false, stopped: true } as const

const isAborted = (signal: AbortSignal): boolean => signal.aborted
const GROUP_WAIT_MS = 2000
const STDERR_TAIL = 4096

/**
 * The time that the Claude command waits for a call of a tool: 15 minutes, in ms.
 */
export const MCP_TOOL_TIMEOUT_MS = 900_000

const argsOf = (request: WishRequest, mcpConfig: string, model: string | undefined): string[] => [
  '-p',
  'Do the wish that the input gives.',
  ...(model === undefined ? [] : ['--model', model]),
  '--output-format',
  'stream-json',
  '--verbose',
  '--no-session-persistence',
  '--system-prompt-file',
  request.systemPromptFile,
  '--mcp-config',
  mcpConfig,
  '--strict-mcp-config',
  '--tools',
  '',
  '--allowedTools',
  'mcp__wishem__*',
  '--permission-mode',
  'dontAsk',
  '--restricted',
  '--disable-slash-commands',
]

const signalGroup = (pgid: number, signal: NodeJS.Signals): void => {
  try {
    process.kill(-pgid, signal)
  } catch {
    // ESRCH: the group is gone.
  }
}

const groupExists = (pgid: number): boolean => {
  try {
    process.kill(-pgid, 0)
    return true
  } catch (error) {
    return (error as NodeJS.ErrnoException).code === 'EPERM'
  }
}

const untilGroupGone = async (pgid: number): Promise<void> => {
  const end = Date.now() + GROUP_WAIT_MS
  while (groupExists(pgid) && Date.now() < end) {
    await new Promise((resolve) => setTimeout(resolve, 10))
  }
}

const messageOf = (error: unknown): string => (error instanceof Error ? error.message : String(error))

const failedProblem = (text: string): AgentProblem => ({
  code: 'failed',
  message: `The Claude command failed: ${text.slice(0, 300)}.`,
})

/**
 * Starts the child process of one wish: `claude -p` with the stream output in its own process group. It resolves with
 * the end of the process after the `close` event.
 */
const runCommand = (
  command: readonly string[],
  args: readonly string[],
  cwd: string,
  prompt: string,
  options: { signal: AbortSignal; stopMs: number; onLine: (line: string) => boolean },
): Promise<{ code: number | null; stderr: string; startError?: NodeJS.ErrnoException; stopped: boolean }> =>
  new Promise((resolve) => {
    const [program, ...first] = command
    const child = spawn(program, [...first, ...args], {
      cwd,
      detached: true,
      env: { ...process.env, MCP_TOOL_TIMEOUT: String(MCP_TOOL_TIMEOUT_MS) },
      stdio: ['pipe', 'pipe', 'pipe'],
    })
    let stderr = ''
    let stopped = false
    let startError: NodeJS.ErrnoException | undefined
    let killTimer: NodeJS.Timeout | undefined
    const pgid = child.pid

    const stop = (): void => {
      if (stopped || pgid === undefined) {
        return
      }
      stopped = true
      signalGroup(pgid, 'SIGTERM')
      killTimer = setTimeout(() => {
        signalGroup(pgid, 'SIGKILL')
      }, options.stopMs)
    }

    child.on('error', (error: NodeJS.ErrnoException) => {
      startError = error
      // No process started, so no `close` event follows.
      if (pgid === undefined) {
        options.signal.removeEventListener('abort', stop)
        resolve({ code: null, stderr, startError, stopped })
      }
    })
    child.stdin.on('error', () => undefined)
    child.stdin.end(prompt)

    let buffer = ''
    const feed = (text: string): void => {
      buffer += text
      let index = buffer.indexOf('\n')
      while (index !== -1) {
        const line = buffer.slice(0, index)
        buffer = buffer.slice(index + 1)
        if (options.onLine(line)) {
          stop()
        }
        index = buffer.indexOf('\n')
      }
    }
    child.stdout.setEncoding('utf8')
    child.stdout.on('data', feed)
    child.stdout.on('end', () => {
      if (buffer !== '' && options.onLine(buffer)) {
        stop()
      }
      buffer = ''
    })
    child.stderr.setEncoding('utf8')
    child.stderr.on('data', (chunk: string) => {
      stderr = (stderr + chunk).slice(-STDERR_TAIL)
    })

    if (pgid !== undefined) {
      startGroupReaper(pgid)
      // The leader is gone: end each process that is left in its group.
      child.on('exit', () => {
        signalGroup(pgid, 'SIGKILL')
      })
    }
    child.on('close', (code) => {
      if (killTimer !== undefined) {
        clearTimeout(killTimer)
      }
      options.signal.removeEventListener('abort', stop)
      const finish = () => {
        resolve({ code, stderr, ...(startError === undefined ? {} : { startError }), stopped })
      }
      if (pgid === undefined) {
        finish()
      } else {
        void untilGroupGone(pgid).then(finish)
      }
    })

    if (options.signal.aborted) {
      stop()
    } else {
      options.signal.addEventListener('abort', stop, { once: true })
    }
  })

/**
 * The adapter that runs a wish with the Claude command (`claude -p`). It gives the command only the tool server of the
 * wish, writes the token to a private file that it removes at the end, and ends each process of the command at a stop.
 */
export const createClaudeAdapter = (options: ClaudeAdapterOptions = {}): AgentAdapter => {
  const command = options.command ?? ['claude']
  const stopMs = options.stopMs ?? 5000
  return {
    name: 'claude',
    run: async (request, { signal, onEvent }) => {
      if (isAborted(signal)) {
        return STOPPED
      }
      const folders: string[] = []
      try {
        const secret = await mkdtemp(join(tmpdir(), 'wishem-claude-'))
        folders.push(secret)
        await chmod(secret, 0o700)
        const mcpConfig = join(secret, 'mcp.json')
        const body = {
          mcpServers: {
            wishem: {
              type: 'http',
              url: request.tools.url,
              headers: { Authorization: `Bearer ${request.tools.token}` },
            },
          },
        }
        await writeFile(mcpConfig, JSON.stringify(body), { mode: 0o600 })
        await chmod(mcpConfig, 0o600)
        const cwd = await mkdtemp(join(tmpdir(), 'wishem-claude-'))
        folders.push(cwd)
        if (isAborted(signal)) {
          return STOPPED
        }
        const stream = createClaudeStream()
        const state = { guarded: false }
        const ended = await runCommand(command, argsOf(request, mcpConfig, options.model), cwd, wishPrompt(request), {
          signal,
          stopMs,
          onLine: (line) => {
            for (const step of stream.line(line)) {
              if (step.type === 'stop') {
                state.guarded = true
              } else {
                onEvent(step)
              }
            }
            return state.guarded
          },
        })
        if (ended.startError !== undefined) {
          return {
            ok: false,
            problem: ended.startError.code === 'ENOENT' ? NOT_INSTALLED : failedProblem(messageOf(ended.startError)),
          }
        }
        if (!state.guarded && isAborted(signal)) {
          return STOPPED
        }
        return stream.finish({ code: ended.code, stderr: ended.stderr })
      } catch (error) {
        return isAborted(signal) ? STOPPED : { ok: false, problem: failedProblem(messageOf(error)) }
      } finally {
        await Promise.all(folders.map((folder) => rm(folder, { recursive: true, force: true })))
      }
    },
  }
}
