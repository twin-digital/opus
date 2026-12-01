// Usage: node mutate.mjs setup <package folder>
//        node mutate.mjs list <package folder> <file>... [--max-per-file <n>]
//        node mutate.mjs run <package folder> <file>... [--tests <file or pattern>]... [--max-minutes <n>]
//          [--only <id>...] [--timeout <s>] [--max-per-file <n>]
//        node mutate.mjs report [<package folder>]
//        node mutate.mjs judge <id> equivalent "<reason>"
//        node mutate.mjs clean <package folder>
// The package folder is relative to the current folder. Each file is relative to the package folder.
// The script never writes to the worktree of the caller, except `.superpowers/mutate/`.
// It mutates a sandbox: a detached git worktree of HEAD in `.superpowers/mutate/<package>/tree`.
// The tests run through vitest (JSON report) or `node --test` (TAP report). MUTATE_COMMAND replaces the command; it
// must write a vitest JSON report to $MUTATE_REPORT. A kill needs a failed test that the report names.
// Exit codes: 0 done, 1 error, 2 usage error or refusal, 3 stopped by time (run again), 4 baseline fails,
// 5 stopped by resources (run later), 75 no free slot (run again). `report`: 0 nothing open, 1 open items, 2 no state.
import { spawn, spawnSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import {
  existsSync,
  mkdirSync,
  readFileSync,
  readdirSync,
  readlinkSync,
  realpathSync,
  renameSync,
  rmSync,
  statfsSync,
  writeFileSync,
} from 'node:fs'
import { basename, dirname, isAbsolute, join, normalize, relative, resolve } from 'node:path'
import ts from 'typescript'
import { STATE_DIR } from './state-dir.mjs'

const SELF = import.meta.filename
const HEAVY = process.env.MUTATE_HEAVY ?? join(import.meta.dirname, 'heavy.mjs')
const FORMAT = 3
const DEFAULT_MAX_PER_FILE = 90
const CALL_MAX_MS = 140_000
const SLOT_WAIT_MS = 15_000
const DIST_PATH = /\bdist\//
const SKIP_DIRS = new Set(['node_modules', 'dist', '.turbo', '.superpowers', '.git', 'coverage'])
const SOURCE_FILE = /\.[cm]?[jt]sx?$/
const TEST_FILE = /\.(test|spec)\.[cm]?[jt]sx?$/
const LOG_CALL = /^(?!Math\.)(console|(\w+\.)*(logger|log))(\.\w+)?$/i
const ERROR_CODE = /^(E[A-Z0-9]{2,}|ERR_[A-Z0-9_]+)$/
const K = ts.SyntaxKind
const COMPARE = {
  [K.LessThanToken]: '<=',
  [K.LessThanEqualsToken]: '<',
  [K.GreaterThanToken]: '>=',
  [K.GreaterThanEqualsToken]: '>',
}
const EQUALITY = {
  [K.EqualsEqualsEqualsToken]: '!==',
  [K.ExclamationEqualsEqualsToken]: '===',
  [K.EqualsEqualsToken]: '!=',
  [K.ExclamationEqualsToken]: '==',
}
const LOGICAL = { [K.AmpersandAmpersandToken]: '||', [K.BarBarToken]: '&&' }

class Stop extends Error {
  constructor(code, message) {
    super(message)
    this.code = code
  }
}

const usage = (message) => new Stop(2, `MUTATE usage error: ${message}`)
const sha1 = (data) => createHash('sha1').update(data).digest('hex')
const safe = (text) => text.replaceAll(/[^\w.@-]/g, '_')
const lines = (text) => text.split('\n').filter((line) => line !== '')
const sleep = (ms) => new Promise((done) => setTimeout(done, ms))

const git = (cwd, args, buffer = false) => {
  const result = spawnSync('git', args, {
    cwd,
    encoding: buffer ? 'buffer' : 'utf8',
    env: { ...process.env, GIT_OPTIONAL_LOCKS: '0' },
    maxBuffer: 64 * 1024 * 1024,
  })
  return { status: result.status ?? 1, stdout: result.stdout ?? '', stderr: String(result.stderr ?? '') }
}

const writeAtomic = (file, text) => {
  mkdirSync(dirname(file), { recursive: true })
  const temp = `${file}.${process.pid}.tmp`
  writeFileSync(temp, text)
  renameSync(temp, file)
}

const readJson = (file) => JSON.parse(readFileSync(file, 'utf8'))

// ---------------------------------------------------------------- mutations

/** Returns the candidate mutations of one source text: {kind, start, end, replacement}. */
export const generate = (fileName, text) => {
  const scriptKind =
    /\.tsx$/.test(fileName) ? ts.ScriptKind.TSX
    : /\.[cm]?jsx?$/.test(fileName) ? ts.ScriptKind.JS
    : ts.ScriptKind.TS
  const sf = ts.createSourceFile(fileName, text, ts.ScriptTarget.Latest, true, scriptKind)
  const out = []
  const start = (node) => node.getStart(sf)
  const textOf = (node) => text.slice(start(node), node.end)
  const add = (kind, from, to, replacement) => {
    if (text.slice(from, to) !== replacement) out.push({ kind, start: from, end: to, replacement })
  }
  const isLog = (call) => LOG_CALL.test(textOf(call.expression))
  const abrupt = (node) =>
    ts.isReturnStatement(node) ||
    ts.isThrowStatement(node) ||
    ts.isContinueStatement(node) ||
    ts.isBreakStatement(node) ||
    (ts.isBlock(node) && node.statements.length > 0 && abrupt(node.statements.at(-1)))
  const negate = (condition) => {
    const op = ts.isBinaryExpression(condition) ? condition.operatorToken : undefined
    const flipped = op === undefined ? undefined : EQUALITY[op.kind]
    // The negation of an equality is the same program as the equality mutation.
    const replacement =
      flipped === undefined ?
        `!(${textOf(condition)})`
      : text.slice(start(condition), start(op)) + flipped + text.slice(op.end, condition.end)
    add('negate', start(condition), condition.end, replacement)
  }
  const isCodeString = (node) => {
    if (ERROR_CODE.test(node.text)) return true
    const parent = node.parent
    if (ts.isPropertyAssignment(parent) && parent.initializer === node) return parent.name.getText(sf) === 'code'
    if (ts.isBinaryExpression(parent) && EQUALITY[parent.operatorToken.kind] !== undefined) {
      const other = parent.left === node ? parent.right : parent.left
      return ts.isPropertyAccessExpression(other) && other.name.text === 'code'
    }
    return false
  }
  const optionalArgument = (node) => {
    const args = node.arguments ?? []
    const last = args.at(-1)
    if (last === undefined || ts.isSpreadElement(last) || node.expression.kind === K.SuperKeyword) return
    if (args.length >= 2) add('optional-arg', args.at(-2).end, last.end, '')
    else if (ts.isObjectLiteralExpression(last)) add('optional-arg', start(last), last.end, '')
  }
  const visit = (node) => {
    if (
      ts.isTypeNode(node) ||
      ts.isImportDeclaration(node) ||
      ts.isExportDeclaration(node) ||
      ts.isImportEqualsDeclaration(node) ||
      ts.isInterfaceDeclaration(node) ||
      ts.isTypeAliasDeclaration(node) ||
      ts.isTypeParameterDeclaration(node) ||
      ts.isHeritageClause(node) ||
      node.modifiers?.some((modifier) => modifier.kind === K.DeclareKeyword) === true
    )
      return
    if (ts.isCallExpression(node) && isLog(node)) return
    if (ts.isBinaryExpression(node)) {
      const op = node.operatorToken
      const kind = op.kind
      if (COMPARE[kind] !== undefined) add('compare', start(op), op.end, COMPARE[kind])
      else if (EQUALITY[kind] !== undefined) add('equality', start(op), op.end, EQUALITY[kind])
      else if (LOGICAL[kind] !== undefined) add('logical', start(op), op.end, LOGICAL[kind])
      else if (kind === K.QuestionQuestionToken) add('nullish', start(node), node.end, textOf(node.left))
    } else if (ts.isIfStatement(node)) {
      negate(node.expression)
      if (abrupt(node.thenStatement)) add('guard', start(node.expression), node.expression.end, 'false')
    } else if (ts.isConditionalExpression(node)) {
      negate(node.condition)
    } else if (ts.isReturnStatement(node)) {
      const parent = node.parent
      const inIf =
        ts.isIfStatement(parent) ||
        (ts.isBlock(parent) && ts.isIfStatement(parent.parent) && parent.statements.at(-1) === node)
      if (inIf) add('early-return', start(node), node.end, ';')
    } else if (ts.isExpressionStatement(node)) {
      let expression = node.expression
      while (ts.isAwaitExpression(expression) || ts.isParenthesizedExpression(expression))
        expression = expression.expression
      if (ts.isCallExpression(expression) && !isLog(expression) && expression.expression.kind !== K.SuperKeyword)
        add('call', start(node), node.end, ';')
    } else if (ts.isTryStatement(node)) {
      if (node.finallyBlock && node.finallyBlock.statements.length > 0)
        add('finally', start(node.finallyBlock), node.finallyBlock.end, '{}')
      const block = node.catchClause?.block
      if (block && block.statements.length > 0) add('catch', start(block), block.end, '{}')
    } else if (ts.isAwaitExpression(node)) {
      add('await', start(node), node.end, textOf(node.expression))
    } else if (node.kind === K.TrueKeyword || node.kind === K.FalseKeyword) {
      add('boolean', start(node), node.end, node.kind === K.TrueKeyword ? 'false' : 'true')
    } else if (ts.isNumericLiteral(node)) {
      const parent = node.parent
      const isName = (ts.isPropertyAssignment(parent) || ts.isEnumMember(parent)) && parent.name === node
      const value = Number(node.text)
      if (!isName && Number.isFinite(value)) add('number', start(node), node.end, String(value + 1))
    } else if (ts.isStringLiteral(node) || ts.isNoSubstitutionTemplateLiteral(node)) {
      if (isCodeString(node)) {
        const quote = text[start(node)]
        add('error-code', start(node), node.end, `${quote}${node.text}_${quote}`)
      }
    }
    if (ts.isCallExpression(node) || ts.isNewExpression(node)) optionalArgument(node)
    ts.forEachChild(node, visit)
  }
  visit(sf)
  return out.sort((a, b) => a.start - b.start || a.kind.localeCompare(b.kind))
}

const lineOf = (text, position) => text.slice(0, position).split('\n').length

/** Makes the mutation records of one file, at most `max` of them, in the order of the file. */
const mutationsOf = (rel, text, max) => {
  const programs = new Set()
  const records = []
  for (const candidate of generate(rel, text)) {
    const line = lineOf(text, candidate.start)
    const mutated = text.slice(0, candidate.start) + candidate.replacement + text.slice(candidate.end)
    if (programs.has(sha1(mutated))) continue
    programs.add(sha1(mutated))
    const hash = sha1(
      `${rel}\0${candidate.start}\0${candidate.kind}\0${text.slice(candidate.start, candidate.end)}\0${candidate.replacement}`,
    )
    const shorten = (value) => value.trim().slice(0, 160)
    records.push({
      id: `${basename(rel).replace(/\.[^.]+$/, '')}:${line}:${candidate.kind}:${hash.slice(0, 6)}`,
      hash,
      file: rel,
      line,
      kind: candidate.kind,
      start: candidate.start,
      end: candidate.end,
      replacement: candidate.replacement,
      before: shorten(text.split('\n')[line - 1]),
      after: shorten(mutated.split('\n')[line - 1]),
    })
  }

  const kept = records.length > max ? [...records].sort((a, b) => a.hash.localeCompare(b.hash)).slice(0, max) : records
  return { total: records.length, kept: kept.sort((a, b) => a.start - b.start || a.kind.localeCompare(b.kind)) }
}

// ------------------------------------------------------------------ options

const VALUE_OPTIONS = new Set(['--tests', '--max-minutes', '--timeout', '--max-per-file'])

const parseArgs = (argv) => {
  const options = { positional: [], tests: [], only: [], errors: [] }
  for (let index = 0; index < argv.length; index++) {
    const arg = argv[index]
    if (!arg.startsWith('-')) {
      options.positional.push(arg)
      continue
    }
    if (arg === '--only') {
      while (index + 1 < argv.length && !argv[index + 1].startsWith('--')) options.only.push(argv[++index])
    } else if (VALUE_OPTIONS.has(arg)) {
      const value = argv[++index]
      if (value === undefined || value.startsWith('--')) options.errors.push(`${arg} needs a value`)
      else if (arg === '--tests') options.tests.push(value)
      else options[arg.slice(2).replaceAll(/-(\w)/g, (_, letter) => letter.toUpperCase())] = value
    } else {
      options.errors.push(`unknown option ${arg}`)
    }
  }
  return options
}

const positive = (value, name, fallback, errors) => {
  if (value === undefined) return fallback
  const number = Number(value)
  if (!Number.isFinite(number) || number <= 0) errors.push(`${name} must be a positive number`)
  return number
}

// ------------------------------------------------- package, files, and state

const mutateDir = (root) => join(root, '.superpowers', 'mutate')

/** Reads one tracked file of HEAD: {mode, blob, bytes}, or undefined when HEAD has no such file. */
const headFile = (root, path) => {
  const row = git(root, ['ls-tree', '-z', 'HEAD', '--', path]).stdout.replace(/\0$/, '').split('\t')
  if (row.length !== 2 || row[1] !== path) return undefined
  const [mode, type, blob] = row[0].split(' ')
  if (type !== 'blob') return undefined
  return { mode, blob, bytes: git(root, ['cat-file', 'blob', blob], true).stdout }
}

/**
 * Resolves the package and the files of a call against HEAD. An absolute path, a path outside the package, a
 * file that HEAD does not track, and a symbolic link end the call with exit 2.
 */
const locate = (root, cwd, options, needFiles) => {
  const [, folderArg, ...fileArgs] = options.positional
  if (folderArg === undefined || (needFiles && fileArgs.length === 0)) throw usage('missing <package folder> or <file>')
  for (const arg of [folderArg, ...fileArgs])
    if (isAbsolute(arg)) throw usage(`${arg} is an absolute path: give a path relative to the package folder`)
  const folder = resolve(cwd, folderArg)
  if (!existsSync(folder)) throw usage(`${folderArg} does not exist`)
  const folderRel = relative(realpathSync(root), realpathSync(folder))
  if (folderRel.startsWith('..')) throw usage(`${folderArg} is not in the repository`)
  const manifest = headFile(root, join(folderRel, 'package.json'))
  if (manifest === undefined) throw usage(`${folderArg} has no package.json at HEAD`)
  let packageName = folderRel
  try {
    packageName = JSON.parse(manifest.bytes.toString('utf8')).name ?? folderRel
  } catch {
    // A manifest that is not valid JSON gives the package the name of its path.
  }
  const files = fileArgs.map((arg) => {
    const rel = normalize(join(folderRel, arg))
    if (normalize(arg).startsWith('..') || relative(folderRel, rel).startsWith('..'))
      throw usage(`${arg} is not in the package ${folderArg}`)
    if (TEST_FILE.test(rel)) throw usage(`${arg} is a test file`)
    if (!SOURCE_FILE.test(rel) || rel.endsWith('.d.ts')) throw usage(`${arg} is not a source file`)
    const found = headFile(root, rel)
    if (found === undefined) throw usage(`${arg} does not exist or is not tracked at HEAD`)
    if (found.mode === '120000') throw usage(`${arg} is a symbolic link`)
    return { rel, blob: found.blob, bytes: found.bytes, text: found.bytes.toString('utf8') }
  })
  const name = safe(String(packageName))
  const dir = join(mutateDir(root), name)
  const commit = git(root, ['rev-parse', 'HEAD']).stdout.trim()
  const stamp = stampOf(root, folderRel)
  return {
    root,
    cwd,
    name,
    packageName: String(packageName),
    folderRel,
    files,
    dir,
    commit,
    stamp,
    tree: join(dir, 'tree'),
  }
}

/** Hashes the test files and the lockfile of a package at HEAD. */
const stampOf = (root, folderRel) => {
  const tree = git(root, ['ls-tree', '-r', '-z', 'HEAD', '--', folderRel === '' ? '.' : folderRel]).stdout
  return {
    tests: sha1(
      tree
        .split('\0')
        .filter((row) => TEST_FILE.test(row))
        .join('\n'),
    ),
    lock: git(root, ['rev-parse', '--verify', '-q', 'HEAD:pnpm-lock.yaml']).stdout.trim(),
  }
}

/** Refuses a call when a named file or a test file of the package differs from HEAD in the worktree of the caller. */
const requireCommitted = (pkg, withTests) => {
  const status = git(pkg.root, ['status', '--porcelain', '-z', '--untracked-files=all']).stdout
  const prefix = pkg.folderRel === '' ? '' : `${pkg.folderRel}/`
  const differ = status
    .split('\0')
    .filter((entry) => entry !== '')
    .map((entry) => entry.slice(3))
    .filter(
      (path) =>
        pkg.files.some((file) => file.rel === path) ||
        (withTests && ((path.startsWith(prefix) && TEST_FILE.test(path)) || path === 'pnpm-lock.yaml')),
    )
  if (differ.length > 0)
    throw new Stop(2, `MUTATE refused: commit first. These files differ from HEAD: ${differ.slice(0, 5).join(' ')}`)
}

const stateFile = (pkg) => join(pkg.dir, 'state.json')
const saveState = (pkg, state) => writeAtomic(stateFile(pkg), `${JSON.stringify(state)}\n`)

const loadState = (file) => {
  if (existsSync(file)) {
    try {
      const state = readJson(file)
      if (state.format === FORMAT) return state
    } catch {
      throw usage(`${file} is not valid JSON: delete it and run again`)
    }
  }
  return { format: FORMAT, files: {}, mutations: [], results: {}, setup: {} }
}

/**
 * Moves the state to the commit of the call. A result stays only when the source file, the test files, and the
 * lockfile have the hashes of that result. The function prints how many results it drops.
 */
const refresh = (pkg, state, max, out) => {
  let dropped = 0
  const dropFile = (file) => {
    for (const record of state.mutations.filter((m) => m.file === file))
      if (state.results[record.id] !== undefined) (dropped++, delete state.results[record.id])
  }
  if (state.stamp !== undefined && (state.stamp.tests !== pkg.stamp.tests || state.stamp.lock !== pkg.stamp.lock)) {
    dropped += Object.keys(state.results).length
    state.results = {}
  }
  for (const file of pkg.files) {
    const known = state.files[file.rel]
    if (known?.blob === file.blob && known.max === max) continue
    if (known !== undefined && known.blob !== file.blob) dropFile(file.rel)
    const fresh = mutationsOf(file.rel, file.text, max)
    const ids = new Set(fresh.kept.map((m) => m.id))
    for (const record of state.mutations.filter((m) => m.file === file.rel && !ids.has(m.id)))
      if (state.results[record.id] !== undefined) (dropped++, delete state.results[record.id])
    state.mutations = [...state.mutations.filter((m) => m.file !== file.rel), ...fresh.kept]
    state.files[file.rel] = { blob: file.blob, max, total: fresh.total, kept: fresh.kept.length }
  }
  state.stamp = pkg.stamp
  state.folder = pkg.folderRel
  state.commit = pkg.commit
  if (dropped > 0) out(`MUTATE dropped ${dropped} results: a source, a test file, or the lockfile changed`)
}

const printListSummary = (state, files, listFile, out) => {
  for (const { rel } of files) {
    const { total, kept } = state.files[rel]
    out(`MUTATE ${rel}: ${kept} mutations${total > kept ? `; left out by --max-per-file ${total - kept}` : ""}`)
  }
  out(`MUTATE list: ${listFile}`)
}

const commandList = (pkg, options, out) => {
  requireCommitted(pkg, false)
  const state = loadState(stateFile(pkg))
  refresh(pkg, state, Number(options.maxPerFile ?? DEFAULT_MAX_PER_FILE), out)
  saveState(pkg, state)
  const listFile = join(pkg.dir, 'list.txt')
  const names = new Set(pkg.files.map((file) => file.rel))
  const rows = state.mutations
    .filter((m) => names.has(m.file))
    .map((m) => `${m.id}\t${m.file}:${m.line}\t${m.kind}\t${m.before} => ${m.after}`)
  writeAtomic(listFile, rows.length > 0 ? `${rows.join('\n')}\n` : '')
  printListSummary(state, pkg.files, listFile, out)
  return 0
}

// ------------------------------------------------------ lock and processes

const active = { holder: undefined, tree: undefined, child: undefined, seen: undefined, stopping: false }

/**
 * Takes the lock of a package. The `flock` process holds it until this process ends, also by SIGKILL. It then ends
 * each process of the sandbox (`sweep`) and releases the lock.
 */
const takeLock = async (dir) => {
  mkdirSync(dir, { recursive: true })
  const sweep = 'echo held; cat >/dev/null; exec "$0" "$1" sweep "$2"'
  const holder = spawn(
    'flock',
    ['-w', '1', '-E', '201', join(dir, 'lock'), 'sh', '-c', sweep, process.execPath, SELF, join(dir, 'tree')],
    { stdio: ['pipe', 'pipe', 'ignore'] },
  )
  const got = await new Promise((done) => {
    holder.stdout.once('data', () => done(true))
    holder.once('exit', () => done(false))
  })
  if (!got) throw new Stop(2, `MUTATE refused: another call holds the lock of ${basename(dir)}`)
  active.holder = holder
}

const releaseLock = () => {
  active.holder?.stdin.end()
  active.holder = undefined
}

const listProcs = () => {
  const found = []
  let names = []
  try {
    names = readdirSync('/proc')
  } catch {
    return found
  }
  for (const name of names) {
    if (!/^\d+$/.test(name)) continue
    try {
      const stat = readFileSync(`/proc/${name}/stat`, 'utf8')
      const tail = stat.slice(stat.lastIndexOf(')') + 2).split(' ')
      found.push({ pid: Number(name), ppid: Number(tail[1]), start: tail[19] })
    } catch {
      // The process ended.
    }
  }
  return found
}

/** True when the environment, the working folder, or the command line of a process names the sandbox. */
const belongs = (pid, tree) => {
  try {
    if (readFileSync(`/proc/${pid}/environ`).includes(Buffer.from(`MUTATE_TREE=${tree}\0`))) return true
    const cwd = readlinkSync(`/proc/${pid}/cwd`)
    if (cwd === tree || cwd.startsWith(`${tree}/`)) return true
    return readFileSync(`/proc/${pid}/cmdline`).includes(Buffer.from(`${tree}/`))
  } catch {
    return false
  }
}

/** Returns the processes of a run: the descendants of `rootPid` and each process that belongs to the sandbox. */
const scan = (tree, rootPid) => {
  const all = listProcs()
  const parent = new Map(all.map((p) => [p.pid, p.ppid]))
  const below = (pid) => {
    for (let at = pid, depth = 0; at > 1 && depth < 64; at = parent.get(at) ?? 0, depth++)
      if (at === rootPid) return true
    return false
  }
  return all.filter(
    (p) => p.pid !== process.pid && p.pid !== active.holder?.pid && (below(p.pid) || belongs(p.pid, tree)),
  )
}

/**
 * Ends each process of a run. It records the processes first, kills the process group, waits, and scans twice
 * before it kills the rest. Returns the pids that are still alive.
 */
const stopAll = async (tree, rootPid, seen = new Map()) => {
  const known = new Map([...seen, ...scan(tree, rootPid).map((p) => [p.pid, p.start])])
  if (known.size === 0) return []
  if (rootPid !== undefined)
    try {
      process.kill(-rootPid, 'SIGKILL')
    } catch {
      // The group ended.
    }
  await sleep(150)
  for (let round = 0; round < 3; round++) {
    for (const p of scan(tree, rootPid)) known.set(p.pid, p.start)
    const living = listProcs().filter((p) => known.get(p.pid) === p.start && p.pid !== process.pid)
    if (living.length === 0) return []
    for (const p of living)
      try {
        process.kill(p.pid, 'SIGKILL')
      } catch {
        // The process ended.
      }
    await sleep(100)
  }
  return listProcs()
    .filter((p) => known.get(p.pid) === p.start)
    .map((p) => p.pid)
}

// ---------------------------------------------------------- tests and limits

const resourceReason = (now = Date.now()) => {
  let csv
  try {
    csv = readFileSync(join(STATE_DIR, 'resources.csv'), 'utf8')
  } catch {
    return undefined
  }
  const rows = lines(csv)
  if (rows.length < 2) return undefined
  const header = rows[0].split(',')
  const cells = rows.at(-1).split(',')
  const field = (name) => cells[header.indexOf(name)]
  const age = now - Date.parse(field('time') ?? '')
  if (!Number.isFinite(age) || age > 3 * 60_000) return undefined
  if (Number(field('mem_pct')) > 80) return `memory ${field('mem_pct')} % (limit 80 %)`
  if (Number(field('throttled_pct')) > 20) return `throttling ${field('throttled_pct')} % (limit 20 %)`
  return undefined
}

const walkSources = (dir, out = []) => {
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    if (entry.isDirectory()) {
      if (!SKIP_DIRS.has(entry.name)) walkSources(join(dir, entry.name), out)
    } else if (SOURCE_FILE.test(entry.name) && !entry.name.endsWith('.d.ts')) {
      out.push(join(dir, entry.name))
    }
  }
  return out
}

