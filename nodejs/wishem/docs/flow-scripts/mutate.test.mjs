// Usage: node --test mutate.test.mjs
// Each test runs the lister in a temporary git repository.
import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { mkdirSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { test } from 'node:test'
import ts from 'typescript'

const SCRIPT = join(import.meta.dirname, 'mutate.mjs')
const LIST = '.superpowers/break-test/mutations.json'
const SOURCE = `export const f = async (a: number, b?: string, o?: { x: number }): Promise<number> => {
  if (a > 3) return 1
  if (a === 2 && b) {
    cleanup()
    return 2
  }
  const flag = true
  const v = a ? 1 : 2
  const n = o?.x ?? 7
  await g(a, b)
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

const makeRepo = (t, files = { 'pkg/src/a.ts': SOURCE }) => {
  const dir = mkdtempSync(join(tmpdir(), 'mutate-'))
  t.after(() => rmSync(dir, { recursive: true, force: true }))
  spawnSync('git', ['init', '-q'], { cwd: dir })
  const all = { '.gitignore': '.superpowers/\n', ...files }
  for (const [name, text] of Object.entries(all)) {
    mkdirSync(dirname(join(dir, name)), { recursive: true })
    writeFileSync(join(dir, name), text)
  }
  return dir
}

const mutate = (dir, args, cwd = dir) => {
  const r = spawnSync('node', [SCRIPT, ...args], { cwd, encoding: 'utf8' })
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
const syntaxErrors = (text) => ts.transpileModule(text, { reportDiagnostics: true }).diagnostics.length

const treeHash = (dir) => {
  spawnSync('git', ['add', '-A'], { cwd: dir })
  return spawnSync('git', ['write-tree'], { cwd: dir, encoding: 'utf8' }).stdout
}

test('lists each kind, and each mutation is a valid program', (t) => {
  const dir = makeRepo(t)
  const r = mutate(dir, ['pkg/src/a.ts'])
  assert.equal(r.status, 0, r.out)
  const list = readList(dir)
  const has = (kind, snippet) =>
    assert.ok(
      list.some((e) => kindOf(e) === kind && applyEntry(SOURCE, e).includes(snippet)),
      `${kind}: ${snippet}`,
    )
  has('compare', 'if (a >= 3)')
  has('equality', 'a !== 2')
  has('logical', 'a === 2 || b')
  has('negate', 'if (!(a > 3))')
  has('guard', 'if (false)')
  has('early-return', 'if (a > 3) {}')
  has('early-return', '    ;\n  }')
  has('call', '    ;\n    return 2')
  has('call', '  ;\n  try')
  has('boolean', 'const flag = false')
  has('nullish', 'const n = 7\n')
  has('await', '  g(a, b)\n')
  has('finally', 'finally {}')
  has('catch', 'catch {}')
  has('number', 'a > 4')
  has('error-code', "'ENOENT_'")
  assert.ok(!list.some((e) => kindOf(e) === 'optional-arg'))
  for (const e of list) assert.equal(syntaxErrors(applyEntry(SOURCE, e)), 0, e.id)
  assert.match(r.out, /pkg\/src\/a\.ts: \d+ listed .*compare \d+/)
})

test('find is unique, or occurrence names the place; IDs are unique and stable', (t) => {
  const twice = `export const f = (a: number) => {\n  if (a) {\n    g()\n  }\n  if (a) {\n    g()\n  }\n}\n`
  const dir = makeRepo(t, { 'pkg/a.ts': twice })
  mutate(dir, ['pkg/a.ts'])
  const list = readList(dir)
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

test('--max keeps the preferred kinds, in a fixed choice, and prints the number left out', (t) => {
  const dir = makeRepo(t)
  const first = mutate(dir, ['pkg/src/a.ts', '--max', '4'])
  const list = readList(dir)
  assert.equal(list.length, 4)
  assert.ok(list.every((e) => ['guard', 'negate', 'logical', 'nullish', 'equality'].includes(kindOf(e))))
  assert.match(first.out, /\d+ left out/)
  mutate(dir, ['pkg/src/a.ts', '--max', '4', '--force'])
  assert.deepEqual(readList(dir), list)
})

test('--kind keeps only the named kinds', (t) => {
  const dir = makeRepo(t)
  mutate(dir, ['pkg/src/a.ts', '--kind', 'call', '--kind', 'boolean'])
  const kinds = new Set(readList(dir).map(kindOf))
  assert.deepEqual([...kinds].sort(), ['boolean', 'call'])
  assert.equal(mutate(dir, ['pkg/src/a.ts', '--kind', 'nope', '--force']).status, 2)
})

test('the script refuses bad calls and an existing list', (t) => {
  const dir = makeRepo(t, { 'pkg/src/a.ts': SOURCE, 'pkg/src/a.test.ts': 'x', 'pkg/types.d.ts': 'x' })
  const outside = makeRepo(t, { 'b.ts': SOURCE })
  symlinkSync(join(outside, 'b.ts'), join(dir, 'pkg/link.ts'))
  assert.match(mutate(dir, [join(outside, 'b.ts')]).out, /outside the working tree/)
  assert.match(mutate(dir, ['pkg/link.ts']).out, /outside the working tree/)
  assert.match(mutate(dir, ['pkg/src/missing.ts']).out, /does not exist/)
  assert.match(mutate(dir, ['pkg/src/a.test.ts']).out, /test file/)
  assert.match(mutate(dir, ['pkg/src/a.ts', '--out', 'pkg/out.json']).out, /outside \.superpowers/)
  assert.match(mutate(dir, ['pkg/src/a.ts', '--out', '.superpowers/../x.json']).out, /outside \.superpowers/)
  assert.equal(mutate(dir, []).status, 2)
  assert.equal(mutate(dir, ['pkg/src/a.ts']).status, 0)
  const again = mutate(dir, ['pkg/src/a.ts'])
  assert.equal(again.status, 2)
  assert.match(again.out, /exists.*--force/)
  assert.equal(mutate(dir, ['pkg/src/a.ts', '--force']).status, 0)
})

test('the script runs from a sub folder and writes paths relative to the root', (t) => {
  const dir = makeRepo(t)
  assert.equal(mutate(dir, ['src/a.ts'], join(dir, 'pkg')).status, 0)
  assert.ok(readList(dir).every((e) => e.file === 'pkg/src/a.ts'))
})

test('the script changes no source file', (t) => {
  const dir = makeRepo(t)
  const before = treeHash(dir)
  mutate(dir, ['pkg/src/a.ts'])
  mutate(dir, ['pkg/src/a.ts', '--out', 'pkg/x.json'])
  assert.equal(treeHash(dir), before)
})

test('the script does not list mutations that break a type guard, an ok flag, or a catch that ends abruptly', (t) => {
  const text = `export const g = (x: unknown): number => {
  if (typeof x !== 'string') return 0
  try {
    run()
  } catch (e) {
    throw e
  }
  const result = { ok: true, n: 1 }
  return x.length
}
`
  const dir = makeRepo(t, { 'pkg/g.ts': text })
  mutate(dir, ['pkg/g.ts'])
  const lines = readList(dir).map((e) => `${kindOf(e)} ${e.note}`)
  assert.deepEqual(
    lines.filter((l) => /^(guard|negate|equality|early-return|catch|boolean) /.test(l)),
    [],
  )
  assert.ok(lines.some((l) => l.startsWith('call ')))
})
