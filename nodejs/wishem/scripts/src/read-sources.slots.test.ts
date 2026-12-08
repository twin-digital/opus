// @vitest-environment node
import { fork, type ChildProcess } from 'node:child_process'
import { mkdtempSync, realpathSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { packageReadPaths, scriptPackages } from './packages.js'
import { makeTestLayout, slotFolder } from './packages.test-support.js'

const WAIT_MS = 15_000
const SOURCES = fileURLToPath(new URL('.', import.meta.url))
const PACKAGE = fileURLToPath(new URL('..', import.meta.url))
const CORE = fileURLToPath(new URL('../../core', import.meta.url))
const HUB = fileURLToPath(new URL('../../hub', import.meta.url))

describe('a load under the slot read paths', () => {
  let root = ''
  let scripts = ''
  let child: ChildProcess | undefined

  beforeEach(() => {
    root = realpathSync(mkdtempSync(join(tmpdir(), 'wishem-slot-load-')))
    scripts = join(root, 'product', 'scripts')
  })

  afterEach(() => {
    child?.kill('SIGKILL')
    child = undefined
    rmSync(root, { recursive: true, force: true })
  })

  const load = () => {
    const packages = scriptPackages(scripts)
    if (packages === undefined) {
      throw new Error('The scripts folder is not in a project.')
    }
    const readPaths = [SOURCES, join(PACKAGE, 'node_modules'), CORE, HUB, scripts, ...packageReadPaths(packages).paths]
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

  it('gives the folder of a granted package that throws at load', { timeout: 30_000 }, async () => {
    makeTestLayout(root, [{ name: 'throws-at-load', side: 'product' }])
    const folder = slotFolder(root, { name: 'throws-at-load' })
    writeFileSync(join(folder, 'package.json'), JSON.stringify({ name: 'throws-at-load', main: 'index.mjs' }))
    writeFileSync(join(folder, 'index.mjs'), "throw new Error('needs a browser window')\n")
    writeFileSync(join(scripts, 'Count.script.json'), JSON.stringify({ componentType: 'ct_a', props: {} }))
    writeFileSync(join(scripts, 'Count.ts'), "import 'throws-at-load'\nexport default {}\n")

    expect(await load()).toEqual({
      message: 'Count.ts: the code file cannot be loaded: needs a browser window',
      packageFolder: folder,
    })
  })
})
