// @vitest-environment node
import {
  cpSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from 'node:fs'
import { tmpdir } from 'node:os'
import { registerHooks } from 'node:module'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { codeHash } from './index.js'
import { codeDigests, loadScripts, loadScriptSet, readScriptDigests } from './node.js'

const FILE = 'ct_11111111-1111-4111-8111-111111111111'
const RESULT = 'ct_22222222-2222-4222-8222-222222222222'
const OWN = 'ct_33333333-3333-4333-8333-333333333333'
const BAR = 'ct_44444444-4444-4444-8444-444444444444'

const FILE_CLASH = 'File: the name is the name of a script that comes with Wishem'
const TYPE_CLASH = 'Mine: the component type has a script that comes with Wishem'
const STAGES = fileURLToPath(new URL('../../image-pipeline/stages', import.meta.url))
// The names of the stage scripts of Wishem: one sidecar `<name>.script.json` each, in the order of the load.
const stageNames = readdirSync(STAGES)
  .filter((name) => name.endsWith('.script.json'))
  .map((name) => name.slice(0, -'.script.json'.length))
  .sort()
const SCRIPTS_PACKAGE = fileURLToPath(new URL('..', import.meta.url))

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

  it('holds the built-in scripts in the digest of each script, and not in the digest of the set', async () => {
    script(folder, 'AppBar', BAR)
    const before = await loadScriptSet(folder, { builtInScripts })
    script(builtInScripts, 'File', FILE, 'export default { start: () => ({}) }\n')
    const after = await loadScriptSet(folder, { builtInScripts })
    expect(after.digest).toBe(before.digest)
    expect(after.digests.File).not.toBe(before.digests.File)
    expect(after.digests.AppBar).toBe(before.digests.AppBar)
    expect((await readScriptDigests(folder, { builtInScripts })).digest).toBe(after.digest)
  })

  it('gives the digest of the set of the code files of the scripts folder alone', async () => {
    const part: Record<string, string> = {}
    const own = (name: string, componentType: string) => {
      script(folder, name, componentType)
      part[`scripts/${name}.script.json`] = JSON.stringify({ componentType, props: {} })
      part[`scripts/${name}.ts`] = 'export default {}\n'
    }
    own('Widget', OWN)
    expect((await loadScriptSet(folder, { builtInScripts })).digest).toBe(codeDigests(part).digest)
    own('File', BAR)
    const set = await loadScriptSet(folder, { builtInScripts })
    expect(set.problems).toEqual([FILE_CLASH])
    expect(set.digest).toBe(codeDigests(part).digest)
    expect((await readScriptDigests(folder, { builtInScripts })).digest).toBe(set.digest)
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

  it('loads the stage types of a package in a node_modules folder', async () => {
    const scope = join(root, 'node_modules', '@thrashplay')
    const installed = join(scope, 'wishem-image-pipeline', 'stages')
    mkdirSync(scope, { recursive: true })
    cpSync(STAGES, installed, { recursive: true })
    symlinkSync(SCRIPTS_PACKAGE, join(scope, 'wishem-scripts'), 'junction')
    // Vitest resolves the packages of the checkout to their sources. Node.js does not map their `.js` paths to `.ts`.
    const sources = registerHooks({
      resolve: (specifier, context, next) => {
        const { parentURL } = context
        if (specifier.startsWith('.') && specifier.endsWith('.js') && parentURL?.includes('/src/') === true) {
          const target = new URL(specifier.replace(/\.js$/, '.ts'), parentURL)
          if (existsSync(fileURLToPath(target))) {
            return next(target.href, context)
          }
        }
        return next(specifier, context)
      },
    })
    try {
      const set = await loadScriptSet(folder, { builtInScripts: installed })
      expect(set.scripts.map(({ name }) => name)).toEqual(stageNames)
      expect(set.problems).toBeUndefined()
      // The load strips the types under node_modules. The hashes are those of the files.
      const files = readdirSync(installed, { withFileTypes: true }).filter((entry) => entry.isFile())
      const texts = Object.fromEntries(files.map(({ name }) => [name, readFileSync(join(installed, name), 'utf8')]))
      expect(set.scripts.map(({ code }) => code)).toEqual(stageNames.map((name) => codeHash(texts, name)))
      expect(set.digests).toEqual((await readScriptDigests(folder, { builtInScripts: installed })).digests)
    } finally {
      sources.deregister()
    }
  })

  it('loads the folder alone with no built-in folder', async () => {
    script(folder, 'File', FILE)
    const set = await loadScriptSet(folder)
    expect(namesAndTypes(set.scripts)).toEqual([['File', FILE]])
    expect(set.problems).toBeUndefined()
    expect(await readScriptDigests(folder)).toEqual({ digests: set.digests, digest: set.digest })
  })
})
