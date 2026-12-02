// Usage: node map.mjs find <term>... | around <symbol | requirement title | path#name>
//   [--root <folder>] [--json] [--max <bytes>] [--cap <n>] [--archive] [--no-cache] [--common-limit <n>] [--top <n>] [--title-cap <n>] [--history-repo <repo> --at <sha>]
// Builds a project map of Wishem from the files of a checkout and answers one query. It reads files only.
// A cache of the parse results lives in `.superpowers/map-cache/`, keyed by the content of each file.
import { execFileSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { existsSync, mkdirSync, readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs'
import { basename, dirname, extname, join, posix } from 'node:path'
import { parseArgs } from 'node:util'
import { pathToFileURL } from 'node:url'
import ts from 'typescript'

const USAGE =
  'usage: node map.mjs find <term>... | around <symbol | requirement title | path#name> [--root <folder>] [--json] [--max <bytes>] [--cap <n>] [--archive] [--no-cache] [--common-limit <n>] [--top <n>] [--title-cap <n>] [--history-repo <repo> --at <sha>]'
// The cache version is the hash of this script, so a change of the parser drops the cache.
const VERSION = createHash('sha1')
  .update(readFileSync(new URL(import.meta.url)))
  .digest('hex')
const ROOTS = ['nodejs/wishem', 'openspec/specs/wishem', 'openspec/changes']
const SKIP_DIRS = new Set([
  'node_modules',
  'dist',
  'build',
  'coverage',
  'generated',
  '.git',
  '.turbo',
  '.wishem',
  '.superpowers',
  '.next',
  'playwright-report',
  'test-results',
])
const CODE_EXT = new Set(['.ts', '.tsx', '.mts', '.cts', '.js', '.jsx', '.mjs', '.cjs'])
const OTHER_CODE_EXT = new Set(['.gd', '.cs'])
const MAX_FILE = 600_000
const DEFAULT_MAX = 6000
const DEFAULT_COMMON_LIMIT = 25
const DEFAULT_TITLE_CAP = 10
const SHARE_KINDS = new Set(['source', 'test', 'doc', 'guide'])
const EXACT_KINDS = ['source', 'test', 'spec', 'change']

const compare = (a, b) =>
  a < b ? -1
  : a > b ? 1
  : 0

// ---------- terms ----------

// Plural, verb form (ing, ed), doubled consonant, and final e.
const stem = (word) => {
  let w = word
  if (w.length > 4 && w.endsWith('ies')) w = `${w.slice(0, -3)}y`
  else if (w.length > 3 && w.endsWith('s') && !w.endsWith('ss')) w = w.slice(0, -1)
  if (w.length > 5 && w.endsWith('ing')) w = w.slice(0, -3)
  else if (w.length > 3 && w.endsWith('ed')) w = w.slice(0, -2)
  if (/([^aeiouls0-9])\1$/.test(w)) w = w.slice(0, -1)
  if (w.length > 2 && w.endsWith('e')) w = w.slice(0, -1)
  return w
}
const squash = (word) => word.replaceAll('e', '')

export const tokens = (text) =>
  text
    .replace(/([a-z0-9])([A-Z])/g, '$1 $2')
    .replace(/([A-Z]+)([A-Z][a-z])/g, '$1 $2')
    .replace(/([A-Za-z])([0-9])/g, '$1 $2')
    .replace(/([0-9])([A-Za-z])/g, '$1 $2')
    .split(/[^A-Za-z0-9]+/)
    .filter(Boolean)
    .map((word) => stem(word.toLowerCase()))

const IDENT = /(?<![\w$])[A-Za-z_$][\w$]*/g
const identsOf = (text) => [...text.matchAll(IDENT)].map((m) => m[0]).filter((word) => word.length >= 3)

// ---------- extraction ----------

const lineOf = (sf, node) => sf.getLineAndCharacterOfPosition(node.getStart(sf)).line + 1

const firstCommentLine = (text) => {
  const start = text.startsWith('#!') ? text.indexOf('\n') + 1 : 0
  const ranges = ts.getLeadingCommentRanges(text, start) ?? []
  for (const range of ranges) {
    const lines = text
      .slice(range.pos, range.end)
      .split('\n')
      .map((line) =>
        line
          .replace(/^\s*(\/\*+|\/\/+|\*+\/?)\s?/, '')
          .replace(/\*\/\s*$/, '')
          .trim(),
      )
      .filter(Boolean)
    if (lines.length > 0 && !/^(eslint|prettier|@ts-|istanbul|c8)/.test(lines[0])) return lines[0]
  }
  return ''
}

const SCRIPT_KINDS = {
  '.ts': ts.ScriptKind.TS,
  '.mts': ts.ScriptKind.TS,
  '.cts': ts.ScriptKind.TS,
  '.tsx': ts.ScriptKind.TSX,
  '.jsx': ts.ScriptKind.JSX,
}
const TEST_ROOTS = new Set(['describe', 'it', 'test', 'suite'])

const hasExport = (node) => node.modifiers?.some((m) => m.kind === ts.SyntaxKind.ExportKeyword) ?? false
const hasDefault = (node) => node.modifiers?.some((m) => m.kind === ts.SyntaxKind.DefaultKeyword) ?? false

const bindingNames = (name) => {
  if (ts.isIdentifier(name)) return [name]
  return name.elements.flatMap((el) => (ts.isOmittedExpression(el) ? [] : bindingNames(el.name)))
}

const rootIdentifier = (expr) => {
  let node = expr
  while (ts.isPropertyAccessExpression(node) || ts.isCallExpression(node)) node = node.expression
  return ts.isIdentifier(node) ? node.text : undefined
}

// The names that `const { a, b } = await import('x')` and `(await import('x')).a` take.
const dynamicNames = (call) => {
  let parent = call.parent
  if (parent && ts.isAwaitExpression(parent)) parent = parent.parent
  if (parent && ts.isVariableDeclaration(parent) && ts.isObjectBindingPattern(parent.name)) {
    return parent.name.elements
      .filter((el) => ts.isIdentifier(el.name))
      .map((el) => ({
        imported: el.propertyName && ts.isIdentifier(el.propertyName) ? el.propertyName.text : el.name.text,
        local: el.name.text,
      }))
  }
  if (parent && ts.isParenthesizedExpression(parent) && ts.isPropertyAccessExpression(parent.parent)) {
    return [{ imported: parent.parent.name.text, local: parent.parent.name.text }]
  }
  return []
}

const extractCode = (text, ext) => {
  const sf = ts.createSourceFile(
    `file${ext}`,
    text,
    ts.ScriptTarget.Latest,
    true,
    SCRIPT_KINDS[ext] ?? ts.ScriptKind.JS,
  )
  const out = { doc: firstCommentLine(text), exports: [], localExports: [], reexports: [], imports: [], entries: [] }
  const namespaces = new Map()
  for (const st of sf.statements) {
    if (ts.isImportDeclaration(st) && ts.isStringLiteral(st.moduleSpecifier)) {
      const item = { spec: st.moduleSpecifier.text, line: lineOf(sf, st), names: [] }
      const clause = st.importClause
      if (clause?.name) item.names.push({ imported: 'default', local: clause.name.text })
      const bindings = clause?.namedBindings
      if (bindings && ts.isNamedImports(bindings)) {
        for (const el of bindings.elements)
          item.names.push({ imported: (el.propertyName ?? el.name).text, local: el.name.text })
      } else if (bindings && ts.isNamespaceImport(bindings)) {
        item.ns = bindings.name.text
        item.nsUses = []
        namespaces.set(item.ns, item)
      }
      out.imports.push(item)
    } else if (ts.isExportDeclaration(st)) {
      const line = lineOf(sf, st)
      const spec = st.moduleSpecifier && ts.isStringLiteral(st.moduleSpecifier) ? st.moduleSpecifier.text : undefined
      const clause = st.exportClause
      if (spec !== undefined) {
        if (!clause) out.reexports.push({ spec, line, star: true, names: [] })
        else if (ts.isNamespaceExport(clause)) out.exports.push({ name: clause.name.text, line })
        else
          out.reexports.push({
            spec,
            line,
            names: clause.elements.map((el) => ({
              imported: (el.propertyName ?? el.name).text,
              exported: el.name.text,
            })),
          })
      } else if (clause && ts.isNamedExports(clause)) {
        for (const el of clause.elements)
          out.localExports.push({ exported: el.name.text, local: (el.propertyName ?? el.name).text, line })
      }
    } else if (ts.isExportAssignment(st)) {
      out.exports.push({ name: 'default', line: lineOf(sf, st) })
    } else if (hasExport(st)) {
      if (ts.isVariableStatement(st)) {
        for (const decl of st.declarationList.declarations)
          for (const id of bindingNames(decl.name)) out.exports.push({ name: id.text, line: lineOf(sf, id) })
      } else if (
        ts.isFunctionDeclaration(st) ||
        ts.isClassDeclaration(st) ||
        ts.isInterfaceDeclaration(st) ||
        ts.isTypeAliasDeclaration(st) ||
        ts.isEnumDeclaration(st) ||
        ts.isModuleDeclaration(st)
      ) {
        const name = hasDefault(st) ? 'default' : st.name?.text
        if (name) out.exports.push({ name, line: lineOf(sf, st.name ?? st) })
      }
    }
  }
  const visit = (node) => {
    if (ts.isCallExpression(node)) {
      const arg = node.arguments[0]
      if (node.expression.kind === ts.SyntaxKind.ImportKeyword && arg && ts.isStringLiteralLike(arg)) {
        out.imports.push({ spec: arg.text, line: lineOf(sf, node), names: dynamicNames(node) })
      }
      const root = rootIdentifier(node.expression)
      if (root && TEST_ROOTS.has(root) && arg && ts.isStringLiteralLike(arg) && !ts.isCallExpression(node.expression)) {
        out.entries.push({ t: 'test', text: arg.text, line: lineOf(sf, node) })
      }
    } else if (ts.isPropertyAccessExpression(node) && ts.isIdentifier(node.expression)) {
      const item = namespaces.get(node.expression.text)
      if (item && !item.nsUses.includes(node.name.text)) item.nsUses.push(node.name.text)
    }
    ts.forEachChild(node, visit)
  }
  visit(sf)
  return out
}

const extractOther = (text, ext, base) => {
  const out = { doc: '', exports: [], localExports: [], reexports: [], imports: [], entries: [] }
  const lines = text.split('\n')
  lines.forEach((line, i) => {
    if (!out.doc) {
      const doc = /^\s*#+\s*(.+)$|^\s*\/\/+\s*(.+)$/.exec(line)
      if (doc) out.doc = (doc[1] ?? doc[2]).trim()
    }
    const re =
      ext === '.gd' ?
        /^\s*(?:class_name\s+(\w+)|(?:static\s+)?func\s+(\w+)|class\s+(\w+))/.exec(line)
      : /^\s*(?:public|internal)?\s*(?:static\s+|sealed\s+|abstract\s+|partial\s+)*(?:class|interface|enum|struct|record)\s+(\w+)/.exec(
          line,
        )
    const name = re?.slice(1).find(Boolean)
    if (name) out.exports.push({ name, line: i + 1 })
    if (ext === '.gd' && re?.[2]?.startsWith('test_')) out.entries.push({ t: 'test', text: re[2], line: i + 1 })
  })
  void base
  return out
}

const NOUN_PHRASE = /^[A-Za-z][A-Za-z-]*( [A-Za-z][A-Za-z-]*){0,2}$/
const FUNCTION_WORDS = new Set(['and', 'or', 'of', 'for', 'to', 'with', 'in', 'on', 'is', 'are', 'not', 'no', 'write'])

// A cell with a quote or an apostrophe has a cut word and gives no item.
const synonymItems = (cell) =>
  /['’"“”]/.test(cell) ?
    []
  : cell
      .replace(/,?\s+\bfor\b[^.]*\.?/g, ',')
      .split(',')
      .map((piece) =>
        piece
          .trim()
          .replace(/^(or|the)\s+/i, '')
          .replace(/\.$/, ''),
      )
      .filter(
        (piece) => NOUN_PHRASE.test(piece) && !piece.split(' ').some((word) => FUNCTION_WORDS.has(word.toLowerCase())),
      )

const extractMd = (text, base) => {
  const out = { doc: '', entries: [], ticks: [], synonyms: [] }
  const ticks = new Set()
  let fence = false
  let op
  let cur
  const addTicks = (line, n) => {
    for (const m of line.matchAll(/`([^`\n]+)`/g)) {
      for (const id of identsOf(m[1])) {
        ticks.add(id)
        cur?.ids.add(id)
      }
    }
    void n
  }
  text.split('\n').forEach((line, i) => {
    const n = i + 1
    if (/^\s*(`{3,}|~{3,})/.test(line)) {
      fence = !fence
      return
    }
    if (fence) return
    const h = /^(#{1,6})\s+(.+?)\s*#*\s*$/.exec(line)
    if (h) {
      const level = h[1].length
      const title = h[2]
      if (level <= 3) cur = undefined
      const requirement = /^Requirement:\s*(.+)$/.exec(title)
      const scenario = /^Scenario:\s*(.+)$/.exec(title)
      if (level === 2) op = /^(ADDED|MODIFIED|REMOVED|RENAMED)\s+Requirements/i.exec(title)?.[1].toUpperCase()
      if (requirement) {
        const entry = { t: 'requirement', text: requirement[1].trim(), line: n, ...(op ? { op } : {}) }
        out.entries.push(entry)
        cur = { entry, ids: new Set() }
        out.reqs ??= []
        out.reqs.push(cur)
      } else if (scenario) out.entries.push({ t: 'scenario', text: scenario[1].trim(), line: n })
      else {
        out.entries.push({ t: 'heading', text: title, line: n })
        if (!out.doc) out.doc = title
      }
    } else {
      const from = /FROM:\s*`?###\s*Requirement:\s*(.+?)`?\s*$/.exec(line)
      if (from) out.entries.push({ t: 'rename-from', text: from[1].trim(), line: n })
      if (base === 'glossary.md') {
        const term = /^\*\*([^*]+)\*\*/.exec(line)
        if (term) out.entries.push({ t: 'term', text: term[1].trim(), line: n })
        const row = /^\|(.+)\|(.+)\|(.+)\|\s*$/.exec(line)
        if (row && !/^\s*-+\s*$/.test(row[1]) && !/do not use/i.test(row[1])) {
          const [left, right] = [synonymItems(row[1]), synonymItems(row[2])]
          if (left.length > 0 && right.length > 0) out.synonyms.push([...left, ...right])
        }
      }
    }
    addTicks(line, n)
  })
  out.ticks = [...ticks].toSorted(compare)
  out.reqs = (out.reqs ?? []).map(({ entry, ids }) => ({ line: entry.line, ids: [...ids].toSorted(compare) }))
  return out
}

const extractJson = (text) => {
  try {
    const data = JSON.parse(text)
    return typeof data?.name === 'string' ? { pkg: { name: data.name, exports: data.exports, main: data.main } } : {}
  } catch {
    return {}
  }
}

const extract = (file, text) => {
  const ext = extname(file.path)
  const base = basename(file.path)
  if (file.type === 'md') return extractMd(text, base)
  if (file.type === 'json') return extractJson(text)
  if (file.type === 'code') return CODE_EXT.has(ext) ? extractCode(text, ext) : extractOther(text, ext, base)
  return {}
}

// ---------- discovery ----------

const ignoredNames = (root) => {
  const names = new Set()
  const file = join(root, '.gitignore')
  if (!existsSync(file)) return names
  for (const raw of readFileSync(file, 'utf8').split('\n')) {
    const line = raw.trim()
    if (!line || line.startsWith('#') || line.startsWith('!') || !line.endsWith('/')) continue
    const name = line.replace(/^\//, '').replace(/\/$/, '')
    if (/^[\w.-]+$/.test(name)) names.add(name)
  }
  return names
}

const kindOf = (path, type, archive) => {
  if (path.startsWith('openspec/specs/')) return 'spec'
  if (path.startsWith('openspec/changes/archive/')) return archive ? 'archive' : undefined
  if (path.startsWith('openspec/changes/')) return 'change'
  if (type === 'md') return path.split('/').includes('guide') ? 'guide' : 'doc'
  if (type === 'config') return 'config'
  const name = basename(path)
  if (
    /\.(test|spec)\.[cm]?[jt]sx?$/.test(name) ||
    name.includes('test-support') ||
    path.split('/').some((part) => part === '__tests__' || part === 'tests') ||
    (name.endsWith('.gd') && name.startsWith('test'))
  )
    return 'test'
  return 'source'
}

const typeOf = (path) => {
  const ext = extname(path)
  const name = basename(path)
  if (ext === '.md') return name === 'CHANGELOG.md' ? undefined : 'md'
  if (name.endsWith('.d.ts') || /\.generated\./.test(name)) return undefined
  if (CODE_EXT.has(ext) || OTHER_CODE_EXT.has(ext)) return 'code'
  if (name === 'package.json') return 'json'
  if (/^tsconfig.*\.json$/.test(name) || /\.config\.[cm]?[jt]s$/.test(name) || ext === '.yml' || ext === '.yaml')
    return 'config'
  return undefined
}

const discover = (root, archive) => {
  const skip = new Set([...SKIP_DIRS, ...ignoredNames(root)])
  const found = []
  const walk = (rel) => {
    const abs = join(root, rel)
    if (!existsSync(abs)) return
    for (const entry of readdirSync(abs, { withFileTypes: true }).toSorted((a, b) => compare(a.name, b.name))) {
      const path = `${rel}/${entry.name}`
      if (entry.isDirectory()) {
        if (!skip.has(entry.name) && !entry.name.startsWith('dist')) walk(path)
      } else if (entry.isFile()) {
        const type = typeOf(path)
        const kind = type && kindOf(path, type, archive)
        if (kind && statSync(join(root, path)).size <= MAX_FILE) found.push({ path, type, kind })
      }
    }
  }
  for (const rel of ROOTS) walk(rel)
  return found
}

// ---------- cache ----------

const cacheEnabled = (root) => {
  const file = join(root, '.gitignore')
  if (!existsSync(file)) return false
  return readFileSync(file, 'utf8')
    .split('\n')
    .some((line) => /^\/?\.superpowers\/?\*?\s*$/.test(line.trim()))
}

const loadCache = (dir) => {
  try {
    const data = JSON.parse(readFileSync(join(dir, 'parse.json'), 'utf8'))
    return data.version === VERSION ? data.entries : {}
  } catch {
    return {}
  }
}

// ---------- model ----------

const RESOLVE_CONDITIONS = ['source', 'import', 'default', 'types', 'node', 'require']
const pickCondition = (value) => {
  if (typeof value === 'string') return value
  if (Array.isArray(value)) {
    for (const item of value) {
      const found = pickCondition(item)
      if (found) return found
    }
  } else if (value && typeof value === 'object') {
    for (const key of RESOLVE_CONDITIONS) {
      if (key in value) {
        const found = pickCondition(value[key])
        if (found) return found
      }
    }
  }
  return undefined
}

export const buildMap = (root, options = {}) => {
  const files = discover(root, Boolean(options.archive))
  const useCache = options.cache !== false && cacheEnabled(root)
  const cacheDir = join(root, '.superpowers', 'map-cache')
  const cache = useCache ? loadCache(cacheDir) : {}
  const nextCache = {}
  const stats = { files: files.length, parsed: 0, cached: 0 }
  for (const file of files) {
    const text = readFileSync(join(root, file.path), 'utf8')
    const key = createHash('sha1')
      .update(
        `${file.type}|${extname(file.path)}|${file.type === 'md' || file.type === 'json' ? basename(file.path) : ''}\0${text}`,
      )
      .digest('hex')
    if (cache[key]) {
      file.ex = cache[key]
      stats.cached += 1
    } else {
      file.ex = extract(file, text)
      stats.parsed += 1
    }
    nextCache[key] = file.ex
    if (file.type === 'code') file.words = new Set(identsOf(text))
    else if (file.type === 'md') file.words = new Set(file.ex.ticks)
    else file.words = new Set()
  }
  if (useCache && (stats.parsed > 0 || Object.keys(cache).length !== Object.keys(nextCache).length)) {
    try {
      mkdirSync(cacheDir, { recursive: true })
      writeFileSync(join(cacheDir, 'parse.json'), JSON.stringify({ version: VERSION, entries: nextCache }))
    } catch {
      // The cache is optional.
    }
  }
  return indexModel(root, files, stats, options)
}

const indexModel = (root, files, stats, options) => {
  const byPath = new Map(files.map((f) => [f.path, f]))
  const pkgs = []
  for (const f of files) if (f.ex.pkg) pkgs.push({ ...f.ex.pkg, dir: dirname(f.path) })
  pkgs.sort((a, b) => b.name.length - a.name.length || compare(a.name, b.name))

  const resolveFile = (path) => {
    const list = [path]
    const m = /^(.*)\.(js|mjs|cjs|jsx)$/.exec(path)
    if (m) list.push(`${m[1]}.ts`, `${m[1]}.tsx`, `${m[1]}.mts`, `${m[1]}.cts`)
    list.push(`${path}.ts`, `${path}.tsx`, `${path}.js`, `${path}/index.ts`, `${path}/index.tsx`, `${path}/index.js`)
    return list.find((p) => byPath.get(p)?.type === 'code')
  }
  const resolveTarget = (pkgDir, target) => {
    const path = posix.join(pkgDir, target)
    return resolveFile(path) ?? resolveFile(path.replace(/\/(dist|build)\//, '/src/'))
  }
  const resolvePackage = (spec) => {
    const pkg = pkgs.find((p) => spec === p.name || spec.startsWith(`${p.name}/`))
    if (!pkg) return undefined
    const sub = `.${spec.slice(pkg.name.length)}`
    const exp = pkg.exports
    if (exp === undefined)
      return resolveTarget(pkg.dir, pkg.main ?? 'src/index.ts') ?? resolveFile(`${pkg.dir}/src/index.ts`)
    const table =
      typeof exp === 'string' || Array.isArray(exp) || !Object.keys(exp).some((k) => k.startsWith('.')) ?
        { '.': exp }
      : exp
    if (sub in table) {
      const target = pickCondition(table[sub])
      return target ? resolveTarget(pkg.dir, target) : undefined
    }
    for (const [key, value] of Object.entries(table)) {
      const star = key.indexOf('*')
      if (star < 0) continue
      const head = key.slice(0, star)
      const tail = key.slice(star + 1)
      if (sub.startsWith(head) && sub.endsWith(tail) && sub.length >= key.length - 1) {
        const target = pickCondition(value)
        return target ?
            resolveTarget(pkg.dir, target.replace('*', sub.slice(head.length, sub.length - tail.length)))
          : undefined
      }
    }
    return undefined
  }
  const resolveSpec = (from, spec) => {
    if (spec.startsWith('.')) return resolveTarget('.', posix.join(dirname(from), spec))
    return resolvePackage(spec)
  }

  const importBinding = (file, local) => {
    for (const imp of file.ex.imports) {
      const hit = imp.names.find((n) => n.local === local)
      if (hit) return { spec: imp.spec, imported: hit.imported }
    }
    return undefined
  }

  // Finds the defining file, name, and line of an export, through re-exports.
  const resolveExport = (path, name, seen = new Set()) => {
    const key = `${path}#${name}`
    if (seen.has(key)) return undefined
    seen.add(key)
    const file = byPath.get(path)
    if (!file?.ex.exports) return undefined
    const direct = file.ex.exports.find((e) => e.name === name)
    if (direct) return { path, name, line: direct.line }
    const local = file.ex.localExports.find((e) => e.exported === name)
    if (local) {
      const bound = importBinding(file, local.local)
      const target = bound && resolveSpec(path, bound.spec)
      if (target) return resolveExport(target, bound.imported, seen)
      return { path, name: local.local, line: local.line }
    }
    for (const re of file.ex.reexports) {
      const target = resolveSpec(path, re.spec)
      if (!target) continue
      const named = re.names.find((n) => n.exported === name)
      if (named) return resolveExport(target, named.imported, seen)
      if (re.star && name !== 'default') {
        const found = resolveExport(target, name, seen)
        if (found) return found
      }
    }
    return undefined
  }

  // Definitions, importers, and barrels.
  const definitions = []
  const importers = new Map()
  const starParents = new Map()
  const addImporter = (origin, item) => {
    const key = `${origin.path}#${origin.name}`
    const list = importers.get(key) ?? []
    if (!list.some((i) => i.path === item.path && i.line === item.line)) list.push(item)
    importers.set(key, list)
  }
  for (const f of files) {
    if (f.type !== 'code') continue
    for (const e of f.ex.exports)
      if (e.name !== 'default') definitions.push({ name: e.name, path: f.path, line: e.line })
    for (const e of f.ex.localExports ?? []) {
      if (e.exported !== 'default' && !importBinding(f, e.local))
        definitions.push({ name: e.local, path: f.path, line: e.line })
    }
  }
  for (const f of files) {
    if (f.type !== 'code') continue
    for (const imp of f.ex.imports) {
      const target = resolveSpec(f.path, imp.spec)
      if (!target) continue
      for (const n of imp.names) {
        const origin = resolveExport(target, n.imported)
        if (origin) addImporter(origin, { path: f.path, line: imp.line })
      }
      for (const use of imp.nsUses ?? []) {
        const origin = resolveExport(target, use)
        if (origin) addImporter(origin, { path: f.path, line: imp.line })
      }
    }
    for (const re of f.ex.reexports) {
      const target = resolveSpec(f.path, re.spec)
      if (!target) continue
      if (re.star) starParents.set(target, [...(starParents.get(target) ?? []), { path: f.path, line: re.line }])
      for (const n of re.names) {
        const origin = resolveExport(target, n.imported)
        if (origin) addImporter(origin, { path: f.path, line: re.line, via: 're-export' })
      }
    }
  }
  const importersOf = (def) => {
    const found = [...(importers.get(`${def.path}#${def.name}`) ?? [])]
    const seen = new Set([def.path])
    const queue = [def.path]
    while (queue.length > 0) {
      const next = queue.shift()
      for (const parent of starParents.get(next) ?? []) {
        if (seen.has(parent.path)) continue
        seen.add(parent.path)
        const origin = resolveExport(parent.path, def.name)
        if (origin && origin.path === def.path) {
          if (!found.some((i) => i.path === parent.path && i.line === parent.line))
            found.push({ ...parent, via: 're-export' })
          queue.push(parent.path)
        }
      }
    }
    return found.toSorted((a, b) => compare(a.path, b.path) || a.line - b.line)
  }

  // Requirements.
  const requirements = []
  const modifiers = []
  for (const f of files) {
    if (f.type !== 'md' || (f.kind !== 'spec' && f.kind !== 'change')) continue
    const reqs = f.ex.entries.filter((e) => e.t === 'requirement')
    for (const e of reqs) {
      const ids = f.ex.reqs?.find((r) => r.line === e.line)?.ids ?? []
      const rest = f.ex.entries.slice(f.ex.entries.indexOf(e) + 1)
      const end = rest.findIndex((x) => x.t === 'requirement' || x.t === 'heading')
      const scenarios = (end < 0 ? rest : rest.slice(0, end)).filter((x) => x.t === 'scenario').map((x) => x.text)
      const item = { title: e.text, path: f.path, line: e.line, kind: f.kind, op: e.op, ids, scenarios }
      if (f.kind === 'spec') requirements.push(item)
      else {
        if (e.op === 'ADDED' || !e.op) item.added = true
        modifiers.push(item)
      }
    }
    if (f.kind === 'change') {
      for (const e of f.ex.entries) {
        if (e.t === 'rename-from')
          modifiers.push({ title: e.text, path: f.path, line: e.line, kind: 'change', op: 'RENAMED' })
      }
    }
  }
  const specTitles = new Set(requirements.map((r) => r.title.toLowerCase()))
  for (const m of modifiers) if (m.added && !specTitles.has(m.title.toLowerCase())) requirements.push(m)

  // Shared identifiers.
  const limit = options.commonLimit ?? DEFAULT_COMMON_LIMIT
  const holders = new Map()
  for (const f of files) {
    if (!SHARE_KINDS.has(f.kind)) continue
    for (const word of f.words) {
      const list = holders.get(word) ?? []
      list.push(f.path)
      holders.set(word, list)
    }
  }

  const synonyms = files.flatMap((f) => f.ex.synonyms ?? [])
  const entries = []
  for (const f of files) {
    const label = f.ex.doc ?? ''
    entries.push({ path: f.path, kind: f.kind, line: 1, type: 'file', text: label, own: `${f.path} ${label}` })
    for (const e of f.ex.exports ?? [])
      entries.push({ path: f.path, kind: f.kind, line: e.line, type: 'export', text: e.name, own: e.name })
    for (const e of f.ex.entries ?? []) {
      if (e.t === 'rename-from') continue
      entries.push({ path: f.path, kind: f.kind, line: e.line, type: e.t, text: e.text, own: e.text })
    }
  }

  // Inverse document frequency of a stemmed word, over all entries and over test titles.
  const frequency = (list) => {
    const df = new Map()
    for (const e of list) for (const t of new Set(tokens(e.own))) df.set(t, (df.get(t) ?? 0) + 1)
    const idf = (t) => Math.log(1 + list.length / (df.get(t) ?? 1))
    idf.rare = (t) => (df.get(t) ?? 0) <= Math.max(1, 0.05 * list.length)
    return idf
  }
  const testEntries = entries.filter((e) => e.type === 'test')
  const entriesByPath = new Map()
  for (const e of entries) entriesByPath.set(e.path, [...(entriesByPath.get(e.path) ?? []), e])

  return {
    root,
    files,
    byPath,
    idf: frequency(entries),
    testIdf: frequency(testEntries),
    testEntries,
    entriesByPath,
    stats,
    options,
    definitions,
    importersOf,
    requirements,
    modifiers,
    holders,
    limit,
    synonyms,
    entries,
  }
}

// ---------- queries ----------

const kindsOf = (model) => (model.options.archive ? [...KINDS_BASE, 'archive'] : KINDS_BASE)
const KINDS_BASE = ['source', 'test', 'spec', 'change', 'guide', 'doc', 'config']

const clip = (text, n = 80) => (text.length > n ? `${text.slice(0, n - 1)}…` : text)

const termMatches = (set, list, term) => {
  if (term.length > 1) return term.every((t) => set.has(t))
  const [t] = term
  if (set.has(t)) return true
  for (let i = 0; i + 1 < list.length; i += 1) {
    if (squash(list[i] + list[i + 1]) === squash(t)) return true
    if (i + 2 < list.length && squash(list[i] + list[i + 1] + list[i + 2]) === squash(t)) return true
  }
  return false
}

const expandTerms = (model, terms) => {
  const groups = model.synonyms.map((items) => items.map((item) => ({ item, key: tokens(item).join(' ') })))
  const notes = []
  const all = terms.map((raw) => ({ raw, tokens: tokens(raw), weight: 1, base: raw }))
  for (const raw of terms) {
    const key = tokens(raw).join(' ')
    const added = new Set()
    for (const group of groups) {
      if (!group.some((g) => g.key === key)) continue
      for (const g of group) {
        if (g.key === key || added.has(g.item.toLowerCase())) continue
        added.add(g.item.toLowerCase())
        all.push({ raw: g.item, tokens: tokens(g.item), weight: 0.5, base: raw })
      }
    }
    if (added.size > 0) notes.push(`${raw.toLowerCase()} -> ${[...added].join(', ')}`)
  }
  return { all, notes }
}

const findEntries = (model, terms) => {
  const { all, notes } = expandTerms(model, terms)
  const weightOf = (list) => list.reduce((sum, t) => sum + model.idf(t), 0)
  const total = [...new Set(all.filter((t) => t.weight === 1).map((t) => t.base))].reduce(
    (sum, base) => sum + weightOf(tokens(base)),
    0,
  )
  const found = []
  for (const entry of model.entries) {
    const list = tokens(entry.own)
    const set = new Set(list)
    const matched = new Map()
    let bonus = 0
    for (const term of all) {
      if (term.tokens.length === 0 || !termMatches(set, list, term.tokens)) continue
      const gain = term.weight * weightOf(term.tokens)
      if (!matched.has(term.base) || matched.get(term.base) < gain) matched.set(term.base, gain)
      if (entry.type !== 'file' && list.length === term.tokens.length) bonus += weightOf(term.tokens)
    }
    if (matched.size === 0) continue
    const weight = [...matched.values()].reduce((a, b) => a + b, 0)
    found.push({ entry, weight, score: weight + bonus })
  }
  // A hit has at least half of the weight of the query words; a kind with none keeps its best hits.
  const best = new Map()
  for (const h of found) best.set(h.entry.kind, Math.max(best.get(h.entry.kind) ?? 0, h.score))
  const strong = new Set(found.filter((h) => h.weight * 2 >= total).map((h) => h.entry.kind))
  const hits = found.filter((h) =>
    strong.has(h.entry.kind) ? h.weight * 2 >= total : h.score === best.get(h.entry.kind),
  )
  hits.sort((a, b) => b.score - a.score || compare(a.entry.path, b.entry.path) || a.entry.line - b.entry.line)
  return { hits, notes }
}

const entryLabel = (e) => clip(e.type === 'file' ? `file ${e.text}`.trim() : `${e.type} ${e.text}`)

const wordLine = (model, path, id, from = 1) => {
  try {
    const re = new RegExp(`(?<![\\w$])${id.replace(/\$/g, '\\$')}(?![\\w$])`)
    const lines = readFileSync(join(model.root, path), 'utf8').split('\n')
    const index = lines.findIndex((line, i) => i >= from - 1 && re.test(line))
    return index < 0 ? 1 : index + 1
  } catch {
    return 1
  }
}

const sharedRows = (model, ids, skipPath, prefix) => {
  const kept = []
  const ignored = []
  for (const id of ids) {
    const count = model.holders.get(id)?.length ?? 0
    if (count > model.limit) ignored.push(id)
    else if (count > 0) kept.push(id)
  }
  const scores = new Map()
  for (const id of kept) {
    const list = model.holders.get(id)
    for (const path of list) {
      if (path === skipPath) continue
      const item = scores.get(path) ?? { score: 0, ids: [] }
      item.score += (prefix && path.startsWith(prefix) ? 3 : 1) / list.length
      item.ids.push(id)
      scores.set(path, item)
    }
  }
  const rows = [...scores.entries()]
    .map(([path, item]) => ({ path, ...item }))
    .toSorted((a, b) => b.score - a.score || compare(a.path, b.path))
    .map((item) => ({
      kind: model.byPath.get(item.path).kind,
      role: 'shared',
      path: item.path,
      line: wordLine(model, item.path, item.ids[0]),
      label: clip(`shares: ${item.ids.slice(0, 3).join(', ')}${item.ids.length > 3 ? ` +${item.ids.length - 3}` : ''}`),
    }))
  return { rows, ignored: ignored.toSorted(compare) }
}

const resolveTarget = (model, name) => {
  const hash = name.indexOf('#')
  const wantPath = hash > 0 ? name.slice(0, hash) : undefined
  const wanted = hash > 0 ? name.slice(hash + 1) : name
  const lower = wanted.toLowerCase()
  const key = tokens(wanted).join(' ')
  const symbols = (match) =>
    model.definitions
      .filter((d) => match(d) && (!wantPath || d.path === wantPath))
      .map((d) => ({ type: 'symbol', name: d.name, path: d.path, line: d.line }))
  const reqs = (match) =>
    model.requirements
      .filter((r) => match(r) && (!wantPath || r.path === wantPath))
      .map((r) => ({
        type: 'requirement',
        name: r.title,
        path: r.path,
        line: r.line,
        ids: r.ids,
        scenarios: r.scenarios,
      }))
  const unique = (list) => {
    const seen = new Set()
    return list.filter((c) => {
      const k = `${c.type}|${c.path}|${c.name}|${c.line}`
      if (seen.has(k)) return false
      seen.add(k)
      return true
    })
  }
  let found = unique([...symbols((d) => d.name === wanted), ...reqs((r) => r.title.toLowerCase() === lower)])
  if (found.length === 0)
    found = unique([
      ...symbols((d) => tokens(d.name).join(' ') === key),
      ...reqs((r) => tokens(r.title).join(' ') === key),
    ])
  if (found.length === 0) found = unique(reqs((r) => tokens(r.title).join(' ').includes(key)))
  return found.toSorted((a, b) => compare(a.path, b.path) || a.line - b.line || compare(a.name, b.name))
}

// Files in the package of the spec whose names carry the name of the capability.
const areaRows = (model, target, have) => {
  const m = /^openspec\/specs\/wishem\/([^/]+)\/([^/]+)\//.exec(target.path)
  if (!m) return []
  const wanted = tokens(m[2])
  return model.files
    .filter(
      (f) =>
        f.path.startsWith(`nodejs/wishem/${m[1]}/`) && SHARE_KINDS.has(f.kind) && !have.some((r) => r.path === f.path),
    )
    .filter((f) => {
      const set = new Set(tokens(basename(f.path, extname(f.path))))
      return wanted.every((t) => set.has(t))
    })
    .map((f) => ({ kind: f.kind, role: 'area', path: f.path, line: 1, label: `same area: ${m[1]}/${m[2]}` }))
}

const MAX_HISTORY_FILES = 60

const gitOut = (root, args) => {
  try {
    return execFileSync('git', ['-C', root, ...args], {
      encoding: 'utf8',
      maxBuffer: 1 << 28,
      stdio: ['ignore', 'pipe', 'ignore'],
    })
  } catch {
    return undefined
  }
}

const uniqueTokens = (text) => [...new Set(tokens(text))]

// Files of the commits, reachable from HEAD of the root, that added or changed the heading of the requirement.
const historyData = (model, target) => {
  const { historyRepo, at } = model.options
  const root = historyRepo ?? model.root
  const rev = at ?? 'HEAD'
  if (gitOut(root, ['rev-parse', '--verify', '-q', rev]) === undefined)
    return { available: false, rows: [], skipped: [] }
  const prefix = historyRepo ? '' : (gitOut(root, ['rev-parse', '--show-prefix']) ?? '').trim()
  const shas = (
    gitOut(root, ['log', rev, '--no-merges', '--format=%H', `-S### Requirement: ${target.name}`, '--', 'openspec']) ??
    ''
  )
    .split('\n')
    .filter(Boolean)
  const wanted = new Set(uniqueTokens([target.name, ...(target.scenarios ?? []), ...(target.ids ?? [])].join(' ')))
  const skipped = []
  const best = new Map()
  for (const sha of shas) {
    const names = (gitOut(root, ['diff-tree', '--no-commit-id', '--name-only', '-r', '--root', sha]) ?? '')
      .split('\n')
      .filter(Boolean)
    if (names.length > MAX_HISTORY_FILES) {
      skipped.push({ sha: sha.slice(0, 7), files: names.length })
      continue
    }
    for (const name of names) {
      if (!name.startsWith(prefix)) continue
      const path = name.slice(prefix.length)
      const file = model.byPath.get(path)
      if (!file || !SHARE_KINDS.has(file.kind)) continue
      const words = new Set(tokens([path, ...(model.entriesByPath.get(path) ?? []).map((e) => e.text)].join(' ')))
      let overlap = 0
      for (const t of wanted) if (words.has(t)) overlap += model.idf(t)
      const score = (overlap + 0.1) / Math.log2(2 + names.length)
      const old = best.get(path)
      if (!old || old.score < score)
        best.set(path, {
          path,
          kind: file.kind,
          score,
          sha: sha.slice(0, 7),
          files: names.length,
          commits: (old?.commits ?? 0) + 1,
        })
      else old.commits += 1
    }
  }
  const rows = [...best.values()]
    .toSorted((a, b) => b.score - a.score || compare(a.path, b.path))
    .map((h) => ({
      kind: h.kind,
      role: 'history',
      path: h.path,
      line: 1,
      label: `commit ${h.sha} (${h.files} files)${h.commits > 1 ? ` +${h.commits - 1} more` : ''}`,
    }))
  return { available: true, rows, skipped }
}

// Tests whose titles share rare words with the requirement title or with a scenario title.
const titleRows = (model, target) => {
  const best = new Map()
  for (const query of [target.name, ...(target.scenarios ?? [])]) {
    const words = uniqueTokens(query).filter((t) => model.testIdf.rare(t))
    const total = words.reduce((sum, t) => sum + model.testIdf(t), 0)
    if (total === 0) continue
    for (const e of model.testEntries) {
      const set = new Set(tokens(e.own))
      const matched = words.reduce((sum, t) => sum + (set.has(t) ? model.testIdf(t) : 0), 0)
      if (matched * 2 < total) continue
      const key = `${e.path}:${e.line}`
      const score = matched
      if (!best.has(key) || best.get(key).score < score) best.set(key, { e, score })
    }
  }
  return [...best.values()]
    .toSorted((a, b) => b.score - a.score || compare(a.e.path, b.e.path) || a.e.line - b.e.line)
    .map(({ e }) => ({ kind: e.kind, role: 'title words', path: e.path, line: e.line, label: clip(`test ${e.text}`) }))
}

const aroundData = (model, target, opts) => {
  const exact = []
  let shared
  let history
  let title
  if (target.type === 'symbol') {
    exact.push({
      kind: model.byPath.get(target.path).kind,
      role: 'definition',
      path: target.path,
      line: target.line,
      label: `export ${target.name}`,
    })
    for (const item of model.importersOf(target)) {
      const kind = model.byPath.get(item.path).kind
      exact.push({
        kind,
        role: kind === 'test' ? 'test' : 'importer',
        path: item.path,
        line: item.line,
        label: item.via ?? 'imports it',
      })
    }
    const holders = model.holders.get(target.name) ?? []
    if (holders.length > model.limit) shared = { rows: [], ignored: [target.name] }
    else {
      const rows = []
      for (const r of [...model.requirements, ...model.modifiers.filter((m) => !m.added)]) {
        if (r.ids?.includes(target.name) && !rows.some((x) => x.path === r.path && x.label.endsWith(r.title)))
          rows.push({
            kind: r.kind,
            role: 'shared',
            path: r.path,
            line: wordLine(model, r.path, target.name, r.line),
            label: clip(`requirement ${r.title}`),
          })
      }
      for (const path of holders) {
        const f = model.byPath.get(path)
        if (f.type === 'md')
          rows.push({
            kind: f.kind,
            role: 'shared',
            path,
            line: wordLine(model, path, target.name),
            label: 'mentions it in backticks',
          })
        else if (!exact.some((x) => x.path === path))
          rows.push({
            kind: f.kind,
            role: 'shared',
            path,
            line: wordLine(model, path, target.name),
            label: 'uses the name, no import',
          })
      }
      shared = { rows, ignored: [] }
    }
  } else {
    exact.push({
      kind: model.byPath.get(target.path).kind,
      role: 'definition',
      path: target.path,
      line: target.line,
      label: clip(`requirement ${target.name}`),
    })
    const lower = target.name.toLowerCase()
    for (const m of model.modifiers) {
      if (
        m.title.toLowerCase() === lower &&
        m.path !== target.path &&
        (m.op === 'MODIFIED' || m.op === 'REMOVED' || m.op === 'RENAMED')
      )
        exact.push({
          kind: 'change',
          role: 'change',
          path: m.path,
          line: m.line,
          label: `modifies (${m.op.toLowerCase()})`,
        })
    }
    const pkg = /^openspec\/specs\/wishem\/([^/]+)\//.exec(target.path)
    shared = sharedRows(model, target.ids ?? [], undefined, pkg ? `nodejs/wishem/${pkg[1]}/` : undefined)
    shared.rows = shared.rows.filter((r) => r.path !== target.path)
    shared.rows.push(...areaRows(model, target, shared.rows))
    history = historyData(model, target)
    title = titleRows(model, target).slice(0, opts.titleCap)
  }
  return { exact, shared, history, title }
}

const groupRows = (rows, kinds) => {
  const groups = Object.fromEntries(kinds.map((k) => [k, []]))
  for (const row of rows) if (groups[row.kind]) groups[row.kind].push(row)
  return groups
}

const rowText = (row) => `  ${row.role ? `${row.role.padEnd(10)} ` : ''}${row.path}:${row.line}  ${row.label}`.trimEnd()

// Renders groups with a cap for each kind. A cut always prints its count.
const renderGroups = (groups, cap, noun) => {
  const lines = []
  for (const [kind, rows] of Object.entries(groups)) {
    if (rows.length === 0) {
      lines.push(`${kind}: no hit`)
      continue
    }
    const shown = rows.slice(0, cap)
    lines.push(`${kind}: ${rows.length} ${rows.length === 1 ? noun : `${noun}s`}, ${shown.length} shown`)
    for (const row of shown) lines.push(rowText(row))
    if (rows.length > shown.length)
      lines.push(`  ${rows.length - shown.length} more ${kind} ${noun}s not shown (raise --cap or --max)`)
  }
  return lines
}

const renderSparse = (groups, cap, noun) => {
  const used = Object.fromEntries(Object.entries(groups).filter(([, rows]) => rows.length > 0))
  return Object.keys(used).length === 0 ? ['  no hit'] : renderGroups(used, cap, noun)
}

const historyLines = (history, groups, cap) => {
  if (!history.available) return ['BY HISTORY: history: not available (no git history in this checkout)']
  const skipped = history.skipped.map((c) => `${c.sha} (${c.files} files)`)
  return [
    'BY HISTORY (class history, not exact; files of the commits that added or changed the requirement heading, up to HEAD of the root):',
    ...renderSparse(groups, cap, 'place'),
    ...(skipped.length > 0 ? [`history skipped: ${skipped.join(', ')} (more than ${MAX_HISTORY_FILES} files)`] : []),
  ]
}

const fitOutput = (render, max, fixedCap) => {
  if (fixedCap) return render(fixedCap)
  let text = ''
  for (let cap = 8; cap >= 1; cap -= 1) {
    text = render(cap)
    if (Buffer.byteLength(text) <= max) return text
  }
  return text
}

const cutJson = (groups, cap) =>
  Object.fromEntries(
    Object.entries(groups).map(([kind, rows]) => [
      kind,
      { total: rows.length, shown: Math.min(rows.length, cap), entries: rows.slice(0, cap) },
    ]),
  )

const toRow = (e) => ({ kind: e.kind, path: e.path, line: e.line, type: e.type, label: entryLabel(e) })

const TEXT_BELOW = 1
const TEXT_FILES = 20

// Lines that hold every term as a literal, case-insensitive; best files first.
const textHits = (model, terms) => {
  const wanted = terms.map((t) => t.toLowerCase())
  const found = []
  for (const f of model.files) {
    if (!SHARE_KINDS.has(f.kind) && f.kind !== 'spec' && f.kind !== 'change') continue
    let lines
    try {
      lines = readFileSync(join(model.root, f.path), 'utf8').split('\n')
    } catch {
      continue
    }
    const rows = []
    lines.forEach((text, i) => {
      const low = text.toLowerCase()
      if (wanted.every((w) => low.includes(w)))
        rows.push({ kind: f.kind, path: f.path, line: i + 1, type: 'line', text: text.trim() })
    })
    if (rows.length > 0) found.push({ score: rows.length, entry: rows[0] })
  }
  return found.toSorted((a, b) => b.score - a.score || compare(a.entry.path, b.entry.path)).slice(0, TEXT_FILES)
}

const runFind = (model, terms, opts) => {
  const { hits: entryHits, notes } = findEntries(model, terms)
  const hits = entryHits.length < TEXT_BELOW ? [...entryHits, ...textHits(model, terms)] : entryHits
  const kinds = kindsOf(model)
  const groups = groupRows(
    hits.map((h) => ({ ...toRow(h.entry), role: '' })),
    kinds,
  )
  const header = `find: ${terms.join(' ')} | ${model.files.length} files, ${model.entries.length} entries${model.options.archive ? ' | archive included' : ''}`
  const note = notes.length > 0 ? [`synonyms: ${notes.join('; ')}`] : []
  if (opts.json) {
    const data = { terms, synonyms: notes, groups: cutJson(groups, opts.cap ?? fitCap(groups, opts.max)) }
    return JSON.stringify(data, null, 1)
  }
  return fitOutput((cap) => [header, ...note, ...renderGroups(groups, cap, 'hit')].join('\n'), opts.max, opts.cap)
}

const fitCap = (groups, max) => {
  for (let cap = 8; cap >= 1; cap -= 1) {
    if (Buffer.byteLength(JSON.stringify(cutJson(groups, cap), null, 1)) <= max) return cap
  }
  return 1
}

// Class weights for the merged ranking; each class keeps its own order, a row scores weight / (rank + RANK_BIAS).
const CLASS_WEIGHT = {
  exact: 10,
  shared: 7,
  history: 3,
  title: 2,
}
const RANK_BIAS = 2

// One list of at most `top` places from all classes; a path keeps its best row.
const rankRows = (classes, top) => {
  const scored = []
  for (const [cls, rows] of Object.entries(classes))
    rows.forEach((row, rank) => scored.push({ row, score: CLASS_WEIGHT[cls] / (rank + RANK_BIAS) }))
  scored.sort((a, b) => b.score - a.score)
  const seen = new Set()
  const out = []
  for (const { row } of scored) {
    if (seen.has(row.path)) continue
    seen.add(row.path)
    out.push(row)
    if (out.length >= top) break
  }
  return out
}

const runAround = (model, name, opts) => {
  const candidates = resolveTarget(model, name)
  if (candidates.length === 0)
    return {
      output: `not found: "${name}" (no exported symbol and no requirement title of this name; try: map.mjs find ${name})`,
      code: 1,
    }
  if (candidates.length > 1) {
    const lines = [`ambiguous: ${candidates.length} candidates for "${name}"; repeat with path#name`]
    for (const c of candidates.slice(0, 40)) lines.push(`  ${c.path}#${c.name}:${c.line}  ${c.type}`)
    if (candidates.length > 40) lines.push(`  ${candidates.length - 40} more not shown`)
    return { output: lines.join('\n'), code: 3 }
  }
  const [target] = candidates
  const { exact, shared, history, title } = aroundData(model, target, opts)
  if (opts.top !== undefined) {
    const classes = { exact, shared: shared.rows, history: history?.rows ?? [], title: title ?? [] }
    const ranked = rankRows(classes, opts.top)
    const head = `around ${target.type} "${target.name}" at ${target.path}:${target.line}`
    if (opts.json)
      return {
        output: JSON.stringify(
          {
            target: { type: target.type, name: target.name, path: target.path, line: target.line },
            ranked,
            total: Object.values(classes).reduce((n, rows) => n + rows.length, 0),
          },
          null,
          1,
        ),
        code: 0,
      }
    const total = Object.values(classes).reduce((n, rows) => n + rows.length, 0)
    return {
      output: [`${head}`, `top ${ranked.length} of ${total} places, best first`, ...ranked.map(rowText)].join('\n'),
      code: 0,
    }
  }
  const kinds = kindsOf(model)
  const exactGroups = groupRows(exact, EXACT_KINDS)
  const sharedGroups = groupRows(shared.rows, kinds)
  const historyGroups = history?.available ? groupRows(history.rows, kinds) : undefined
  const titleGroups = title ? groupRows(title, kinds) : undefined
  const hitKinds = new Set(
    [...exact, ...shared.rows, ...(history?.rows ?? []), ...(title ?? [])].map((row) => row.kind),
  )
  const noHit = kinds.filter((k) => !hitKinds.has(k))
  const noHitLine = `no hit after all classes: ${noHit.length > 0 ? noHit.join(', ') : 'none'}`
  const ignoredLine = `common-identifier limit: ${model.limit} files (identifiers in more files are ignored); ignored: ${shared.ignored.length > 0 ? shared.ignored.join(', ') : 'none'}`
  if (opts.json) {
    const cap = opts.cap ?? Math.min(fitCap(exactGroups, opts.max / 2), fitCap(sharedGroups, opts.max / 2))
    return {
      output: JSON.stringify(
        {
          target: { type: target.type, name: target.name, path: target.path, line: target.line },
          exact: Object.fromEntries(Object.entries(cutJson(exactGroups, cap)).map(([k, v]) => [k, v.entries])),
          exactCut: Object.fromEntries(
            Object.entries(cutJson(exactGroups, cap)).map(([k, v]) => [k, v.total - v.shown]),
          ),
          shared: Object.fromEntries(Object.entries(cutJson(sharedGroups, cap)).map(([k, v]) => [k, v.entries])),
          sharedCut: Object.fromEntries(
            Object.entries(cutJson(sharedGroups, cap)).map(([k, v]) => [k, v.total - v.shown]),
          ),
          history:
            history ?
              history.available ?
                { rows: history.rows.slice(0, cap * 3), skipped: history.skipped }
              : 'not available'
            : undefined,
          titleWords:
            titleGroups ?
              Object.fromEntries(Object.entries(cutJson(titleGroups, cap)).map(([k, v]) => [k, v.entries]))
            : undefined,
          noHit,
          commonLimit: model.limit,
          ignored: shared.ignored,
        },
        null,
        1,
      ),
      code: 0,
    }
  }
  const render = (cap) =>
    [
      `around ${target.type} "${target.name}" at ${target.path}:${target.line}`,
      'EXACT links (resolved imports, re-exports, same title):',
      ...renderGroups(exactGroups, cap, 'place'),
      'BY SHARED IDENTIFIERS OR SPEC AREA (not exact; shared names in backticks or code, or a file name in the package of the spec):',
      ...renderGroups(sharedGroups, cap, 'place'),
      ...(history ? historyLines(history, historyGroups, cap) : []),
      ...(titleGroups ?
        [
          'BY TITLE WORDS (class title words, not exact; tests with rare words of the title or a scenario):',
          ...renderSparse(titleGroups, cap, 'place'),
        ]
      : []),
      noHitLine,
      ignoredLine,
    ].join('\n')
  return { output: fitOutput(render, opts.max, opts.cap), code: 0 }
}

// ---------- command ----------

const findRoot = (cwd) => {
  let dir = cwd
  for (;;) {
    if (existsSync(join(dir, '.git'))) return dir
    const up = dirname(dir)
    if (up === dir) return cwd
    dir = up
  }
}

export const run = (argv, { cwd = process.cwd() } = {}) => {
  let parsed
  try {
    parsed = parseArgs({
      args: argv,
      allowPositionals: true,
      options: {
        root: { type: 'string' },
        json: { type: 'boolean' },
        max: { type: 'string' },
        cap: { type: 'string' },
        archive: { type: 'boolean' },
        'no-cache': { type: 'boolean' },
        'common-limit': { type: 'string' },
        'history-repo': { type: 'string' },
        at: { type: 'string' },
        top: { type: 'string' },
        'title-cap': { type: 'string' },
      },
    })
  } catch (error) {
    return { output: `${error.message}\n${USAGE}`, code: 2 }
  }
  const { values, positionals } = parsed
  const [command, ...rest] = positionals
  const number = (value, fallback) => (value === undefined ? fallback : Number.parseInt(value, 10))
  const max = number(values.max, DEFAULT_MAX)
  const cap = number(values.cap, undefined)
  const commonLimit = number(values['common-limit'], DEFAULT_COMMON_LIMIT)
  if (
    (command !== 'find' && command !== 'around') ||
    rest.length === 0 ||
    [max, cap ?? 1, commonLimit].some(Number.isNaN)
  )
    return { output: USAGE, code: 2 }
  const root = values.root ?? findRoot(cwd)
  if (!existsSync(root) || !statSync(root).isDirectory()) return { output: `root not found: ${root}`, code: 2 }
  const model = buildMap(root, {
    archive: values.archive,
    cache: !values['no-cache'],
    commonLimit,
    historyRepo: values['history-repo'],
    at: values.at,
  })
  const opts = {
    json: values.json,
    max,
    cap,
    top: number(values.top, undefined),
    titleCap: number(values['title-cap'], DEFAULT_TITLE_CAP),
  }
  if (command === 'find') {
    const terms = rest.flatMap((arg) => arg.split(/\s+/)).filter(Boolean)
    return { output: runFind(model, terms, opts), code: 0, stats: model.stats }
  }
  return { ...runAround(model, rest.join(' ').trim(), opts), stats: model.stats }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const { output, code } = run(process.argv.slice(2))
  console.log(output)
  process.exit(code)
}
