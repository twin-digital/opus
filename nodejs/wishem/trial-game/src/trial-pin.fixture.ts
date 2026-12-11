import { execFile } from 'node:child_process'
import { createHash } from 'node:crypto'
import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { promisify } from 'node:util'
import type { TrialPin } from './trial-pin.js'

const exec = promisify(execFile)

/**
 * Time limit of one real `git` call in a test. The expected time is below 1 s.
 */
export const GIT_LIMIT_MS = 10_000

/**
 * The usage that the fake `wishem` prints on stderr.
 */
export const FAKE_USAGE = 'usage: wishem <command>\n  wishem actions\n  wishem start\n'

export interface PinFixture {
  /**
   * The temporary git repository, with one commit and one annotated tag.
   */
  repo: string
  /**
   * The pin folder: archive, `trial-pin.json`, and the fake install.
   */
  folder: string
  commit: string
  pin: TrialPin
  cleanup: () => Promise<void>
}

/**
 * Runs `git` for real in a folder with a fixed identity and a time limit.
 */
export const git = async (cwd: string, ...args: string[]): Promise<string> => {
  const { stdout } = await exec('git', args, {
    cwd,
    timeout: GIT_LIMIT_MS,
    killSignal: 'SIGKILL',
    env: {
      ...process.env,
      GIT_AUTHOR_NAME: 'Trial',
      GIT_AUTHOR_EMAIL: 'trial@example.invalid',
      GIT_COMMITTER_NAME: 'Trial',
      GIT_COMMITTER_EMAIL: 'trial@example.invalid',
    },
  })
  return stdout.trim()
}

/**
 * Writes the fake install of the workbench in a pin folder.
 */
export const writeFakeInstall = async (folder: string, version: string, binBody?: string): Promise<void> => {
  const root = join(folder, 'node_modules', '@thrashplay', 'wishem')
  await mkdir(join(root, 'bin'), { recursive: true })
  await writeFile(join(root, 'package.json'), `${JSON.stringify({ name: '@thrashplay/wishem', version }, null, 2)}\n`)
  await writeFile(
    join(root, 'bin', 'wishem.js'),
    binBody ?? `process.stderr.write(${JSON.stringify(FAKE_USAGE)})\nprocess.exit(2)\n`,
  )
}

/**
 * Writes the record of a pin in a folder.
 */
export const writePinRecord = async (folder: string, pin: unknown): Promise<void> => {
  await writeFile(join(folder, 'trial-pin.json'), `${JSON.stringify(pin, null, 2)}\n`)
}

/**
 * Makes a repository with one commit and the annotated tag `wishem/trial/<trial>`, and a pin folder that agrees with it.
 */
export const createPinFixture = async (trial = 'asset-trial-1'): Promise<PinFixture> => {
  const base = await mkdtemp(join(tmpdir(), 'trial-pin-'))
  const repo = join(base, 'repo')
  const folder = join(base, 'pin')
  await mkdir(repo)
  await mkdir(folder)
  await git(repo, 'init', '--quiet', '--initial-branch=main')
  await writeFile(join(repo, 'file.txt'), 'one\n')
  await git(repo, 'add', '.')
  await git(repo, 'commit', '--quiet', '--no-gpg-sign', '-m', 'one')
  const commit = await git(repo, 'rev-parse', 'HEAD')
  const tag = `wishem/trial/${trial}`
  await git(repo, 'tag', '-a', '--no-sign', tag, '-m', `Wishem trial ${trial}`)

  const version = `0.0.0-${trial}.g${commit.slice(0, 12)}`
  const archive = `wishem-workbench-${version}.tgz`
  const content = Buffer.from('fake archive\n')
  await writeFile(join(folder, archive), content)
  await writeFakeInstall(folder, version)
  const pin: TrialPin = {
    trial,
    tag,
    commit,
    version,
    archive,
    sha256: createHash('sha256').update(content).digest('hex'),
    builtAt: '2026-12-12T03:00:00.000Z',
    bin: 'node_modules/.bin/wishem',
  }
  await writePinRecord(folder, pin)
  return { repo, folder, commit, pin, cleanup: () => rm(base, { recursive: true, force: true }) }
}
