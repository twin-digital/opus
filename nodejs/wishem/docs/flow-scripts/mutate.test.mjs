// Usage: node --test mutate.test.mjs
// Each test runs the lister in a temporary git repository.
import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import {
  existsSync,
  linkSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
  statSync,
  symlinkSync,
  writeFileSync,
} from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { test } from 'node:test'
import ts from 'typescript'
import { main } from './mutate.mjs'

const SCRIPT = join(import.meta.dirname, 'mutate.mjs')
const LIST = '.superpowers/break-test/mutations.json'
const CLEAN_ENV = Object.fromEntries(Object.entries(process.env).filter(([name]) => !name.startsWith('GIT_')))
const SOURCE = `export const f = async (a: number, b?: string, o?: { x: number }): Promise<number> => {
  if (a > 3) return 1
  if (count(a) === 2 && b) {
    cleanup()
    return 2
  }
  const flag = true
  const v = a > 1 ? 1 : 2
  const n = o?.x ?? 7
  await g(a)
  try {
    g(1, 2)
  } catch {
    h()
  } finally {
    done()
  }
  if (a === 9) throw Object.assign(new Error('x'), { code: 'ENOENT' })
  return flag ? v + n : 0
}
`

const makeDir = (t) => {
  const dir = mkdtempSync(join(tmpdir(), 'mutate-'))
  t.after(() => rmSync(dir, { recursive: true, force: true }))
  return dir
}

const makeRepo = (t, files = { 'pkg/src/a.ts': SOURCE }) => {
  const dir = makeDir(t)
  spawnSync('git', ['init', '-q'], { cwd: dir, env: CLEAN_ENV })
  const all = { '.gitignore': '.superpowers/\n', ...files }
  for (const [name, text] of Object.entries(all)) {
    mkdirSync(dirname(join(dir, name)), { recursive: true })
    writeFileSync(join(dir, name), text)
  }
  return dir
}

const mutate = (dir, args, cwd = dir, env = {}, script = SCRIPT) => {
  const r = spawnSync('node', [script, ...args], { cwd, encoding: 'utf8', env: { ...CLEAN_ENV, ...env } })
  return { status: r.status, out: r.stdout + r.stderr }
}

const readList = (dir, path = LIST) => JSON.parse(readFileSync(join(dir, path), 'utf8'))

/** Applies an entry as the runner does. */
const applyEntry = (text, e) => {
  const hits = []
  for (let i = text.indexOf(e.find); i !== -1; i = text.indexOf(e.find, i + 1)) hits.push(i)
  const at = hits[(e.occurrence ?? 1) - 1]
  assert.ok(at !== undefined, `${e.id}: no place`)
  if (e.occurrence === undefined) assert.equal(hits.length, 1, `${e.id}: find is not unique`)
  return text.slice(0, at) + e.replace + text.slice(at + e.find.length)
}

const kindOf = (e) => e.id.split(':')[1]
const lineOf = (e) => Number(/^line (\d+):/.exec(e.note)[1])
const syntaxErrors = (text) => ts.transpileModule(text, { reportDiagnostics: true }).diagnostics.length

/** Lists one source text and returns the entries. */
const listOf = (t, text, args = [], name = 'pkg/a.ts') => {
  const dir = makeRepo(t, { [name]: text })
  const r = mutate(dir, [name, ...args])
  assert.equal(r.status, 0, r.out)
  return { dir, list: readList(dir), out: r.out }
}

const treeHash = (dir) => {
  spawnSync('git', ['add', '-A'], { cwd: dir, env: CLEAN_ENV })
  return spawnSync('git', ['write-tree'], { cwd: dir, encoding: 'utf8', env: CLEAN_ENV }).stdout
}

