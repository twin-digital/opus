// @vitest-environment node
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { ScriptError } from './index.js'
import { loadScripts, loadScriptSet, readScriptDigests, readScriptSources } from './node.js'
import { nextLoadToken } from './read-sources.js'

const COUNTER = 'ct_6af38bd9-a91d-49d9-9370-fa4e6c04769d'
const COLOR = 'ct_d85ac719-7dd0-45d8-bf98-0da9e6ab0512'
const COUNT_FIELD = 'fld_ef085a2e-22ef-4409-bac4-9cd5648d0705'
const COLOR_FIELD = 'fld_694d6cb2-97e8-444e-961e-aa76744837fb'

describe('the loader of the scripts of a folder', () => {
  let folder = ''

  const write = (file: string, text: string) => {
    writeFileSync(join(folder, file), text)
  }
  const sidecar = (name: string, componentType: string, props: Record<string, string> | undefined) => {
    write(`${name}.script.json`, JSON.stringify(props === undefined ? { componentType } : { componentType, props }))
  }
  const script = (name: string, componentType: string, field: string, prop: string, code?: string) => {
    sidecar(name, componentType, { [prop]: field })
    write(`${name}.ts`, code ?? `export default { start: () => ({ ${prop}: '${name}' }) }\n`)
  }
  const failure = async (action: () => Promise<unknown>) => {
    const error = await action().then(
      () => undefined,
      (caught: unknown) => caught,
    )
    expect(error).toBeInstanceOf(ScriptError)
    return (error as ScriptError).message
  }

  beforeEach(() => {
    // Vitest loads a folder with this name prefix with Node.js (`10-external-scripts.ts`).
    folder = mkdtempSync(join(tmpdir(), 'wishem-scripts-load-'))
  })

  afterEach(() => {
    rmSync(folder, { recursive: true, force: true })
  })

  it('gives the scripts in the order of their names', async () => {
    script('Count', COUNTER, COUNT_FIELD, 'count')
    script('Color', COLOR, COLOR_FIELD, 'color')
    const scripts = await loadScripts(folder)
    expect(scripts.map(({ name, componentType, props }) => ({ name, componentType, props }))).toEqual([
      { name: 'Color', componentType: COLOR, props: { color: COLOR_FIELD } },
      { name: 'Count', componentType: COUNTER, props: { count: COUNT_FIELD } },
    ])
    expect(Object.keys(scripts[0].handlers)).toEqual(['start'])
  })

  it('gives the sources with the module of each code file', async () => {
    script('Count', COUNTER, COUNT_FIELD, 'count')
    const sources = await readScriptSources(folder)
    expect(sources.map(({ name, sidecar: value }) => ({ name, value }))).toEqual([
      { name: 'Count', value: { componentType: COUNTER, props: { count: COUNT_FIELD } } },
    ])
    expect(Object.keys((sources[0].code as { default: object }).default)).toEqual(['start'])
  })

  it('gives no script for an empty folder', async () => {
    expect(await loadScripts(folder)).toEqual([])
  })

  it('fails for a sidecar with no code file', async () => {
    sidecar('Flicker', COLOR, { color: COLOR_FIELD })
    expect(await failure(() => loadScripts(folder))).toBe('Flicker.script.json: the script has no code file Flicker.ts')
  })

  it('gives one script for a folder with a helper file, a generated file, and a test file', async () => {
    script('Count', COUNTER, COUNT_FIELD, 'count')
    write('Count.script.gen.ts', 'this is not code\n')
    write('Count.test.ts', 'throw new Error("a test file loads")\n')
    write('colors.ts', 'throw new Error("a helper file loads")\n')
    const scripts = await loadScripts(folder)
    expect(scripts.map(({ name }) => name)).toEqual(['Count'])
  })

  it('loads no script for a sidecar with a name that is not a code file name', async () => {
    script('Count', COUNTER, COUNT_FIELD, 'count')
    write('.Flicker.script.json', JSON.stringify({ componentType: COLOR, props: {} }))
    expect((await loadScripts(folder)).map(({ name }) => name)).toEqual(['Count'])
  })

  it('loads a value of a helper file with a .ts path', async () => {
    sidecar('Color', COLOR, { color: COLOR_FIELD })
    write('colors.ts', "export const COLORS: string[] = ['#1d4ed8', '#b91c1c']\n")
    write('Color.ts', "import { COLORS } from './colors.ts'\nexport default { start: () => ({ color: COLORS[1] }) }\n")
    const [color] = await loadScripts(folder)
    const handler = color.handlers.start as () => unknown
    expect(handler()).toEqual({ color: '#b91c1c' })
  })

  it('fails for a value of a helper file with a .js path', async () => {
    sidecar('Color', COLOR, { color: COLOR_FIELD })
    write('colors.ts', "export const COLORS: string[] = ['#1d4ed8']\n")
    write('Color.ts', "import { COLORS } from './colors.js'\nexport default { start: () => ({ color: COLORS[0] }) }\n")
    expect(await failure(() => loadScripts(folder))).toMatch(/^Color\.ts: the code file cannot be loaded: /)
  })

  it('fails for a code file with an error of syntax', async () => {
    sidecar('Count', COUNTER, { count: COUNT_FIELD })
    write('Count.ts', 'export default {{{\n')
    expect(await failure(() => loadScripts(folder))).toMatch(/^Count\.ts: the code file cannot be loaded: /)
  })

  it('names the helper file and the line of a syntax error in a helper file', async () => {
    sidecar('Count', COUNTER, { count: COUNT_FIELD })
    write('rules.ts', 'export const x = (1 +\n')
    write('Count.ts', "import { x } from './rules.ts'\nexport default { start: () => ({ count: x }) }\n")
    expect(await failure(() => loadScripts(folder))).toMatch(
      /^Count\.ts: the code file cannot be loaded: rules\.ts:1: ERR_INVALID_TYPESCRIPT_SYNTAX:/,
    )
  })

  it('names the helper file and the line of a helper file that throws when it loads', async () => {
    sidecar('Count', COUNTER, { count: COUNT_FIELD })
    write('rules.ts', "export const x = 1\nthrow new Error('boom')\n")
    write('Count.ts', "import { x } from './rules.ts'\nexport default { start: () => ({ count: x }) }\n")
    expect(await failure(() => loadScripts(folder))).toBe('Count.ts: the code file cannot be loaded: rules.ts:2: boom')
  })

  it('names a helper file of a subfolder with a / path', async () => {
    sidecar('Count', COUNTER, { count: COUNT_FIELD })
    mkdirSync(join(folder, 'lib'))
    write('lib/rules.ts', "throw new Error('deep')\n")
    write('Count.ts', "import './lib/rules.ts'\nexport default { start: () => ({ count: 1 }) }\n")
    expect(await failure(() => loadScripts(folder))).toBe(
      'Count.ts: the code file cannot be loaded: lib/rules.ts:1: deep',
    )
  })

  it('names no helper file for an error in the code file', async () => {
    sidecar('Count', COUNTER, { count: COUNT_FIELD })
    write('Count.ts', 'export default {{{\n')
    expect(await failure(() => loadScripts(folder))).not.toMatch(/rules\.ts|\.ts:\d+:/)
  })

  it('names the missing helper file with no place for a helper file that a person removed', async () => {
    sidecar('Count', COUNTER, { count: COUNT_FIELD })
    write('Count.ts', "import { x } from './rules.ts'\nexport default { start: () => ({ count: x }) }\n")
    const text = await failure(() => loadScripts(folder))
    expect(text).toMatch(/^Count\.ts: the code file cannot be loaded: /)
    expect(text).toContain('rules.ts')
    expect(text).not.toMatch(/rules\.ts:\d+:/)
  })

  it('gives the code in the text of an error that has a code', async () => {
    sidecar('Count', COUNTER, { count: COUNT_FIELD })
    write(
      'Count.ts',
      "throw Object.assign(new Error('Access to this API has been restricted.'), { code: 'ERR_ACCESS_DENIED' })\n",
    )
    expect(await failure(() => loadScripts(folder))).toBe(
      'Count.ts: the code file cannot be loaded: ERR_ACCESS_DENIED: Access to this API has been restricted.',
    )
  })

  it('fails with the error of the sidecar when it has no prop map', async () => {
    sidecar('Color', COLOR, undefined)
    write('Color.ts', 'export default {}\n')
    expect(await failure(() => loadScripts(folder))).toBe(
      'Color.script.json: the sidecar has no prop map. Run the generator to write it.',
    )
  })

  it('fails with the error of the check for a code file with no default export', async () => {
    sidecar('Count', COUNTER, { count: COUNT_FIELD })
    write('Count.ts', 'export const x = 1\n')
    expect(await failure(() => loadScripts(folder))).toBe('Count.ts: the default export is not an object of handlers')
  })

  it('fails for two scripts with one component type', async () => {
    script('A', COLOR, COLOR_FIELD, 'color')
    script('B', COLOR, COLOR_FIELD, 'color')
    expect(await failure(() => loadScripts(folder))).toBe(
      `A.script.json and B.script.json have the same component type ${COLOR}`,
    )
  })

  it('fails for a sidecar that is not JSON', async () => {
    write('Count.script.json', '{ not json')
    write('Count.ts', 'export default {}\n')
    expect(await failure(() => loadScripts(folder))).toBe('Count.script.json: the text is not valid JSON')
  })

  it('gives the scripts, the digests, and the digest of the set with loadScriptSet', async () => {
    script('Count', COUNTER, COUNT_FIELD, 'count')
    script('Color', COLOR, COLOR_FIELD, 'color')
    const set = await loadScriptSet(folder)
    expect(set.scripts.map(({ name }) => name)).toEqual(['Color', 'Count'])
    expect(Object.keys(set.digests)).toEqual(['Color', 'Count'])
    expect(set.digest).toMatch(/^[0-9a-f]{64}$/)
  })

  it('rejects with a ScriptError from loadScriptSet', async () => {
    write('Count.script.json', '{ not json')
    write('Count.ts', 'export default {}\n')
    expect(await failure(() => loadScriptSet(folder))).toBe('Count.script.json: the text is not valid JSON')
  })

  it('imports a code file at the address of the token that the caller gives', async () => {
    script('Count', COUNTER, COUNT_FIELD, 'count', 'export default { start: () => ({ url: import.meta.url }) }\n')
    const [source] = await readScriptSources(folder, { token: 4242 })
    const { url } = (source.code as { default: { start: () => { url: string } } }).default.start()
    expect(url).toMatch(/Count\.ts\?load=4242$/)
  })

  it('imports the files as they are at each call that gives no token', async () => {
    script('Count', COUNTER, COUNT_FIELD, 'count', 'export default { start: () => ({ n: 1 }) }\n')
    const start = (source: { code: unknown }) => (source.code as { default: { start: () => unknown } }).default.start()
    const [first] = await readScriptSources(folder)
    write('Count.ts', 'export default { start: () => ({ n: 2 }) }\n')
    const [second] = await readScriptSources(folder)
    expect(start(first)).toEqual({ n: 1 })
    expect(start(second)).toEqual({ n: 2 })
  })

  it('takes a token of the load counter in loadScriptSet also when the load fails', async () => {
    const before = nextLoadToken()
    await loadScriptSet(join(folder, 'missing')).catch(() => undefined)
    expect(nextLoadToken()).toBe(before + 2)
  })

  it('gives the error text of a folder of the sources that cannot be read', async () => {
    const missing = join(folder, 'missing')
    const message = await failure(() => readScriptSources(missing))
    expect(message.startsWith(`${missing}: the folder of the scripts cannot be read: ENOENT`)).toBe(true)
  })

  it('gives the error text of a folder of the digests that cannot be read', async () => {
    const missing = join(folder, 'missing')
    const message = await failure(() => readScriptDigests(missing))
    expect(message.startsWith(`${missing}: the folder of the scripts cannot be read: ENOENT`)).toBe(true)
  })

  it('gives the error text of a sidecar that cannot be read', async () => {
    mkdirSync(join(folder, 'Count.script.json'))
    write('Count.ts', 'export default {}\n')
    expect(await failure(() => readScriptSources(folder))).toMatch(
      /^Count\.script\.json: the file is not state: it is not a regular file/,
    )
  })

  it('fails with the name of a folder that does not exist', async () => {
    const missing = join(folder, 'missing')
    const message = await failure(() => loadScripts(missing))
    expect(message).toContain(missing)
    expect(message.startsWith(`${missing}: the folder of the scripts cannot be read: `)).toBe(true)
  })
})
