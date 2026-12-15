import { existsSync, readdirSync, readFileSync } from 'node:fs'
import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, describe, expect, it } from 'vitest'
import { buildStartScript } from './start-script.js'

const folders: string[] = []

afterEach(async () => {
  for (const folder of folders.splice(0)) {
    await rm(folder, { recursive: true, force: true })
  }
})

const APP_FOLDER = join(import.meta.dirname, '..', '..', '..', 'workbench-app')

describe('buildStartScript', () => {
  it('builds scripts/stage-scope.js next to scripts/start.js', async () => {
    const base = await mkdtemp(join(tmpdir(), 'wishem-start-script-'))
    folders.push(base)
    const app = join(base, 'app')
    await mkdir(join(app, 'scripts'), { recursive: true })
    await mkdir(join(app, 'src', 'components'), { recursive: true })
    await writeFile(join(app, 'scripts', 'start.ts'), 'export const start: number = 1\n')
    await writeFile(join(app, 'src', 'components', 'stage-scope.ts'), 'export const scope: string = "a"\n')
    const out = join(base, 'out')
    await buildStartScript(app, out)
    expect(existsSync(join(out, 'start.js'))).toBe(true)
    expect(existsSync(join(out, 'stage-scope.js'))).toBe(true)
  }, 60_000)

  it('leaves no file of vite.config.d of the workbench application that imports a ts file statically', () => {
    const folder = join(APP_FOLDER, 'vite.config.d')
    for (const name of readdirSync(folder)) {
      const text = readFileSync(join(folder, name), 'utf8')
      expect(text, name).not.toMatch(/^\s*import\b[^\n]*['"][^'"]*\.ts['"]/m)
    }
  })
})
