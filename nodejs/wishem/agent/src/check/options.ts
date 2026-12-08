import type { ForkOptions } from 'node:child_process'
import { parse } from 'node:path'
import { fileURLToPath } from 'node:url'
import type { WorkerOptions } from 'node:worker_threads'

/**
 * The file of the code check process. It is the same path from `src/check/` and from `dist/check/`.
 */
export const PROCESS_FILE = fileURLToPath(new URL('../../dist/check/process.js', import.meta.url))

/**
 * The arguments of the code check process.
 */
export const processArguments = (memoryMb: number, timeoutMs: number): string[] => [String(memoryMb), String(timeoutMs)]

/**
 * The options of `fork` for the code check process. The process has no permission to write, to start a process, or
 * (Node.js 25 and later) to use the network. It has an empty environment. Its working folder is the root of the file
 * system, where a normal user cannot write.
 */
export const processForkOptions = (): ForkOptions => ({
  execArgv: ['--permission', '--allow-fs-read=*', '--allow-worker'],
  env:
    process.platform === 'win32' && process.env.SystemRoot !== undefined ? { SystemRoot: process.env.SystemRoot } : {},
  stdio: ['ignore', 'ignore', 'ignore', 'ipc'],
  serialization: 'advanced',
  cwd: parse(process.execPath).root,
})

/**
 * The options of the worker thread. `memoryMb` limits the JavaScript heap of the worker, not the process.
 */
export const workerOptions = (memoryMb: number): WorkerOptions => ({
  env: {},
  resourceLimits: { maxOldGenerationSizeMb: memoryMb },
})
