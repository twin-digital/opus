import { execFileSync, spawn } from 'node:child_process'
import { createHash } from 'node:crypto'
import {
  chmodSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  realpathSync,
  rmSync,
  writeFileSync,
} from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { freshCopy } from '@thrashplay/wishem-trial-game'

const here = dirname(fileURLToPath(import.meta.url))

export const BIN = join(here, '..', 'bin', 'wishem-driver.js')
export const FAKE_CLAUDE = join(here, '..', '..', 'agent', 'tests', 'fake-claude.mjs')
export const REAL_LAUNCHER = join(
  dirname(fileURLToPath(import.meta.resolve('@thrashplay/wishem'))),
  '..',
  'bin',
  'wishem.js',
)

/**
 * The time limit of a test, in milliseconds. The steps of one test take about 60 s.
 */
export const TEST_MS = 300_000
/**
 * The limit of a wait for a child process: 80 % of the test limit.
 */
export const STEP_MS = 240_000

/**
 * The value of `skip` for a test of part `part`. The variable `WISHEM_DRIVER_UI_PART` (1 to 4) selects one part.
 * Without the variable, no test is skipped.
 */
export const skipPart = (part: number): boolean => {
  const wanted = process.env.WISHEM_DRIVER_UI_PART
  return wanted !== undefined && wanted !== String(part)
}

export interface RunResult {
  code: number | null
  out: string
  err: string
  timedOut: boolean
}

export interface RunOptions {
  env?: Record<string, string>
  cwd?: string
  limitMs?: number
}

/**
 * Runs the built bin. Ends the process group of the run at the limit.
 */
export const runDriver = (args: string[], options: RunOptions = {}): Promise<RunResult> =>
  new Promise((resolve, reject) => {
    const child = spawn(process.execPath, [BIN, ...args], {
      detached: true,
      stdio: ['ignore', 'pipe', 'pipe'],
      env: { ...process.env, ...options.env },
      ...(options.cwd === undefined ? {} : { cwd: options.cwd }),
    })
    let out = ''
    let err = ''
    let timedOut = false
    child.stdout.on('data', (chunk: Buffer) => (out += chunk.toString('utf8')))
    child.stderr.on('data', (chunk: Buffer) => (err += chunk.toString('utf8')))
    const timer = setTimeout(() => {
      timedOut = true
      killGroup(child.pid)
    }, options.limitMs ?? STEP_MS)
    child.on('error', reject)
    child.on('close', (code) => {
      clearTimeout(timer)
      resolve({ code, out, err, timedOut })
    })
  })

export const killGroup = (pid: number | undefined) => {
  if (pid === undefined) {
    return
  }
  try {
    process.kill(-pid, 'SIGKILL')
  } catch {
    // The group has ended.
  }
}

export const isAlive = (pid: number | undefined): boolean => {
  if (pid === undefined) {
    return false
  }
  try {
    process.kill(pid, 0)
    return true
  } catch {
    return false
  }
}

export interface SessionData {
  state: string
  sessionPid: number
  pageHostPid?: number
  workbenchPid?: number
  container: string
  url?: string
  reason?: string
  work?: string
}

export const sessionPath = (copy: string) => join(copy, '.wishem', 'driver', 'session.json')

export const readSessionData = (copy: string): SessionData | undefined =>
  existsSync(sessionPath(copy)) ? (JSON.parse(readFileSync(sessionPath(copy), 'utf8')) as SessionData) : undefined

/**
 * The container name of D6: `wishem-playwright-driver-<12 hex of sha1 of the real path>`.
 */
export const containerOf = (copy: string): string =>
  `wishem-playwright-driver-${createHash('sha1').update(realpathSync(copy)).digest('hex').slice(0, 12)}`

export const containersOf = (copy: string): string[] =>
  execFileSync('docker', ['ps', '-a', '--filter', `name=${containerOf(copy)}`, '--format', '{{.Names}}'], {
    encoding: 'utf8',
  })
    .split('\n')
    .filter((line) => line !== '')

/**
 * The processes whose command line holds the path of the copy (the session process, the page host, the workbench).
 */
export const processesOf = (copy: string): string[] =>
  execFileSync('ps', ['-eo', 'pid,args'], { encoding: 'utf8' })
    .split('\n')
    .filter((line) => line.includes(realpathSync(copy)) && !line.trimStart().startsWith(`${String(process.pid)} `))

export interface Trial {
  root: string
  copy: string
  bin: string
}

const trials: Trial[] = []

/**
 * Makes a fresh copy of the trial game and a folder `bin` with a `claude` command that runs the fake agent.
 */
export const makeTrial = async (fakeScript: object = { fixture: 'success' }): Promise<Trial> => {
  const root = realpathSync(mkdtempSync(join(tmpdir(), 'driver-ui-')))
  const trial = { root, copy: join(root, 'copy'), bin: join(root, 'bin') }
  trials.push(trial)
  mkdirSync(trial.bin, { recursive: true })
  await freshCopy(trial.copy)
  writeFileSync(
    join(root, 'fake-claude.json'),
    JSON.stringify({ record: join(root, 'fake-record.json'), ...fakeScript }),
  )
  writeFileSync(join(trial.bin, 'claude'), `#!/bin/sh\nexec "${process.execPath}" "${FAKE_CLAUDE}" "$@"\n`)
  chmodSync(join(trial.bin, 'claude'), 0o755)
  return trial
}

/**
 * The environment of a run: the folder `bin` first on `PATH`, and the script of the fake agent.
 */
export const envOf = (trial: Trial): Record<string, string> => ({
  PATH: `${trial.bin}:${process.env.PATH ?? ''}`,
  WISHEM_FAKE_CLAUDE: join(trial.root, 'fake-claude.json'),
})

/**
 * Writes an executable Node.js script in the folder `bin` of the trial and returns its path.
 */
export const writeLauncher = (trial: Trial, name: string, source: string): string => {
  const file = join(trial.bin, name)
  writeFileSync(file, `#!${process.execPath}\n${source}`)
  chmodSync(file, 0o755)
  return file
}

/**
 * The cleanup of each trial, also after a failed step: `close` with a limit, then SIGKILL for each process of the
 * session file, then `docker rm -f`, then the removal of the folder.
 */
export const cleanTrials = async (): Promise<void> => {
  for (const trial of trials.splice(0)) {
    if (!existsSync(trial.copy)) {
      continue
    }
    await runDriver(['close', '--project', trial.copy], { limitMs: 30_000 })
    const session = readSessionData(trial.copy)
    if (session !== undefined) {
      for (const pid of [session.sessionPid, session.pageHostPid]) {
        if (isAlive(pid)) {
          process.kill(pid as number, 'SIGKILL')
        }
      }
      killGroup(session.workbenchPid)
    }
    try {
      execFileSync('docker', ['rm', '-f', containerOf(trial.copy)], { stdio: 'ignore' })
    } catch {
      // The container is not there.
    }
    rmSync(trial.root, { recursive: true, force: true })
  }
}
