// Usage: node mutate.mjs <file>... [--out <path>] [--kind <kind>]... [--max <n>] [--force]
// Lists the mechanical mutations of source files in the format of the runner of the break-test skill:
// a JSON array of { id, file, find, replace, note, occurrence? }. It writes only the list, never a source file.
// Each file is relative to the current folder. A file that two names give is listed one time.
// The default list is .superpowers/break-test/mutations.json. --out is relative to the current folder.
// Exit codes: 0 done, 2 usage error or refusal.
import { spawnSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import fs from 'node:fs'
import { basename, dirname, join, relative, resolve, sep } from 'node:path'
import { parseArgs } from 'node:util'
import ts from 'typescript'

const DEFAULT_MAX = 90
const DEFAULT_OUT = '.superpowers/break-test/mutations.json'
const SOURCE_FILE = /\.[cm]?[jt]sx?$/
const DECLARATION_FILE = /\.d\.[cm]?ts$/
const TEST_FILE = /\.(test|spec)\.[cm]?[jt]sx?$/
const RUNNER_FILE = /^(state\.json|results\.jsonl|current\.json|run\.pid|output)(\/|$)/
const LOG_CALL = /^(?!Math\.)(console|(\w+\.)*(logger|log))(\.\w+)?$/i
const NARROWING_CALL = /^(\w+\.)*(is|has)[A-Z]\w*$/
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
// Order of preference: the cap takes one mutation of each kind in turn, in this order.
const KINDS =
  'guard negate logical nullish equality compare number boolean early-return call catch finally await error-code'.split(
    ' ',
  )

class Stop extends Error {}

const sha1 = (data) => createHash('sha1').update(data).digest('hex')

/** Returns the candidate mutations of one source text: {kind, start, end, replacement}. */
export const generate = (fileName, text) => {
  const scriptKind =
    /\.tsx$/.test(fileName) ? ts.ScriptKind.TSX
    : /\.[cm]?jsx?$/.test(fileName) ? ts.ScriptKind.JS
    : ts.ScriptKind.TS
  const sf = ts.createSourceFile(fileName, text, ts.ScriptTarget.Latest, true, scriptKind)
  if (sf.parseDiagnostics.length > 0) throw new Stop(`MUTATE refused: ${fileName} has a syntax error.`)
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
  const isNothing = (n) => n.kind === K.NullKeyword || ts.isVoidExpression(n)
  const isName = (n) => ts.isIdentifier(n) || ts.isPropertyAccessExpression(n) || ts.isElementAccessExpression(n)
  const isValue = (n) => isName(n) || ts.isLiteralExpression(n) || n.kind === K.TrueKeyword || n.kind === K.FalseKeyword
  const isRef = (n) => ts.isIdentifier(n) && !(ts.isPropertyAccessExpression(n.parent) && n.parent.name === n)
  const refsIn = (node, names = []) => {
    if (isRef(node)) names.push(node.text)
    ts.forEachChild(node, (child) => {
      refsIn(child, names)
    })
    return names
  }
  // The parts of a condition that can narrow a type.
  const narrowing = (node, bare = true, found = []) => {
    const op = ts.isBinaryExpression(node) ? node.operatorToken.kind : undefined
    const [left, right] = EQUALITY[op] === undefined ? [] : [node.left, node.right]
    const hit =
      (bare && isName(node)) ||
      ts.isTypeOfExpression(node) ||
      op === K.InstanceOfKeyword ||
      op === K.InKeyword ||
      (ts.isCallExpression(node) && NARROWING_CALL.test(textOf(node.expression))) ||
      (left !== undefined &&
        (isNothing(left) || isNothing(right) || (isName(left) && isValue(right)) || (isName(right) && isValue(left))))
    if (hit) found.push(node)
    else {
      const passes =
        ts.isParenthesizedExpression(node) ||
        LOGICAL[op] !== undefined ||
        (ts.isPrefixUnaryExpression(node) && node.operator === K.ExclamationToken)
      ts.forEachChild(node, (child) => {
        narrowing(child, passes, found)
      })
    }
    return found
  }
  // A condition narrows when a name of a narrowing part occurs after that part in the same function.
  const narrows = (condition) => {
    const scope = ts.findAncestor(condition, ts.isFunctionLike) ?? sf
    return narrowing(condition).some((part) => {
      const names = new Set(refsIn(part))
      const later = (node) =>
        node.end > part.end &&
        ((isRef(node) && start(node) >= part.end && names.has(node.text)) || ts.forEachChild(node, later) === true)
      return later(scope)
    })
  }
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
  const visit = (node) => {
    if (
      ts.isTypeNode(node) ||
      ts.isImportDeclaration(node) ||
      ts.isExportDeclaration(node) ||
      ts.isImportEqualsDeclaration(node) ||
      ts.isInterfaceDeclaration(node) ||
      ts.isHeritageClause(node) ||
      node.modifiers?.some((modifier) => modifier.kind === K.DeclareKeyword) === true
    )
      return
    if (ts.isCallExpression(node) && isLog(node)) return
    if (ts.isBinaryExpression(node)) {
      const op = node.operatorToken
      const kind = op.kind
      let top = node
      while (ts.isBinaryExpression(top.parent) || ts.isParenthesizedExpression(top.parent)) top = top.parent
      if (COMPARE[kind] !== undefined) add('compare', start(op), op.end, COMPARE[kind])
      else if (narrows(top)) return ts.forEachChild(node, visit)
      else if (EQUALITY[kind] !== undefined) add('equality', start(op), op.end, EQUALITY[kind])
      else if (LOGICAL[kind] !== undefined) add('logical', start(op), op.end, LOGICAL[kind])
      else if (kind === K.QuestionQuestionToken) {
        const right = textOf(node.right)
        add('nullish', start(node), node.end, ts.isObjectLiteralExpression(node.right) ? `(${right})` : right)
      }
    } else if (ts.isIfStatement(node)) {
      if (!narrows(node.expression)) {
        negate(node.expression)
        if (abrupt(node.thenStatement)) add('guard', start(node.expression), node.expression.end, 'false')
      }
    } else if (ts.isConditionalExpression(node)) {
      if (!narrows(node.condition)) negate(node.condition)
    } else if (ts.isReturnStatement(node)) {
      const parent = node.parent
      const owner = ts.isBlock(parent) && parent.statements.at(-1) === node ? parent.parent : parent
      if (ts.isIfStatement(owner) && !narrows(owner.expression))
        add('early-return', start(node), node.end, owner === parent ? '{}' : ';')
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
      if (block && block.statements.length > 0 && !abrupt(block)) add('catch', start(block), block.end, '{}')
    } else if (ts.isAwaitExpression(node)) {
      // Only an await whose value is not used.
      if (ts.isExpressionStatement(node.parent)) add('await', start(node), node.end, textOf(node.expression))
    } else if (node.kind === K.TrueKeyword || node.kind === K.FalseKeyword) {
      // The flag `ok` is the tag of a result type: a changed value does not compile.
      if (!(ts.isPropertyAssignment(node.parent) && node.parent.name.getText(sf) === 'ok'))
        add('boolean', start(node), node.end, node.kind === K.TrueKeyword ? 'false' : 'true')
    } else if (ts.isNumericLiteral(node)) {
      const parent = node.parent
      const isKey = (ts.isPropertyAssignment(parent) || ts.isEnumMember(parent)) && parent.name === node
      const value = Number(node.text)
      if (!isKey && Number.isFinite(value)) add('number', start(node), node.end, String(value + 1))
    } else if (ts.isStringLiteral(node) || ts.isNoSubstitutionTemplateLiteral(node)) {
      if (isCodeString(node)) {
        const quote = text[start(node)]
        add('error-code', start(node), node.end, `${quote}${text.slice(start(node) + 1, node.end - 1)}_${quote}`)
      }
    }
    ts.forEachChild(node, visit)
  }
  visit(sf)
  return out.sort((a, b) => a.start - b.start || a.kind.localeCompare(b.kind))
}

/** Returns the start of each place of `find` in `text`, as the runner counts them (overlaps included). */
const placesOf = (text, find) => {
  const places = []
  for (let i = text.indexOf(find); i !== -1; i = text.indexOf(find, i + 1)) places.push(i)
  return places
}

/** Makes the runner entry of one candidate: a unique `find`, whole lines when the span is not unique. */
const entryOf = (rel, text, candidate) => {
  const lineStart = text.lastIndexOf('\n', candidate.start - 1) + 1
  const nextBreak = text.indexOf('\n', candidate.end)
  const lineEnd = nextBreak === -1 ? text.length : nextBreak
  const whole = text.slice(lineStart, lineEnd)
  const span = text.slice(candidate.start, candidate.end)
  const wholeAfter = text.slice(lineStart, candidate.start) + candidate.replacement + text.slice(candidate.end, lineEnd)
  const entry = { file: rel }
  if (span !== '' && placesOf(text, span).length === 1) {
    entry.find = span
    entry.replace = candidate.replacement
  } else {
    entry.find = whole
    entry.replace = wholeAfter
    const places = placesOf(text, whole)
    if (places.length > 1) entry.occurrence = places.indexOf(lineStart) + 1
  }
  const line = text.slice(0, candidate.start).split('\n').length
  return { entry, line, whole: whole.trim(), offset: candidate.start - lineStart, wholeAfter: wholeAfter.trim() }
}

/** Takes one record of each kind in turn, in the order of KINDS, and in the order of the hash within a kind. */
const takeInTurns = (records, max) => {
  const queues = KINDS.map((kind) =>
    records.filter((r) => r.kind === kind).sort((a, b) => a.hash.localeCompare(b.hash)),
  )
  const kept = []
  for (let round = 0; kept.length < max && queues.some((q) => q.length > round); round++)
    for (const queue of queues) if (queue.length > round && kept.length < max) kept.push(queue[round])
  return kept
}

/** Lists the mutations of one file: at most `max`, shared over the kinds. */
export const mutationsOf = (rel, text, { max = DEFAULT_MAX, kinds = KINDS } = {}) => {
  const seen = new Set()
  const records = []
  for (const candidate of generate(rel, text)) {
    if (!kinds.includes(candidate.kind)) continue
    const program = sha1(text.slice(0, candidate.start) + candidate.replacement + text.slice(candidate.end))
    if (seen.has(program)) continue
    seen.add(program)
    const { entry, line, whole, offset, wholeAfter } = entryOf(rel, text, candidate)
    const hash = sha1(`${rel}\0${candidate.kind}\0${whole}\0${offset}\0${candidate.replacement}`).slice(0, 8)
    records.push({
      ...candidate,
      entry,
      hash,
      note: `line ${line}: ${whole.slice(0, 80)} => ${wholeAfter.slice(0, 80)}`,
    })
  }
  const kept = takeInTurns(records, max).sort((a, b) => a.start - b.start || a.kind.localeCompare(b.kind))
  const used = new Map()
  const base = basename(rel).replace(/\.[^.]+$/, '')
  const list = kept.map((r) => {
    const key = `${r.kind}:${r.hash}`
    const n = (used.get(key) ?? 0) + 1
    used.set(key, n)
    return { id: `${base}:${key}${n > 1 ? `-${n}` : ''}`, ...r.entry, note: r.note }
  })
  const counts = {}
  for (const r of kept) counts[r.kind] = (counts[r.kind] ?? 0) + 1
  return { list, counts, leftOut: records.length - kept.length }
}

/** Runs git with no GIT_* variable, so that the folder decides the working tree. */
const git = (cwd, args) => {
  const env = Object.fromEntries(Object.entries(process.env).filter(([name]) => !name.startsWith('GIT_')))
  const r = spawnSync('git', args, { cwd, encoding: 'utf8', env: { ...env, GIT_OPTIONAL_LOCKS: '0' } })
  return { status: r.status ?? 1, stdout: String(r.stdout ?? '').trim() }
}

const inside = (parent, child) => child === parent || child.startsWith(parent + sep)

const statOrNull = (path, stat = fs.lstatSync) => {
  try {
    return stat(path)
  } catch {
    return null
  }
}

/** Writes through a temporary file in the same folder, so that no link of the output is followed. */
const writeSafely = (path, data) => {
  fs.mkdirSync(dirname(path), { recursive: true })
  const temporary = `${path}.${process.pid}.tmp`
  try {
    fs.writeFileSync(temporary, data, { flag: 'wx' })
    fs.renameSync(temporary, path)
  } catch (error) {
    if (statOrNull(temporary) !== null) fs.unlinkSync(temporary)
    throw error
  }
}

const parse = (argv) => {
  try {
    const { values, positionals } = parseArgs({
      args: argv,
      allowPositionals: true,
      options: {
        out: { type: 'string' },
        kind: { type: 'string', multiple: true },
        max: { type: 'string' },
        force: { type: 'boolean' },
      },
    })
    return { values, files: positionals }
  } catch (error) {
    throw new Stop(`MUTATE usage error: ${error.message}`)
  }
}

/** Runs the lister. Returns the exit code; prints through `out`. */
export const main = (argv, cwd, out) => {
  const { values, files } = parse(argv)
  const fail = (message) => {
    throw new Stop(`MUTATE refused: ${message}`)
  }
  if (files.length === 0) throw new Stop('MUTATE usage error: name at least one source file.')
  const kinds = values.kind ?? KINDS
  for (const kind of kinds) if (!KINDS.includes(kind)) throw new Stop(`MUTATE usage error: unknown kind ${kind}.`)
  const max = values.max === undefined ? DEFAULT_MAX : Number(values.max)
  if (!Number.isInteger(max) || max < 1) throw new Stop('MUTATE usage error: --max is a positive integer.')
  const top = git(cwd, ['rev-parse', '--show-toplevel'])
  if (top.status !== 0) fail('the current folder is not in a git working tree.')
  const root = fs.realpathSync(top.stdout)
  const outPath = resolve(fs.realpathSync(cwd), values.out ?? join(root, DEFAULT_OUT))
  const shown = relative(root, outPath)
  const safe = join(root, '.superpowers')
  if (!inside(safe, outPath) || outPath === safe) fail(`${shown} is outside .superpowers/ of the working tree.`)
  if (RUNNER_FILE.test(relative(join(safe, 'break-test'), outPath))) fail(`${shown} is a file of the runner.`)
  const chain = []
  for (let path = outPath; path !== root; path = dirname(path)) chain.unshift(path)
  for (const path of chain) {
    const stat = statOrNull(path)
    if (stat === null) break
    const name = relative(root, path)
    if (stat.isSymbolicLink()) fail(`${name} is a symbolic link.`)
    if (path !== outPath && !stat.isDirectory()) fail(`${name} is not a folder.`)
    if (path === outPath && !stat.isFile()) fail(`${name} is not a file.`)
    if (path === outPath && stat.nlink > 1) fail(`${name} has more than one hard link.`)
    if (path === outPath && values.force !== true) fail(`${name} exists. Use --force to replace it.`)
  }
  const all = []
  const listed = new Set()
  for (const name of files) {
    const abs = resolve(cwd, name)
    if (statOrNull(abs, fs.statSync) === null) fail(`${name} does not exist.`)
    const real = fs.realpathSync(abs)
    if (!inside(root, real)) fail(`${name} is outside the working tree.`)
    if (!fs.statSync(real).isFile()) fail(`${name} is not a file.`)
    const rel = relative(root, real)
    if (TEST_FILE.test(rel)) fail(`${name} is a test file.`)
    if (!SOURCE_FILE.test(rel) || DECLARATION_FILE.test(rel))
      fail(`${name} is not a source file (.ts .tsx .js .jsx .mts .cts .mjs .cjs).`)
    if (/(^|\/)(node_modules|dist|\.superpowers)\//.test(rel)) fail(`${name} is not in a source folder.`)
    if (listed.has(rel)) continue
    listed.add(rel)
    const { list, counts, leftOut } = mutationsOf(rel, fs.readFileSync(real, 'utf8'), { max, kinds })
    all.push(...list)
    const parts = KINDS.filter((k) => counts[k]).map((k) => `${k} ${counts[k]}`)
    out(`${rel}: ${list.length} listed (${parts.join(', ')}); ${leftOut} left out`)
  }
  writeSafely(outPath, `${JSON.stringify(all, null, 2)}\n`)
  out(`list: ${shown} (${all.length} mutations)`)
  return 0
}

if (process.argv[1] !== undefined && fs.realpathSync(process.argv[1]) === import.meta.filename) {
  try {
    process.exitCode = main(process.argv.slice(2), process.cwd(), (line) => console.log(line))
  } catch (error) {
    if (!(error instanceof Stop)) throw error
    console.error(error.message)
    process.exitCode = 2
  }
}
