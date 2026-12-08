import { execFile } from 'node:child_process'
import { existsSync, readdirSync } from 'node:fs'
import { join, relative, sep } from 'node:path'
import { promisify } from 'node:util'
import { describe, expect, it } from 'vitest'
import { architectureFolder } from './index.js'

const wishemFolder = join(architectureFolder, '..', '..')
const run = promisify(execFile)

const packages = readdirSync(wishemFolder).filter(
  (name) => existsSync(join(wishemFolder, name, 'tests')) && existsSync(join(wishemFolder, name, 'vitest.config.ts')),
)

// `--filesOnly` imports no test file, so no test of `tests/` starts.
const selectedFiles = async (folder: string) => {
  const vitest = join(folder, 'node_modules', 'vitest', 'vitest.mjs')
  const { stdout } = await run(process.execPath, [vitest, 'list', '--filesOnly', '--json'], { cwd: folder })
  return (JSON.parse(stdout) as { file: string }[]).map(({ file }) => relative(folder, file).split(sep).join('/'))
}

describe('the test script of a Wishem package with a tests/ folder', () => {
  it('finds the packages', () => {
    expect(packages).toContain('renderer-godot')
  })

  it.each(packages)('%s selects no file in tests/', async (name) => {
    const files = await selectedFiles(join(wishemFolder, name))
    expect(files.filter((file) => file.startsWith('tests/'))).toEqual([])
  })
})
