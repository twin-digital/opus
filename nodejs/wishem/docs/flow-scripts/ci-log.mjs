// Usage: node ci-log.mjs --pr <number> | --run <id> [--wait] [--out <dir>] [--max <lines>]
// Prints one line for each job (`<name> <conclusion>`) and the failure lines of each failed job.
// The full log of a failed job goes to <out>/<run>-<job>.log (default .superpowers/ci/).
// `--pr` uses the newest `CI/CD` run of the head of the pull request. `--wait` waits until the run ends.
// Exit code: 0 when the run is green, 1 when not.
import { spawnSync } from 'node:child_process'
import { mkdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { failureLines, isFailedJob } from './failure-lines.mjs'
import { execGh } from './rate-limit.mjs'

const REPO = 'twin-digital/opus'
const env = { ...process.env, GH_ORG: 'twin-digital' }
const args = process.argv.slice(2)
const option = (name) => {
  const index = args.indexOf(name)
  return index === -1 ? undefined : args[index + 1]
}
const usage = () => {
  console.error('usage: node ci-log.mjs --pr <number> | --run <id> [--wait] [--out <dir>] [--max <lines>]')
  process.exit(2)
}

const pr = option('--pr')
let run = option('--run')
const out = option('--out') ?? '.superpowers/ci'
const max = Number.parseInt(option('--max') ?? '30', 10)
if ((pr === undefined) === (run === undefined) || !Number.isInteger(max) || max < 1) usage()
if (/\D/.test(pr ?? run)) usage()

const gh = (...ghArgs) =>
  execGh([...ghArgs, '-R', REPO], {
    env,
    encoding: 'utf8',
    maxBuffer: 256 * 1024 * 1024,
    stdio: ['ignore', 'pipe', 'pipe'],
  })
const ghJson = (...ghArgs) => JSON.parse(gh(...ghArgs))

try {
  if (pr !== undefined) {
    const head = execGh(['api', `repos/${REPO}/pulls/${pr}`, '--jq', '.head.sha'], {
      env,
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'pipe'],
    }).trim()
    const runs = ghJson(
      'run',
      'list',
      '--commit',
      head,
      '--workflow',
      'CI/CD',
      '--json',
      'databaseId,createdAt',
      '-L',
      '20',
    )
    if (runs.length === 0) throw new Error(`no CI/CD run for the head of pull request ${pr}`)
    run = String(runs.toSorted((a, b) => b.createdAt.localeCompare(a.createdAt))[0].databaseId)
  }
  if (args.includes('--wait')) {
    spawnSync('gh', ['run', 'watch', run, '--interval', '20', '-R', REPO], { env, stdio: 'ignore' })
  }
  const info = ghJson('run', 'view', run, '--json', 'status,conclusion,jobs')
  console.log(`run ${run} ${info.status} ${info.conclusion || '-'}`)
  const failed = []
  for (const job of info.jobs) {
    console.log(`${job.name} ${job.conclusion || job.status}`)
    if (isFailedJob(job)) failed.push(job)
  }
  for (const job of failed) {
    mkdirSync(out, { recursive: true })
    let log
    try {
      log = gh('run', 'view', run, '--job', String(job.databaseId), '--log-failed')
    } catch (error) {
      log = `${error.stdout ?? ''}${error.stderr ?? ''}`
    }
    const file = join(out, `${run}-${job.name.replaceAll(/[^\w.-]+/g, '_')}.log`)
    writeFileSync(file, log)
    console.log(`--- ${job.name} (${file})`)
    const lines = failureLines(log, max)
    if (lines.length === 0) console.log('no failure lines')
    for (const line of lines) console.log(line)
  }
  process.exit(info.status === 'completed' && info.conclusion === 'success' ? 0 : 1)
} catch (error) {
  console.error(`ci-log: ${String(error.stderr ?? error.message).trim()}`)
  process.exit(1)
}
