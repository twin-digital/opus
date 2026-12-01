// Usage: node mutate.mjs list <package folder> <file>... [--max-per-file <n>]
//        node mutate.mjs run <package folder> <file>... [--tests <file or pattern>]... [--max-minutes <n>]
//          [--only <id>...] [--types] [--timeout <s>] [--max-per-file <n>] [--command "<test command>"]
//        node mutate.mjs report [<package folder>]
//        node mutate.mjs judge <id> equivalent "<reason>"
// `list` writes the mutations of the files to .superpowers/mutate/<package>.list.txt and runs nothing.
// `run` applies each mutation, runs the tests that cover it through heavy.mjs, and restores the file.
// The state is in .superpowers/mutate/<package>.json, so the next call goes on with the next mutation.
// Exit codes of `run`: 0 done, 1 error, 2 usage error or tree not clean, 3 stopped by time (run again),
// 4 baseline fails or is flaky, 5 stopped by resources (run later), 6 a file could not be restored,
// 75 no free slot (run again). Exit codes of `report`: 0 nothing open, 1 open items, 2 no state.
import { spawn, spawnSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import {
  closeSync,
  existsSync,
  mkdirSync,
  openSync,
  readFileSync,
  readdirSync,
  renameSync,
  statSync,
  unlinkSync,
  writeFileSync,
} from 'node:fs'
import { basename, dirname, join, relative, resolve } from 'node:path'
import ts from 'typescript'
import { STATE_DIR } from './state-dir.mjs'

const HEAVY = process.env.MUTATE_HEAVY ?? join(import.meta.dirname, 'heavy.mjs')
const FORMAT = 1
const DEFAULT_MAX_PER_FILE = 90
const SKIP_DIRS = new Set(['node_modules', 'dist', '.turbo', '.superpowers', '.git', 'coverage'])
const SOURCE_FILE = /\.[cm]?[jt]sx?$/
const TEST_FILE = /\.(test|spec)\.[cm]?[jt]sx?$/
const LOG_CALL = /^(console|(\w+\.)*(logger|log))(\.\w+)?$/i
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

const sha1 = (data) => createHash('sha1').update(data).digest('hex')
const sha256 = (data) => createHash('sha256').update(data).digest('hex')
const safe = (text) => text.replaceAll(/[^\w.@-]/g, '_')
const lines = (text) => text.split('\n').filter((line) => line !== '')

const git = (cwd, args) => {
  const result = spawnSync('git', args, {
    cwd,
    encoding: 'utf8',
    env: { ...process.env, GIT_OPTIONAL_LOCKS: '0' },
    maxBuffer: 64 * 1024 * 1024,
  })
  return { status: result.status ?? 1, stdout: result.stdout ?? '' }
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
  const negate = (condition) => add('negate', start(condition), condition.end, `!(${textOf(condition)})`)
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
  const records = generate(rel, text).map((candidate) => {
    const line = lineOf(text, candidate.start)
    const mutated = text.slice(0, candidate.start) + candidate.replacement + text.slice(candidate.end)
    const hash = sha1(
      `${rel}\0${candidate.start}\0${candidate.kind}\0${text.slice(candidate.start, candidate.end)}\0${candidate.replacement}`,
    )
    const shorten = (value) => value.trim().slice(0, 160)
    return {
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
    }
  })
  const kept = records.length > max ? [...records].sort((a, b) => a.hash.localeCompare(b.hash)).slice(0, max) : records
  return kept.sort((a, b) => a.start - b.start || a.kind.localeCompare(b.kind))
}

// ------------------------------------------------------------------ options

const VALUE_OPTIONS = new Set([
  '--tests',
  '--max-minutes',
  '--timeout',
  '--max-per-file',
  '--command',
  '--types-command',
])
const FLAG_OPTIONS = new Set(['--types'])

const parseArgs = (argv) => {
  const options = { positional: [], tests: [], only: [], errors: [] }
  for (let index = 0; index < argv.length; index++) {
    const arg = argv[index]
    if (!arg.startsWith('-')) {
      options.positional.push(arg)
      continue
    }
    const [name, inline] =
      arg.startsWith('--') && arg.includes('=') ?
        [arg.slice(0, arg.indexOf('=')), arg.slice(arg.indexOf('=') + 1)]
      : [arg, undefined]
    if (name === '--only') {
      if (inline !== undefined) options.only.push(inline)
      while (inline === undefined && index + 1 < argv.length && !argv[index + 1].startsWith('--'))
        options.only.push(argv[++index])
    } else if (FLAG_OPTIONS.has(name)) {
      options[name.slice(2)] = true
    } else if (VALUE_OPTIONS.has(name)) {
      const value = inline ?? argv[++index]
      if (value === undefined || (inline === undefined && value.startsWith('--')))
        options.errors.push(`${name} needs a value`)
      else if (name === '--tests') options.tests.push(value)
      else options[name.slice(2).replaceAll(/-(\w)/g, (_, letter) => letter.toUpperCase())] = value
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

// -------------------------------------------------------------------- state

const topLevel = (cwd) => {
  const result = git(cwd, ['rev-parse', '--show-toplevel'])
  if (result.status !== 0) throw new Stop(2, 'MUTATE usage error: not in a git repository')
  return result.stdout.trim()
}

const requireLinkedWorktree = (root) => {
  const dir = git(root, ['rev-parse', '--absolute-git-dir']).stdout.trim()
  const common = resolve(root, git(root, ['rev-parse', '--git-common-dir']).stdout.trim())
  if (dir === common) throw new Stop(2, 'MUTATE refused: run in a linked worktree, not in the main checkout')
}

const requireClean = (root) => {
  const status = git(root, ['status', '--porcelain'])
  if (status.stdout.trim() !== '')
    throw new Stop(2, `MUTATE refused: the tree is not clean (${lines(status.stdout)[0]})`)
}

const mutateDir = (root) => join(root, '.superpowers', 'mutate')

const packageName = (root, folder) => {
  try {
    const name = readJson(join(folder, 'package.json')).name
    if (typeof name === 'string' && name !== '') return safe(name)
  } catch {
    // A folder without a package.json uses its path.
  }
  return safe(relative(root, folder) || 'root')
}

const loadState = (file, name, folder) => {
  if (existsSync(file)) {
    try {
      const state = readJson(file)
      if (state.format === FORMAT) return state
    } catch {
      throw new Stop(2, `MUTATE usage error: ${file} is not valid JSON: delete it and run again`)
    }
  }
  return { format: FORMAT, name, folder, files: {}, mutations: [], results: {}, baselines: {} }
}

/** Resolves the package and the files of a call, and updates the mutation list of changed files. */
const prepare = (root, options, state) => {
  const [folderArg, ...fileArgs] = options.positional.slice(1)
  const files = []
  for (const arg of fileArgs) {
    const abs = resolve(arg)
    const rel = relative(root, abs)
    if (!existsSync(abs) || !statSync(abs).isFile()) throw new Stop(2, `MUTATE usage error: ${arg} does not exist`)
    if (TEST_FILE.test(abs)) throw new Stop(2, `MUTATE usage error: ${arg} is a test file`)
    if (!SOURCE_FILE.test(abs) || abs.endsWith('.d.ts'))
      throw new Stop(2, `MUTATE usage error: ${arg} is not a source file`)
    const inside = relative(resolve(folderArg), abs)
    if (inside.startsWith('..')) throw new Stop(2, `MUTATE usage error: ${arg} is not in the package ${folderArg}`)
    files.push(rel)
  }
  const max = Number(options.maxPerFile ?? DEFAULT_MAX_PER_FILE)
  for (const rel of files) {
    const text = readFileSync(join(root, rel), 'utf8')
    const hash = sha256(text)
    if (state.files[rel]?.hash === hash && state.files[rel].max === max) continue
    const dropped = state.mutations.filter((m) => m.file === rel).map((m) => m.id)
    state.mutations = state.mutations.filter((m) => m.file !== rel)
    for (const id of dropped) delete state.results[id]
    state.mutations.push(...mutationsOf(rel, text, max))
    state.files[rel] = { hash, max }
  }
  return files
}

const saveState = (file, state) => writeAtomic(file, `${JSON.stringify(state)}\n`)

const printListSummary = (state, files, listFile, out) => {
  for (const rel of files) {
    const own = state.mutations.filter((m) => m.file === rel)
    const kinds = {}
    for (const m of own) kinds[m.kind] = (kinds[m.kind] ?? 0) + 1
    out(
      `MUTATE ${rel}: ${own.length} mutations (${Object.entries(kinds)
        .map(([kind, count]) => `${kind} ${count}`)
        .join(', ')})`,
    )
  }
  out(`MUTATE list: ${listFile}`)
}

const writeList = (listFile, state, files) => {
  const rows = state.mutations
    .filter((m) => files.includes(m.file))
    .map((m) => `${m.id}\t${m.file}:${m.line}\t${m.kind}\t${m.before} => ${m.after}`)
  writeAtomic(listFile, rows.length > 0 ? `${rows.join('\n')}\n` : '')
}

const commandList = (root, options, out) => {
  const [folderArg] = options.positional.slice(1)
  if (options.positional.length < 3) throw new Stop(2, 'MUTATE usage error: list <package folder> <file>...')
  requireLinkedWorktree(root)
  requireClean(root)
  const folder = resolve(folderArg)
  const name = packageName(root, folder)
  const stateFile = join(mutateDir(root), `${name}.json`)
  const state = loadState(stateFile, name, relative(root, folder))
  const files = prepare(root, options, state)
  saveState(stateFile, state)
  const listFile = join(mutateDir(root), `${name}.list.txt`)
  writeList(listFile, state, files)
  printListSummary(state, files, listFile, out)
  return 0
}

// ---------------------------------------------------- journal and processes

const active = { journal: undefined, lock: undefined }

const alive = (pid) => {
  if (!Number.isInteger(pid) || pid <= 0) return false
  try {
    process.kill(pid, 0)
    return true
  } catch (error) {
    return error.code === 'EPERM'
  }
}

/** Kills each process whose environment holds the token of a run. */
const killByToken = (token) => {
  if (token === undefined) return
  const mark = Buffer.from(`MUTATE_TOKEN=${token}\0`)
  let names = []
  try {
    names = readdirSync('/proc')
  } catch {
    return
  }
  for (const name of names) {
    if (!/^\d+$/.test(name) || Number(name) === process.pid) continue
    try {
      if (readFileSync(`/proc/${name}/environ`).includes(mark)) process.kill(Number(name), 'SIGKILL')
    } catch {
      // The process ended or is not readable.
    }
  }
}

/** Restores the file of a journal, kills the processes of its run, and deletes the journal. */
const restoreJournal = (file) => {
  let journal
  try {
    journal = readJson(file)
  } catch {
    throw new Stop(6, `MUTATE the journal ${file} is not valid JSON: check the file named in it by hand`)
  }
  killByToken(journal.token)
  const current = existsSync(journal.file) ? readFileSync(journal.file) : undefined
  let restored = false
  if (current === undefined || sha256(current) !== journal.originalHash) {
    writeFileSync(journal.file, Buffer.from(journal.original, 'base64'))
    restored = true
  }
  if (sha256(readFileSync(journal.file)) !== journal.originalHash)
    throw new Stop(6, `MUTATE ${journal.rel} could not be restored (journal ${file})`)
  unlinkSync(file)
  return restored ? journal.rel : undefined
}

/** Restores each file that a run left changed (a run that SIGKILL ended). */
const restoreAll = (root, out) => {
  const dir = mutateDir(root)
  if (!existsSync(dir)) return
  for (const name of readdirSync(dir).filter((entry) => entry.endsWith('.journal.json'))) {
    const lock = join(dir, name.replace(/\.journal\.json$/, '.lock'))
    if (
      existsSync(lock) &&
      Number(readFileSync(lock, 'utf8')) !== process.pid &&
      alive(Number(readFileSync(lock, 'utf8')))
    )
      continue
    const rel = restoreJournal(join(dir, name))
    if (rel !== undefined) out(`MUTATE restored ${rel} after a run that ended`)
  }
}

const takeLock = (file) => {
  mkdirSync(dirname(file), { recursive: true })
  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      const fd = openSync(file, 'wx')
      writeFileSync(fd, String(process.pid))
      closeSync(fd)
      active.lock = file
      return
    } catch (error) {
      if (error.code !== 'EEXIST') throw error
      const pid = Number(readFileSync(file, 'utf8'))
      if (alive(pid) && pid !== process.pid) throw new Stop(2, `MUTATE refused: another run holds ${file} (pid ${pid})`)
      unlinkSync(file)
    }
  }
  throw new Stop(2, `MUTATE refused: cannot take ${file}`)
}

const cleanup = () => {
  const { journal, lock } = active
  active.journal = undefined
  active.lock = undefined
  try {
    if (journal !== undefined && existsSync(journal)) restoreJournal(journal)
  } finally {
    if (lock !== undefined && existsSync(lock)) unlinkSync(lock)
  }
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
  const swapped = [/\.js$/, /\.mjs$/, /\.cjs$/, /\.jsx$/].flatMap((pattern) =>
    pattern.test(base) ?
      [
        base.replace(pattern, '.ts'),
        base.replace(pattern, '.tsx'),
        base.replace(pattern, '.mts'),
        base.replace(pattern, '.cts'),
      ]
    : [],
  )
  const guesses = [
    base,
    ...swapped,
    `${base}.ts`,
    `${base}.tsx`,
    `${base}.js`,
    `${base}.mjs`,
    join(base, 'index.ts'),
    join(base, 'index.js'),
  ]
  return guesses.find((guess) => known.has(guess))
}

/** Returns {all, files}: the test files (relative to the package) that cover a source file. */
const selectTests = (folder, fileAbs, explicit) => {
  const sources = walkSources(folder)
  const tests = sources
    .filter((file) => TEST_FILE.test(file))
    .map((file) => relative(folder, file))
    .sort()
  if (explicit.length > 0)
    return { all: false, files: explicit.map((entry) => (entry.startsWith('/') ? relative(folder, entry) : entry)) }
  const known = new Set(sources)
  const importers = new Map()
  for (const file of sources) {
    let specs = []
    try {
      specs = ts.preProcessFile(readFileSync(file, 'utf8'), true, true).importedFiles.map((entry) => entry.fileName)
    } catch {
      continue
    }
    for (const spec of specs) {
      const target = resolveSpecifier(file, spec, known)
      if (target !== undefined) importers.set(target, [...(importers.get(target) ?? []), file])
    }
  }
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

const testArgv = (options, folder, selection) => {
  if (options.command !== undefined) return [...words(options.command), ...selection.files]
  if (isVitest(folder))
    return ['pnpm', 'exec', 'vitest', 'run', '--maxWorkers=2', '--bail=1', ...(selection.all ? [] : selection.files)]
  if (selection.files.length === 0) throw new Stop(2, 'MUTATE usage error: the package has no test files')
  return ['node', '--test', ...selection.files]
}

const strip = (text) => text.replaceAll(/\u001B\[[0-9;]*m/g, '')

const firstFailure = (output) => {
  const text = strip(output)
  for (const pattern of [
    /^\s*FAIL\s+(.+?)\s*$/m,
    /^\s*not ok \d+ - (.+?)\s*$/m,
    /^\s*✖ (.+?)(?: \([\d.]+m?s\))?\s*$/m,
  ]) {
    const found = pattern.exec(text)
    if (found) return found[1].slice(0, 120)
  }
  return undefined
}

/** Runs a command through heavy with the limits of the rules. Resolves with {status, output, walled}. */
const execHeavy = (argv, folder, limitSeconds, token, onStart) =>
  new Promise((done) => {
    const args = [
      HEAVY,
      'env',
      'NODE_OPTIONS=--max-old-space-size=1024',
      'NO_COLOR=1',
      'timeout',
      String(limitSeconds),
      ...argv,
    ]
    const child = spawn(process.execPath, args, {
      cwd: folder,
      detached: true,
      env: { ...process.env, MUTATE_TOKEN: token },
      stdio: ['ignore', 'pipe', 'pipe'],
    })
    onStart()
    let output = ''
    let walled = false
    const keep = (chunk) => {
      output = (output + chunk).slice(-200_000)
    }
    child.stdout.on('data', keep)
    child.stderr.on('data', keep)
    const wall = setTimeout(
      () => {
        walled = true
        killByToken(token)
      },
      (limitSeconds + 30) * 1000,
    )
    const end = (status) => {
      clearTimeout(wall)
      killByToken(token)
      done({ status, output, walled })
    }
    child.on('error', (error) => {
      output += String(error)
      end(1)
    })
    child.on('close', (status) => end(status))
  })

const sleep = (ms) => new Promise((done) => setTimeout(done, ms))

const classify = (result) => {
  if (result.walled || result.status === 124) return { state: 'timeout' }
  if (result.status === 0) return { state: 'survived' }
  if (result.status === null) return { state: 'notrun', reason: 'ended by a signal' }
  return { state: 'killed', test: firstFailure(result.output) ?? '(no test name in the output)' }
}

const syntaxErrors = (rel, text) =>
  ts.transpileModule(text, {
    fileName: rel,
    reportDiagnostics: true,
    compilerOptions: { target: ts.ScriptTarget.ESNext, jsx: ts.JsxEmit.Preserve },
  }).diagnostics?.length ?? 0

// ---------------------------------------------------------------------- run

const pending = (record, result, options) => {
  if (options.only.includes(record.id) || result === undefined) return true
  if (result.state === 'notrun' && result.reason === 'baseline fails') return true
  return result.state === 'timeout' && options.timeout !== undefined && Number(options.timeout) > result.limit
}

const commandRun = async (root, options, out) => {
  if (options.positional.length < 3) throw new Stop(2, 'MUTATE usage error: run <package folder> <file>...')
  const errors = []
  const maxMinutes = positive(options.maxMinutes, '--max-minutes', 2, errors)
  const timeoutOption = positive(options.timeout, '--timeout', undefined, errors)
  positive(options.maxPerFile, '--max-per-file', undefined, errors)
  if (errors.length > 0) throw new Stop(2, `MUTATE usage error: ${errors[0]}`)
  requireLinkedWorktree(root)
  requireClean(root)
  const started = Date.now()
  const budgetMs = Math.min(maxMinutes * 60_000, 140_000)
  const deadline = started + budgetMs
  const folder = resolve(options.positional[1])
  const name = packageName(root, folder)
  const dir = mutateDir(root)
  const stateFile = join(dir, `${name}.json`)
  const journalFile = join(dir, `${name}.journal.json`)
  takeLock(join(dir, `${name}.lock`))
  const state = loadState(stateFile, name, relative(root, folder))
  const files = prepare(root, options, state)
  saveState(stateFile, state)
  const queue = state.mutations
    .filter((m) => files.includes(m.file) && (options.only.length === 0 || options.only.includes(m.id)))
    .filter((m) => pending(m, state.results[m.id], options))
  const unknown = options.only.filter((id) => !state.mutations.some((m) => m.id === id))
  if (unknown.length > 0) throw new Stop(2, `MUTATE usage error: no mutation ${unknown[0]}`)
  const counts = {}
  let printed = 0
  const note = (line) => {
    if (printed++ < 30) out(line)
  }
  const selections = new Map()
  const selectionOf = (file) => {
    if (!selections.has(file)) selections.set(file, selectTests(folder, join(root, file), options.tests))
    return selections.get(file)
  }
  const signature = (selection) => sha1(JSON.stringify([selection, options.command ?? '']))
  const limitFor = (sig) => {
    const base = state.baselines[sig]?.ms
    const configured = timeoutOption ?? Math.min(100, Math.max(20, Math.ceil((3 * (base ?? 0)) / 1000)))
    return Math.max(1, Math.min(configured, 120, Math.floor(budgetMs / 1000) - 5))
  }
  const guard = (limit) => {
    const reason = resourceReason()
    if (reason !== undefined) throw new Stop(5, `MUTATE stopped: ${reason}. Run the same command later.`)
    if (Date.now() + limit * 1000 > deadline)
      throw new Stop(3, `MUTATE stopped by --max-minutes: run the same command again.`)
  }
  const token = randomToken()
  const startTests = (argv, limit) => async () => {
    for (let tries = 0; ; tries++) {
      const result = await execHeavy(argv, folder, limit, token, () => {})
      if (result.status !== 75) return result
      if (tries >= 40 || Date.now() > deadline - 1000)
        throw new Stop(75, 'MUTATE no free slot: run the same command again.')
      await sleep(1000)
    }
  }
  const ensureBaseline = async (record) => {
    const selection = selectionOf(record.file)
    const sig = signature(selection)
    if (state.baselines[sig]?.ok) return
    const argv = testArgv(options, folder, selection)
    const limit = limitFor(sig)
    const outcomes = []
    let first
    let ms = 0
    for (let index = 0; index < 3; index++) {
      guard(limit)
      const began = Date.now()
      const result = await startTests(argv, limit)()
      const outcome = classify(result)
      outcomes.push(outcome.state === 'survived')
      first ??= outcome
      if (outcome.state === 'survived') ms = Date.now() - began
      if (index === 0 && outcome.state === 'survived') break
    }
    const passed = outcomes.filter(Boolean).length
    if (passed === 1 && outcomes.length === 1) {
      state.baselines[sig] = { ok: true, ms }
      saveState(stateFile, state)
      return
    }
    if (passed > 0)
      throw new Stop(
        4,
        `MUTATE baseline flaky: passed ${passed} of 3 runs (${selection.all ? 'all tests' : selection.files.join(' ')})`,
      )
    for (const other of queue.filter((m) => signature(selectionOf(m.file)) === sig))
      state.results[other.id] = { state: 'notrun', reason: 'baseline fails', at: new Date().toISOString() }
    saveState(stateFile, state)
    throw new Stop(4, `MUTATE baseline fails: ${first.test ?? first.reason ?? first.state}`)
  }
  const typesBaseline = async () => {
    if (!options.types || state.typesBaseline?.ok) return
    const limit = limitFor('types')
    guard(limit)
    const result = await startTests(words(options.typesCommand ?? 'pnpm exec tsc --noEmit'), limit)()
    if (result.status !== 0) throw new Stop(4, 'MUTATE baseline fails: the type check fails with no mutation')
    state.typesBaseline = { ok: true }
    saveState(stateFile, state)
  }
  const mutateOnce = async (record) => {
    const selection = selectionOf(record.file)
    const sig = signature(selection)
    const limit = limitFor(sig)
    const abs = join(root, record.file)
    const original = readFileSync(abs)
    const text = original.toString('utf8')
    const mutated = text.slice(0, record.start) + record.replacement + text.slice(record.end)
    const base = { at: new Date().toISOString(), limit, tests: selection.all ? 'all' : selection.files.join(' ') }
    if (mutated === text) return { ...base, state: 'notrun', reason: 'no change' }
    if (syntaxErrors(record.file, mutated) > 0) return { ...base, state: 'notrun', reason: 'does not compile (syntax)' }
    const journal = {
      file: abs,
      rel: record.file,
      original: original.toString('base64'),
      originalHash: sha256(original),
      token,
    }
    writeAtomic(journalFile, JSON.stringify(journal))
    active.journal = journalFile
    const began = Date.now()
    try {
      writeFileSync(abs, mutated)
      const result = classify(await startTests(testArgv(options, folder, selection), limit)())
      if (result.state === 'survived' && options.types) {
        const types = await startTests(words(options.typesCommand ?? 'pnpm exec tsc --noEmit'), limit)()
        if (types.status !== 0) result.state = 'survived-types'
      }
      return { ...base, ...result, ms: Date.now() - began }
    } finally {
      restoreJournal(journalFile)
      active.journal = undefined
    }
  }
  const summary = () =>
    `${
      Object.entries(counts)
        .map(([key, count]) => `${key} ${count}`)
        .join(', ') || 'none'
    }`
  for (const [index, record] of queue.entries()) {
    guard(limitFor(signature(selectionOf(record.file))))
    await ensureBaseline(record)
    if (index === 0) await typesBaseline()
    guard(limitFor(signature(selectionOf(record.file))))
    const result = await mutateOnce(record)
    state.results[record.id] = result
    saveState(stateFile, state)
    counts[result.state] = (counts[result.state] ?? 0) + 1
    note(
      `MUTATE ${result.state} ${record.id}${result.test ? ` (${result.test})` : ''}${result.reason ? ` (${result.reason})` : ''}`,
    )
  }
  out(`MUTATE run done: ${summary()}. Next: node mutate.mjs report`)
  return 0
}

const randomToken = () =>
  createHash('sha1').update(`${process.pid}${Date.now()}${Math.random()}`).digest('hex').slice(0, 16)

// ------------------------------------------------------------------- report

const MAX_LINES = 40

const stateFiles = (root) => {
  const dir = mutateDir(root)
  if (!existsSync(dir)) return []
  return readdirSync(dir)
    .filter((entry) => entry.endsWith('.json') && !entry.endsWith('.journal.json'))
    .map((entry) => join(dir, entry))
}

const percent = (part, whole) => (whole === 0 ? 'n/a' : `${((100 * part) / whole).toFixed(1)} %`)

const placeOf = (record) => `${record.file}:${record.line} ${record.kind}`

/** Fits blocks of lines into a budget. A cut section ends with one line `and <n> more`. */
const fit = (blocks, budget) => {
  const size = blocks[0]?.length ?? 1
  const room = Math.floor(budget / size)
  if (blocks.length <= room) return blocks.flat()
  const shown = blocks.slice(0, Math.max(0, room - 1))
  return [...shown.flat(), `and ${blocks.length - shown.length} more: see the full report`]
}

const reportOf = (state, fullFile) => {
  const rows = state.mutations.map((record) => ({ record, result: state.results[record.id] }))
  const pick = (test) => rows.filter(({ result }) => result !== undefined && test(result))
  const killed = pick((result) => result.state === 'killed')
  const survived = pick((result) => result.state === 'survived')
  const equivalent = survived.filter(({ result }) => result.judged !== undefined)
  const open = survived.filter(({ result }) => result.judged === undefined)
  const timeouts = pick((result) => result.state === 'timeout')
  const notRun = pick((result) => result.state === 'notrun')
  const types = pick((result) => result.state === 'survived-types')
  const waiting = rows.filter(({ result }) => result === undefined)
  const head = [
    `MUTATE report ${state.name}: ${rows.length} mutations, ${rows.length - waiting.length} with a result, pending ${waiting.length}`,
    `MUTATE score ${percent(killed.length, killed.length + survived.length)} (killed ${killed.length} / killed + survived ${killed.length + survived.length}); equivalent ${equivalent.length}; adjusted ${percent(killed.length, killed.length + open.length)}`,
    `MUTATE other: timeout ${timeouts.length}, not run ${notRun.length}, survived (types) ${types.length}`,
  ]
  const survivorBlock = ({ record }) => [
    `SURVIVED ${record.id} ${placeOf(record)}`,
    `  - ${record.before}`,
    `  + ${record.after}`,
  ]
  const timeoutLine = ({ record, result }) =>
    `TIMEOUT ${record.id} ${placeOf(record)} limit ${result.limit} s: run again with a longer --timeout`
  const notRunLine = ({ record, result }) => `NOT RUN ${record.id} ${placeOf(record)}: ${result.reason}`
  const footer = `MUTATE full report: ${fullFile}`
  const room = MAX_LINES - head.length - 1
  const timeoutShown = fit(
    timeouts.map((row) => [timeoutLine(row)]),
    Math.min(timeouts.length, 6),
  )
  const notRunShown = fit(
    notRun.map((row) => [notRunLine(row)]),
    Math.min(notRun.length, 6),
  )
  const survivorShown = fit(open.map(survivorBlock), room - timeoutShown.length - notRunShown.length)
  const screen = [...head, ...survivorShown, ...timeoutShown, ...notRunShown, footer]
  const full = [
    ...head,
    ...open.flatMap(survivorBlock),
    ...equivalent.map(({ record, result }) => `EQUIVALENT ${record.id} ${placeOf(record)}: ${result.judged.reason}`),
    ...types.map(({ record }) => `SURVIVED (TYPES) ${record.id} ${placeOf(record)}`),
    ...timeouts.map(timeoutLine),
    ...notRun.map(notRunLine),
    ...waiting.map(({ record }) => `PENDING ${record.id} ${placeOf(record)}`),
    ...killed.map(({ record, result }) => `KILLED ${record.id} ${placeOf(record)}: ${result.test}`),
  ]
  const isOpen = open.length + timeouts.length + notRun.length + waiting.length > 0
  return { screen, full, isOpen }
}

const commandReport = (root, options, out) => {
  const files =
    options.positional[1] === undefined ?
      stateFiles(root)
    : [join(mutateDir(root), `${packageName(root, resolve(options.positional[1]))}.json`)]
  const existing = files.filter((file) => existsSync(file))
  if (existing.length === 0) throw new Stop(2, 'MUTATE report: no state in .superpowers/mutate')
  let isOpen = false
  for (const file of existing) {
    const state = loadState(file, '', '')
    const fullFile = file.replace(/\.json$/, '.report.txt')
    const report = reportOf(state, fullFile)
    writeAtomic(fullFile, `${report.full.join('\n')}\n`)
    for (const line of report.screen) out(line)
    isOpen ||= report.isOpen
  }
  return isOpen ? 1 : 0
}

const commandJudge = (root, options, out) => {
  const [, id, verdict, ...reason] = options.positional
  if (id === undefined || verdict !== 'equivalent' || reason.join(' ').trim() === '')
    throw new Stop(2, 'MUTATE usage error: judge <id> equivalent "<reason>"')
  requireLinkedWorktree(root)
  for (const file of stateFiles(root)) {
    const state = loadState(file, '', '')
    const result = state.results[id]
    if (result === undefined) continue
    if (result.state !== 'survived')
      throw new Stop(1, `MUTATE judge: ${id} is ${result.state}; only a survivor can be judged`)
    result.judged = { verdict, reason: reason.join(' ').trim() }
    saveState(file, state)
    out(`MUTATE judged ${id} equivalent`)
    return 0
  }
  throw new Stop(1, `MUTATE judge: no result for ${id}`)
}

// --------------------------------------------------------------------- main

const USAGE =
  'usage: node mutate.mjs list|run <package folder> <file>... | report [<package folder>] | judge <id> equivalent "<reason>"'

export const main = async (argv, cwd, out) => {
  const options = parseArgs(argv)
  const command = options.positional[0]
  if (options.errors.length > 0) throw new Stop(2, `MUTATE usage error: ${options.errors[0]}`)
  const root = topLevel(cwd)
  restoreAll(root, out)
  try {
    if (command === 'list') return commandList(root, options, out)
    if (command === 'run') return await commandRun(root, options, out)
    if (command === 'report') return commandReport(root, options, out)
    if (command === 'judge') return commandJudge(root, options, out)
    throw new Stop(2, `MUTATE ${USAGE}`)
  } finally {
    cleanup()
  }
}

if (process.argv[1] !== undefined && import.meta.url === new URL(`file://${resolve(process.argv[1])}`).href) {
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
      try {
        cleanup()
      } catch (error) {
        out(error.message)
      }
      out(`MUTATE stopped by ${signal}: the file is restored`)
      finish(code)
    })
  }
  process.on('exit', () => {
    try {
      cleanup()
    } catch {
      // The exit code is already set.
    }
  })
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
