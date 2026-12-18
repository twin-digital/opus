import { existsSync, readdirSync, readFileSync } from 'node:fs'
import { mkdtemp, readdir, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { writeLayout } from '@thrashplay/wishem/launcher/new-project'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { architectureFolder } from './index.js'

const FIXTURE = join(architectureFolder, '..', '..', 'workbench-app', 'tests', 'fixtures', 'guide-walk', 'my-game')
const WRITE_MS = 30_000

/**
 * The files of a folder as paths with `/`, in order, each with its text.
 */
const filesOf = async (folder: string): Promise<[string, string][]> =>
  (await readdir(folder, { recursive: true, withFileTypes: true }))
    .filter((entry) => entry.isFile())
    .map((entry): [string, string] => {
      const path = join(entry.parentPath, entry.name)
      return [path.slice(folder.length + 1).replaceAll('\\', '/'), readFileSync(path, 'utf8')]
    })
    .sort(([left], [right]) => left.localeCompare(right))

describe('the fixture guide-walk of workbench-app', () => {
  let temp = ''

  beforeEach(async () => {
    temp = await mkdtemp(join(tmpdir(), 'guide-walk-fixture-'))
  })

  afterEach(async () => {
    await rm(temp, { recursive: true, force: true })
  })

  it(
    'has the files of the folder product/model that writeLayout writes',
    async () => {
      const staging = join(temp, 'project')
      await writeLayout(staging, staging)
      const written = await filesOf(join(staging, 'product', 'model'))
      expect(written.map(([path]) => path)).toContain('state.json')
      expect(await filesOf(join(FIXTURE, 'product', 'model'))).toEqual(written)
    },
    WRITE_MS,
  )

  it(
    'has no other file, and writeLayout makes empty folders for the scripts and the views',
    async () => {
      const staging = join(temp, 'project')
      await writeLayout(staging, staging)
      expect((await filesOf(FIXTURE)).every(([path]) => path.startsWith('product/model/'))).toBe(true)
      for (const folder of [join('product', 'scripts'), join('product', 'views', 'react')]) {
        expect(readdirSync(join(staging, folder))).toEqual([])
        expect(existsSync(join(FIXTURE, folder))).toBe(false)
      }
    },
    WRITE_MS,
  )
})
