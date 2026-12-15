// Usage: node ui-sweep.mjs <start|run|bug|status> [--packages a,b]
//        node ui-sweep.mjs ci-check | ci-report --logs <folder>   (the workflow `ui-sweep.yaml`)
//   ci-check   write `skip=true` when the commit GITHUB_SHA already passed the workflow, else `skip=false`
//   ci-report  file the bug of the failed run of GITHUB_SHA from the logs of the failed parts
//   start    start a detached `run` and return (one run at one time; the lock is <state>/ui-sweep/run.lock); with no
//            room (ui-room.mjs), start no run
//   run      fetch origin/main, set the sweep worktree to it, install, run the full UI suite through
//            `check-change.mjs run --ui-only --ui-all`, write one row in <state>/ui-sweep.csv, file the bug, mail the lead
//   bug      file the bug of the newest row with `not-filed`, and write its number in the row
//   status   print the active run and the last 5 rows
// Variables: WISHEM_REPO (default /workspace/opus), WISHEM_SWEEP_WORKTREE (default <repo>/.claude/worktrees/ui-sweep),
// WISHEM_SWEEP_NO_GITHUB=1 (no `gh` call; the bug cell of a failed run is `not-filed`).
// Exit code: 0, 1 when `bug` has no row to file, 2 for a usage error, 75 when `start` has no room.
import { spawn, spawnSync } from 'node:child_process'
import {
  appendFileSync,
  closeSync,
  existsSync,
  mkdirSync,
  openSync,
  readdirSync,
  readFileSync,
  renameSync,
  rmSync,
  writeFileSync,
} from 'node:fs'
import { dirname, join } from 'node:path'
import { addItem } from './board-add.mjs'
import { isMain } from './main-guard.mjs'
import { failedTests } from './main-health.mjs'
import { execGh } from './rate-limit.mjs'
import { STATE_DIR } from './state-dir.mjs'
import { checkRoom, ROOM_EXIT } from './ui-room.mjs'