test('lists each kind, and each mutation is a valid program', (t) => {
  const { list, out } = listOf(t, SOURCE, [], 'pkg/src/a.ts')
  const has = (kind, snippet) =>
    assert.ok(
      list.some((e) => kindOf(e) === kind && applyEntry(SOURCE, e).includes(snippet)),
      `${kind}: ${snippet}`,
    )
  has('compare', 'if (a >= 3)')
  has('equality', 'count(a) !== 2')
  has('logical', 'count(a) === 2 || b')
  has('negate', 'if (!(a > 3))')
  has('guard', 'if (false)')
  has('early-return', 'if (a > 3) {}')
  has('early-return', '    ;\n  }')
  has('call', '    ;\n    return 2')
  has('call', '  ;\n  try')
  has('boolean', 'const flag = false')
  has('nullish', 'const n = 7\n')
  has('await', '  g(a)\n')
  has('finally', 'finally {}')
  has('catch', 'catch {}')
  has('number', 'a > 4')
  has('error-code', "'ENOENT_'")
  for (const e of list) assert.equal(syntaxErrors(applyEntry(SOURCE, e)), 0, e.id)
  assert.match(out, /pkg\/src\/a\.ts: \d+ listed .*compare \d+/)
})

test('find is unique, or occurrence names the place; IDs are unique and stable', (t) => {
  const twice = `export const f = (a: number) => {\n  if (a > 1) {\n    g()\n  }\n  if (a > 1) {\n    g()\n  }\n}\n`
  const { dir, list } = listOf(t, twice, [], 'pkg/a.ts')
  assert.ok(list.some((e) => e.occurrence === 2))
  for (const e of list) assert.notEqual(applyEntry(twice, e), twice)
  assert.equal(new Set(list.map((e) => e.id)).size, list.length)
  writeFileSync(join(dir, 'pkg/a.ts'), `// top\n// top\n${twice}`)
  mutate(dir, ['pkg/a.ts', '--out', '.superpowers/b.json'])
  assert.deepEqual(
    readList(dir, '.superpowers/b.json').map((e) => e.id),
    list.map((e) => e.id),
  )
})

test('two mutations of one kind on one line have different IDs', (t) => {
  const { list } = listOf(t, 'export const t = (a: number, b: number) => a > 1 || b > 1\n', ['--kind', 'compare'])
  assert.equal(list.length, 2)
  assert.ok(list.every((e) => !/-\d+$/.test(e.id)))
})

test('a file that two names give is listed one time', (t) => {
  const dir = makeRepo(t)
  symlinkSync(join(dir, 'pkg/src/a.ts'), join(dir, 'pkg/alias.ts'))
  const twice = mutate(dir, ['pkg/src/a.ts', 'pkg/src/a.ts', 'pkg/alias.ts'])
  assert.equal(twice.status, 0, twice.out)
  assert.equal(twice.out.match(/pkg\/src\/a\.ts: /g).length, 1)
  const list = readList(dir)
  assert.equal(new Set(list.map((e) => e.id)).size, list.length)
  mutate(dir, ['pkg/src/a.ts', '--force'])
  assert.deepEqual(readList(dir), list)
})

test('the default limit is 90 for each file, and the script prints the number left out', (t) => {
  const text = Array.from({ length: 120 }, (_, i) => `export const n${i} = ${1000 + i}\n`).join('')
  const { list, out } = listOf(t, text)
  assert.equal(list.length, 90)
  assert.match(out, /pkg\/a\.ts: 90 listed \(number 90\); 30 left out/)
})

test('--max takes the kinds in turns, and checks its value', (t) => {
  const text = Array.from(
    { length: 6 },
    (_, i) => `export const f${i} = (a: number) => {\n  if (a > 1) return 5\n}\n`,
  ).join('')
  const { dir, list, out } = listOf(t, text, ['--kind', 'guard', '--kind', 'negate', '--max', '4'])
  assert.deepEqual(list.map(kindOf).sort(), ['guard', 'guard', 'negate', 'negate'])
  assert.deepEqual(listOf(t, text, ['--max', '2']).list.map(kindOf).sort(), ['guard', 'negate'])
  const all = mutate(dir, [
    'pkg/a.ts',
    '--kind',
    'guard',
    '--kind',
    'negate',
    '--force',
    '--out',
    '.superpowers/all.json',
  ])
  const total = Number(/\((\d+) mutations\)/.exec(all.out)[1])
  assert.match(out, new RegExp(`; ${total - 4} left out`))
  for (const bad of ['0', 'x', '1.5', '-1'])
    assert.equal(mutate(dir, ['pkg/a.ts', '--max', bad, '--force']).status, 2, bad)
})

