// @vitest-environment node
import { fork, type ChildProcess } from 'node:child_process'
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'

const COLOR = 'ct_d85ac719-7dd0-45d8-bf98-0da9e6ab0512'
const WAIT_MS = 15_000
const SOURCES = fileURLToPath(new URL('.', import.meta.url))
const PACKAGE = fileURLToPath(new URL('..', import.meta.url))
const CORE = fileURLToPath(new URL('../../core', import.meta.url))
const HUB = fileURLToPath(new URL('../../hub', import.meta.url))
// The root entry imports `fast-png`, which pnpm keeps here with its dependencies.
const STORE = fileURLToPath(new URL('../../../../node_modules/.pnpm', import.meta.url))

interface Report {
  names?: string[]
  options?: { timeLimit: number }
  failure?: string
}

describe('the import of the scripts package from a script under the permission model', () => {
  // Vitest loads a folder with this name prefix with Node.js (`10-external-scripts.ts`).
  let folder = ''
  let child: ChildProcess | undefined

  const run = () =>
    new Promise<Report>((resolve, reject) => {
      const timer = setTimeout(() => {
        reject(new Error(`no report in ${WAIT_MS} ms`))
      }, WAIT_MS)
      child = fork(join(SOURCES, 'scripts-import-hook.child.ts'), [folder], {
        execArgv: [
          '--permission',
          '--conditions=source',
          `--allow-fs-read=${SOURCES}`,
          `--allow-fs-read=${join(PACKAGE, 'node_modules')}`,
          `--allow-fs-read=${CORE}`,
          `--allow-fs-read=${HUB}`,
          `--allow-fs-read=${STORE}`,
          `--allow-fs-read=${folder}`,
        ],
        env: {},
      })
      child.once('message', (message: Report) => {
        clearTimeout(timer)
        resolve(message)
      })
      child.once('exit', () => {
        clearTimeout(timer)
      })
    })

  beforeEach(() => {
    // The folder has no `node_modules`, so only the hook can resolve the specifier.
    folder = mkdtempSync(join(tmpdir(), 'wishem-scripts-load-'))
    writeFileSync(join(folder, 'Gen.script.json'), JSON.stringify({ componentType: COLOR, props: {} }))
    writeFileSync(
      join(folder, 'helper.ts'),
      "import { task } from '@thrashplay/wishem-scripts'\nexport const helped = task(async () => undefined)\n",
    )
    writeFileSync(
      join(folder, 'Gen.ts'),
      "import { task } from '@thrashplay/wishem-scripts'\nimport { helped } from './helper.ts'\n" +
        'export default { start: task(async () => undefined, { timeLimit: 30 }), later: helped }\n',
    )
  })

  afterEach(() => {
    child?.kill('SIGKILL')
    child = undefined
    rmSync(folder, { recursive: true, force: true })
  })

  it('gives a script and its helper file the root entry of the loader', { timeout: 30_000 }, async () => {
    expect(await run()).toEqual({ names: ['start', 'later'], options: { timeLimit: 30 } })
  })
})
