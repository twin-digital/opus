import { spawn } from 'node:child_process'
import { createHash } from 'node:crypto'
import { readFile } from 'node:fs/promises'
import { join } from 'node:path'

/**
 * The outcome of one command.
 */
export interface CommandResult {
  code: number
  stdout: string
  stderr: string
}

/**
 * Runs one command with no shell.
 */
export type Runner = (
  command: string,
  args: readonly string[],
  options: { cwd: string; signal?: AbortSignal; env?: NodeJS.ProcessEnv; timeoutMs?: number },
) => Promise<CommandResult>

/**
 * The record `trial-pin.json` of a pin.
 */
export interface TrialPin {
  trial: string
  tag: string
  commit: string
  version: string
  archive: string
  sha256: string
  builtAt: string
  bin: string
}

export type TrialPinReason = 'usage' | 'exists' | 'commit' | 'tag' | 'build' | 'install'

/**
 * A fault of a pin. The reason `usage` gives exit code 2 in the CLI; each other reason gives exit code 1.
 */
export class TrialPinError extends Error {
  readonly reason: TrialPinReason

  constructor(reason: TrialPinReason, message: string) {
    super(message)
    this.name = 'TrialPinError'
    this.reason = reason
  }
}

/**
 * The name of the record file of a pin.
 */
export const PIN_FILE = 'trial-pin.json'

const PIN_FIELDS = ['trial', 'tag', 'commit', 'version', 'archive', 'sha256', 'builtAt', 'bin'] as const

const DEFAULT_TIMEOUT_MS = 120_000
const GIT_TIMEOUT_MS = 10_000
const NODE_TIMEOUT_MS = 20_000

/**
 * Runs a command with `spawn`, with no shell, and collects stdout and stderr.
 * A command that cannot start gives code 127 and the error on stderr.
 * A command that runs longer than `timeoutMs` (default 120 s), or whose signal aborts, gets SIGKILL.
 * A timeout gives code 124.
 */
export const defaultRunner: Runner = (command, args, { cwd, signal, env, timeoutMs = DEFAULT_TIMEOUT_MS }) =>
  new Promise((resolve) => {
    const out: Buffer[] = []
    const err: Buffer[] = []
    let settled = false
    const finish = (result: CommandResult): void => {
      if (settled) {
        return
      }
      settled = true
      clearTimeout(timer)
      resolve(result)
    }
    const child = spawn(command, args, {
      cwd,
      env,
      signal,
      killSignal: 'SIGKILL',
      shell: false,
      stdio: ['ignore', 'pipe', 'pipe'],
    })
    const timer = setTimeout(() => {
      child.kill('SIGKILL')
      finish({
        code: 124,
        stdout: Buffer.concat(out).toString(),
        stderr: `${Buffer.concat(err).toString()}${command} timed out after ${String(timeoutMs)} ms`,
      })
    }, timeoutMs)
    child.stdout.on('data', (chunk: Buffer) => out.push(chunk))
    child.stderr.on('data', (chunk: Buffer) => err.push(chunk))
    child.on('error', (error) => {
      finish({
        code: 127,
        stdout: Buffer.concat(out).toString(),
        stderr: `${Buffer.concat(err).toString()}${error.message}`,
      })
    })
    child.on('close', (code) => {
      finish({ code: code ?? 1, stdout: Buffer.concat(out).toString(), stderr: Buffer.concat(err).toString() })
    })
  })

const isPin = (value: unknown): value is TrialPin =>
  typeof value === 'object' &&
  value !== null &&
  PIN_FIELDS.every((field) => typeof (value as Record<string, unknown>)[field] === 'string')

const readOrNull = async (file: string): Promise<Buffer | null> => {
  try {
    return await readFile(file)
  } catch {
    return null
  }
}

const sha256Of = (data: Buffer): string => createHash('sha256').update(data).digest('hex')

export type PinCheck = { ok: true; pin: TrialPin; pinSha256: string } | { ok: false; faults: string[] }

/**
 * Checks a pin folder against its record and the repository. Collects each fault.
 */
export const checkPin = async (folder: string, options: { repo: string; run?: Runner }): Promise<PinCheck> => {
  const run = options.run ?? defaultRunner
  const recordFile = join(folder, PIN_FILE)
  const recordData = await readOrNull(recordFile)
  if (recordData === null) {
    return { ok: false, faults: [`trial-pin: ${recordFile} does not exist`] }
  }
  let record: unknown
  try {
    record = JSON.parse(recordData.toString('utf8'))
  } catch {
    record = null
  }
  if (!isPin(record)) {
    return { ok: false, faults: [`trial-pin: ${recordFile} is not a pin record`] }
  }
  const pin = record
  const faults: string[] = []

  const archive = await readOrNull(join(folder, pin.archive))
  if (archive === null) {
    faults.push(`trial-pin: ${pin.archive} does not exist`)
  } else if (sha256Of(archive) !== pin.sha256) {
    faults.push(`trial-pin: ${pin.archive} has sha256 ${sha256Of(archive)}, not ${pin.sha256}`)
  }

  const installed = join(folder, 'node_modules', '@thrashplay', 'wishem')
  const manifest = await readOrNull(join(installed, 'package.json'))
  let installedVersion: unknown
  try {
    installedVersion =
      manifest === null ? undefined : (JSON.parse(manifest.toString('utf8')) as { version?: unknown }).version
  } catch {
    installedVersion = undefined
  }
  if (installedVersion !== pin.version) {
    faults.push(
      `trial-pin: the installed workbench has version ${typeof installedVersion === 'string' ? installedVersion : 'none'}, not ${pin.version}`,
    )
  }

  if (!pin.version.endsWith(`.g${pin.commit.slice(0, 12)}`)) {
    faults.push(`trial-pin: version ${pin.version} does not name commit ${pin.commit}`)
  }

  const tag = await run('git', ['rev-parse', '--verify', '--quiet', `refs/tags/${pin.tag}^{commit}`], {
    cwd: options.repo,
    timeoutMs: GIT_TIMEOUT_MS,
  })
  const tagSha = tag.stdout.trim()
  if (tag.code !== 0 || tagSha === '') {
    faults.push(`trial-pin: tag ${pin.tag} does not exist`)
  } else if (tagSha !== pin.commit) {
    faults.push(`trial-pin: tag ${pin.tag} is on ${tagSha}, not ${pin.commit}`)
  }

  const usage = await run('node', [join(installed, 'bin', 'wishem.js')], { cwd: folder, timeoutMs: NODE_TIMEOUT_MS })
  if (!usage.stderr.includes('wishem actions')) {
    faults.push('trial-pin: the installed workbench has no wishem actions')
  }

  return faults.length > 0 ? { ok: false, faults } : { ok: true, pin, pinSha256: sha256Of(recordData) }
}
