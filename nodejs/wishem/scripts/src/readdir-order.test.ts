// @vitest-environment node
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const disk = vi.hoisted(() => ({ reads: [] as string[], failing: '' }))

// Each listing of a folder comes in reverse order, and each read is counted.
vi.mock('node:fs/promises', async (importOriginal) => {
  const original = await importOriginal<typeof import('node:fs/promises')>()
  return {
    ...original,
    readdir: (async (...args: unknown[]) => {
      const names = await (original.readdir as (...rest: unknown[]) => Promise<unknown[]>)(...args)
      return [...names].reverse()
    }) as unknown as typeof original.readdir,
    readFile: ((path: string, ...rest: unknown[]) => {
      disk.reads.push(path)
      if (disk.failing !== '' && path.endsWith(disk.failing)) {
        return Promise.reject(Object.assign(new Error('disk boom'), { code: 'EIO' }))
      }
      return (original.readFile as (...args: unknown[]) => Promise<unknown>)(path, ...rest)
    }) as typeof original.readFile,
  }
})

const { readScriptDigests, readScriptSources } = await import('./node.js')
const { generateScriptTypes } = await import('./script-types.js')

describe('the order of the files of a folder', () => {
  let folder = ''
  const write = (file: string, text: string) => {
    writeFileSync(join(folder, file), text)
  }
  const script = (name: string) => {
    write(`${name}.script.json`, JSON.stringify({ componentType: `ct_${name}`, props: {} }))
    write(`${name}.ts`, 'export default {}\n')
  }

  beforeEach(() => {
    // Vitest loads a folder with this name prefix with Node.js (`10-external-scripts.ts`).
    folder = mkdtempSync(join(tmpdir(), 'wishem-scripts-load-'))
    disk.reads = []
    disk.failing = ''
    script('A')
    script('B')
  })

  afterEach(() => {
    rmSync(folder, { recursive: true, force: true })
  })

  it('gives the sources in the order of the names, not of the listing', async () => {
    const sources = await readScriptSources(folder)
    expect(sources.map(({ name }) => name)).toEqual(['A', 'B'])
  })

  it('gives the digests in the order of the names, not of the listing', async () => {
    const { digests } = await readScriptDigests(folder)
    expect(Object.keys(digests)).toEqual(['A', 'B'])
  })

  it('reads a helper file one time for all scripts', async () => {
    write('helper.ts', 'export const x = 1\n')
    await readScriptDigests(folder)
    expect(disk.reads.filter((path) => path.endsWith('helper.ts'))).toHaveLength(1)
  })

  it('names the file and the error text for a helper file that cannot be read', async () => {
    write('helper.ts', 'export const x = 1\n')
    disk.failing = 'helper.ts'
    await expect(readScriptDigests(folder)).rejects.toThrow('helper.ts: the file cannot be read: EIO: disk boom')
  })

  it('gives the warnings of the generator in the order of the sidecars, not of the listing', async () => {
    const result = await generateScriptTypes({ definitions: [], scripts: folder, command: 'generate' })
    expect(result.warnings.map((warning) => warning.slice(0, 'A.script.json'.length))).toEqual([
      'A.script.json',
      'B.script.json',
    ])
  })
})
