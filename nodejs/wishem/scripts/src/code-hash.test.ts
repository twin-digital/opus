// @vitest-environment node
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { codeHash } from './index.js'
import { loadScriptSet } from './node.js'

const sidecar = (type: string) => JSON.stringify({ componentType: `ct_${type}`, props: {} })

const FILES: Readonly<Record<string, string>> = {
  'Flip.script.json': sidecar('flip'),
  'Flip.ts': "import { W } from './pixels.ts'\nexport default { start: () => ({ w: W }) }\n",
  'Turn.script.json': sidecar('turn'),
  'Turn.ts': 'export default {}\n',
  'pixels.ts': 'export const W = 1\n',
}

const changed = (file: string) => ({ ...FILES, [file]: `${FILES[file]} ` })

describe('codeHash', () => {
  it('gives fnv1a64- and 16 lowercase hexadecimal digits', () => {
    expect(codeHash(FILES, 'Flip')).toMatch(/^fnv1a64-[0-9a-f]{16}$/)
  })

  it.each(['Flip.ts', 'Flip.script.json'])('changes with one character of %s, only for its script', (file) => {
    expect(codeHash(changed(file), 'Flip')).not.toBe(codeHash(FILES, 'Flip'))
    expect(codeHash(changed(file), 'Turn')).toBe(codeHash(FILES, 'Turn'))
  })

  it('changes each script of the folder with a helper file', () => {
    for (const script of ['Flip', 'Turn']) {
      expect(codeHash(changed('pixels.ts'), script)).not.toBe(codeHash(FILES, script))
    }
  })

  it('changes with the name of a helper file, and does not change with the order of the record', () => {
    const { 'pixels.ts': text, ...rest } = FILES
    expect(codeHash({ ...rest, 'other.ts': text }, 'Flip')).not.toBe(codeHash(FILES, 'Flip'))
    expect(codeHash(Object.fromEntries(Object.entries(FILES).reverse()), 'Flip')).toBe(codeHash(FILES, 'Flip'))
  })

  it('does not count a file whose name is not a code file name of a script', () => {
    const files = { ...FILES, 'Flip.script.gen.ts': 'x', 'Flip.test.ts': 'x', 'notes.md': 'x' }
    expect(codeHash(files, 'Flip')).toBe(codeHash(FILES, 'Flip'))
  })

  it('separates the name of a file from its text', () => {
    expect(codeHash({ 'a.js': 'on' }, 'Flip')).not.toBe(codeHash({ 'a.json': '' }, 'Flip'))
  })
})

describe('the code of a loaded script', () => {
  let folder = ''
  let builtIn = ''
  const write = (into: string, files: Readonly<Record<string, string>>) => {
    for (const [file, text] of Object.entries(files)) {
      writeFileSync(join(into, file), text)
    }
  }
  const OWN = { 'Own.script.json': sidecar('own'), 'Own.ts': 'export default {}\n' }

  beforeEach(() => {
    folder = mkdtempSync(join(tmpdir(), 'wishem-scripts-code-'))
    builtIn = mkdtempSync(join(tmpdir(), 'wishem-scripts-code-'))
  })

  afterEach(() => {
    rmSync(folder, { recursive: true, force: true })
    rmSync(builtIn, { recursive: true, force: true })
  })

  it('is the value of a reader for the texts of the same files', async () => {
    write(folder, FILES)

    const { scripts } = await loadScriptSet(folder)

    expect(scripts.map(({ name, code }) => [name, code])).toEqual([
      ['Flip', codeHash(FILES, 'Flip')],
      ['Turn', codeHash(FILES, 'Turn')],
    ])
  })

  it('takes the helper files of the folder of its script, also with a second folder', async () => {
    write(folder, OWN)
    write(builtIn, FILES)

    const { scripts } = await loadScriptSet(folder, { builtInScripts: builtIn })

    expect(scripts.map(({ name, code }) => [name, code])).toEqual([
      ['Flip', codeHash(FILES, 'Flip')],
      ['Own', codeHash(OWN, 'Own')],
      ['Turn', codeHash(FILES, 'Turn')],
    ])
  })
})
