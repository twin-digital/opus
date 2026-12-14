// A state folder for a test of the control and mail scripts. It touches no real state, GitHub, or phone.
import { spawnSync } from 'node:child_process'
import { existsSync, mkdirSync, mkdtempSync, writeFileSync } from 'node:fs'
import { join, resolve } from 'node:path'

const here = import.meta.dirname
export const ENV = { WISHEM_NO_GITHUB: '1', WISHEM_NO_NOTIFY: '1', WISHEM_NO_WORK_BUILD: '1' }

/** Makes a new state folder in `.superpowers/` with an empty control folder and a small `limits.json`. */
export const fresh = () => {
  mkdirSync('.superpowers', { recursive: true })
  const dir = resolve(mkdtempSync(join('.superpowers', 'control-test-')))
  mkdirSync(join(dir, 'control/rules'), { recursive: true })
  mkdirSync(join(dir, 'control/due'), { recursive: true })
  const limits = { caps: { total: 9 }, stops: { anonPct: 87 }, pace: { weekEnd: '2026-12-13T00:00Z' } }
  writeFileSync(join(dir, 'control/limits.json'), JSON.stringify({ ...limits, notify: { mailToOwner: true } }))
  return dir
}

/** Runs one script of this folder with the state folder `dir`. `input` is the text of stdin. `extra` adds variables of the environment. A script that runs for `limitMs` is killed, and `run` throws. */
export const run = (dir, script, args, input, extra = {}, limitMs = 60_000) => {
  const env = { ...process.env, ...ENV, WISHEM_STATE_DIR: dir, WISHEM_REPO_DIR: join(dir, 'no-repo'), ...extra }
  const options = { encoding: 'utf8', env, input, timeout: limitMs, killSignal: 'SIGKILL' }
  const result = spawnSync(process.execPath, [join(here, script), ...args], options)
  if (result.error?.code === 'ETIMEDOUT') throw new Error(`${script} did not end in ${limitMs} ms`)
  return { code: result.status, out: result.stdout.trim(), err: result.stderr.trim() }
}

/** Makes or extends a repository at `dir` with `files`, one empty commit for each of `commits`, and the ref `origin/main` at its head. */
export const mainRepo = (dir, { files = [], commits = [] } = {}) => {
  mkdirSync(dir, { recursive: true })
  const env = Object.fromEntries(Object.entries(process.env).filter(([name]) => !name.startsWith('GIT_')))
  const git = (...args) => {
    const id = ['-c', 'user.name=test', '-c', 'user.email=test@example.invalid', '-c', 'commit.gpgsign=false']
    const result = spawnSync('git', ['-C', dir, ...id, ...args], { encoding: 'utf8', env, timeout: 10_000 })
    if (result.status !== 0) throw new Error(`git ${args[0]}: ${result.stderr}`)
  }
  if (!existsSync(join(dir, '.git'))) {
    git('init', '-q')
    git('commit', '-q', '--no-verify', '--allow-empty', '-m', 'start')
  }
  for (const file of files) {
    mkdirSync(join(dir, file, '..'), { recursive: true })
    writeFileSync(join(dir, file), 'x\n')
    git('add', file)
    git('commit', '-q', '--no-verify', '-m', `add ${files.indexOf(file)}`)
  }
  for (const message of commits) git('commit', '-q', '--no-verify', '--allow-empty', '-m', message)
  git('update-ref', 'refs/remotes/origin/main', 'HEAD')
  return dir
}