test('within a kind the limit keeps the lowest hashes, in a fixed choice', (t) => {
  const text = Array.from({ length: 8 }, (_, i) => `export const f${i} = (a: number) => (a > ${i} ? 1 : 2)\n`).join('')
  const { dir, list } = listOf(t, text, ['--kind', 'negate', '--max', '3'])
  mutate(dir, ['pkg/a.ts', '--kind', 'negate', '--out', '.superpowers/all.json'])
  const hashOf = (e) => e.id.split(':')[2]
  const lowest = readList(dir, '.superpowers/all.json')
    .sort((a, b) => hashOf(a).localeCompare(hashOf(b)))
    .slice(0, 3)
  assert.deepEqual(list.map((e) => e.id).sort(), lowest.map((e) => e.id).sort())
})

test('--kind keeps only the named kinds', (t) => {
  const { dir, list } = listOf(t, SOURCE, ['--kind', 'call', '--kind', 'boolean'], 'pkg/src/a.ts')
  assert.deepEqual([...new Set(list.map(kindOf))].sort(), ['boolean', 'call'])
  assert.equal(mutate(dir, ['pkg/src/a.ts', '--kind', 'nope', '--force']).status, 2)
})

test('each comparison operator becomes its boundary neighbour', (t) => {
  const text = 'export const c = (a: number) => [a < 1, a <= 2, a > 3, a >= 4]\n'
  const { list } = listOf(t, text, ['--kind', 'compare'])
  const results = list.map((e) => applyEntry(text, e))
  for (const expected of ['a <= 1', 'a < 2', 'a >= 3', 'a > 4'])
    assert.ok(
      results.some((r) => r.includes(expected)),
      expected,
    )
})

test('the script lists a TSX file', (t) => {
  const { list } = listOf(t, "export const C = ({ n }: { n: number }) => <i>{n > 1 ? 'a' : 'b'}</i>\n", [], 'pkg/c.tsx')
  assert.ok(['compare', 'negate'].every((kind) => list.some((e) => kindOf(e) === kind)))
})

test('the script lists a JSX file', (t) => {
  const { list } = listOf(
    t,
    "export const C = ({ n }) => <i>{n > 1 ? 'a' : 'b'}</i>\n",
    ['--kind', 'compare'],
    'pkg/c.jsx',
  )
  assert.equal(list.length, 1)
})

test('the script refuses a source file with a syntax error', (t) => {
  const dir = makeRepo(t, { 'pkg/bad.ts': 'export const = (\n' })
  const r = mutate(dir, ['pkg/bad.ts'])
  assert.equal(r.status, 2)
  assert.match(r.out, /syntax error/)
})

test('a replacement of ?? with an object is in parentheses', (t) => {
  const text = 'export const f = (o?: object) => o ?? {}\n'
  const { list } = listOf(t, text, ['--kind', 'nullish'])
  assert.equal(list.length, 1)
  assert.ok(applyEntry(text, list[0]).includes('=> ({})'))
})

test('the replacement of an error code keeps the escapes of the source', (t) => {
  const text = "export const e = [{ code: 'it\\'s' }, { code: 'a\\\\b' }]\n"
  const { list } = listOf(t, text, ['--kind', 'error-code'])
  assert.deepEqual(list.map((e) => e.replace).sort(), ["'a\\\\b_'", "'it\\'s_'"])
  for (const e of list) assert.equal(syntaxErrors(applyEntry(text, e)), 0, e.id)
})

test('the script lists an await only when its value is not used', (t) => {
  const text = 'export const f = async () => {\n  await g()\n  const x = await h()\n  return await k(x)\n}\n'
  const { list } = listOf(t, text, ['--kind', 'await'])
  assert.deepEqual(list.map(lineOf), [2])
})

