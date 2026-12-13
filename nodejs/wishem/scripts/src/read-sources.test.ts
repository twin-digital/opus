// @vitest-environment node
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { loadScripts, loadScriptSet, readScriptDigests } from './node.js'

const FILE = 'ct_11111111-1111-4111-8111-111111111111'
const RESULT = 'ct_22222222-2222-4222-8222-222222222222'
const OWN = 'ct_33333333-3333-4333-8333-333333333333'
const BAR = 'ct_44444444-4444-4444-8444-444444444444'

const FILE_CLASH = 'File: the name is the name of a script that comes with Wishem'
const TYPE_CLASH = 'Mine: the component type has a script that comes with Wishem'

describe('a load with a built-in scripts folder', () => {
  let root = ''
  let builtInScripts = ''
  let folder = ''

  const script = (at: string, name: string, componentType: string, code = 'export default {}\n') => {
    writeFileSync(join(at, `${name}.script.json`), JSON.stringify({ componentType, props: {} }))
    writeFileSync(join(at, `${name}.ts`), code)
  }
  const namesAndTypes = (scripts: readonly { name: string; componentType: string }[]) =>
    scripts.map(({ name, componentType }) => [name, componentType])

  beforeEach(() => {
    // Vitest loads a folder with this name prefix with Node.js (`10-external-scripts.ts`).
    root = mkdtempSync(join(tmpdir(), 'wishem-scripts-load-'))
    builtInScripts = join(root, 'stages')
    folder = join(root, 'scripts')
    mkdirSync(builtInScripts)
    mkdirSync(folder)
    script(builtInScripts, 'File', FILE)
    script(builtInScripts, 'Result', RESULT)
  })

  afterEach(() => {
    rmSync(root, { recursive: true, force: true })
  })

  it('gives the scripts of the two folders', async () => {
    script(folder, 'AppBar', BAR)
    const set = await loadScriptSet(folder, { builtInScripts })
    expect(namesAndTypes(set.scripts)).toEqual([
      ['AppBar', BAR],
      ['File', FILE],
      ['Result', RESULT],
    ])
    expect(Object.keys(set.digests)).toEqual(['AppBar', 'File', 'Result'])
    expect(set.problems).toBeUndefined()
    expect((await loadScripts(folder, { builtInScripts })).map(({ name }) => name)).toEqual([
      'AppBar',
      'File',
      'Result',
    ])
  })

  it('loads no script of the folder with the name or the component type of a built-in script', async () => {
    script(folder, 'File', OWN, "throw new Error('the code of File loads')\n")
    script(folder, 'Mine', RESULT, "throw new Error('the code of Mine loads')\n")
    script(folder, 'AppBar', BAR)
    const set = await loadScriptSet(folder, { builtInScripts })
    expect(set.problems).toEqual([FILE_CLASH, TYPE_CLASH])
    expect(namesAndTypes(set.scripts)).toEqual([
      ['AppBar', BAR],
      ['File', FILE],
      ['Result', RESULT],
    ])
    expect(Object.keys(set.digests)).toEqual(['AppBar', 'File', 'Result'])
  })

  it('holds the built-in scripts in the digest of the set', async () => {
    script(folder, 'AppBar', BAR)
    const before = await loadScriptSet(folder, { builtInScripts })
    script(builtInScripts, 'File', FILE, 'export default { start: () => ({}) }\n')
    const after = await loadScriptSet(folder, { builtInScripts })
    expect(after.digest).not.toBe(before.digest)
    expect(after.digests.File).not.toBe(before.digests.File)
    expect(after.digests.AppBar).toBe(before.digests.AppBar)
    expect((await readScriptDigests(folder, { builtInScripts })).digest).toBe(after.digest)
  })

  it('gives the digests of a load with a clash without an import', async () => {
    script(folder, 'File', OWN)
    script(folder, 'Mine', RESULT)
    const set = await loadScriptSet(folder, { builtInScripts })
    const read = await readScriptDigests(folder, { builtInScripts })
    expect(read).toEqual({ digests: set.digests, digest: set.digest })
  })

  it('gives another digest of the set when a script of the folder starts to clash', async () => {
    const before = await loadScriptSet(folder, { builtInScripts })
    script(folder, 'File', OWN)
    const after = await loadScriptSet(folder, { builtInScripts })
    expect(after.digest).not.toBe(before.digest)
    expect(after.digests).toEqual(before.digests)
  })

  it('loads the folder alone with no built-in folder', async () => {
    script(folder, 'File', FILE)
    const set = await loadScriptSet(folder)
    expect(namesAndTypes(set.scripts)).toEqual([['File', FILE]])
    expect(set.problems).toBeUndefined()
    expect(await readScriptDigests(folder)).toEqual({ digests: set.digests, digest: set.digest })
  })
})
