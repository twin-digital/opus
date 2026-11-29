// @vitest-environment node
import { fork, type ChildProcess } from 'node:child_process'
import { mkdtempSync, renameSync, rmSync, writeFileSync } from 'node:fs'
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

describe('the load of a folder under the permission model', () => {
  // Vitest loads a folder with this name prefix with Node.js (`10-external-scripts.ts`).
  let folder = ''
  let child: ChildProcess | undefined

  const write = (file: string, text: string) => {
    const temporary = `${folder}-${file}.tmp`
    writeFileSync(temporary, text)
    renameSync(temporary, join(folder, file))
  }
  const colors = (first: string) => `export const COLORS = ['${first}']\n`

  const next = (type: string) =>
    new Promise<Record<string, string>>((resolve, reject) => {
      const timer = setTimeout(() => {
        reject(new Error(`no message ${type} in ${WAIT_MS} ms`))
      }, WAIT_MS)
      const listener = (message: Record<string, string>) => {
        if (message.type === type) {
          clearTimeout(timer)
          child?.off('message', listener)
          resolve(message)
        }
      }
      child?.on('message', listener)
    })

  beforeEach(() => {
    folder = mkdtempSync(join(tmpdir(), 'wishem-scripts-load-'))
    write('Color.script.json', JSON.stringify({ componentType: COLOR, props: { color: 'fld_c' } }))
    write('colors.ts', colors('#1d4ed8'))
    write('Color.ts', "import { COLORS } from './colors.ts'\nexport default { start: () => ({ color: COLORS[0] }) }\n")
  })

  afterEach(() => {
    child?.kill('SIGKILL')
    child = undefined
    rmSync(folder, { recursive: true, force: true })
  })

  it('loads a folder twice, then a broken and a corrected file', { timeout: 30_000 }, async () => {
    child = fork(join(SOURCES, 'load-version.permission.child.ts'), [folder], {
      execArgv: [
        '--permission',
        '--conditions=source',
        `--allow-fs-read=${SOURCES}`,
        `--allow-fs-read=${join(PACKAGE, 'node_modules')}`,
        `--allow-fs-read=${CORE}`,
        `--allow-fs-read=${HUB}`,
        `--allow-fs-read=${folder}`,
      ],
      env: {},
    })

    expect((await next('first')).color).toBe('#1d4ed8')

    write('colors.ts', colors('#000000'))
    child.send({ type: 'changed' })
    expect((await next('second')).color).toBe('#000000')

    write('Color.ts', 'export default {{{\n')
    child.send({ type: 'broken' })
    expect((await next('failed')).failure).toMatch(/^Color\.ts: the code file cannot be loaded/)

    write('Color.ts', "import { COLORS } from './colors.ts'\nexport default { start: () => ({ color: COLORS[0] }) }\n")
    child.send({ type: 'corrected' })
    expect((await next('third')).color).toBe('#000000')
  })
})
