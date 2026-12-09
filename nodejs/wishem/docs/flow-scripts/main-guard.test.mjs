import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { mkdtempSync, readdirSync, readFileSync, rmSync, symlinkSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, sep } from 'node:path'
import { describe, test } from 'node:test'

const here = import.meta.dirname

describe('isMain', () => {
  test('is true for a start by a symlink and false for an import', () => {
    const dir = mkdtempSync(join(tmpdir(), 'main-guard-'))
    try {
      const script = join(dir, 'probe.mjs')
      writeFileSync(
        script,
        `import { isMain } from ${JSON.stringify(join(here, 'main-guard.mjs'))}\nconsole.log(isMain(import.meta.url))\n`,
      )
      const link = join(dir, 'link.mjs')
      symlinkSync(script, link)
      const out = (file) =>
        spawnSync(process.execPath, [file], { encoding: 'utf8', cwd: dir, timeout: 10_000 }).stdout.trim()
      assert.equal(out(script), 'true')
      assert.equal(out(link), 'true')
      const importer = join(dir, 'importer.mjs')
      writeFileSync(importer, `import ${JSON.stringify(script)}\n`)
      assert.equal(out(importer), 'false')
    } finally {
      rmSync(dir, { recursive: true, force: true })
    }
  })
})

describe('the scripts', () => {
  test('no script compares import.meta.url with pathToFileURL(process.argv[1])', () => {
    const bad = readdirSync(here, { recursive: true }).filter(
      (f) =>
        f.endsWith('.mjs') &&
        !f.endsWith('.test.mjs') &&
        !f.split(sep).includes('node_modules') &&
        /pathToFileURL\(\s*(realpathSync\()?process\.argv/.test(readFileSync(join(here, f), 'utf8')),
    )
    assert.deepEqual(bad, [])
  })
})