export const HEADER = 'time,sha,result,bug,failing_specs,last_green,run_min,reason'
const COLUMNS = HEADER.split(',')
const REPO_SLUG = 'twin-digital/opus'
const MAX_SPECS_SHOWN = 30
const MAX_RUN_MS = 3 * 3_600_000
const SHORT = 7
const SHORT_LINE = 8
const NOT_FILED = 'not-filed'
const TURBO_PREFIX = /^\S+?:[\w:-]+: ?/
const TEST_AT = /^\s*test at (\S+?):\d+:\d+$/
const NOT_OK = /^\s*not ok \d+ - (.+?)(?: # .*)?$/

const cell = (text) => (/[,";\n]/.test(text) ? `"${text.replaceAll('"', '""')}"` : text)

/** Returns one CSV line (no line end) of a row object. */
export const sweepRow = (row) => COLUMNS.map((name) => cell(String(row[name] ?? '').replaceAll('\n', ' '))).join(',')

const splitLine = (line) => {
  const cells = []
  let current = ''
  let quoted = false
  for (let at = 0; at < line.length; at += 1) {
    const char = line[at]
    if (quoted) {
      if (char === '"' && line[at + 1] === '"') {
        current += '"'
        at += 1
      } else if (char === '"') quoted = false
      else current += char
    } else if (char === '"') quoted = true
    else if (char === ',') {
      cells.push(current)
      current = ''
    } else current += char
  }
  cells.push(current)
  return cells
}

/** Returns the rows of the log text as objects, oldest first. */
export const parseRows = (text) =>
  text
    .split('\n')
    .filter((line) => line !== '' && line !== HEADER)
    .map((line) => Object.fromEntries(splitLine(line).map((value, n) => [COLUMNS[n], value])))

/** Returns the SHA of the newest `pass` row, or undefined. */
export const lastGreen = (rows) => rows.findLast((row) => row.result === 'pass')?.sha

/** Returns the numbers `(#<n>)` at the end of the subjects. */
export const prsInRange = (subjects) =>
  subjects.flatMap((subject) => {
    const found = /\(#(\d+)\)\s*$/.exec(subject)
    return found ? [Number(found[1])] : []
  })

/** Returns the body of the bug. `failing` is a list of `{ file, title }`. */
export const bugBody = ({ sha, lastGreen: green, failing, prs }) => {
  const shown = failing
    .slice(0, MAX_SPECS_SHOWN)
    .map((test) => `- \`${test.file}\`${test.title ? ` › ${test.title}` : ''}`)
  if (failing.length > MAX_SPECS_SHOWN) shown.push(`- and ${failing.length - MAX_SPECS_SHOWN} more`)
  const range =
    green ?
      `\`${green.slice(0, SHORT)}..${sha.slice(0, SHORT)}\`: https://github.com/${REPO_SLUG}/compare/${green}...${sha}`
    : 'No earlier green run of the sweep: no range.'
  const merged =
    green ?
      prs.length > 0 ?
        prs.map((number) => `- #${number}`).join('\n')
      : 'No pull request in the range.'
    : 'None listed.'
  return [
    `The UI sweep failed on \`main\` at \`${sha}\`.`,
    '',
    '## Failing specs',
    '',
    ...(shown.length > 0 ? shown : ['- none named']),
    '',
    '## Commit range',
    '',
    range,
    '',
    '## Pull requests in the range',
    '',
    merged,
    '',
  ].join('\n')
}

const isoOf = (ms) => new Date(ms).toISOString().replace(/\.\d+Z$/, 'Z')
const fileOf = (io) => join(io.stateDir, 'ui-sweep.csv')
const lockOf = (io) => join(io.stateDir, 'ui-sweep', 'run.lock')

const readRows = (io) => (existsSync(fileOf(io)) ? parseRows(readFileSync(fileOf(io), 'utf8')) : [])

const writeRows = (io, rows) => writeFileSync(fileOf(io), `${HEADER}\n${rows.map(sweepRow).join('\n')}\n`)

const addRow = (io, row) => {
  const file = fileOf(io)
  if (!existsSync(file) || readFileSync(file, 'utf8').trim() === '') writeFileSync(file, `${HEADER}\n`)
  appendFileSync(file, `${sweepRow(row)}\n`)
}

const readLock = (io) => {
  try {
    return JSON.parse(readFileSync(lockOf(io), 'utf8'))
  } catch {
    return undefined
  }
}

const writeLock = (io, data, flag = 'w') => {
  mkdirSync(dirname(lockOf(io)), { recursive: true })
  writeFileSync(lockOf(io), JSON.stringify(data), { flag })
}

const stdoutOf = (result) => (result.stdout ?? '').trim()

const optionsOf = (argv) => {
  const at = argv.indexOf('--packages')
  return { packages: at >= 0 ? argv[at + 1] : undefined }
}

const ghFind = (io, title) => {
  const text = io.gh([
    'api',
    '-X',
    'GET',
    `repos/${REPO_SLUG}/issues`,
    '-f',
    'state=open',
    '-f',
    'labels=app:wishem',
    '-f',
    'per_page=100',
    '--paginate',
    '--jq',
    `.[] | select(.title == "${title}") | .number`,
  ])
  const number = Number.parseInt(text.split('\n')[0], 10)
  return Number.isNaN(number) ? undefined : number
}

/** Finds the open issue of the title, or creates it. Returns the number, or undefined when the issue is not filed. */
const fileBug = (io, sha, body) => {
  const title = `UI sweep fails on main at ${sha.slice(0, SHORT)}`
  try {
    const open = ghFind(io, title)
    if (open !== undefined) return open
    const number = Number.parseInt(
      io.gh([
        'api',
        `repos/${REPO_SLUG}/issues`,
        '-f',
        `title=${title}`,
        '-f',
        `body=${body}`,
        '-f',
        'labels[]=app:wishem',
        '--jq',
        '.number',
      ]),
      10,
    )
    if (Number.isNaN(number)) return undefined
    const steps = [
      [
        'set the type',
        () => io.gh(['api', '--method', 'PATCH', `repos/${REPO_SLUG}/issues/${number}`, '-f', 'type=Bug']),
      ],
      ['add to the project', () => addItem(number, io.gh)],
    ]
    for (const [name, step] of steps) {
      try {
        step()
      } catch (error) {
        io.out(`UI-SWEEP: ${name} failed for #${number}: ${String(error.message).split('\n')[0]}`)
      }
    }
    return number
  } catch (error) {
    io.out(`UI-SWEEP: the issue is not filed: ${String(error.message).split('\n')[0]}`)
    return undefined
  }
}

const rangeSubjects = (io, green, sha) => {
  if (green === undefined) return []
  const result = io.git(['log', '--first-parent', '--format=%s', `${green}..${sha}`], { cwd: io.repo })
  return result.status === 0 ? stdoutOf(result).split('\n').filter(Boolean) : []
}

/** Returns `{ file, title }[]` of the failed tests of a log text. Turbo prefixes `<package>:<task>: ` are stripped. */
export const testsOfLog = (id, log) => {
  const text = log
    .split('\n')
    .map((line) => line.replace(TURBO_PREFIX, ''))
    .join('\n')
  const named = [...failedTests(text)].map((entry) => {
    const [file, ...title] = entry.split(/ › | > /)
    return { file, title: title.join(' › ') }
  })
  if (named.length > 0) return named
  const located = [...new Set(text.split('\n').flatMap((line) => TEST_AT.exec(line)?.[1] ?? []))]
  if (located.length > 0) return located.map((file) => ({ file, title: '' }))
  const notOk = [...new Set(text.split('\n').flatMap((line) => NOT_OK.exec(line)?.[1] ?? []))]
  if (notOk.length > 0) return notOk.map((title) => ({ file: id, title }))
  return [{ file: id, title: '' }]
}

/** Returns `testsOfLog` of the log file of a part. With no log, the part id stands for the spec. */
export const testsOfPart = (part) => {
  let text = ''
  try {
    text = readFileSync(part.log, 'utf8')
  } catch {
    // no log: the part id stands for the spec
  }
  return testsOfLog(part.id, text)
}

const bugFor = (io, row, failing) => {
  const prs = prsInRange(rangeSubjects(io, row.last_green || undefined, row.sha))
  return fileBug(io, row.sha, bugBody({ sha: row.sha, lastGreen: row.last_green || undefined, failing, prs }))
}

const mailOf = (row) => {
  const short = row.sha.slice(0, SHORT)
  if (row.result === 'error')
    return {
      kind: 'notice',
      priority: 'next',
      body: `UI sweep error at ${short}: ${row.reason}. The next due run tries again.`,
    }
  const specs = row.failing_specs.split(';').filter(Boolean)
  const what = `${specs.length} specs (${specs[0]})`
  return {
    kind: 'request',
    priority: 'now',
    body:
      row.bug === NOT_FILED ?
        `UI sweep fail at ${short}: bug not filed, ${what}. Run ui-sweep.mjs bug, then put the bug first and start a fixer now.`
      : `UI sweep fail at ${short}: bug #${row.bug}, ${what}. Put the bug first and start a fixer now.`,
  }
}

const receiptOf = (stdout) => {
  const line = stdout
    .split('\n')
    .map((text) => text.trim())
    .findLast((text) => text.endsWith('.json'))
  try {
    return line ? JSON.parse(readFileSync(line, 'utf8')) : undefined
  } catch {
    return undefined
  }
}

/** Runs the suite on the commit `sha`. Returns `{ result, reason, failing }`. */
const sweep = async (io, sha, packages, start) => {
  const steps =
    existsSync(io.worktree) ?
      [
        [['checkout', '--detach', '--force', sha], io.worktree],
        [['reset', '--hard', sha], io.worktree],
        [['clean', '-fd'], io.worktree],
      ]
    : [[['worktree', 'add', '--detach', io.worktree, sha], io.repo]]
  for (const [args, cwd] of steps)
    if (io.git(args, { cwd }).status !== 0) return { result: 'error', reason: `git ${args[0]} failed` }
  if (io.pnpm(['install', '--frozen-lockfile'], { cwd: io.worktree }).status !== 0)
    return { result: 'error', reason: 'install failed' }
  const names = packages ?? io.packages(io.worktree).join(',')
  for (;;) {
    const ran = await io.check(['run', '--ui-only', '--ui-all', '--packages', names], { cwd: io.worktree })
    if (ran.status === 3) {
      if (io.now() - start >= MAX_RUN_MS) return { result: 'error', reason: '3 hours' }
      continue
    }
    if (ran.status === 0) return { result: 'pass' }
    if (ran.status !== 1) return { result: 'error', reason: `exit code ${ran.status}` }
    const receipt = receiptOf(ran.stdout ?? '')
    if (receipt === undefined) return { result: 'error', reason: 'no receipt' }
    const failed = receipt.parts.filter((part) => part.result === 'failed')
    if (failed.length > 0) return { result: 'fail', failing: failed.flatMap(testsOfPart) }
    const others = receipt.parts.filter((part) => part.result !== 'passed')
    return {
      result: 'error',
      reason: others.map((part) => `part ${part.id} ${part.result}`).join(' ') || 'exit code 1',
    }
  }
}

const run = async (argv, io) => {
  const lock = readLock(io)
  if (lock !== undefined && lock.pid !== io.pid && lock.pid !== io.ppid) {
    if (io.alive(lock.pid)) {
      io.out(`UI-SWEEP: a run is active since ${lock.time}; this run ends`)
      return 0
    }
    rmSync(lockOf(io), { force: true })
  }
  const start = io.now()
  const time = isoOf(start)
  try {
    writeLock(io, { pid: io.pid, time, sha: lock?.sha ?? '' }, lock === undefined || lock.pid !== io.pid ? 'wx' : 'w')
  } catch (error) {
    if (error.code !== 'EEXIST') throw error
    io.out('UI-SWEEP: a run is active; this run ends')
    return 0
  }
  try {
    const fetched = io.git(['fetch', 'origin', 'main'], { cwd: io.repo }).status === 0
    const sha = stdoutOf(io.git(['rev-parse', 'origin/main'], { cwd: io.repo }))
    writeLock(io, { pid: io.pid, time, sha })
    const outcome =
      fetched ? await sweep(io, sha, optionsOf(argv).packages, start) : { result: 'error', reason: 'fetch failed' }
    const row = {
      time,
      sha,
      result: outcome.result,
      bug: '',
      failing_specs: [...new Set((outcome.failing ?? []).map((test) => test.file))].join(';'),
      last_green: lastGreen(readRows(io)) ?? '',
      run_min: ((io.now() - start) / 60_000).toFixed(1),
      reason: outcome.reason ?? '',
    }
    if (outcome.result === 'fail')
      row.bug = io.env.WISHEM_SWEEP_NO_GITHUB === '1' ? NOT_FILED : (bugFor(io, row, outcome.failing) ?? NOT_FILED)
    addRow(io, row)
    if (outcome.result !== 'pass') {
      try {
        io.send({ from: 'sweep', to: 'lead', ...mailOf(row) })
      } catch (error) {
        io.out(`UI-SWEEP: the mail failed: ${error.message}`)
      }
    }
    return 0
  } finally {
    rmSync(lockOf(io), { force: true })
  }
}

const startRun = (argv, io) => {
  const lock = readLock(io)
  if (lock !== undefined) {
    if (io.alive(lock.pid)) {
      io.out(`UI-SWEEP running since ${lock.time} (${lock.sha.slice(0, SHORT_LINE)})`)
      return 0
    }
    rmSync(lockOf(io), { force: true })
  }
  const room = io.uiRoom()
  if (!room.ok) {
    io.out(`UI-SWEEP no room: ${room.reasons.join('; ')}`)
    return ROOM_EXIT
  }
  const sha = stdoutOf(io.git(['rev-parse', 'origin/main'], { cwd: io.repo }))
  const time = isoOf(io.now())
  const log = join(io.stateDir, 'ui-sweep', `${time.replaceAll(':', '-')}.log`)
  try {
    writeLock(io, { pid: io.pid, time, sha }, 'wx')
  } catch {
    const other = readLock(io)
    io.out(`UI-SWEEP running since ${other?.time ?? time} (${(other?.sha ?? sha).slice(0, SHORT_LINE)})`)
    return 0
  }
  const pid = io.spawn(['run', ...argv.slice(1)], log)
  const temp = `${lockOf(io)}.${io.pid}`
  writeFileSync(temp, JSON.stringify({ pid, time, sha }))
  renameSync(temp, lockOf(io))
  io.out(`UI-SWEEP started ${sha.slice(0, SHORT_LINE)} log ${log}`)
  return 0
}

const bug = (io) => {
  const rows = readRows(io)
  const at = rows.findLastIndex((row) => row.bug === NOT_FILED)
  if (at < 0) {
    io.out('UI-SWEEP no row has a bug that is not filed')
    return 1
  }
  const row = rows[at]
  const failing = row.failing_specs
    .split(';')
    .filter(Boolean)
    .map((file) => ({ file, title: '' }))
  const number = bugFor(io, row, failing)
  if (number === undefined) {
    io.out('UI-SWEEP the bug is not filed')
    return 1
  }
  rows[at] = { ...row, bug: String(number) }
  writeRows(io, rows)
  io.out(`UI-SWEEP bug #${number} filed for ${row.sha.slice(0, SHORT)}`)
  return 0
}

const WORKFLOW = 'ui-sweep.yaml'

/** Returns the SHAs of the successful runs of the scheduled workflow on `main`, newest first. */
const passedRuns = (io, ...fields) =>
  JSON.parse(
    io.gh([
      'api',
      '-X',
      'GET',
      `repos/${REPO_SLUG}/actions/workflows/${WORKFLOW}/runs`,
      '-f',
      'branch=main',
      '-f',
      'status=success',
      '-f',
      'per_page=1',
      ...fields.flatMap((field) => ['-f', field]),
      '--jq',
      '[.workflow_runs[].head_sha]',
    ]),
  )

const ciCheck = (io) => {
  io.output(`skip=${passedRuns(io, `head_sha=${io.env.GITHUB_SHA}`).length > 0}`)
  return 0
}

/** Files the bug of a failed scheduled run. `folder` holds the logs of the failed parts. */
const ciReport = (io, folder) => {
  const logs =
    existsSync(folder) ? readdirSync(folder, { recursive: true }).filter((name) => name.endsWith('.log')) : []
  const failing = logs.sort().flatMap((name) => testsOfPart({ id: name, log: join(folder, name) }))
  let green
  try {
    green = passedRuns(io)[0]
  } catch (error) {
    io.out(`UI-SWEEP: no last green run: ${String(error.message).split('\n')[0]}`)
  }
  const number = bugFor(io, { sha: io.env.GITHUB_SHA, last_green: green }, failing)
  if (number === undefined) return 1
  io.out(`UI-SWEEP bug #${number}`)
  return 0
}

const status = (io) => {
  const lock = readLock(io)
  io.out(
    lock !== undefined && io.alive(lock.pid) ?
      `UI-SWEEP running since ${lock.time} (${lock.sha.slice(0, SHORT_LINE)})`
    : 'UI-SWEEP idle',
  )
  for (const row of readRows(io).slice(-5).reverse()) {
    const parts = [row.time, row.sha.slice(0, SHORT_LINE), row.result]
    if (row.result === 'fail')
      parts.push(row.bug === NOT_FILED || row.bug === '' ? 'bug not-filed' : `bug #${row.bug}`, row.failing_specs)
    if (row.result === 'error') parts.push(row.reason)
    parts.push(`${row.run_min} min`)
    io.out(parts.join(' '))
  }
  return 0
}

/** Runs one command. `io` holds git, pnpm, check, gh, send, spawn, the room check, the clock, and the folders. Returns the exit code. */
export const main = async (argv, io) => {
  const [command] = argv
  if (command === 'start') return startRun(argv, io)
  if (command === 'run') return run(argv, io)
  if (command === 'bug') return bug(io)
  if (command === 'status') return status(io)
  if (command === 'ci-check') return ciCheck(io)
  if (command === 'ci-report' && argv[1] === '--logs' && argv[2]) return ciReport(io, argv[2])
  io.out('usage: node ui-sweep.mjs <start|run|bug|status> [--packages a,b]')
  return 2
}

const isAlive = (pid) => {
  try {
    process.kill(pid, 0)
    return true
  } catch (error) {
    return error.code === 'EPERM'
  }
}

const here = import.meta.dirname

const realIo = async () => {
  const repo = process.env.WISHEM_REPO ?? '/workspace/opus'
  const worktree = process.env.WISHEM_SWEEP_WORKTREE ?? join(repo, '.claude', 'worktrees', 'ui-sweep')
  const { send } = await import('./mail-lib.mjs')
  const { discoverPackages } = await import('./check-change.mjs')
  const sync = (command, args, options) => {
    const result = spawnSync(command, args, { encoding: 'utf8', ...options })
    return { status: result.status ?? 1, stdout: result.stdout ?? '' }
  }
  return {
    repo,
    worktree,
    stateDir: STATE_DIR,
    env: process.env,
    pid: process.pid,
    ppid: process.ppid,
    now: () => Date.now(),
    alive: isAlive,
    uiRoom: () => checkRoom({ stateDir: STATE_DIR }),
    packages: (root) =>
      [...discoverPackages(root).values()]
        .filter((pkg) => 'test:ui' in pkg.scripts)
        .map((pkg) => pkg.name)
        .sort(),
    git: (args, options) => sync('git', args, options),
    pnpm: (args, options) => sync('pnpm', args, options),
    check: (args, options) =>
      new Promise((resolve) => {
        const child = spawn(
          process.execPath,
          [join(options.cwd, 'nodejs/wishem/docs/flow-scripts/check-change.mjs'), ...args],
          {
            cwd: options.cwd,
            stdio: ['ignore', 'pipe', 'inherit'],
          },
        )
        let stdout = ''
        child.stdout.on('data', (chunk) => {
          stdout += chunk
          process.stdout.write(chunk)
        })
        child.on('close', (code) => resolve({ status: code ?? 1, stdout }))
      }),
    gh: (args) =>
      execGh(args, {
        env: { ...process.env, GH_ORG: 'twin-digital' },
        encoding: 'utf8',
        stdio: ['ignore', 'pipe', 'pipe'],
      }),
    send,
    spawn: (args, log) => {
      mkdirSync(dirname(log), { recursive: true })
      const fd = openSync(log, 'a')
      const child = spawn(process.execPath, [join(here, 'ui-sweep.mjs'), ...args], {
        detached: true,
        stdio: ['ignore', fd, fd],
      })
      child.unref()
      closeSync(fd)
      return child.pid
    },
    out: (line) => console.log(line),
    output: (line) => {
      console.log(line)
      if (process.env.GITHUB_OUTPUT) appendFileSync(process.env.GITHUB_OUTPUT, `${line}\n`)
    },
  }
}

if (isMain(import.meta.url)) process.exit(await main(process.argv.slice(2), await realIo()))
