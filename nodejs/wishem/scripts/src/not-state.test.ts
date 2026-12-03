// @vitest-environment node
import { mkdtempSync, rmSync, symlinkSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { CODE_LIMITS } from '@thrashplay/wishem-core'
import { loadScriptSet, readScriptDigests, readScriptSources } from './node.js'

const COUNTER = 'ct_6af38bd9-a91d-49d9-9370-fa4e6c04769d'

describe('a file of a script that is not state', () => {
  let folder = ''
  let outside = ''

  beforeEach(() => {
    folder = mkdtempSync(join(tmpdir(), 'wishem-scripts-state-'))
    outside = mkdtempSync(join(tmpdir(), 'wishem-scripts-outside-'))
    writeFileSync(join(folder, 'Count.script.json'), JSON.stringify({ componentType: COUNTER, props: {} }))
    writeFileSync(
      join(folder, 'Count.ts'),
      "import { N } from './helper.ts'\nexport default { start: () => ({ n: N }) }\n",
    )
    writeFileSync(join(folder, 'helper.ts'), 'export const N = 1\n')
  })

  afterEach(() => {
    rmSync(folder, { recursive: true, force: true })
    rmSync(outside, { recursive: true, force: true })
  })

  const replaceWithLink = (file: string, text: string) => {
    writeFileSync(join(outside, file), text)
    rmSync(join(folder, file))
    symlinkSync(join(outside, file), join(folder, file))
  }

  it('loads the sample folder', async () => {
    await expect(loadScriptSet(folder)).resolves.toBeDefined()
  })

  it('fails the load when the code file is a symbolic link', async () => {
    replaceWithLink('Count.ts', 'export default { start: () => ({ n: 9 }) }\n')
    await expect(loadScriptSet(folder)).rejects.toThrow(/Count\.ts: .*not a regular file/)
    await expect(readScriptDigests(folder)).rejects.toThrow(/Count\.ts: .*not a regular file/)
    await expect(readScriptSources(folder)).rejects.toThrow(/Count\.ts: .*not a regular file/)
  })

  it('fails the load when the sidecar is a symbolic link', async () => {
    replaceWithLink('Count.script.json', JSON.stringify({ componentType: COUNTER, props: {} }))
    await expect(loadScriptSet(folder)).rejects.toThrow(/Count\.script\.json: .*not a regular file/)
  })

  it('fails the load when a helper is a symbolic link', async () => {
    replaceWithLink('helper.ts', 'export const N = 2\n')
    await expect(loadScriptSet(folder)).rejects.toThrow(/helper\.ts: .*not a regular file/)
    await expect(readScriptSources(folder)).rejects.toThrow(/helper\.ts: .*not a regular file/)
  })

  it('fails the load when a file has more bytes than the limit', async () => {
    writeFileSync(join(folder, 'helper.ts'), `export const N = 1\n// ${'x'.repeat(CODE_LIMITS.fileBytes)}\n`)
    await expect(loadScriptSet(folder)).rejects.toThrow(/helper\.ts: .*more than 262144 bytes/)
  })

  it('loads a file with exactly the limit', async () => {
    const head = 'export const N = 1\n// '
    writeFileSync(join(folder, 'helper.ts'), head + 'x'.repeat(CODE_LIMITS.fileBytes - head.length))
    await expect(loadScriptSet(folder)).resolves.toBeDefined()
  })

  it('fails the load when a file is not UTF-8 text', async () => {
    writeFileSync(join(folder, 'helper.ts'), Buffer.from([0x65, 0xff, 0xfe]))
    await expect(loadScriptSet(folder)).rejects.toThrow(/helper\.ts: .*not UTF-8 text/)
  })

  it('fails the load when a file holds U+0000', async () => {
    writeFileSync(join(folder, 'helper.ts'), 'export const N = 1 // \u0000\n')
    await expect(loadScriptSet(folder)).rejects.toThrow(/helper\.ts: .*not UTF-8 text/)
  })
})
