// @vitest-environment node
import { mkdirSync, mkdtempSync, rmSync, symlinkSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { CODE_LIMITS } from '@thrashplay/wishem-core'
import { logRefusedViewFiles, productViewPairs, viewFilesPlugin, workbenchViewList } from '../scripts/view-files.js'

const listing = vi.hoisted(() => ({ reverseFor: undefined as string | undefined }))

vi.mock('node:fs', async (importActual) => {
  const actual = await importActual<typeof import('node:fs')>()
  const readdirSync = (path: string, options?: BufferEncoding) => {
    const names = actual.readdirSync(path, options)
    return path === listing.reverseFor ? names.reverse() : names
  }
  return { ...actual, readdirSync }
})

describe('the view files that the code part does not hold', () => {
  let folder = ''
  let views = ''
  let productViews = ''
  let lines: string[] = []

  const resolveId = async (path: string, importer?: string) => {
    const plugin = viewFilesPlugin([views, productViews], (line) => lines.push(line))
    const hook = plugin.resolveId as (source: string, importer: string | undefined) => Promise<unknown>
    return hook(path, importer)
  }

  beforeEach(() => {
    lines = []
    folder = mkdtempSync(join(tmpdir(), 'wishem-view-files-'))
    views = join(folder, 'views')
    productViews = join(folder, 'pviews')
    mkdirSync(views)
    mkdirSync(productViews)
    writeFileSync(join(folder, 'real.tsx'), 'export const X = 1\n')
    writeFileSync(join(folder, 'real.view.json'), '{}')
    for (const target of [views, productViews]) {
      writeFileSync(join(target, 'Ok.tsx'), 'export const X = 1\n')
      writeFileSync(join(target, 'Ok.view.json'), '{}')
      symlinkSync(join(folder, 'real.tsx'), join(target, 'Leak.tsx'))
      symlinkSync(join(folder, 'real.view.json'), join(target, 'Leak.view.json'))
      writeFileSync(join(target, 'Big.tsx'), 'a'.repeat(CODE_LIMITS.fileBytes + 1))
      writeFileSync(join(target, 'Big.view.json'), '{}')
    }
  })

  afterEach(() => {
    listing.reverseFor = undefined
    rmSync(folder, { recursive: true, force: true })
  })

  it.each(['views', 'pviews'])('refuses a link in the folder %s', async (name) => {
    const path = join(folder, name, 'Leak.tsx')
    await expect(resolveId(`/@fs${path}`, undefined)).rejects.toThrow(/not a regular file/)
    await expect(resolveId('./Leak.tsx', join(folder, name, 'Ok.tsx'))).rejects.toThrow(/not a regular file/)
    expect(lines[0]).toContain(path)
  })

  it.each(['views', 'pviews'])('refuses a file above the limit in the folder %s', async (name) => {
    await expect(resolveId(`/@fs${join(folder, name, 'Big.tsx')}`, undefined)).rejects.toThrow(/more than 262144 bytes/)
  })

  it('serves a regular file and a file outside the folders', async () => {
    await expect(resolveId(`/@fs${join(views, 'Ok.tsx')}`, undefined)).resolves.toBeUndefined()
    await expect(resolveId(`/@fs${join(folder, 'real.tsx')}`, undefined)).resolves.toBeUndefined()
  })

  it('logs a line with the path and the reason for each refused file at the start', async () => {
    await logRefusedViewFiles(productViews, (line) => lines.push(line))
    expect(lines).toHaveLength(3)
    expect(lines.join('\n')).toContain(`${join(productViews, 'Leak.tsx')} is refused`)
    expect(lines.join('\n')).toContain('it has more than 262144 bytes')
  })

  it('leaves a refused file out of the pairs of the product views', async () => {
    const pairs = await productViewPairs(productViews)
    expect(pairs.map((pair) => pair.view)).toEqual([`/@fs${join(productViews, 'Ok.tsx')}`])
  })

  describe('the list of the workbench views', () => {
    let list = ''

    beforeEach(() => {
      list = join(folder, 'list')
      mkdirSync(list)
    })

    it('gives one entry for a pair of a sidecar and a view file', async () => {
      writeFileSync(join(list, 'Note.view.json'), '{}')
      writeFileSync(join(list, 'Note.tsx'), 'export default 1\n')
      expect(await workbenchViewList(list)).toEqual([
        { sidecar: `/@fs${join(list, 'Note.view.json')}`, view: `/@fs${join(list, 'Note.tsx')}` },
      ])
    })

    it('gives a null view and a reason that names the file for a sidecar with no view file', async () => {
      writeFileSync(join(list, 'Lamp.view.json'), '{}')
      expect(await workbenchViewList(list)).toEqual([
        { sidecar: `/@fs${join(list, 'Lamp.view.json')}`, view: null, problem: 'Lamp.tsx does not exist.' },
      ])
    })

    it('gives a null view and the reason for a refused view file', async () => {
      writeFileSync(join(list, 'Big.view.json'), '{}')
      writeFileSync(join(list, 'Big.tsx'), 'a'.repeat(CODE_LIMITS.fileBytes + 1))
      const [entry] = await workbenchViewList(list)
      expect(entry.view).toBeNull()
      expect(entry.problem).toContain('more than 262144 bytes')
    })

    it('gives no entry for a refused sidecar', async () => {
      symlinkSync(join(folder, 'real.view.json'), join(list, 'Leak.view.json'))
      writeFileSync(join(list, 'Leak.tsx'), 'export default 1\n')
      expect(await workbenchViewList(list)).toEqual([])
    })

    it('gives no entry for a file that is not a view code file', async () => {
      writeFileSync(join(list, 'notes.txt'), 'x')
      writeFileSync(join(list, 'Note.tsx'), 'export default 1\n')
      writeFileSync(join(list, 'Note.test.tsx'), 'x')
      expect(await workbenchViewList(list)).toEqual([])
    })

    it('orders the entries by name', async () => {
      for (const name of ['Alpha', 'Mid', 'Zed']) {
        writeFileSync(join(list, `${name}.view.json`), '{}')
        writeFileSync(join(list, `${name}.tsx`), 'export default 1\n')
      }
      listing.reverseFor = list
      const entries = await workbenchViewList(list)
      listing.reverseFor = undefined
      expect(entries.map((entry) => entry.sidecar)).toEqual(
        ['Alpha', 'Mid', 'Zed'].map((name) => `/@fs${join(list, `${name}.view.json`)}`),
      )
    })
  })
})
