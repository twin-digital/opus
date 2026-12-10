// Usage: node husky-probe.mjs   (prints the result of the probe with the HUSKY of this environment)
// Shows whether `git commit` and `git push` start a husky hook in a temp repo.
import { spawnSync } from 'node:child_process'
import { existsSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'

const huskyIndex = createRequire(import.meta.url).resolve('husky')

const git = (cwd, env, ...args) => {
  const r = spawnSync('git', args, { cwd, env, encoding: 'utf8' })
  if (r.status !== 0) throw new Error(`git ${args.join(' ')} failed: ${r.stderr}`)
}

/** Runs a commit and a push in a temp repo with husky hooks. `envChanges` sets variables (`undefined` unsets one). */
export const probe = (envChanges = {}) => {
  const root = mkdtempSync(join(tmpdir(), 'husky-probe-'))
  try {
    const repo = join(root, 'repo')
    const remote = join(root, 'remote.git')
    const env = { ...process.env, ...envChanges }
    for (const [k, v] of Object.entries(envChanges)) if (v === undefined) delete env[k]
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
      { cwd: repo, env: installEnv, encoding: 'utf8' },
    )
    if (install.status !== 0) throw new Error(`husky install failed: ${install.stderr}`)
    mkdirSync(join(repo, 'hooks'), { recursive: true })
    writeFileSync(join(repo, 'hooks', 'pre-commit'), `touch "${join(root, 'pre-commit.marker')}"\n`)
    writeFileSync(join(repo, 'hooks', 'pre-push'), `touch "${join(root, 'pre-push.marker')}"\n`)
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

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  const r = probe()
  console.log(
    `HUSKY=${process.env.HUSKY ?? ''}: pre-commit ${r.preCommit ? 'RAN' : 'not run'}, pre-push ${r.prePush ? 'RAN' : 'not run'}`,
  )
  process.exit(r.preCommit || r.prePush ? 1 : 0)
}