const resolveSpecifier = (from, spec, known) => {
  if (!spec.startsWith('.')) return undefined
  const base = resolve(dirname(from), spec)
  const stem = base.replace(/\.[cm]?[jt]sx?$/, '')
  const guesses = [base, ...['.ts', '.tsx', '.mts', '.cts', '.js', '.mjs'].map((ext) => `${stem}${ext}`)]
  guesses.push(...['.ts', '.js'].flatMap((ext) => [`${base}${ext}`, join(base, `index${ext}`)]))
  return guesses.find((guess) => known.has(guess))
}

/** Returns a map from each source file to the source files of the package that it imports. */
const importGraph = (sources) => {
  const known = new Set(sources)
  const graph = new Map()
  for (const file of sources) {
    let specs = []
    try {
      specs = ts.preProcessFile(readFileSync(file, 'utf8'), true, true).importedFiles.map((entry) => entry.fileName)
    } catch {
      /* unreadable file: no imports */
    }
    graph.set(file, specs.map((spec) => resolveSpecifier(file, spec, known)).filter((target) => target !== undefined))
  }
  return graph
}

/**
 * Returns the test files (relative to the package) that read built output: the test file, or a source file that
 * it imports in the package, holds a path with `dist/`. A mutation in `src` cannot change built output.
 */
