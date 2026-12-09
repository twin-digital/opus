// @vitest-environment node
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import type { CodePart } from '@thrashplay/wishem-core'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { codeDigests, digestScriptFiles, readScriptDigests } from './node.js'

const sidecar = (name: string): string => JSON.stringify({ componentType: `ct_${name}`, props: {} })

describe('the digests of texts', () => {
  let folder = ''

  /**
   * Writes the files, and gives the `scripts/` part with the same texts.
   */
  const setup = (files: Record<string, string>): CodePart => {
    const part: Record<string, string> = {}
    for (const [name, content] of Object.entries(files)) {
      writeFileSync(join(folder, name), content)
      part[`scripts/${name}`] = content
    }
    return part
  }

  const count = { 'Count.script.json': sidecar('Count'), 'Count.ts': 'export default {}\n' }

  beforeEach(() => {
    folder = mkdtempSync(join(tmpdir(), 'wishem-scripts-text-'))
  })

  afterEach(() => {
    rmSync(folder, { recursive: true, force: true })
  })

  it('equal the digests of a folder with two scripts, a helper, a generated file, a test file, and a .md', async () => {
    const part = setup({
      ...count,
      'Color.script.json': sidecar('Color'),
      'Color.ts': 'export default { a: 1 }\n',
      'colors.gen.ts': 'export const COLORS = []\n',
      'Count.script.gen.ts': 'export type Props = {}\n',
      'Count.test.ts': 'export {}\n',
      'notes.md': '# notes\n',
    })
    const expected = await readScriptDigests(folder)
    expect(codeDigests(part)).toEqual(expected)
    expect(codeDigests({ ...part, 'views/Other.tsx': 'x' })).toEqual(expected)
    const files = Object.fromEntries(Object.entries(part).map(([path, text]) => [path.slice('scripts/'.length), text]))
    expect(digestScriptFiles(files)).toEqual(expected)
  })

  it('change with a helper file named colors.gen.ts', () => {
    expect(digestScriptFiles({ ...count, 'colors.gen.ts': 'a' }).digests.Count).not.toBe(
      digestScriptFiles(count).digests.Count,
    )
  })

  it('ignore a name that is not a code file name', () => {
    const extra = { ...count, 'notes.md': 'x', 'Count.ts~': 'x', 'sub/a.ts': 'x', 'Count.test.ts': 'x' }
    expect(digestScriptFiles(extra)).toEqual(digestScriptFiles(count))
  })

  it('give no digest for code files with no sidecar and for a part with no scripts entry', async () => {
    const part = setup({ 'Count.ts': 'export default {}\n', 'colors.ts': 'export {}\n' })
    expect(codeDigests(part)).toEqual(await readScriptDigests(folder))
    expect(codeDigests(part).digests).toEqual({})
    expect(codeDigests({ 'views/a.tsx': 'x' }).digests).toEqual({})
    expect(codeDigests({})).toEqual(digestScriptFiles({}))
  })

  it('equal the digests of a folder for a byte order mark, \\r\\n, and a multi-byte text', async () => {
    const part = setup({
      ...count,
      'Count.ts': '\uFEFFexport default {}\r\n',
      'text.json': '["héllo 世界 😀"]\r\n',
    })
    expect(codeDigests(part)).toEqual(await readScriptDigests(folder))
  })

  it('equal the digests of a folder for a script with a sidecar and no code file', async () => {
    const part = setup({ 'Count.script.json': sidecar('Count'), 'colors.ts': 'export {}\n' })
    const expected = await readScriptDigests(folder)
    expect(Object.keys(expected.digests)).toEqual(['Count'])
    expect(codeDigests(part)).toEqual(expected)
    const files = Object.fromEntries(Object.entries(part).map(([path, text]) => [path.slice('scripts/'.length), text]))
    expect(digestScriptFiles(files)).toEqual(expected)
  })

  it('ignore an entry of tests/, also a name that is a script file name in another role', () => {
    const part: Record<string, string> = {
      'scripts/Count.script.json': sidecar('Count'),
      'scripts/Count.ts': 'export default {}\n',
    }
    const expected = codeDigests(part)
    expect(codeDigests({ ...part, 'tests/count-adds-one.playtest.json': '{"rule":"x"}\n' })).toEqual(expected)
    expect(codeDigests({ ...part, 'tests/count-adds-one.playtest.json': '{"rule":"y"}\n' })).toEqual(expected)
  })

  it('hash a Uint8Array like the text with the same bytes', () => {
    const text = '\uFEFFexport default {}\r\n世'
    expect(digestScriptFiles({ ...count, 'Count.ts': new TextEncoder().encode(text) })).toEqual(
      digestScriptFiles({ ...count, 'Count.ts': text }),
    )
  })

  it('change the digest of its script and of the set with a changed text, and no other digest', () => {
    const part: Record<string, string> = {
      'scripts/Count.script.json': sidecar('Count'),
      'scripts/Count.ts': 'export default {}\n',
      'scripts/Color.script.json': sidecar('Color'),
      'scripts/Color.ts': 'export default { a: 1 }\n',
    }
    const before = codeDigests(part)
    const after = codeDigests({ ...part, 'scripts/Count.ts': 'export default { b: 2 }\n' })
    expect(after.digests.Count).not.toBe(before.digests.Count)
    expect(after.digests.Color).toBe(before.digests.Color)
    expect(after.digest).not.toBe(before.digest)
  })
})