const NARROWING_SOURCE = `export const n = (x: unknown, y: unknown, z: unknown, w: unknown, t: unknown): number => {
  if (isFoo(x)) return 1
  if (this.hasBar(y)) return 2
  if (z instanceof Error) return 3
  if ('k' in (w as object)) return 4
  if (typeof t === 'string') return 5
  use(x, y, z, w, t)
  return 0
}
`

test('the script does not list a condition that narrows a type that the code uses after it', (t) => {
  const { list } = listOf(t, NARROWING_SOURCE)
  const lines = list.filter((e) => ['guard', 'negate', 'early-return', 'equality', 'logical'].includes(kindOf(e)))
  assert.deepEqual(
    lines.map((e) => e.note),
    [],
  )
})

const USED_SOURCE = `export const u = (a?: string, b?: string | null, c?: number, o?: { kind: string }, r?: { ok: boolean }, d?: string, e?: string, f?: string, m?: Record<string, string>, k?: string, g?: string): number => {
  if (a === undefined) return 0
  if (b === null) return 0
  if (c === void 0) return 0
  if (null !== b) return 0
  if ('a' === o?.kind) return 0
  if (o?.kind === 'a') return 0
  if (r?.ok) return 0
  if (!d) return 0
  if (e && f) return 0
  if (m?.[k ?? ''] === 'x') return 0
  if ((g)) return 0
  return (a + b + c + o + r + d + e + f + m + k + g).length
}
`

test('the script lists no guard for a narrowing condition on a name that the code uses after it', (t) => {
  const { list } = listOf(t, USED_SOURCE, [
    '--kind',
    'guard',
    '--kind',
    'negate',
    '--kind',
    'equality',
    '--kind',
    'logical',
  ])
  assert.deepEqual(
    list.map((e) => e.note),
    [],
  )
})

const BOUNDARY_SOURCE = `export const b = (a: unknown, c: unknown, o: object, d: string | null, e: boolean | undefined, f: string | boolean, g: unknown): number => {
  if (a === c) return 1
  if (a === 5) return 2
  if (f === '') return 3
  if (Number.isInteger(a)) return 4
  if (Object.hasOwn(o, 'k')) return 5
  if (d === null) return 6
  if (e === undefined) return 7
  if (e === true) return 8
  if (f === 'x') return 9
  if (isRecord(g)) return 10
  return use(a, c, o, d, e, f, g)
}
`

test('the script lists a condition that compares a name with a name, a number, or an empty string, or calls Number or Object', (t) => {
  const { list } = listOf(t, BOUNDARY_SOURCE, ['--kind', 'guard'])
  assert.deepEqual(
    list.map(lineOf).sort((x, y) => x - y),
    [2, 3, 4, 5, 6],
  )
})

const NARROWED_SOURCE = `export const q = (a: string | null, b: string | undefined, c: boolean | undefined, d: 'x' | 'y', g: unknown): number => {
  if (a === null) return 1
  if (b === undefined) return 2
  if (c === true) return 3
  if (d === 'x') return 4
  if (isRecord(g)) return 5
  return use(a, b, c, d, g)
}
`

test('the script does not list a condition that compares a name with null, undefined, true, or a non-empty string', (t) => {
  const { list } = listOf(t, NARROWED_SOURCE, ['--kind', 'guard'])
  assert.deepEqual(list.map(lineOf), [])
})

const FREE_SOURCE = `export const p1 = (a?: string, x = { a: 1 }): number => {
  if (a === undefined) return x.a
  return 0
}
export const p2 = (a?: string | null, b?: number, o?: { kind: string }): number => {
  if (a === null) return 0
  if (b === void 0) return 0
  if (o?.kind === 'a') return 0
  return 1
}
export const p3 = (a?: string, d?: string, e?: string): number => {
  if (!d) return 0
  if (e && a) return 0
  return 2
}
export const p4 = (a?: string): number => {
  if (count(a) > 1) return 0
  if (a) return 0
  return 3
}
`