const distTests = (folder) => {
  const sources = walkSources(folder)
  const graph = importGraph(sources)
  const reads = new Map(sources.map((file) => [file, DIST_PATH.test(readFileSync(file, 'utf8'))]))
  return sources
    .filter((file) => TEST_FILE.test(file))
    .filter((test) => {
      const seen = new Set([test])
      for (const next of seen) for (const target of graph.get(next) ?? []) seen.add(target)
      return [...seen].some((file) => reads.get(file))
    })
    .map((file) => relative(folder, file))
    .sort()
}

/** Returns {all, files}: the test files (relative to the package) that cover a source file. */
const selectTests = (folder, fileAbs, explicit) => {
  const sources = walkSources(folder)
  const tests = sources
    .filter((file) => TEST_FILE.test(file))
    .map((file) => relative(folder, file))
    .sort()
  if (explicit.length > 0) return { all: false, files: explicit }
  const importers = new Map()
  for (const [file, targets] of importGraph(sources))
    for (const target of targets) importers.set(target, [...(importers.get(target) ?? []), file])
  const seen = new Set([fileAbs])
  const queue = [fileAbs]
  for (const next of queue) {
    for (const importer of importers.get(next) ?? []) {
      if (!seen.has(importer)) {
        seen.add(importer)
        queue.push(importer)
      }
    }
  }
  const covering = [...seen]
    .filter((file) => TEST_FILE.test(file))
    .map((file) => relative(folder, file))
    .sort()
  return covering.length > 0 ? { all: false, files: covering } : { all: true, files: tests }
}

