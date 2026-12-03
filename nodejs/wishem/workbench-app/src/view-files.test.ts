// @vitest-environment node
import { mkdirSync, mkdtempSync, rmSync, symlinkSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { CODE_LIMITS } from '@thrashplay/wishem-core'
import { logRefusedViewFiles, productViewPairs, viewFilesPlugin } from '../scripts/view-files.js'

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
})