test('the script lists a condition when the code does not use the narrowed name after it', (t) => {
  const { list } = listOf(t, FREE_SOURCE, ['--kind', 'guard'])
  assert.deepEqual(
    list.map(lineOf).sort((a, b) => a - b),
    [2, 6, 7, 8, 12, 13, 17, 18],
  )
})

test('the script does not list mutations in a log call, a type, an import, or a declaration', (t) => {
  const text = `import data from 'ENOENT'
export { thing } from 'EACCES'
import fs = require('ENOENT')
interface I { 1: string }
type T = 5 | true
declare const D = 3
class A extends mixin(5) {}
console.log(a > 1)
logger.warn(a > 1 ? 1 : 2)
this.log.warn(a > 2)
log(a > 3)
Logger.error(a > 4)
console.error(7)
export const keep = (a: number) => a > 6
export const math = Math.log(8)
export const f = (a: number) => a > 1 ? 2 : 3
`
  const { list } = listOf(t, text)
  assert.deepEqual([...new Set(list.map(lineOf))], [14, 15, 16])
})

test('a call to a log is not removed as a call', (t) => {
  const { list } = listOf(t, 'export const f = () => {\n  console.log(1)\n  save()\n}\n', ['--kind', 'call'])
  assert.deepEqual(list.map(lineOf), [3])
})

test('the script refuses bad calls and an existing list', (t) => {
  const dir = makeRepo(t, {
    'pkg/src/a.ts': SOURCE,
    'pkg/src/a.test.ts': 'x',
    'pkg/types.d.ts': 'x',
    'pkg/types.d.mts': 'x',
    'pkg/types.d.cts': 'x',
    'pkg/node_modules/m/index.ts': 'x',
    'pkg/dist/a.js': 'x',
    'pkg/level.gd': 'x',
    'pkg/Level.cs': 'x',
    'pkg/style.css': 'x',
    'pkg/folder.ts/inner.txt': 'x',
    '.superpowers/x.ts': 'x',
  })
  const outside = makeRepo(t, { 'b.ts': SOURCE })
  symlinkSync(join(outside, 'b.ts'), join(dir, 'pkg/link.ts'))
  const refused = (file, pattern) => assert.match(mutate(dir, [file]).out, pattern, file)
  refused(join(outside, 'b.ts'), /outside the working tree/)
  refused('pkg/link.ts', /outside the working tree/)
  refused('pkg/src/missing.ts', /does not exist/)
  refused('pkg/src/a.test.ts', /test file/)
  for (const file of [
    'pkg/types.d.ts',
    'pkg/types.d.mts',
    'pkg/types.d.cts',
    'pkg/level.gd',
    'pkg/Level.cs',
    'pkg/style.css',
  ])
    refused(file, /not a source file/)
  refused('pkg/node_modules/m/index.ts', /not in a source folder/)
  refused('pkg/dist/a.js', /not in a source folder/)
  refused('pkg/folder.ts', /not a file/)
  refused('.superpowers/x.ts', /not in a source folder/)
  assert.match(mutate(dir, ['pkg/src/a.ts', '--out', 'pkg/out.json']).out, /pkg\/out\.json is outside \.superpowers/)
  assert.match(mutate(dir, ['pkg/src/a.ts', '--out', '.superpowers/../x.json']).out, /x\.json is outside \.superpowers/)
  assert.equal(mutate(dir, []).status, 2)
  assert.equal(mutate(dir, ['pkg/src/a.ts']).status, 0)
  const again = mutate(dir, ['pkg/src/a.ts'])
  assert.equal(again.status, 2)
  assert.match(again.out, /exists.*--force/)
  assert.equal(mutate(dir, ['pkg/src/a.ts', '--force']).status, 0)
})

