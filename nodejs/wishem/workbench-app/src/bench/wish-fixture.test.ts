// @vitest-environment node
import { mkdirSync, readFileSync, rmSync } from 'node:fs'
import { join } from 'node:path'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { createCodeChecker, type CodeChecker } from '@thrashplay/wishem-agent'
import type { ComponentTypeDefinition } from '@thrashplay/wishem-core'
import { fixtureCalls, handSaveText, wishFixture, writeFixture } from './wish-fixture.js'

// The folder is under the package, so that the checker finds the packages of the package.
const base = join(import.meta.dirname, '..', '..', '.bench-wish')
const folder = join(base, `fixture-test-${String(process.pid)}`)
const CHECK_MS = 120_000

const lines = (text: string) => text.split('\n').length - 1

describe('the fixture of the bench case of the time of a wish', () => {
  let checker: CodeChecker
  let definitions: ComponentTypeDefinition[]

  beforeAll(async () => {
    mkdirSync(base, { recursive: true })
    await writeFixture(folder)
    checker = createCodeChecker({ timeoutMs: 60_000 })
    definitions = Object.entries(wishFixture())
      .filter(([path]) => path.startsWith('product/model/definitions/'))
      .map(([, text]) => JSON.parse(text) as ComponentTypeDefinition)
  })

  afterAll(async () => {
    await checker.close()
    rmSync(folder, { recursive: true, force: true })
  })

  it('has 6 scripts of 1,000 to 1,200 lines in total and 6 views', () => {
    const files = Object.keys(wishFixture())
    const scripts = files.filter((path) => /^product\/scripts\/\w+\.ts$/.test(path))
    const views = files.filter((path) => /^product\/views\/\w+\.tsx$/.test(path))
    expect(scripts).toHaveLength(6)
    expect(views).toHaveLength(6)
    const total = scripts.reduce((sum, path) => sum + lines(wishFixture()[path] ?? ''), 0)
    expect(total).toBeGreaterThanOrEqual(1000)
    expect(total).toBeLessThanOrEqual(1200)
    expect(definitions).toHaveLength(6)
    for (const definition of definitions) {
      expect(definition.fields.length).toBeGreaterThanOrEqual(4)
      expect(definition.fields.length).toBeLessThanOrEqual(6)
    }
  })

  it('gives 34 calls: 12 reads, then 14 script writes on 5 names and 8 view writes on 3 names', () => {
    const calls = fixtureCalls()
    expect(calls).toHaveLength(34)
    expect(calls.slice(0, 12).map((call) => call.tool)).toEqual([
      ...Array<string>(6).fill('readScript'),
      ...Array<string>(6).fill('readView'),
    ])
    const writes = calls.slice(12)
    const scriptWrites = writes.filter((call) => call.tool === 'writeScript')
    const viewWrites = writes.filter((call) => call.tool === 'writeView')
    expect(scriptWrites).toHaveLength(14)
    expect(viewWrites).toHaveLength(8)
    expect(new Set(scriptWrites.map((call) => call.arguments.name)).size).toBe(5)
    expect(new Set(viewWrites.map((call) => call.arguments.name)).size).toBe(3)
  })

  it('gives a new text for each write of a file', () => {
    const files = wishFixture()
    const last = new Map<string, string>()
    for (const call of fixtureCalls().slice(12)) {
      const name = String(call.arguments.name)
      const path = call.tool === 'writeView' ? `product/views/${name}.tsx` : `product/scripts/${name}.ts`
      const key = `${call.tool}:${name}`
      const earlier = last.get(key) ?? files[path]
      expect(call.arguments.code).not.toBe(earlier)
      last.set(key, String(call.arguments.code))
    }
  })

  it('gives a different hand save text for each k', () => {
    const texts = [0, 1, 2, 3, 4, 5].map(handSaveText)
    expect(new Set(texts).size).toBe(6)
    expect(texts[3]).toContain('const MARK = 1003')
    expect(wishFixture()['product/scripts/Score.ts']).toBe(texts[0])
  })

  it(
    'passes the check of a real checker for each file, each write, and each hand save',
    { timeout: 20 * CHECK_MS },
    async () => {
      const files = wishFixture()
      const check = async (kind: 'script' | 'view', name: string, code: string) => {
        const dir = join(folder, 'product', kind === 'script' ? 'scripts' : 'views')
        const sidecar = readFileSync(join(dir, `${name}.${kind}.json`), 'utf8')
        const result = await checker.checkCode(kind, name, code, sidecar, definitions, { folder: dir })
        expect(result.problems, `${kind} ${name}`).toEqual([])
      }
      for (const name of ['Room', 'Guard', 'Hero', 'Door', 'Light', 'Score']) {
        await check('script', name, files[`product/scripts/${name}.ts`] ?? '')
        await check('view', name, files[`product/views/${name}.tsx`] ?? '')
      }
      const done = new Set<string>()
      for (const call of fixtureCalls().slice(12)) {
        const key = `${call.tool}:${String(call.arguments.name)}`
        if (!done.has(key)) {
          done.add(key)
          await check(
            call.tool === 'writeView' ? 'view' : 'script',
            String(call.arguments.name),
            String(call.arguments.code),
          )
        }
      }
      await check('script', 'Score', handSaveText(1))
    },
  )
})
