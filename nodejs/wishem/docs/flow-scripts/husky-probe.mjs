// Usage: node husky-probe.mjs   (run with no HUSKY prefix: it checks the HUSKY of this session)
// Output: HUSKY=<value>: pre-commit RAN|not run, pre-push RAN|not run
// Exit code 0: no hook ran. 1: a hook ran. 2: the probe failed (one line on stderr).
// Shows whether `git commit` and `git push` start a husky hook in a temp repo.
import { spawnSync } from 'node:child_process'
import { existsSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'
import { isMain } from './main-guard.mjs'

const huskyIndex = createRequire(import.meta.url).resolve('husky')

const SPAWN_TIMEOUT_MS = 10_000

const git = (cwd, env, ...args) => {
  const r = spawnSync('git', args, { cwd, env, encoding: 'utf8', timeout: SPAWN_TIMEOUT_MS })
  if (r.status !== 0) throw new Error(`git ${args.join(' ')} failed: ${r.stderr}`)
}

/**
 * Runs a commit and a push in a temp repo with husky hooks. `envChanges` sets variables (`undefined` unsets one).
 * `hooks` names the hook files that the repo holds.
 */
export const probe = (envChanges = {}, hooks = ['pre-commit', 'pre-push']) => {
  const root = mkdtempSync(join(tmpdir(), 'husky-probe-'))
  try {
    const repo = join(root, 'repo')
    const remote = join(root, 'remote.git')
    const env = { ...process.env, ...envChanges }
    for (const [k, v] of Object.entries(envChanges)) if (v === undefined) delete env[k]
    for (const k of Object.keys(env)) if (k.startsWith('GIT_')) delete env[k]
    const installEnv = { ...env }
    delete installEnv.HUSKY
    mkdirSync(repo)
    git(root, env, 'init', '-q', '--bare', remote)
    git(repo, env, 'init', '-q', '-b', 'main')
    git(repo, env, 'config', 'user.email', 'probe@example.com')
    git(repo, env, 'config', 'user.name', 'probe')
    git(repo, env, 'remote', 'add', 'origin', remote)
    const install = spawnSync(
      process.execPath,
      [
        '--input-type=module',
        '-e',
        `const m = await import(${JSON.stringify(pathToFileURL(huskyIndex).href)}); const r = m.default('hooks'); if (r) throw new Error(r)`,
      ],
      { cwd: repo, env: installEnv, encoding: 'utf8', timeout: SPAWN_TIMEOUT_MS },
    )
    if (install.status !== 0) throw new Error(`husky install failed: ${install.stderr}`)
    mkdirSync(join(repo, 'hooks'), { recursive: true })
    for (const hook of hooks) writeFileSync(join(repo, 'hooks', hook), `touch "${join(root, `${hook}.marker`)}"\n`)
    writeFileSync(join(repo, 'file.txt'), 'x\n')
    git(repo, env, 'add', 'file.txt')
    git(repo, env, 'commit', '-q', '-m', 'probe')
    git(repo, env, 'push', '-q', 'origin', 'HEAD:main')
    return {
      preCommit: existsSync(join(root, 'pre-commit.marker')),
      prePush: existsSync(join(root, 'pre-push.marker')),
    }
  } finally {
    rmSync(root, { recursive: true, force: true })
  }
}

if (isMain(import.meta.url)) {
  let r
  try {
    r = probe()
  } catch (e) {
    console.error(`husky-probe failed: ${String(e instanceof Error ? e.message : e).split('\n')[0]}`)
    process.exit(2)
  }
  console.log(
    `HUSKY=${process.env.HUSKY ?? ''}: pre-commit ${r.preCommit ? 'RAN' : 'not run'}, pre-push ${r.prePush ? 'RAN' : 'not run'}`,
  )
  process.exit(r.preCommit || r.prePush ? 1 : 0)
}