test('the script refuses an output that is a symbolic link, also a dangling one', (t) => {
  const dir = makeRepo(t)
  const target = join(makeDir(t), 'target.json')
  mkdirSync(join(dir, '.superpowers/break-test'), { recursive: true })
  symlinkSync(target, join(dir, LIST))
  for (const extra of [[], ['--force']]) {
    const r = mutate(dir, ['pkg/src/a.ts', ...extra])
    assert.equal(r.status, 2, r.out)
    assert.match(r.out, /mutations\.json is a symbolic link/)
    assert.equal(existsSync(target), false)
  }
  writeFileSync(target, 'keep')
  assert.equal(mutate(dir, ['pkg/src/a.ts', '--force']).status, 2)
  assert.equal(readFileSync(target, 'utf8'), 'keep')
})

test('the script refuses an output with a second hard link', (t) => {
  const dir = makeRepo(t)
  mkdirSync(join(dir, '.superpowers/break-test'), { recursive: true })
  writeFileSync(join(dir, LIST), 'old')
  linkSync(join(dir, LIST), join(dir, '.superpowers/other.txt'))
  const r = mutate(dir, ['pkg/src/a.ts', '--force'])
  assert.equal(r.status, 2)
  assert.match(r.out, /more than one hard link/)
  assert.equal(readFileSync(join(dir, '.superpowers/other.txt'), 'utf8'), 'old')
})

test('the script refuses an output in a folder that is a link, a file, or the output itself a folder', (t) => {
  const dir = makeRepo(t)
  const elsewhere = makeDir(t)
  symlinkSync(elsewhere, join(dir, '.superpowers'))
  const first = mutate(dir, ['pkg/src/a.ts'])
  assert.equal(first.status, 2)
  assert.match(first.out, /\.superpowers is a symbolic link/)
  assert.doesNotMatch(first.out, /undefined/)
  rmSync(join(dir, '.superpowers'))
  mkdirSync(join(dir, '.superpowers'))
  symlinkSync(elsewhere, join(dir, '.superpowers/break-test'))
  assert.match(mutate(dir, ['pkg/src/a.ts']).out, /break-test is a symbolic link/)
  rmSync(join(dir, '.superpowers/break-test'))
  writeFileSync(join(dir, '.superpowers/break-test'), 'x')
  assert.match(mutate(dir, ['pkg/src/a.ts']).out, /break-test is not a folder/)
  rmSync(join(dir, '.superpowers/break-test'))
  mkdirSync(join(dir, '.superpowers/dir.json'))
  assert.match(mutate(dir, ['pkg/src/a.ts', '--out', '.superpowers/dir.json', '--force']).out, /not a file/)
  assert.deepEqual(readdirSync(elsewhere), [])
})

test('the script refuses each file name of the runner', (t) => {
  const dir = makeRepo(t)
  for (const name of ['state.json', 'results.jsonl', 'current.json', 'run.pid', 'output', 'output/A.log']) {
    const r = mutate(dir, ['pkg/src/a.ts', '--out', `.superpowers/break-test/${name}`, '--force'])
    assert.equal(r.status, 2, name)
    assert.match(r.out, /file of the runner/, name)
  }
  assert.match(mutate(dir, ['pkg/src/a.ts', '--out', '.superpowers']).out, /outside \.superpowers/)
  assert.equal(existsSync(join(dir, '.superpowers')), false)
  const folder = mutate(dir, ['pkg/src/a.ts', '--out', '.superpowers/break-test'])
  assert.equal(folder.status, 2)
  assert.match(folder.out, /file of the runner/)
  assert.equal(existsSync(join(dir, '.superpowers')), false)
  const empty = mutate(dir, ['pkg/src/a.ts', '--out', ''])
  assert.equal(empty.status, 2)
  assert.match(empty.out, /--out needs a path/)
  assert.equal(existsSync(join(dir, '.superpowers')), false)
  assert.equal(mutate(dir, ['pkg/src/a.ts', '--out', '.superpowers/break-test/other.json']).status, 0)
  assert.equal(mutate(dir, ['pkg/src/a.ts', '--out', '.superpowers/state.json']).status, 0)
})

