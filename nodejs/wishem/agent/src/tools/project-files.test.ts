import { mkdir, mkdtemp, rm, stat, symlink, utimes, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { createStore } from '@thrashplay/wishem-core'
import { createHub } from '@thrashplay/wishem-hub'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { MODEL, toolContext } from '../test-support.js'
import { listProjectFiles, PROJECT_FILE_LIMIT, PROJECT_LIST_LIMIT, readProjectFile } from './project-files.js'
import type { ProjectFolder, ToolContext } from './types.js'

let root = ''
let outside = ''
let context: ToolContext

const put = async (path: string, data: string | Uint8Array = 'x'): Promise<void> => {
  await mkdir(dirname(join(root, path)), { recursive: true })
  await writeFile(join(root, path), data)
}

const withProject = (project: ProjectFolder | undefined): ToolContext => {
  const hub = createHub({ subsystems: [createStore({ model: MODEL })] })
  hub.start()
  const base = toolContext(hub)
  return project === undefined ? base : { ...base, project }
}

beforeEach(async () => {
  root = await mkdtemp(join(tmpdir(), 'project-files-'))
  outside = await mkdtemp(join(tmpdir(), 'project-files-out-'))
  context = withProject({ root, hidden: [] })
})

afterEach(async () => {
  await rm(root, { recursive: true, force: true })
  await rm(outside, { recursive: true, force: true })
})

const paths = (result: Awaited<ReturnType<typeof listProjectFiles>>): string[] =>
  result.ok ? (result.value.entries as { path: string }[]).map((entry) => entry.path) : []

describe('a workbench with no project folder', () => {
  it('gives an error from each tool', async () => {
    const bare = withProject(undefined)
    expect(await listProjectFiles(bare, {})).toEqual({ ok: false, text: 'The workbench has no project folder.' })
    expect(await readProjectFile(bare, { path: 'a.json' })).toEqual({
      ok: false,
      text: 'The workbench has no project folder.',
    })
  })
})

describe('listProjectFiles', () => {
  it('lists the trial project in the order of the paths', async () => {
    await put('asset-slots.json', 'a'.repeat(512))
    await put('README.txt', 'hello')
    await mkdir(join(root, 'product/model'), { recursive: true })
    const result = await listProjectFiles(context, {})
    expect(result).toEqual({
      ok: true,
      value: {
        folder: '',
        entries: [
          { path: 'README.txt', bytes: 5 },
          { path: 'asset-slots.json', bytes: 512 },
          { path: 'product/' },
          { path: 'product/model/' },
        ],
        truncated: false,
      },
    })
  })

  it('lists a sub folder with paths relative to the project', async () => {
    await put('art/a.png', 'ab')
    await put('art/deep/b.txt', 'abc')
    await put('other.txt')
    const result = await listProjectFiles(context, { folder: 'art' })
    expect(result.ok && result.value.folder).toBe('art')
    expect(paths(result)).toEqual(['art/a.png', 'art/deep/', 'art/deep/b.txt'])
  })

  it('leaves out each refused entry', async () => {
    await put('keep.txt')
    await put('.env')
    await put('.gitignore', 'ignored.txt\nbuild/\n')
    await put('ignored.txt')
    await put('build/out.js')
    await put('.wishem/state.json')
    await put('node_modules/p/index.js')
    await put('secrets.json')
    await writeFile(join(outside, 'target.txt'), 'out')
    await symlink(join(outside, 'target.txt'), join(root, 'link.txt'))
    context = withProject({ root, hidden: [join(root, '.wishem-secrets.json')] })
    await put('.wishem-secrets.json')
    await put('.wishem-secrets.json.tmp-123')
    expect(paths(await listProjectFiles(context, {}))).toEqual(['.gitignore', 'keep.txt'])
  })

  it('lists a link to a file in the project and walks no link to a folder', async () => {
    await put('real/inner.txt', 'in')
    await symlink(join(root, 'real/inner.txt'), join(root, 'alias.txt'))
    await symlink(join(root, 'real'), join(root, 'dirlink'))
    const result = await listProjectFiles(context, {})
    expect(paths(result)).toEqual(['alias.txt', 'real/', 'real/inner.txt'])
  })

  it('stops at 1000 entries', async () => {
    await mkdir(join(root, 'art'))
    await Promise.all(
      Array.from({ length: 1200 }, (_, index) =>
        writeFile(join(root, 'art', `f${String(index).padStart(4, '0')}`), ''),
      ),
    )
    const result = await listProjectFiles(context, { folder: 'art' })
    expect(PROJECT_LIST_LIMIT).toBe(1000)
    expect(result.ok && (result.value.entries as unknown[]).length).toBe(1000)
    expect(result.ok && result.value.truncated).toBe(true)
  })

  it('refuses a folder outside the project', async () => {
    const result = await listProjectFiles(context, { folder: '../x' })
    expect(result).toEqual({ ok: false, text: 'The path ../x is not in the project folder.' })
  })

  it('refuses a folder that does not exist', async () => {
    const result = await listProjectFiles(context, { folder: 'nope' })
    expect(result).toEqual({ ok: false, text: 'The file nope does not exist.' })
  })
})

describe('readProjectFile', () => {
  it('gives the text and the size', async () => {
    await put('asset-slots.json', '{"a":1}\n')
    expect(await readProjectFile(context, { path: 'asset-slots.json' })).toEqual({
      ok: true,
      value: { path: 'asset-slots.json', text: '{"a":1}\n', bytes: 8 },
    })
  })

  it('gives the text after a hand edit', async () => {
    await put('a.json', 'one')
    await readProjectFile(context, { path: 'a.json' })
    await put('a.json', 'two!')
    const result = await readProjectFile(context, { path: 'a.json' })
    expect(result.ok && result.value.text).toBe('two!')
  })

  it('changes nothing', async () => {
    await put('a.json', 'one')
    const time = new Date(2020, 1, 1)
    await utimes(join(root, 'a.json'), time, time)
    await readProjectFile(context, { path: 'a.json' })
    expect((await stat(join(root, 'a.json'))).mtimeMs).toBe(time.getTime())
  })

  it('gives an error for a PNG file', async () => {
    await put('product/model/assets/player-ship.png', new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0xff, 0xfe, 0x00]))
    expect(await readProjectFile(context, { path: 'product/model/assets/player-ship.png' })).toEqual({
      ok: false,
      text: 'The file product/model/assets/player-ship.png is not a text file.',
    })
  })

  it('gives an error for a NUL byte', async () => {
    await put('a.txt', 'ab\0cd')
    expect(await readProjectFile(context, { path: 'a.txt' })).toEqual({
      ok: false,
      text: 'The file a.txt is not a text file.',
    })
  })

  it('gives an error for a file above the limit, and reads the limit', async () => {
    await put('big.txt', 'a'.repeat(PROJECT_FILE_LIMIT + 1))
    await put('edge.txt', 'a'.repeat(PROJECT_FILE_LIMIT))
    expect(await readProjectFile(context, { path: 'big.txt' })).toEqual({
      ok: false,
      text: 'The file big.txt has more than 262144 bytes.',
    })
    const edge = await readProjectFile(context, { path: 'edge.txt' })
    expect(edge.ok && edge.value.bytes).toBe(PROJECT_FILE_LIMIT)
  })

  it('gives an error for a folder', async () => {
    await mkdir(join(root, 'dir'))
    expect(await readProjectFile(context, { path: 'dir' })).toEqual({
      ok: false,
      text: 'The file dir is not a regular file.',
    })
  })

  it('gives an error for a file that does not exist', async () => {
    expect(await readProjectFile(context, { path: 'slots.json' })).toEqual({
      ok: false,
      text: 'The file slots.json does not exist.',
    })
  })

  it('refuses .env, a link out, and a hidden file', async () => {
    await put('.env', 'KEY=1')
    await writeFile(join(outside, 'target.txt'), 'out')
    await symlink(join(outside, 'target.txt'), join(root, 'link.txt'))
    await put('store.json', '{}')
    context = withProject({ root, hidden: [join(root, 'store.json')] })
    expect(await readProjectFile(context, { path: '.env' })).toEqual({
      ok: false,
      text: 'The file .env can hold a secret. The tool does not read it.',
    })
    expect((await readProjectFile(context, { path: 'link.txt' })).ok).toBe(false)
    expect((await readProjectFile(context, { path: 'store.json' })).ok).toBe(false)
  })
})
