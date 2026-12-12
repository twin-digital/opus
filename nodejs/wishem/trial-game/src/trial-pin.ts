import { spawn } from 'node:child_process'
import { createHash, randomBytes } from 'node:crypto'
import { mkdir, readdir, readFile, rename, rm, writeFile } from 'node:fs/promises'
import { dirname, isAbsolute, join, resolve } from 'node:path'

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

const KILL_AFTER_MS = 15_000

/**
 * Runs a command with `spawn`, with no shell, and collects stdout and stderr.
 * A command that cannot start gives code 127 and the error on stderr.
 * On a timeout (default 120 s, code 124) or an abort the command gets SIGTERM, and SIGKILL after 15 s.
 * The promise resolves when the command has ended.
 */
export const defaultRunner: Runner = (command, args, { cwd, signal, env, timeoutMs = DEFAULT_TIMEOUT_MS }) =>
  new Promise((settle) => {
    const out: Buffer[] = []
    const err: Buffer[] = []
    let timedOut = false
    let killTimer: NodeJS.Timeout | undefined
    let done = false
    const finish = (code: number, extra = ''): void => {
      if (done) {
        return
      }
      done = true
      clearTimeout(timer)
      clearTimeout(killTimer)
      signal?.removeEventListener('abort', stop)
      settle({
        code,
        stdout: Buffer.concat(out).toString(),
        stderr: `${Buffer.concat(err).toString()}${extra}`,
      })
    }
    const child = spawn(command, args, { cwd, env, shell: false, stdio: ['ignore', 'pipe', 'pipe'] })
    const stop = (): void => {
      if (done || killTimer !== undefined) {
        return
      }
      child.kill('SIGTERM')
      killTimer = setTimeout(() => child.kill('SIGKILL'), KILL_AFTER_MS)
    }
    const timer = setTimeout(() => {
      timedOut = true
      stop()
    }, timeoutMs)
    if (signal?.aborted === true) {
      stop()
    } else {
      signal?.addEventListener('abort', stop, { once: true })
    }
    child.stdout.on('data', (chunk: Buffer) => out.push(chunk))
    child.stderr.on('data', (chunk: Buffer) => err.push(chunk))
    child.on('error', (error) => {
      finish(127, error.message)
    })
    child.on('close', (code) => {
      if (timedOut) {
        finish(124, `${command} timed out after ${String(timeoutMs)} ms`)
      } else {
        finish(code ?? 1)
      }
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

/**
 * The options of `pinTrial`.
 * `hold` is a file path that only a test sets: the pin writes the file after `git worktree add` and then waits for the abort.
 */
export interface PinOptions {
  trial: string
  out: string
  repo: string
  commit?: string
  heavy?: string
  run?: Runner
  signal?: AbortSignal
  hold?: string
  now?: () => Date
  log?: (line: string) => void
}

const TRIAL_PATTERN = /^[a-z][a-z0-9]*(-[a-z0-9]+)*$/
const TRIAL_MAX = 40
const HEAVY_TRIES = 40
const HEAVY_RETRY_CODE = 75
const LONG_TIMEOUT_MS = 1_800_000
const HEAVY_FILE = 'nodejs/wishem/docs/flow-scripts/heavy.mjs'
const ARCHIVE_SCRIPT = 'nodejs/wishem/workbench-archive/scripts/write-archive.ts'

const hex8 = (): string => randomBytes(4).toString('hex')

/**
 * Builds the workbench archive of one commit in a temporary worktree, installs it into `out`,
 * tags the commit, and writes `trial-pin.json`. Leaves no worktree, staging folder, or new tag on a fault.
 */
export const pinTrial = async (options: PinOptions): Promise<{ pin: TrialPin; pinSha256: string }> => {
  const { trial, out, repo, signal } = options
  const run = options.run ?? defaultRunner
  const heavy = options.heavy ?? join(repo, HEAVY_FILE)
  const now = options.now ?? ((): Date => new Date())
  const tag = `wishem/trial/${trial}`

  if (!TRIAL_PATTERN.test(trial) || trial.length > TRIAL_MAX) {
    throw new TrialPinError('usage', `trial-pin: the trial name ${trial} is not valid`)
  }
  if (!isAbsolute(out)) {
    throw new TrialPinError('usage', `trial-pin: ${out} is not an absolute path`)
  }
  const target = resolve(out)
  const taken = await readdir(target).then(
    (names) => names.length > 0,
    (error: unknown) => (error as NodeJS.ErrnoException).code !== 'ENOENT',
  )
  if (taken) {
    throw new TrialPinError('exists', `trial-pin: ${target} exists and is not empty`)
  }

  let reason: TrialPinReason = 'commit'
  const aborted = (): void => {
    if (signal?.aborted === true) {
      throw new TrialPinError(reason, 'trial-pin: aborted')
    }
  }
  const call = async (
    command: string,
    args: readonly string[],
    cwd: string,
    extra: { env?: NodeJS.ProcessEnv; timeoutMs?: number } = {},
  ): Promise<CommandResult> => {
    aborted()
    const result = await run(command, args, { cwd, signal, ...extra })
    aborted()
    return result
  }
  const heavyCall = async (label: string, args: readonly string[], cwd: string): Promise<void> => {
    let code = 0
    for (let attempt = 1; attempt <= HEAVY_TRIES; attempt += 1) {
      code = (await call('node', [heavy, ...args], cwd, { timeoutMs: LONG_TIMEOUT_MS })).code
      if (code !== HEAVY_RETRY_CODE) {
        break
      }
    }
    if (code !== 0) {
      throw new TrialPinError('build', `trial-pin: build of ${label} failed (exit ${String(code)})`)
    }
  }

  let main = repo
  let build: string | null = null
  let staging: string | null = null
  let madeTag = false
  let finished = false
  try {
    let ref = options.commit ?? 'origin/main'
    if (options.commit === undefined) {
      const fetched = await call('git', ['fetch', 'origin', 'main'], repo)
      if (fetched.code !== 0) {
        throw new TrialPinError('commit', 'trial-pin: git fetch origin main failed')
      }
    }
    const resolved = await call('git', ['rev-parse', '--verify', `${ref}^{commit}`], repo)
    const commit = resolved.stdout.trim()
    if (resolved.code !== 0 || commit === '') {
      throw new TrialPinError('commit', `trial-pin: ${ref} is not a commit`)
    }
    ref = commit

    reason = 'tag'
    const existingTag = await call('git', ['rev-parse', '--verify', '--quiet', `refs/tags/${tag}^{commit}`], repo)
    const tagSha = existingTag.stdout.trim()
    const tagExists = existingTag.code === 0 && tagSha !== ''
    if (tagExists && tagSha !== commit) {
      throw new TrialPinError('tag', `trial-pin: tag ${tag} exists on ${tagSha}`)
    }

    reason = 'build'
    const common = await call('git', ['rev-parse', '--path-format=absolute', '--git-common-dir'], repo)
    main = dirname(common.stdout.trim())
    const buildName = `trial-pin-${hex8()}`
    const buildRelative = join('.claude', 'worktrees', buildName)
    const buildPath = join(main, buildRelative)
    const ignored = await call('git', ['check-ignore', '-q', buildRelative], main)
    if (ignored.code !== 0) {
      throw new TrialPinError('build', `trial-pin: ${buildPath} is not ignored by git`)
    }
    build = buildPath
    const added = await call('git', ['worktree', 'add', '--detach', buildPath, commit], main)
    if (added.code !== 0) {
      throw new TrialPinError('build', `trial-pin: git worktree add failed: ${added.stderr.trim()}`)
    }
    if (options.hold !== undefined) {
      await writeFile(options.hold, 'hold\n')
      await new Promise<void>((resolve) => {
        if (signal === undefined || signal.aborted) {
          resolve()
          return
        }
        signal.addEventListener(
          'abort',
          () => {
            resolve()
          },
          { once: true },
        )
      })
      aborted()
    }

    const storeMain = (await call('pnpm', ['store', 'path'], main)).stdout.trim()
    const storeBuild = (await call('pnpm', ['store', 'path'], buildPath)).stdout.trim()
    if (storeMain !== storeBuild) {
      throw new TrialPinError('build', `trial-pin: the build tree uses the pnpm store ${storeBuild}, not ${storeMain}`)
    }
    const installed = await call('pnpm', ['install', '--frozen-lockfile', '--prefer-offline'], buildPath, {
      env: { ...process.env, HUSKY: '0' },
      timeoutMs: LONG_TIMEOUT_MS,
    })
    if (installed.code !== 0) {
      throw new TrialPinError('build', `trial-pin: pnpm install failed (exit ${String(installed.code)})`)
    }

    const dry = await call(
      'pnpm',
      ['exec', 'turbo', 'run', 'build', '--filter=@thrashplay/wishem...', '--dry=json'],
      buildPath,
      { timeoutMs: LONG_TIMEOUT_MS },
    )
    const plan = parseTasks(dry.stdout)
    if (dry.code !== 0 || plan === null) {
      throw new TrialPinError('build', `trial-pin: the list of packages failed (exit ${String(dry.code)})`)
    }
    for (const name of orderPackages(plan)) {
      await heavyCall(name, ['pnpm', 'exec', 'turbo', 'run', 'build', `--filter=${name}`, '--only'], buildPath)
    }

    const version = `0.0.0-${trial}.g${commit.slice(0, 12)}`
    const archive = `wishem-workbench-${version}.tgz`
    const stage = `${target}.pin-${hex8()}`
    staging = stage
    await heavyCall('archive', ['node', ARCHIVE_SCRIPT, '--version', version, '--out', stage], buildPath)

    reason = 'install'
    const npm = await call(
      'npm',
      ['install', '--prefix', stage, '--no-audit', '--no-fund', join(stage, archive)],
      buildPath,
      { timeoutMs: LONG_TIMEOUT_MS },
    )
    if (npm.code !== 0) {
      throw new TrialPinError('install', `trial-pin: install failed (exit ${String(npm.code)})`)
    }

    reason = 'tag'
    if (!tagExists) {
      madeTag = true
      const tagged = await call('git', ['tag', '-a', '--no-sign', '-m', `Wishem trial ${trial}`, tag, commit], repo)
      if (tagged.code !== 0) {
        madeTag = false
        throw new TrialPinError('tag', `trial-pin: git tag ${tag} failed (exit ${String(tagged.code)})`)
      }
    }

    const archiveData = await readFile(join(stage, archive))
    const pin: TrialPin = {
      trial,
      tag,
      commit,
      version,
      archive,
      sha256: sha256Of(archiveData),
      builtAt: now().toISOString(),
      bin: 'node_modules/.bin/wishem',
    }
    const recordData = Buffer.from(`${JSON.stringify(pin, null, 2)}\n`)
    await writeFile(join(stage, PIN_FILE), recordData, { flag: 'wx' })
    await mkdir(dirname(target), { recursive: true })
    await rename(stage, target)
    staging = null
    finished = true
    const pinSha256 = sha256Of(recordData)
    options.log?.(`trial-pin: ${trial} ${commit} ${pinSha256}`)
    return { pin, pinSha256 }
  } finally {
    if (build !== null) {
      const removed = await run('git', ['worktree', 'remove', '--force', build], {
        cwd: main,
        timeoutMs: GIT_TIMEOUT_MS,
      })
      if (removed.code !== 0) {
        await run('git', ['worktree', 'prune'], { cwd: main, timeoutMs: GIT_TIMEOUT_MS })
      }
    }
    if (staging !== null) {
      await rm(staging, { recursive: true, force: true })
    }
    if (madeTag && !finished) {
      await run('git', ['tag', '-d', tag], { cwd: repo, timeoutMs: GIT_TIMEOUT_MS })
    }
  }
}

interface BuildTask {
  package: string
  taskId: string
  dependencies: string[]
}

const parseTasks = (stdout: string): BuildTask[] | null => {
  try {
    const tasks = (JSON.parse(stdout) as { tasks?: unknown }).tasks
    if (!Array.isArray(tasks)) {
      return null
    }
    return (tasks as Partial<BuildTask>[])
      .filter((task) => typeof task.taskId === 'string' && task.taskId.endsWith('#build'))
      .map((task) => ({
        package: task.package ?? '',
        taskId: task.taskId ?? '',
        dependencies: Array.isArray(task.dependencies) ? task.dependencies : [],
      }))
  } catch {
    return null
  }
}

const orderPackages = (tasks: BuildTask[]): string[] => {
  const byId = new Map(tasks.map((task) => [task.taskId, task]))
  const done = new Set<string>()
  const order: string[] = []
  const visit = (task: BuildTask): void => {
    if (done.has(task.taskId)) {
      return
    }
    done.add(task.taskId)
    for (const id of task.dependencies) {
      const dependency = byId.get(id)
      if (dependency !== undefined) {
        visit(dependency)
      }
    }
    order.push(task.package)
  }
  tasks.forEach(visit)
  return order
}
