import { spawn } from 'node:child_process'
import type { ChildProcess } from 'node:child_process'
import { join } from 'node:path'
import { createInterface } from 'node:readline'

export const KILL_AFTER_MS = 5000

export interface GodotRun {
  child: ChildProcess
  /**
   * Resolves with the exit code of the program (1 for a signal).
   */
  ended: Promise<number>
  /**
   * Sends SIGTERM, then SIGKILL after `killAfterMs`. Resolves when the program ended.
   */
  stop(): Promise<void>
}

export interface StartGodotOptions {
  /**
   * The program.
   */
  command: string
  /**
   * The arguments that the end user gave after `--`.
   */
  args: readonly string[]
  /**
   * The folder of the build. The pack is `godot/product.pck` in it.
   */
  root: string
  linkUrl: string
  log: (line: string) => void
  /**
   * The time in milliseconds between SIGTERM and SIGKILL. Default 5000.
   */
  killAfterMs?: number
}

/**
 * An error of the start of the Godot application, with a message for the end user.
 */
export class GodotStartError extends Error {
  constructor(message: string) {
    super(message)
    this.name = 'GodotStartError'
  }
}

/**
 * Starts the Godot application with the pack of the build and the address of the link. Shows each line of it.
 */
export const startGodot = async (options: StartGodotOptions): Promise<GodotRun> => {
  const { log } = options
  const args = [
    '--main-pack',
    join(options.root, 'godot', 'product.pck'),
    ...options.args,
    '--',
    '--link',
    options.linkUrl,
  ]
  const child = spawn(options.command, args, { stdio: ['ignore', 'pipe', 'pipe'] })
  await new Promise<void>((resolve, reject) => {
    child.once('spawn', resolve)
    child.once('error', reject)
  }).catch((error: unknown) => {
    throw new GodotStartError(`cannot start Godot: ${error instanceof Error ? error.message : String(error)}`)
  })
  for (const stream of [child.stdout, child.stderr]) {
    createInterface({ input: stream }).on('line', log)
  }
  log(`wishem: Godot runs in the process ${String(child.pid)}`)
  let stopping = false
  const ended = new Promise<number>((resolve) => {
    child.once('close', (code) => {
      if (!stopping) {
        log(`wishem: the Godot application ended (exit code ${String(code ?? 1)})`)
      }
      resolve(code ?? 1)
    })
  })
  const killAfterMs = options.killAfterMs ?? KILL_AFTER_MS
  return {
    child,
    ended,
    stop: async () => {
      if (child.exitCode !== null || child.signalCode !== null) {
        await ended
        return
      }
      stopping = true
      child.kill('SIGTERM')
      const timer = setTimeout(() => {
        child.kill('SIGKILL')
      }, killAfterMs)
      try {
        await ended
      } finally {
        clearTimeout(timer)
      }
    },
  }
}
