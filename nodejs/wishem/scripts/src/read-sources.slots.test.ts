// @vitest-environment node
import { fork, type ChildProcess } from 'node:child_process'
import { mkdtempSync, realpathSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { packageReadPaths, scriptPackages } from './packages.js'
import { makeTestLayout, slotFolder } from './packages.test-support.js'

const WAIT_MS = 15_000
const SOURCES = fileURLToPath(new URL('.', import.meta.url))
const PACKAGE = fileURLToPath(new URL('..', import.meta.url))
const CORE = fileURLToPath(new URL('../../core', import.meta.url))
const HUB = fileURLToPath(new URL('../../hub', import.meta.url))
const REFUSED = /^AppBar\.ts: the code file cannot be loaded: ERR_ACCESS_DENIED: /

describe('a load under the slot read paths', () => {
  let root = ''
  let child: ChildProcess | undefined

  beforeEach(() => {
    root = realpathSync(mkdtempSync(join(tmpdir(), 'wishem-slot-load-')))
  })

  afterEach(() => {
    child?.kill('SIGKILL')
    child = undefined
    rmSync(root, { recursive: true, force: true })
  })

  const scriptsOf = (side: 'product' | 'workbench') => join(root, side, 'scripts')

  const load = (side: 'product' | 'workbench', { ungranted, all }: { ungranted?: string; all?: boolean } = {}) => {
    const scripts = scriptsOf(side)
    const packages = scriptPackages(scripts)
    if (packages === undefined) {
      throw new Error('The scripts folder is not in a project.')
    }
    const granted = packageReadPaths(packages, undefined, { all }).paths.filter((path) => path !== ungranted)
    const readPaths = [SOURCES, join(PACKAGE, 'node_modules'), CORE, HUB, scripts, ...granted]
    child = fork(join(SOURCES, 'read-sources.slots.child.ts'), [scripts], {
      execArgv: ['--permission', '--conditions=source', ...readPaths.map((path) => `--allow-fs-read=${path}`)],
      env: {},
    })
    return new Promise<{ message: string; packageFolder?: string }>((resolve, reject) => {
      const timer = setTimeout(() => {
        reject(new Error(`no answer in ${String(WAIT_MS)} ms`))
      }, WAIT_MS)
      child?.once('message', (message) => {
        clearTimeout(timer)
        resolve(message as { message: string; packageFolder?: string })
      })
      child?.once('exit', (code) => {
        clearTimeout(timer)
        reject(new Error(`the child ended with the code ${String(code)}`))
      })
    })
  }

  const writeScript = (side: 'product' | 'workbench', name: string, code: string) => {
    writeFileSync(join(scriptsOf(side), `${name}.script.json`), JSON.stringify({ componentType: 'ct_a', props: {} }))
    writeFileSync(join(scriptsOf(side), `${name}.ts`), code)
  }

  it('gives the folder of a granted package that throws at load', { timeout: 30_000 }, async () => {
    makeTestLayout(root, [{ name: 'throws-at-load', side: 'product' }])
    const folder = slotFolder(root, { name: 'throws-at-load' })
    writeFileSync(join(folder, 'package.json'), JSON.stringify({ name: 'throws-at-load', main: 'index.mjs' }))
    writeFileSync(join(folder, 'index.mjs'), "throw new Error('needs a browser window')\n")
    writeScript('product', 'Count', "import 'throws-at-load'\nexport default {}\n")

    expect(await load('product')).toEqual({
      message: 'Count.ts: the code file cannot be loaded: needs a browser window',
      packageFolder: folder,
    })
  })

  it('names a workbench package whose slot is not granted', { timeout: 30_000 }, async () => {
    makeTestLayout(root, [{ name: 'png', side: 'workbench' }])
    const folder = slotFolder(root, { name: 'png' })
    writeFileSync(join(folder, 'package.json'), JSON.stringify({ name: 'png', main: 'index.mjs' }))
    writeFileSync(join(folder, 'index.mjs'), 'export default 1\n')
    writeScript('workbench', 'AppBar', "import 'png'\nexport default {}\n")

    expect(await load('workbench', { ungranted: dirname(folder) })).toEqual({
      message:
        'AppBar.ts: the code file cannot be loaded: The package png was installed after the start of the ' +
        'workbench scripts. Restart the workbench to load png.',
    })
  })

  it('gives the error for a read of the product copy of a workbench package', { timeout: 30_000 }, async () => {
    makeTestLayout(root, [
      { name: 'png', side: 'workbench' },
      { name: 'png', side: 'product', version: '2.0.0' },
    ])
    const file = join(slotFolder(root, { name: 'png', version: '2.0.0' }), 'package.json')
    writeScript(
      'workbench',
      'AppBar',
      `import { readFileSync } from 'node:fs'\nreadFileSync(${JSON.stringify(file)})\nexport default {}\n`,
    )

    expect((await load('workbench')).message).toMatch(REFUSED)
  })

  it('names a product package whose slot is not granted', { timeout: 30_000 }, async () => {
    makeTestLayout(root, [{ name: 'noise', side: 'product' }])
    const folder = slotFolder(root, { name: 'noise' })
    writeFileSync(join(folder, 'package.json'), JSON.stringify({ name: 'noise', main: 'index.mjs' }))
    writeFileSync(join(folder, 'index.mjs'), 'export default 1\n')
    writeScript('product', 'Count', "import 'noise'\nexport default {}\n")

    expect(await load('product', { ungranted: dirname(folder) })).toEqual({
      message:
        'Count.ts: the code file cannot be loaded: The package noise was installed after the start of play. ' +
        'Play starts again to load noise when no task runs and no fault is held.',
    })
  })

  it('gives the error for a read of a workbench package by a product script', { timeout: 30_000 }, async () => {
    makeTestLayout(root, [{ name: 'png', side: 'workbench' }])
    const file = join(slotFolder(root, { name: 'png' }), 'package.json')
    writeScript(
      'product',
      'Count',
      `import { readFileSync } from 'node:fs'\nreadFileSync(${JSON.stringify(file)})\nexport default {}\n`,
    )

    expect((await load('product')).message).toMatch(/^Count\.ts: the code file cannot be loaded: ERR_ACCESS_DENIED: /)
  })

  it.each([
    ['its slot', false],
    ['the whole store', true],
  ])('gives the error for a write of a package that it reads by %s', { timeout: 30_000 }, async (_label, all) => {
    makeTestLayout(root, [{ name: 'png', side: 'workbench' }])
    const folder = slotFolder(root, { name: 'png' })
    writeFileSync(join(folder, 'package.json'), JSON.stringify({ name: 'png', main: 'index.mjs' }))
    writeFileSync(
      join(folder, 'index.mjs'),
      "import { writeFileSync } from 'node:fs'\nwriteFileSync(new URL('cache.json', import.meta.url), '{}')\n",
    )
    writeScript('workbench', 'AppBar', "import 'png'\nexport default {}\n")

    expect((await load('workbench', { all })).message).toMatch(REFUSED)
  })

  it('gives the error for a write into a package that it does not read', { timeout: 30_000 }, async () => {
    makeTestLayout(root, [{ name: 'png', side: 'workbench' }])
    const folder = slotFolder(root, { name: 'png' })
    const file = JSON.stringify(join(folder, 'cache.json'))
    writeScript('workbench', 'AppBar', `import { writeFileSync } from 'node:fs'\nwriteFileSync(${file}, '{}')\n`)

    expect((await load('workbench', { ungranted: dirname(folder) })).message).toMatch(REFUSED)
  })
})
