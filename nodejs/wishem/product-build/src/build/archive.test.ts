import { mkdir, mkdtemp, readdir, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { extract, list } from 'tar'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { writeArchive } from './archive.js'

describe('writeArchive', () => {
  let root: string

  beforeEach(async () => {
    root = await mkdtemp(join(tmpdir(), 'wishem-archive-'))
  })

  afterEach(async () => {
    await rm(root, { recursive: true, force: true })
  })

  it('holds the folder under its own name', async () => {
    const folder = join(root, 'game')
    await mkdir(join(folder, 'model'), { recursive: true })
    await writeFile(join(folder, 'run.mjs'), 'run')
    await writeFile(join(folder, 'model', 'state.json'), '{}')
    const archive = join(root, 'game.tar.gz')

    await writeArchive(folder, archive)

    const target = join(root, 'extracted')
    await mkdir(target)
    await extract({ file: archive, cwd: target })
    expect(await readdir(target)).toEqual(['game'])
    expect(await readFile(join(target, 'game', 'run.mjs'), 'utf8')).toBe('run')
    expect(await readFile(join(target, 'game', 'model', 'state.json'), 'utf8')).toBe('{}')
  })

  it('writes a gzip file with entries that have no owner of this computer', async () => {
    const folder = join(root, 'game')
    await mkdir(folder)
    await writeFile(join(folder, 'run.mjs'), 'run')
    const archive = join(root, 'game.tar.gz')

    await writeArchive(folder, archive)

    const bytes = await readFile(archive)
    expect([bytes[0], bytes[1]]).toEqual([0x1f, 0x8b])
    const owners: unknown[] = []
    await list({
      file: archive,
      onReadEntry: (entry) => {
        owners.push(entry.header.uname)
      },
    })
    expect(owners.length).toBeGreaterThan(0)
    for (const owner of owners) {
      expect(owner).toBe('')
    }
  })
})