test('the script writes a new file in the same folder and leaves no temporary file', (t) => {
  const dir = makeRepo(t)
  assert.equal(mutate(dir, ['pkg/src/a.ts']).status, 0)
  const before = statSync(join(dir, LIST)).ino
  assert.equal(mutate(dir, ['pkg/src/a.ts', '--force']).status, 0)
  assert.notEqual(statSync(join(dir, LIST)).ino, before)
  assert.deepEqual(readdirSync(join(dir, '.superpowers/break-test')), ['mutations.json'])
})

test('the script does not write through a link at the name of its temporary file', (t) => {
  const dir = makeRepo(t)
  const target = join(makeDir(t), 'target.json')
  mkdirSync(join(dir, '.superpowers/break-test'), { recursive: true })
  symlinkSync(target, join(dir, `${LIST}.${process.pid}.tmp`))
  const previous = process.cwd()
  process.chdir(dir)
  t.after(() => process.chdir(previous))
  assert.throws(() => main(['pkg/src/a.ts'], dir, () => {}), /EEXIST/)
  assert.equal(existsSync(target), false)
  assert.equal(existsSync(join(dir, LIST)), false)
})

test('the script ignores the GIT_* variables of its environment', (t) => {
  const dir = makeRepo(t)
  const other = makeRepo(t, { 'x.ts': 'export const x = 1\n' })
  const env = { GIT_DIR: join(other, '.git'), GIT_WORK_TREE: other, GIT_INDEX_FILE: join(other, '.git/index') }
  const r = mutate(dir, ['src/a.ts'], join(dir, 'pkg'), env)
  assert.equal(r.status, 0, r.out)
  assert.ok(existsSync(join(dir, LIST)))
  assert.equal(existsSync(join(other, '.superpowers')), false)
  assert.equal(existsSync(join(dir, 'pkg/.superpowers')), false)
})

test('the script runs from a sub folder and writes paths relative to the root', (t) => {
  const dir = makeRepo(t)
  assert.equal(mutate(dir, ['src/a.ts'], join(dir, 'pkg')).status, 0)
  assert.ok(readList(dir).every((e) => e.file === 'pkg/src/a.ts'))
  assert.equal(mutate(dir, ['src/a.ts', '--out', '../.superpowers/b.json'], join(dir, 'pkg')).status, 0)
  assert.ok(existsSync(join(dir, '.superpowers/b.json')))
})

test('the script runs from a folder that a link names', (t) => {
  const dir = makeRepo(t)
  const link = join(makeDir(t), 'link')
  symlinkSync(dir, link)
  const lines = []
  assert.equal(
    main(['pkg/src/a.ts', '--out', '.superpowers/b.json'], link, (line) => lines.push(line)),
    0,
  )
  assert.ok(existsSync(join(dir, '.superpowers/b.json')))
})

test('the script prints its result when a link names the script', (t) => {
  const dir = makeRepo(t)
  const link = join(makeDir(t), 'mutate-link.mjs')
  symlinkSync(SCRIPT, link)
  const r = mutate(dir, ['pkg/src/a.ts'], dir, {}, link)
  assert.equal(r.status, 0, r.out)
  assert.match(r.out, /list: \.superpowers\/break-test\/mutations\.json/)
})

test('the script changes no source file', (t) => {
  const dir = makeRepo(t)
  const before = treeHash(dir)
  mutate(dir, ['pkg/src/a.ts'])
  mutate(dir, ['pkg/src/a.ts', '--out', 'pkg/x.json'])
  assert.equal(treeHash(dir), before)
})

test('the script does not list mutations that break an ok flag, or a catch that ends abruptly', (t) => {
  const text = `export const g = (x: string): number => {
  try {
    run()
  } catch (e) {
    throw e
  }
  const result = { ok: true, n: 1 }
  return x.length
}
`
  const { list } = listOf(t, text, [], 'pkg/g.ts')
  const lines = list.map((e) => `${kindOf(e)} ${e.note}`)
  assert.deepEqual(
    lines.filter((l) => /^(guard|negate|equality|early-return|catch|boolean) /.test(l)),
    [],
  )
  assert.ok(lines.some((l) => l.startsWith('call ')))
})
