// @vitest-environment node
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const gone = vi.hoisted(() => ({ file: '' }))

vi.mock('node:fs/promises', async (importOriginal) => {
  const original = await importOriginal<typeof import('node:fs/promises')>()
  return {
    ...original,
    readFile: ((path: string, ...rest: unknown[]) => {
      if (gone.file !== '' && path.endsWith(gone.file)) {
        return Promise.reject(Object.assign(new Error(`ENOENT: ${path}`), { code: 'ENOENT' }))
      }
      return (original.readFile as (...args: unknown[]) => Promise<unknown>)(path, ...rest)
    }) as typeof original.readFile,
  }
})

const { readScriptDigests } = await import('./node.js')

describe('readScriptDigests with a file that is gone before the read', () => {
  let folder = ''

  beforeEach(() => {
    folder = mkdtempSync(join(tmpdir(), 'wishem-scripts-vanish-'))
    writeFileSync(join(folder, 'Count.script.json'), JSON.stringify({ componentType: 'ct_Count', props: {} }))
    writeFileSync(join(folder, 'Count.ts'), 'export default {}\n')
    writeFileSync(join(folder, 'Count.ts.tmp'), 'half')
  })

  afterEach(() => {
    gone.file = ''
    rmSync(folder, { recursive: true, force: true })
  })

  it('gives the same digests as a folder without that helper file', async () => {
    gone.file = 'Count.ts.tmp'
    const result = await readScriptDigests(folder)
    rmSync(join(folder, 'Count.ts.tmp'))
    gone.file = ''
    expect(result).toEqual(await readScriptDigests(folder))
  })

  it('still gives an error for a script file that is gone', async () => {
    gone.file = 'Count.ts'
    await expect(readScriptDigests(folder)).rejects.toThrow('Count.ts: the file cannot be read')
  })
})
