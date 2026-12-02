// @vitest-environment node
import { createHash } from 'node:crypto'
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { readScriptDigests } from './node.js'

describe('readScriptDigests', () => {
  let folder = ''
  const write = (file: string, text: string) => {
    writeFileSync(join(folder, file), text)
  }
  const script = (name: string, code = 'export default {}\n') => {
    write(`${name}.script.json`, JSON.stringify({ componentType: `ct_${name}`, props: {} }))
    write(`${name}.ts`, code)
  }

  beforeEach(() => {
    folder = mkdtempSync(join(tmpdir(), 'wishem-scripts-load-'))
  })

  afterEach(() => {
    rmSync(folder, { recursive: true, force: true })
  })

  it('gives one digest for each script and one for the set', async () => {
    script('Count')
    script('Color')
    const { digests, digest } = await readScriptDigests(folder)
    expect(Object.keys(digests)).toEqual(['Color', 'Count'])
    expect(digests.Color).toMatch(/^[0-9a-f]{64}$/)
    expect(digests.Color).not.toBe(digests.Count)
    expect(digest).toMatch(/^[0-9a-f]{64}$/)
  })

  it('gives the digest of the set as the SHA-256 of the lines name:digest', async () => {
    script('Count')
    script('Color')
    const { digests, digest } = await readScriptDigests(folder)
    const lines = ['Color', 'Count'].map((name) => `${name}:${digests[name]}\n`).join('')
    expect(digest).toBe(createHash('sha256').update(lines).digest('hex'))
  })

  it('gives different digests when a byte moves from the name of a helper file to its content', async () => {
    script('Count')
    write('foo.json', 'bar')
    const first = await readScriptDigests(folder)
    rmSync(join(folder, 'foo.json'))
    write('foo.jsonb', 'ar')
    expect((await readScriptDigests(folder)).digests.Count).not.toBe(first.digests.Count)
  })

  it('gives equal digests for equal files', async () => {
    script('Count')
    expect(await readScriptDigests(folder)).toEqual(await readScriptDigests(folder))
  })

  it('changes the digest of a script and of the set with its code file', async () => {
    script('Count')
    script('Color')
    const before = await readScriptDigests(folder)
    script('Count', 'export default { start: () => undefined }\n')
    const after = await readScriptDigests(folder)
    expect(after.digests.Count).not.toBe(before.digests.Count)
    expect(after.digests.Color).toBe(before.digests.Color)
    expect(after.digest).not.toBe(before.digest)
  })

  it('changes the digest of a script with its sidecar', async () => {
    script('Count')
    const before = await readScriptDigests(folder)
    write('Count.script.json', JSON.stringify({ componentType: 'ct_other', props: {} }))
    expect((await readScriptDigests(folder)).digests.Count).not.toBe(before.digests.Count)
  })

  it('changes each digest with a helper file', async () => {
    script('Count')
    script('Color')
    write('colors.ts', 'export const COLORS = []\n')
    const before = await readScriptDigests(folder)
    write('colors.ts', 'export const COLORS = [1]\n')
    const after = await readScriptDigests(folder)
    expect(after.digests.Count).not.toBe(before.digests.Count)
    expect(after.digests.Color).not.toBe(before.digests.Color)
  })

  it('changes each digest with a helper file that is a JSON file', async () => {
    script('Count')
    write('table.json', '[1]')
    const before = await readScriptDigests(folder)
    write('table.json', '[2]')
    expect((await readScriptDigests(folder)).digests.Count).not.toBe(before.digests.Count)
  })

  it('changes each digest with a new helper file', async () => {
    script('Count')
    const before = await readScriptDigests(folder)
    write('colors.ts', 'export const COLORS = []\n')
    expect((await readScriptDigests(folder)).digests.Count).not.toBe(before.digests.Count)
  })

  it('changes no digest with a file in a sub-folder', async () => {
    script('Count')
    mkdirSync(join(folder, 'sub'))
    const before = await readScriptDigests(folder)
    writeFileSync(join(folder, 'sub', 'x.ts'), 'export const x = 1\n')
    expect(await readScriptDigests(folder)).toEqual(before)
  })

  it('changes no digest with a generated file or a test file', async () => {
    script('Count')
    const before = await readScriptDigests(folder)
    write('Count.script.gen.ts', 'export type Props = {}\n')
    write('Count.test.ts', 'export {}\n')
    expect(await readScriptDigests(folder)).toEqual(before)
  })

  it('changes no digest with a file that is not a code file', async () => {
    script('Count')
    const before = await readScriptDigests(folder)
    for (const name of ['Count.ts~', '.Count.ts.swp', '4913', 'notes.md', '.Count.ts.1a2b3c4d.tmp']) {
      write(name, 'x')
    }
    expect(await readScriptDigests(folder)).toEqual(before)
  })

  it('changes each digest with a helper file named colors.gen.ts', async () => {
    script('Count')
    const before = await readScriptDigests(folder)
    write('colors.gen.ts', 'export const COLORS = []\n')
    expect((await readScriptDigests(folder)).digests.Count).not.toBe(before.digests.Count)
  })

  it('imports no file', async () => {
    script('Count', 'throw new Error("the code file loads")\n')
    write('colors.ts', 'throw new Error("a helper file loads")\n')
    const { digests } = await readScriptDigests(folder)
    expect(Object.keys(digests)).toEqual(['Count'])
  })
})