const isVitest = (folder) => {
  try {
    const json = readJson(join(folder, 'package.json'))
    return Boolean({ ...json.dependencies, ...json.devDependencies }.vitest)
  } catch {
    return false
  }
}

const words = (text) => text.split(/\s+/).filter((word) => word !== '')

const strip = (text) => text.replaceAll(/\u001B\[[0-9;]*m/g, '')

const testArgv = (folder, selection, report) => {
  const command = process.env.MUTATE_COMMAND
  if (command) return [...words(command), ...selection.files]
  if (isVitest(folder))
    return [
      ...['pnpm', 'exec', 'vitest', 'run', '--maxWorkers=2', '--bail=1', '--reporter=json', `--outputFile=${report}`],
      ...(selection.all ? [] : selection.files),
    ]
  if (selection.files.length === 0) throw usage('the package has no test files')
  return ['node', '--test', '--test-reporter=tap', `--test-reporter-destination=${report}`, ...selection.files]
}

const TAP_KINDS = { testCodeFailure: 'assertion', testTimeoutFailure: 'timeout' }

/**
 * Reads a test report (vitest JSON or node TAP) into {ran, failed: [{name, kind}], broken}. A failed test has the kind
 * `assertion` (assertion or thrown error in the test), `timeout` (the limit of the test), or `other`. `broken` is true
 * when a file or a hook fails with no failed test. Returns undefined when the file is missing or not valid.
 */
const readReport = (file, format, tree) => {
  try {
    const text = readFileSync(file, 'utf8')
    if (format === 'tap') {
      const failed = []
      let ran = 0
      let last
      for (const line of text.split('\n')) {
        const row = /^\s*(ok|not ok) \d+ - (.+?)(?: # (?:SKIP|TODO).*)?$/.exec(line)
        if (row) {
          if (!/# (SKIP|TODO)/.test(line)) ran++
          last = row[1] === 'ok' ? undefined : { name: row[2], kind: 'other' }
          if (last) failed.push(last)
        }
        const type = /^\s*failureType: '(\w+)'/.exec(line)
        if (type && last) last.kind = TAP_KINDS[type[1]] ?? 'other'
      }
      return { ran, failed, broken: failed.length > 0 && failed.every((test) => test.kind === 'other') }
    }
    const json = JSON.parse(text)
    const failed = []
    let broken = false
    for (const file of json.testResults) {
      const bad = file.assertionResults.filter((test) => test.status === 'failed')
      broken ||= file.status === 'failed' && bad.length === 0
      for (const test of bad) {
        const timeout = /STACK_TRACE_ERROR|timed out/i.test(test.failureMessages.join('\n'))
        failed.push({
          name: `${relative(tree, file.name)} > ${test.fullName}`,
          kind: timeout ? 'timeout' : 'assertion',
        })
      }
    }
    return { ran: json.numPassedTests + json.numFailedTests, failed, broken }
  } catch {
    return undefined
  }
}

/**
 * Type checks mutated texts of the sandbox with the TypeScript language service. Returns a function that gives the
 * first message of a mutation that the original text lacks, or undefined when the mutation compiles.
 */
const makeChecker = (folder) => {
  const configPath = ts.findConfigFile(folder, ts.sys.fileExists)
  const config = configPath === undefined ? { config: {} } : ts.readConfigFile(configPath, ts.sys.readFile)
  const parsed = ts.parseJsonConfigFileContent(config.config, ts.sys, configPath ? dirname(configPath) : folder)
  const options = { ...parsed.options, allowJs: true, noEmit: true }
  const texts = new Map()
  const versions = new Map()
  const names = new Set(parsed.fileNames)
  const service = ts.createLanguageService({
    getScriptFileNames: () => [...names],
    getScriptVersion: (name) => String(versions.get(name) ?? 0),
    getScriptSnapshot: (name) => {
      const text = texts.get(name) ?? ts.sys.readFile(name)
      return text === undefined ? undefined : ts.ScriptSnapshot.fromString(text)
    },
    getCurrentDirectory: () => folder,
    getCompilationSettings: () => options,
    getDefaultLibFileName: ts.getDefaultLibFilePath,
    fileExists: ts.sys.fileExists,
    readFile: ts.sys.readFile,
    readDirectory: ts.sys.readDirectory,
    directoryExists: ts.sys.directoryExists,
    getDirectories: ts.sys.getDirectories,
    realpath: ts.sys.realpath,
  })
  const counts = (name, text) => {
    names.add(name)
    texts.set(name, text)
    versions.set(name, (versions.get(name) ?? 0) + 1)
    const found = new Map()
    for (const item of [...service.getSyntacticDiagnostics(name), ...service.getSemanticDiagnostics(name)]) {
      const message = `TS${item.code} ${ts.flattenDiagnosticMessageText(item.messageText, ' ')}`
      found.set(message, (found.get(message) ?? 0) + 1)
    }
    return found
  }
  const originals = new Map()
  return (name, original, mutated) => {
    if (!originals.has(name)) originals.set(name, counts(name, original))
    const before = originals.get(name)
    for (const [message, count] of counts(name, mutated)) if (count > (before.get(message) ?? 0)) return message
    return undefined
  }
}

const slotWaitMs = () => Number(process.env.MUTATE_SLOT_WAIT_MS ?? SLOT_WAIT_MS)

/** The time that a test start can need: the wait for a slot, the limit, the grace of the kill, and the wall margin. */
const reserveMs = (limitSeconds) => limitSeconds * 1000 + slotWaitMs() + 10_000

/**
 * Runs a command through heavy in its own process group and ends each process of the run afterwards.
 * Resolves with {status, signal, output, walled}.
 */
const execHeavy = (heavyArgs, cwd, wallMs, tree) =>
  new Promise((done) => {
    const child = spawn('sh', ['-c', 'ulimit -c 0; exec "$@"', 'sh', process.execPath, HEAVY, ...heavyArgs], {
      cwd,
      detached: true,
      env: { ...process.env, MUTATE_TREE: tree },
      stdio: ['ignore', 'pipe', 'pipe'],
    })
    active.child = child
    const seen = new Map()
    active.seen = seen
    const watch = setInterval(() => {
      for (const p of scan(tree, child.pid)) seen.set(p.pid, p.start)
    }, 500)
    let output = ''
    let finished = false
    const keep = (chunk) => {
      output = (output + chunk).slice(-200_000)
    }
    child.stdout.on('data', keep)
    child.stderr.on('data', keep)
    const finish = async (status, signal, walled) => {
      if (finished) return
      finished = true
      clearTimeout(wall)
      clearInterval(watch)
      await stopAll(tree, child.pid, seen)
      active.child = undefined
      done({ status, signal, output, walled })
    }
    const wall = setTimeout(() => void finish(null, null, true), wallMs)
    child.on('error', (error) => {
      output += String(error)
      void finish(1, null, false)
    })
    child.on('exit', (status, signal) => setTimeout(() => void finish(status, signal, false), 150))
  })

/**
 * Turns the result of one test run into the state of a mutation. Only a failed test that the report names is a kill.
 * Each other run that fails has a state of its own, outside the score.
 */
export const classify = ({ status, signal, walled, report }) => {
  if (walled || status === 124 || status === 137) return { state: 'timeout' }
  if (report === undefined)
    return { state: 'unclear', reason: `no test report (${status === null ? `signal ${signal}` : `exit ${status}`})` }
  const assertion = report.failed.find((test) => test.kind === 'assertion')
  if (assertion) return { state: 'killed', test: assertion.name }
  const slow = report.failed.find((test) => test.kind === 'timeout')
  if (slow) return { state: 'timeout', reason: 'test timeout', test: slow.name }
  if (report.ran === 0)
    return { state: 'unclear', reason: report.broken ? 'no test ran: a file or a hook fails' : 'no test ran' }
  if (status === 0) return { state: 'survived' }
  return { state: 'unclear', reason: report.broken ? 'a file or a hook fails' : `exit ${status} and no test fails` }
}

/** Starts a call: the deadline of the call, and the guard for the resources and the time. `hold` is time kept back. */
const makeClock = (maxMinutes) => {
  const budgetMs = Math.min(maxMinutes * 60_000, CALL_MAX_MS)
  const deadline = Date.now() + budgetMs
  const clock = { budgetMs, deadline, hold: 0 }
  clock.guard = (limit, retry = false) => {
    const reason = resourceReason()
    if (reason !== undefined) throw new Stop(5, `MUTATE stopped: ${reason}. Run the same command later.`)
    if (Date.now() + reserveMs(limit) + clock.hold > deadline)
      throw retry ?
          new Stop(75, 'MUTATE no free slot: run the same command again.')
        : new Stop(3, 'MUTATE stopped by --max-minutes: run the same command again.')
  }
  return clock
}

const SLOT_BUSY = /heavy: each slot is busy/

/**
 * Runs one command in the sandbox through heavy. Retries while heavy has no free slot, inside the deadline. A test
 * command that exits 75 by itself is run twice and then returned.
 */
const startRun = async (clock, heavyArgs, cwd, limit, tree) => {
  let own = 0
  for (let tries = 0; ; tries++) {
    clock.guard(limit, tries > 0)
    const began = Date.now()
    const result = await execHeavy(heavyArgs, cwd, reserveMs(limit), tree)
    if (active.stopping) await new Promise(() => {})
    if (result.status !== 75 || (!SLOT_BUSY.test(result.output) && ++own === 2))
      return { ...result, ms: Date.now() - began }
    await sleep(1000)
  }
}

// ---------------------------------------------------------- setup and clean

const diskFree = (path) => {
  const stats = statfsSync(path)
  return stats.bavail * stats.bsize
}

const checkoutTree = (pkg) => {
  // A killed git process can leave a lock in the admin folder of the sandbox.
  const admin = readFileSync(join(pkg.tree, '.git'), 'utf8').replace('gitdir:', '').trim()
  rmSync(join(admin, 'index.lock'), { force: true })
  const result = git(pkg.tree, ['checkout', '-q', '-f', '--detach', pkg.commit])
  if (result.status !== 0) throw new Stop(2, `MUTATE refused: checkout in the sandbox fails: ${result.stderr.trim()}`)
  git(pkg.tree, ['clean', '-fdq'])
}

const commandSetup = async (pkg, options, out) => {
  const started = Date.now()
  const clock = makeClock(options.maxMinutes ?? 2)
  const free = diskFree(pkg.root)
  const needed = Number(process.env.MUTATE_MIN_FREE_GB ?? 10)
  if (free < needed * 1024 ** 3)
    throw new Stop(2, `MUTATE refused: ${(free / 1024 ** 3).toFixed(1)} GB free, ${needed} GB needed`)
  const state = loadState(stateFile(pkg))
  if (state.setup.lock !== undefined && state.setup.lock !== pkg.stamp.lock) state.setup = {}
  if (existsSync(join(pkg.tree, '.git'))) {
    await stopAll(pkg.tree, undefined)
    checkoutTree(pkg)
  } else {
    const added = git(pkg.root, ['worktree', 'add', '--detach', pkg.tree, pkg.commit])
    if (added.status !== 0) throw new Stop(2, `MUTATE refused: git worktree add fails: ${added.stderr.trim()}`)
  }
  if (state.setup.commit !== pkg.commit) delete state.setup.build
  state.setup.commit = pkg.commit
  state.setup.lock = pkg.stamp.lock
  saveState(pkg, state)
  const step = async (label, commands) => {
    if (state.setup[label]) return
    for (const argv of commands) {
      const limit = Math.min(120, Math.floor((clock.deadline - Date.now() - slotWaitMs()) / 1000) - 10)
      if (limit < 5) throw new Stop(3, `MUTATE setup stopped by time before ${label}: run setup again`)
      const result = await startRun(clock, ['timeout', '-k', '5', String(limit), ...argv], pkg.tree, limit, pkg.tree)
      if (result.status === 0) {
        state.setup[label] = true
        saveState(pkg, state)
        return
      }
      if (result.status === 124 || result.walled)
        throw new Stop(3, `MUTATE setup step ${label} is not done: run setup again`)
      if (result.status === 75) throw new Stop(75, 'MUTATE no free slot: run the same command again.')
    }
    throw new Stop(1, `MUTATE setup step ${label} fails`)
  }
  const install = process.env.MUTATE_INSTALL
  const build = process.env.MUTATE_BUILD
  await step(
    'install',
    install !== undefined ?
      [words(install)]
    : [
        ['pnpm', 'install', '--frozen-lockfile', '--offline'],
        ['pnpm', 'install', '--frozen-lockfile'],
      ],
  )
  await step('build', [
    build !== undefined ? words(build) : ['pnpm', 'exec', 'turbo', 'run', 'build', `--filter=${pkg.packageName}...`],
  ])
  const used = Math.max(0, free - diskFree(pkg.root))
  out(
    `MUTATE setup done in ${Math.round((Date.now() - started) / 1000)} s, disk used ${Math.round(used / 1024 ** 2)} MB`,
  )
  return 0
}

const commandClean = async (pkg, out) => {
  await stopAll(pkg.tree, undefined)
  git(pkg.root, ['worktree', 'remove', '--force', pkg.tree])
  if (existsSync(pkg.tree)) rmSync(join(pkg.dir, 'tree'), { recursive: true, force: true })
  git(pkg.root, ['worktree', 'prune'])
  const state = loadState(stateFile(pkg))
  state.setup = {}
  saveState(pkg, state)
  out(`MUTATE clean: the sandbox of ${pkg.name} is removed`)
  return 0
}

// ---------------------------------------------------------------------- run

const pending = (record, result, options, tests) =>
  options.only.includes(record.id) ||
  result === undefined ||
  result.tests !== tests ||
  result.state === 'notrun' ||
  (result.state === 'killed' && !result.confirmed) ||
  (result.state === 'timeout' && options.timeout !== undefined && Number(options.timeout) > result.limit)

const labelOf = (selection) => (selection.all ? 'all' : selection.files.join(' '))

const commandRun = async (pkg, options, out) => {
  const errors = []
  const maxMinutes = positive(options.maxMinutes, '--max-minutes', 2, errors)
  const timeoutOption = positive(options.timeout, '--timeout', undefined, errors)
  positive(options.maxPerFile, '--max-per-file', undefined, errors)
  if (errors.length > 0) throw usage(errors[0])
  const clock = makeClock(maxMinutes)
  // One mutation run and one run with no mutation must fit in the call.
  const fits = Math.floor((clock.budgetMs / 2 - slotWaitMs() - 10_000) / 1000)
  if (fits < 1) throw usage('--max-minutes is too small for one test run')
  if (timeoutOption !== undefined && timeoutOption > Math.min(120, fits))
    throw usage(
      `--timeout ${timeoutOption} does not fit --max-minutes ${maxMinutes}: use at most ${Math.min(120, fits)}`,
    )
  requireCommitted(pkg, true)
  const state = loadState(stateFile(pkg))
  if (!state.setup.build || !existsSync(join(pkg.tree, '.git'))) throw new Stop(2, 'MUTATE refused: run setup first')
  await stopAll(pkg.tree, undefined)
  checkoutTree(pkg)
  const folder = join(pkg.tree, pkg.folderRel)
  refresh(pkg, state, Number(options.maxPerFile ?? DEFAULT_MAX_PER_FILE), out)
  state.dist = distTests(folder)
  saveState(pkg, state)
  const unknown = options.only.filter((id) => !state.mutations.some((m) => m.id === id))
  if (unknown.length > 0) throw usage(`no mutation ${unknown[0]}`)
  const selections = new Map()
  const selectionOf = (file) => {
    if (!selections.has(file)) selections.set(file, selectTests(folder, join(pkg.tree, file), options.tests))
    return selections.get(file)
  }
  const names = new Set(pkg.files.map((file) => file.rel))
  const queue = state.mutations
    .filter((m) => names.has(m.file) && (options.only.length === 0 || options.only.includes(m.id)))
    .filter((m) => pending(m, state.results[m.id], options, labelOf(selectionOf(m.file))))
  const reportFile = join(pkg.tree, '.mutate-report.json')
  const startFile = join(pkg.tree, '.mutate-start')
  const format = !process.env.MUTATE_COMMAND && !isVitest(folder) ? 'tap' : 'vitest'
  const heavyArgs = (selection, limit) => [
    ...['env', 'NODE_OPTIONS=--max-old-space-size=1024', 'NO_COLOR=1', `MUTATE_REPORT=${reportFile}`],
    ...['sh', '-c', `date +%s%N >${startFile}; exec "$@"`, 'sh'],
    ...['timeout', '-k', '5', String(limit), ...testArgv(folder, selection, reportFile)],
  ]
  const runTests = async (selection, limit) => {
    rmSync(reportFile, { force: true })
    rmSync(startFile, { force: true })
    const result = await startRun(clock, heavyArgs(selection, limit), folder, limit, pkg.tree)
    // The time of the tests starts when the command starts, after the wait for a slot.
    const began = existsSync(startFile) ? Number(readFileSync(startFile, 'utf8')) / 1e6 : Number.NaN
    const ms = Number.isFinite(began) ? Math.max(0, Date.now() - began) : result.ms
    return { ...result, ms, report: readReport(reportFile, format, pkg.tree) }
  }
  const resetFiles = () => {
    for (const file of pkg.files) writeFileSync(join(pkg.tree, file.rel), file.bytes)
  }
  const baselines = new Map()
  const limitFor = (label) => {
    const configured = timeoutOption ?? Math.min(100, Math.max(20, Math.ceil((3 * baselines.get(label)) / 1000)))
    return Math.max(1, Math.min(configured, 120, fits))
  }
  const ensureBaseline = async (selection) => {
    const label = labelOf(selection)
    if (baselines.has(label)) return
    const limit = Math.min(100, Math.floor((clock.budgetMs - slotWaitMs() - 15_000) / 1000))
    clock.guard(limit)
    resetFiles()
    const result = await runTests(selection, limit)
    const outcome = classify(result)
    if (outcome.state !== 'survived') {
      for (const other of queue.filter((m) => labelOf(selectionOf(m.file)) === label))
        state.results[other.id] = { state: 'notrun', reason: 'baseline fails', at: new Date().toISOString() }
      saveState(pkg, state)
      const tail = outcome.test ?? outcome.reason ?? lines(strip(result.output)).slice(-3).join(' | ')
      throw new Stop(4, `MUTATE baseline fails (${outcome.state}): ${tail}`)
    }
    baselines.set(label, result.ms)
  }
  const checker = makeChecker(folder)
  const counts = {}
  let printed = 0
  const note = (line) => {
    if (printed++ < 30) out(line)
  }
  const mutateOnce = async (record, file, selection, limit) => {
    const mutated = file.text.slice(0, record.start) + record.replacement + file.text.slice(record.end)
    const base = { at: new Date().toISOString(), limit, tests: labelOf(selection) }
    const problem = checker(join(pkg.tree, record.file), file.text, mutated)
    if (problem !== undefined)
      return { ...base, state: 'invalid', reason: `does not compile: ${problem.slice(0, 100)}` }
    writeFileSync(join(pkg.tree, record.file), mutated)
    const result = await runTests(selection, limit)
    return { ...base, ...classify(result), ms: result.ms }
  }
  let stop
  try {
    for (const record of queue) {
      const file = pkg.files.find((entry) => entry.rel === record.file)
      const selection = selectionOf(record.file)
      await ensureBaseline(selection)
      const base = baselines.get(labelOf(selection))
      const left = Math.floor(((clock.deadline - Date.now()) / 2 - slotWaitMs() - 10_000) / 1000)
      const limit = Math.min(limitFor(labelOf(selection)), left)
      if (limit < Math.max(1, 2 * Math.ceil(base / 1000))) {
        if (Object.keys(counts).length === 0)
          throw usage(
            `the tests take ${Math.ceil(base / 1000)} s: one call cannot run them twice and a mutation; use fewer --tests`,
          )
        throw new Stop(3, 'MUTATE stopped by --max-minutes: run the same command again.')
      }
      clock.hold = reserveMs(limit)
      clock.guard(limit)
      const result = await mutateOnce(record, file, selection, limit)
      state.results[record.id] = result
      saveState(pkg, state)
      counts[result.state] = (counts[result.state] ?? 0) + 1
      note(
        `MUTATE ${result.state} ${record.id}${result.test ? ` (${result.test})` : ''}${result.reason ? ` (${result.reason})` : ''}`,
      )
    }
  } catch (error) {
    if (!(error instanceof Stop) || error.code === 2 || error.code === 4) throw error
    stop = error
  }
  clock.hold = 0
  await confirmKills(queue, state, resetFiles, selectionOf, limitFor, runTests, clock, pkg, counts)
  out(
    `MUTATE run done: ${
      Object.entries(counts)
        .map(([key, count]) => `${key} ${count}`)
        .join(', ') || 'none'
    }. Next: node mutate.mjs report`,
  )
  if (stop !== undefined) throw stop
  return 0
}

/**
 * Runs the tests of each selection once with no mutation. A kill stays only when its test passes there. A test
 * that fails there makes the kill `unclear`. A kill that this call cannot check stays open and runs again.
 */
const confirmKills = async (queue, state, resetFiles, selectionOf, limitFor, runTests, clock, pkg, counts) => {
  const groups = new Map()
  for (const record of queue) {
    const result = state.results[record.id]
    if (result?.state === 'killed' && !result.confirmed)
      groups.set(result.tests, [...(groups.get(result.tests) ?? []), record])
  }
  for (const records of groups.values()) {
    const selection = selectionOf(records[0].file)
    const limit = limitFor(labelOf(selection))
    try {
      clock.guard(limit)
    } catch {
      return
    }
    resetFiles()
    const run = await runTests(selection, limit)
    const failing = new Set(run.report?.failed.map((test) => test.name))
    for (const record of records) {
      const result = state.results[record.id]
      const reason =
        run.report === undefined || run.walled ? 'the run with no mutation has no report'
        : failing.has(result.test) ? 'flaky: the killer test fails with no mutation'
        : undefined
      state.results[record.id] =
        reason === undefined ? { ...result, confirmed: true } : { ...result, state: 'unclear', reason }
      if (reason !== undefined) {
        counts.killed--
        counts.unclear = (counts.unclear ?? 0) + 1
      }
    }
    saveState(pkg, state)
  }
}

// ------------------------------------------------------------------- report

const MAX_LINES = 40

const percent = (part, whole) => (whole === 0 ? 'n/a' : `${((100 * part) / whole).toFixed(1)} %`)

const placeOf = (record) => `${record.file}:${record.line} ${record.kind}`

/** The state of a mutation in the report. A kill that no run with no mutation has confirmed is pending. */
const stateOf = (result) =>
  result === undefined || (result.state === 'killed' && !result.confirmed) ? 'pending' : result.state

/** One line of totals. The counts of the states add up to the number of mutations. */
const totalsLine = (label, rows, leftOut = 0) => {
  const count = (name) => rows.filter(({ result }) => stateOf(result) === name).length
  const [killed, survived] = [count('killed'), count('survived')]
  const equivalent = rows.filter(({ result }) => stateOf(result) === 'survived' && result.judged !== undefined).length
  const parts = [
    `killed ${killed}`,
    `survived ${survived} (equivalent ${equivalent})`,
    ...['timeout', 'invalid', 'unclear', 'notrun', 'pending'].map(
      (name) => `${name === 'notrun' ? 'not run' : name} ${count(name)}`,
    ),
  ]
  const left = leftOut > 0 ? `; left out by --max-per-file ${leftOut}` : ''
  const score = `score ${percent(killed, killed + survived)}, adjusted ${percent(killed, killed + survived - equivalent)}`
  return `${label}: ${rows.length} mutations = ${parts.join(', ')}; ${score}${left}`
}

const reportOf = (name, state, fullFile, stale) => {
  const rows = state.mutations.map((record) => ({ record, result: state.results[record.id] }))
  const pick = (name) => rows.filter(({ result }) => stateOf(result) === name)
  const open = pick('survived').filter(({ result }) => result.judged === undefined)
  const head = [
    `MUTATE report ${name}: commit ${String(state.commit).slice(0, 8)}`,
    ...(stale.length > 0 ? [`MUTATE STALE: ${stale.join(', ')}. Run list or run again.`] : []),
    `MUTATE ${totalsLine('TOTAL', rows)}`,
    ...Object.entries(state.files).map(
      ([rel, info]) =>
        `MUTATE ${totalsLine(
          `FILE ${rel}`,
          rows.filter(({ record }) => record.file === rel),
          info.total - info.kept,
        )}`,
    ),
  ]
  const dist = state.dist ?? []
  const seenDist = (result) => (result.tests === 'all' ? dist : result.tests.split(' ').filter((t) => dist.includes(t)))
  const distNames = [...new Set(open.flatMap(({ result }) => seenDist(result)))].sort()
  const distLine =
    distNames.length === 0 ? [] : (
      [`MUTATE DIST TESTS: ${distNames.join(' ')} read built output (dist/); a mutation in the source does not change it`]
    )
  head.push(...distLine)
  const survivors = open.map(({ record, result }) => [
    `SURVIVED ${record.id} ${placeOf(record)}${seenDist(result).length > 0 ? ' (dist tests do not see it)' : ''}`,
    `  - ${record.before}`,
    `  + ${record.after}`,
  ])
  const lineOfRow = (word, { record, result }) =>
    `${word} ${record.id} ${placeOf(record)}${result?.reason ? `: ${result.reason}` : ''}${result?.state === 'timeout' ? ` (limit ${result.limit} s; run again with a longer --timeout)` : ''}`
  const other = (kind, word) => pick(kind).map((row) => lineOfRow(word, row))
  const timeoutLines = other('timeout', 'TIMEOUT')
  const flagged = [...other('invalid', 'INVALID'), ...other('unclear', 'UNCLEAR'), ...other('notrun', 'NOT RUN')]
  const others = [...timeoutLines.slice(0, 6), ...flagged.slice(0, 6)]
  const room = Math.max(1, Math.floor((MAX_LINES - head.length - others.length - 2) / 3))
  const shown = survivors.slice(0, survivors.length > room ? room - 1 : room).flat()
  const more = survivors.length > room ? [`and ${survivors.length - room + 1} more: see the full report`] : []
  const screen = [...head, ...shown, ...more, ...others, `MUTATE full report: ${fullFile}`]
  const full = [
    ...head,
    ...survivors.flat(),
    ...pick('survived')
      .filter(({ result }) => result.judged !== undefined)
      .map(({ record, result }) => `EQUIVALENT ${record.id} ${placeOf(record)}: ${result.judged.reason}`),
    ...timeoutLines,
    ...flagged,
    ...pick('pending').map(({ record }) => `PENDING ${record.id} ${placeOf(record)}`),
    ...pick('killed').map(({ record, result }) => `KILLED ${record.id} ${placeOf(record)}: ${result.test}`),
  ]
  const isOpen = stale.length > 0 || open.length + timeoutLines.length + flagged.length + pick('pending').length > 0
  return { screen, full, isOpen }
}

/** Names what changed at HEAD since the commit of the state. */
const staleOf = (root, state) => {
  if (state.stamp === undefined) return []
  const stale = Object.entries(state.files)
    .filter(([rel, info]) => git(root, ['rev-parse', '-q', '--verify', `HEAD:${rel}`]).stdout.trim() !== info.blob)
    .map(([rel]) => `${rel} changed`)
  const stamp = stampOf(root, state.folder)
  if (stamp.tests !== state.stamp.tests) stale.push('the test files changed')
  if (stamp.lock !== state.stamp.lock) stale.push('the lockfile changed')
  return stale
}

/** Returns the folders of the packages that have a state, or the one folder that a call names. */
const packageDirs = (root, cwd, options) => {
  if (options.positional[1] !== undefined) return [locate(root, cwd, options, false).dir]
  const dir = mutateDir(root)
  if (!existsSync(dir)) return []
  return readdirSync(dir, { withFileTypes: true })
    .filter((entry) => entry.isDirectory() && existsSync(join(dir, entry.name, 'state.json')))
    .map((entry) => join(dir, entry.name))
}

const commandReport = async (root, cwd, options, out) => {
  const dirs = packageDirs(root, cwd, options).filter((dir) => existsSync(join(dir, 'state.json')))
  if (dirs.length === 0) throw new Stop(2, 'MUTATE report: no state in .superpowers/mutate')
  let isOpen = false
  for (const dir of dirs) {
    await takeLock(dir)
    try {
      const fullFile = join(dir, 'report.txt')
      const state = loadState(join(dir, 'state.json'))
      const report = reportOf(basename(dir), state, fullFile, staleOf(root, state))
      writeAtomic(fullFile, `${report.full.join('\n')}\n`)
      for (const line of report.screen) out(line)
      isOpen ||= report.isOpen
    } finally {
      releaseLock()
    }
  }
  return isOpen ? 1 : 0
}

const commandJudge = async (root, options, out) => {
  const [, id, verdict, ...reason] = options.positional
  if (id === undefined || verdict !== 'equivalent' || reason.join(' ').trim() === '')
    throw usage('judge <id> equivalent "<reason>"')
  for (const dir of packageDirs(root, root, { positional: [] })) {
    const file = join(dir, 'state.json')
    const state = loadState(file)
    const result = state.results[id]
    if (result === undefined) continue
    if (result.state !== 'survived')
      throw new Stop(1, `MUTATE judge: ${id} is ${result.state}; only a survivor can be judged`)
    await takeLock(dir)
    try {
      const fresh = loadState(file)
      fresh.results[id].judged = { verdict, reason: reason.join(' ').trim() }
      writeAtomic(file, `${JSON.stringify(fresh)}\n`)
    } finally {
      releaseLock()
    }
    out(`MUTATE judged ${id} equivalent`)
    return 0
  }
  throw new Stop(1, `MUTATE judge: no result for ${id}`)
}

// --------------------------------------------------------------------- main

const topLevel = (cwd) => {
  const result = git(cwd, ['rev-parse', '--show-toplevel'])
  if (result.status !== 0) throw usage('not in a git repository')
  return result.stdout.trim()
}

export const main = async (argv, cwd, out) => {
  const options = parseArgs(argv)
  const command = options.positional[0]
  if (options.errors.length > 0) throw usage(options.errors[0])
  const root = topLevel(cwd)
  try {
    if (command === 'report') return await commandReport(root, cwd, options, out)
    if (command === 'judge') return await commandJudge(root, options, out)
    if (!['setup', 'list', 'run', 'clean'].includes(command ?? ''))
      throw usage(
        'setup|list|run <package folder> [<file>...] | report | judge <id> equivalent "<reason>" | clean <package folder>',
      )
    const pkg = locate(root, cwd, options, command === 'list' || command === 'run')
    await takeLock(pkg.dir)
    active.tree = pkg.tree
    if (command === 'list') return commandList(pkg, options, out)
    if (command === 'setup') return await commandSetup(pkg, options, out)
    if (command === 'clean') return await commandClean(pkg, out)
    return await commandRun(pkg, options, out)
  } finally {
    releaseLock()
  }
}

if (process.argv[2] === 'sweep') {
  await stopAll(process.argv[3], undefined)
  process.exit(0)
} else if (process.argv[1] !== undefined && import.meta.url === new URL(`file://${resolve(process.argv[1])}`).href) {
  const output = []
  const out = (line) => output.push(line)
  const finish = (code) => {
    for (const line of output) console.log(line)
    process.exit(code)
  }
  for (const [signal, code] of [
    ['SIGINT', 130],
    ['SIGTERM', 143],
    ['SIGHUP', 129],
  ]) {
    process.on(signal, () => {
      active.stopping = true
      void (async () => {
        if (active.tree !== undefined) await stopAll(active.tree, active.child?.pid, active.seen)
        releaseLock()
        out(`MUTATE stopped by ${signal}`)
        finish(code)
      })()
    })
  }
  main(process.argv.slice(2), process.cwd(), out).then(finish, (error) => {
    if (error instanceof Stop) {
      out(error.message)
      finish(error.code)
    } else {
      out(`MUTATE error: ${error instanceof Error ? (error.stack ?? error.message) : String(error)}`)
      finish(1)
    }
  })
}
