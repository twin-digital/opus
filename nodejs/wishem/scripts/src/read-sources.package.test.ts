// @vitest-environment node
import { mkdtempSync, realpathSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { makeTestLayout, slotFolder } from './packages.test-support.js'
import { readScriptSources } from './read-sources.js'
import { ScriptError } from './types.js'

const SIDECAR = JSON.stringify({ componentType: 'ct_a', props: { count: 'fld_a' } })
const CODE_FILE = 'the-package.mjs'
const WISHEM_FRAME = '/x/node_modules/@thrashplay/wishem-scripts/dist/read-sources.js'

describe('the package folder of a load error', () => {
  let root = ''
  let scripts = ''

  const setup = (manifest: object, code: string) => {
    makeTestLayout(root, [{ name: 'pkg', side: 'product' }])
    const folder = slotFolder(root, { name: 'pkg' })
    writeFileSync(join(folder, 'package.json'), JSON.stringify({ name: 'pkg', version: '1.0.0', ...manifest }))
    writeFileSync(join(folder, CODE_FILE), code)
  }
  const script = (code: string) => {
    writeFileSync(join(scripts, 'Count.script.json'), SIDECAR)
    writeFileSync(join(scripts, 'Count.ts'), code)
  }
  const failure = async (): Promise<ScriptError> => {
    const error = await readScriptSources(scripts).then(
      () => undefined,
      (caught: unknown) => caught,
    )
    expect(error).toBeInstanceOf(ScriptError)
    return error as ScriptError
  }

  beforeEach(() => {
    root = realpathSync(mkdtempSync(join(tmpdir(), 'wishem-sources-package-')))
    scripts = join(root, 'product', 'scripts')
    makeTestLayout(root, [])
  })

  afterEach(() => {
    rmSync(root, { recursive: true, force: true })
  })

  it('gives the folder of a package that throws when it loads', async () => {
    setup({ main: CODE_FILE }, "throw new Error('needs a browser window')\n")
    script("import 'pkg'\nexport default {}\n")

    const error = await failure()

    expect(error.message).toBe('Count.ts: the code file cannot be loaded: needs a browser window')
    expect(realpathSync(error.packageFolder ?? '')).toBe(realpathSync(slotFolder(root, { name: 'pkg' })))
  })

  it('gives the folder of a package that Node.js cannot resolve', async () => {
    setup({ exports: { browser: `./${CODE_FILE}` } }, 'export const x = 1\n')
    script("import 'pkg'\nexport default {}\n")

    const error = await failure()

    expect(realpathSync(error.packageFolder ?? '')).toBe(realpathSync(slotFolder(root, { name: 'pkg' })))
  })

  it('gives no folder for an error of the script itself', async () => {
    script("throw new Error('boom')\n")

    const error = await failure()

    expect(error.message).toBe('Count.ts: the code file cannot be loaded: boom')
    expect(error.packageFolder).toBeUndefined()
  })

  it.each([
    ['follows the frame of the script', [`file:///x/Count.ts:1:1`, `${WISHEM_FRAME}:5:5`]],
    ['comes first', [`${WISHEM_FRAME}:5:5`, `file:///x/Count.ts:1:1`]],
  ])('gives no folder for a stack in which the frame of Wishem %s', async (_name, frames) => {
    const stack = ['Error: x', ...frames.map((frame) => `    at ${frame}`)].join('\n')
    script(`const error = new Error('x')\nerror.stack = ${JSON.stringify(stack)}\nthrow error\n`)

    expect((await failure()).packageFolder).toBeUndefined()
  })

  it('gives no folder and the same message for a value whose stack throws', async () => {
    script(
      [
        "const hostile = new Proxy(new Error('hostile'), {",
        "  get: (target, key) => { if (key === 'stack') throw new Error('no'); return Reflect.get(target, key) },",
        '})',
        'throw hostile',
      ].join('\n'),
    )

    const error = await failure()

    expect(error.message).toBe('Count.ts: the code file cannot be loaded: hostile')
    expect(error.packageFolder).toBeUndefined()
  })
})
