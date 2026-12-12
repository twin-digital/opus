import { execFile } from 'node:child_process'
import { resolve } from 'node:path'
import { promisify } from 'node:util'
import { checkPin, type Runner } from '@thrashplay/wishem-trial-game/trial-pin'

const exec = promisify(execFile)

const GIT_LIMIT_MS = 10_000

/**
 * The pin of a trial run, as `result.json` records it.
 */
export interface ResultPin {
  trial: string
  tag: string
  /**
   * The commit SHA of the pin (40 hex).
   */
  commit: string
  /**
   * The sha256 of trial-pin.json (64 hex).
   */
  sha256: string
}

/**
 * A pin that the pin check refuses, or a folder that is not in a repository. `faults` has one line per fault.
 */
export class PinError extends Error {
  readonly faults: string[]

  constructor(faults: string[]) {
    super(faults.join('\n'))
    this.name = 'PinError'
    this.faults = faults
  }
}

const findRepository = async (cwd: string): Promise<string> => {
  try {
    const { stdout } = await exec('git', ['rev-parse', '--show-toplevel'], {
      cwd,
      timeout: GIT_LIMIT_MS,
      killSignal: 'SIGKILL',
    })
    const repo = stdout.trim()
    if (repo === '') {
      throw new Error('no repository')
    }
    return repo
  } catch {
    throw new PinError([`wishem-art-judge: --pin needs a git repository at ${cwd}`])
  }
}

/**
 * Checks a trial pin folder with `checkPin` of the trial game and gives the pin for the result.
 */
export const readPin = async (folder: string, options: { cwd?: string; run?: Runner } = {}): Promise<ResultPin> => {
  const cwd = options.cwd ?? process.cwd()
  const repo = await findRepository(cwd)
  const check = await checkPin(resolve(cwd, folder), {
    repo,
    ...(options.run === undefined ? {} : { run: options.run }),
  })
  if (!check.ok) {
    throw new PinError(check.faults)
  }
  return { trial: check.pin.trial, tag: check.pin.tag, commit: check.pin.commit, sha256: check.pinSha256 }
}
