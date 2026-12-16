// Usage: node ci-baselines.mjs <run-id> [--dry-run] [--root <folder>]
// The root is the git work tree of the current directory, or `--root`.
// Downloads the report artifacts of a run of the pull request checks and copies each `<name>-actual.png`
// of a failed screenshot to `nodejs/wishem/<package>/tests/__screenshots__/<name>.png`.
// Exit code: 0 copied (or nothing to copy), 1 conflict or bad input, 2 download failed.
import { spawnSync } from 'node:child_process'
import { copyFileSync, existsSync, mkdirSync, readdirSync, rmSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { isMain } from './main-guard.mjs'

const USAGE = 'usage: ci-baselines.mjs <run-id> [--dry-run] [--root <folder>]'
const ACTUAL = /(?:^|\/)wishem\/((?!\.\.?\/)[^/]+)\/test-results\/(?:(?!\.\.?\/)[^/]+)\/([^/]+)-actual\.png$/
const NO_ARTIFACTS = /no valid artifacts found to download/

/** @returns {string | null} the top level of the git work tree of `cwd` */
const gitRoot = (cwd) => {
  const result = spawnSync('git', ['rev-parse', '--show-toplevel'], { cwd, encoding: 'utf8' })
  return result.status === 0 ? result.stdout.trim() : null
}

/** @returns {{ from: string, to: string }[]} paths relative to the download folder and to the root */
export const baselineCopies = (files) => {
  const byTarget = new Map()
  for (const from of files) {
    const match = ACTUAL.exec(from)
    if (match === null) continue
    const to = `nodejs/wishem/${match[1]}/tests/__screenshots__/${match[2]}.png`
    const first = byTarget.get(to)
    if (first !== undefined) throw new Error(`two images for ${to}: ${first.from} and ${from}`)
    byTarget.set(to, { from, to })
  }
  return [...byTarget.values()].sort((a, b) => a.to.localeCompare(b.to))
}

const listFiles = (dir, prefix = '') => {
  const result = []
  for (const entry of readdirSync(join(dir, prefix), { withFileTypes: true })) {
    const relative = prefix === '' ? entry.name : `${prefix}/${entry.name}`
    if (entry.isDirectory()) result.push(...listFiles(dir, relative))
    else result.push(relative)
  }
  return result
}

/** @returns {string[]} the arguments of `gh` for the download of the report artifacts of a run */
export const downloadArgs = (runId, dir) => [
  'run',
  'download',
  runId,
  '-R',
  'twin-digital/opus',
  '--pattern',
  'playwright-report-*',
  '--dir',
  dir,
]

const defaults = () => ({
  cwd: process.cwd(),
  log: (line) => console.log(line),
  download: (runId, dir) => {
    const result = spawnSync('gh', downloadArgs(runId, dir), {
      env: { ...process.env, GH_ORG: 'twin-digital' },
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'pipe'],
    })
    return { status: result.status ?? 1, stderr: result.error?.message ?? result.stderr ?? '' }
  },
  copy: (from, to) => {
    mkdirSync(dirname(to), { recursive: true })
    copyFileSync(from, to)
  },
})

/** Exit code: 0 copied (or nothing to copy), 1 conflict or bad input, 2 download failed */
export const main = async (argv, deps = {}) => {
  const { cwd, download, copy, log, ...rest } = { ...defaults(), ...deps }
  const rootAt = argv.indexOf('--root')
  const rootOption = rootAt === -1 ? undefined : argv[rootAt + 1]
  const args = rootAt === -1 ? argv : argv.filter((_, i) => i !== rootAt && i !== rootAt + 1)
  const dryRun = args.includes('--dry-run')
  const ids = args.filter((arg) => arg !== '--dry-run')
  if (
    ids.length !== 1 ||
    !/^\d+$/.test(ids[0]) ||
    args.length - ids.length > 1 ||
    (rootAt !== -1 && (rootOption === undefined || rootOption === '' || rootOption.startsWith('--')))
  ) {
    log(USAGE)
    return 1
  }
  const root = rootOption ?? rest.root ?? gitRoot(cwd)
  if (root === null) {
    log('ci-baselines: no git work tree in the current directory: run it in a worktree or give --root')
    return 1
  }
  const runId = ids[0]
  const dir = join(root, '.superpowers', 'ci-baselines', runId)
  const clean = () => rmSync(dir, { recursive: true, force: true })
  clean()
  try {
    const result = await download(runId, dir)
    const empty = result.status !== 0 && NO_ARTIFACTS.test(result.stderr)
    if (result.status !== 0 && !empty) {
      log(`ci-baselines: download of run ${runId} failed: ${result.stderr.trim()}`)
      return 2
    }
    let copies
    try {
      copies = empty || !existsSync(dir) ? [] : baselineCopies(listFiles(dir))
    } catch (error) {
      log(`ci-baselines: ${error.message}`)
      return 1
    }
    if (copies.length === 0) {
      log(`ci-baselines: run ${runId} has no images of a failed screenshot`)
      return 0
    }
    for (const { from, to } of copies) {
      if (!dryRun) await copy(join(dir, from), join(root, to))
      log(`${to.split('/')[2]}: ${to.split('/').slice(3).join('/')}`)
    }
    log(`ci-baselines: ${copies.length} baselines from run ${runId}`)
    return 0
  } finally {
    clean()
  }
}

if (isMain(import.meta.url)) process.exitCode = await main(process.argv.slice(2))
