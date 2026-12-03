import { spawnSync } from 'node:child_process'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { readCodeFileSync, readCodeFolders } from './code-folders.js'

const NOT_REGULAR = 'it is not a regular file'
const posix = process.platform !== 'win32'
const isRoot = typeof process.getuid === 'function' && process.getuid() === 0

describe('readCodeFolders', () => {
  let root: string
  let scripts: string
  let views: string

  const write = (folder: string, name: string, content: string | Buffer) => {
    fs.writeFileSync(path.join(folder, name), content)
  }

  beforeEach(() => {
    root = fs.mkdtempSync(path.join(os.tmpdir(), 'code-folders-'))
    scripts = path.join(root, 'scripts')
    views = path.join(root, 'views')
    fs.mkdirSync(scripts)
    fs.mkdirSync(views)
  })

  afterEach(() => {
    vi.restoreAllMocks()
    fs.rmSync(root, { recursive: true, force: true })
  })

  it('reads the code files of both roles', async () => {
    write(scripts, 'Color.ts', 'color')
    write(views, 'Count.tsx', 'count')
    const read = await readCodeFolders({ scripts, views })
    expect(read.files).toEqual({ 'scripts/Color.ts': 'color', 'views/Count.tsx': 'count' })
    expect(read.held.size).toBe(0)
    expect(read.unreadable.size).toBe(0)
  })

  it('reads one role when the other has no folder', async () => {
    write(scripts, 'Color.ts', 'color')
    write(views, 'Count.tsx', 'count')
    const read = await readCodeFolders({ views })
    expect(read.files).toEqual({ 'views/Count.tsx': 'count' })
    expect(read.unreadable.size).toBe(0)
  })

  it('takes only code file names, with no sub-folder, no generated file, and no storage file', async () => {
    write(scripts, 'Color.ts', 'a')
    write(scripts, 'Color.test.ts', 'b')
    write(scripts, 'Color.script.gen.ts', 'c')
    write(scripts, 'notes.md', 'd')
    write(scripts, '.Color.ts.1a2b3c4d.wishem-old', 'e')
    write(scripts, '.Color.ts.1a2b3c4d.tmp', 'f')
    fs.mkdirSync(path.join(scripts, 'lib'))
    write(path.join(scripts, 'lib'), 'more.ts', 'g')
    const spy = vi.spyOn(fs, 'openSync')
    const read = await readCodeFolders({ scripts })
    expect(read.files).toEqual({ 'scripts/Color.ts': 'a' })
    expect(read.held.size).toBe(0)
    expect(spy.mock.calls.map((call) => path.basename(String(call[0])))).toEqual(['Color.ts'])
  })

  it('gives the files in the order of the names', async () => {
    for (const name of ['c.ts', 'a.ts', 'B.ts']) {
      write(scripts, name, name)
    }
    write(views, 'z.ts', 'z')
    const read = await readCodeFolders({ scripts, views })
    expect(Object.keys(read.files)).toEqual(['scripts/B.ts', 'scripts/a.ts', 'scripts/c.ts', 'views/z.ts'])
  })

  it.skipIf(!posix)(
    'holds a link to a file in the folder and a link out of the folder, and reads no target',
    async () => {
      write(scripts, 'Real.ts', 'real')
      const outside = path.join(root, 'outside.txt')
      fs.writeFileSync(outside, 'secret')
      fs.symlinkSync('Real.ts', path.join(scripts, 'Inside.ts'))
      fs.symlinkSync(outside, path.join(scripts, 'Leak.ts'))
      const opened = vi.spyOn(fs, 'openSync')
      const read = await readCodeFolders({ scripts })
      expect(read.files).toEqual({ 'scripts/Real.ts': 'real' })
      expect(read.held.get('scripts/Inside.ts')).toBe(NOT_REGULAR)
      expect(read.held.get('scripts/Leak.ts')).toBe(NOT_REGULAR)
      expect(opened.mock.calls.map((call) => path.basename(String(call[0])))).toEqual(['Real.ts'])
    },
  )

  it.skipIf(!posix)('holds a link to a folder with a code file name', async () => {
    fs.mkdirSync(path.join(root, 'target'))
    fs.symlinkSync(path.join(root, 'target'), path.join(scripts, 'Dir.ts'))
    fs.mkdirSync(path.join(scripts, 'Real.ts'))
    const read = await readCodeFolders({ scripts })
    expect(read.files).toEqual({})
    expect(read.held.get('scripts/Dir.ts')).toBe(NOT_REGULAR)
    expect(read.held.get('scripts/Real.ts')).toBe(NOT_REGULAR)
  })

  it.skipIf(!posix)('holds a FIFO and does not block', async () => {
    spawnSync('mkfifo', [path.join(scripts, 'Pipe.ts')])
    write(scripts, 'Color.ts', 'color')
    const read = await readCodeFolders({ scripts })
    expect(read.files).toEqual({ 'scripts/Color.ts': 'color' })
    expect(read.held.get('scripts/Pipe.ts')).toBe(NOT_REGULAR)
  })

  it('takes a file of 262144 bytes and holds a file of 262145 bytes', async () => {
    write(scripts, 'Fits.ts', 'a'.repeat(262144))
    write(scripts, 'Large.ts', 'a'.repeat(262145))
    const read = await readCodeFolders({ scripts })
    expect(Object.keys(read.files)).toEqual(['scripts/Fits.ts'])
    expect(read.held.get('scripts/Large.ts')).toBe('it has more than 262144 bytes')
  })

  it('holds bytes that are not UTF-8 and a text with U+0000', async () => {
    write(scripts, 'Bad.ts', Buffer.from([0x61, 0xff, 0xfe]))
    write(scripts, 'Nul.ts', 'a\u0000b')
    const read = await readCodeFolders({ scripts })
    expect(read.files).toEqual({})
    expect(read.held.get('scripts/Bad.ts')).toBe('it is not UTF-8 text')
    expect(read.held.get('scripts/Nul.ts')).toBe('it is not UTF-8 text')
  })

  it('keeps a byte order mark and carriage returns', async () => {
    write(scripts, 'Bom.ts', Buffer.from('﻿a\r\nb', 'utf8'))
    const read = await readCodeFolders({ scripts })
    expect(read.files['scripts/Bom.ts']).toBe('﻿a\r\nb')
  })

  it('takes 4194304 bytes and holds the file that is above the total, without a read of it', async () => {
    for (let index = 0; index < 17; index += 1) {
      write(scripts, `f${String(index).padStart(2, '0')}.ts`, 'a'.repeat(262144))
    }
    let bytes = 0
    const original = fs.readSync
    vi.spyOn(fs, 'readSync').mockImplementation((...args: Parameters<typeof fs.readSync>) => {
      const count = (original as (...a: unknown[]) => number)(...args)
      bytes += count
      return count
    })
    const read = await readCodeFolders({ scripts })
    expect(Object.keys(read.files)).toHaveLength(16)
    expect(read.held.get('scripts/f16.ts')).toBe('the code has more than 4194304 bytes')
    expect(bytes).toBeLessThanOrEqual(4194304)
  })

  it('reads at most 4194304 bytes in all, also of files that are not UTF-8 or have U+0000', async () => {
    for (let index = 0; index < 20; index += 1) {
      const name = `f${String(index).padStart(2, '0')}.ts`
      write(scripts, name, index % 2 === 0 ? Buffer.alloc(262144, 0xff) : Buffer.alloc(262144, 0))
    }
    let bytes = 0
    const original = fs.readSync
    vi.spyOn(fs, 'readSync').mockImplementation((...args: Parameters<typeof fs.readSync>) => {
      const count = (original as (...a: unknown[]) => number)(...args)
      bytes += count
      return count
    })
    const read = await readCodeFolders({ scripts })
    expect(bytes).toBeLessThanOrEqual(4194304)
    expect(read.files).toEqual({})
    expect(read.held.size).toBe(20)
  })

  it('holds the 1001st file, counting both roles', async () => {
    for (let index = 0; index < 600; index += 1) {
      write(scripts, `s${String(index).padStart(4, '0')}.ts`, 'a')
    }
    for (let index = 0; index < 401; index += 1) {
      write(views, `v${String(index).padStart(4, '0')}.ts`, 'a')
    }
    const read = await readCodeFolders({ scripts, views })
    expect(Object.keys(read.files)).toHaveLength(1000)
    expect([...read.held]).toEqual([['views/v0400.ts', 'the code has more than 1000 files']])
  })

  describe('with the last sync', () => {
    it('holds only the file that grows above the total', async () => {
      const synced: Record<string, string> = { 'scripts/a-grown.ts': 'x' }
      for (let index = 0; index < 16; index += 1) {
        const name = `f${String(index).padStart(2, '0')}.ts`
        synced[`scripts/${name}`] = 'b'.repeat(262144)
        write(scripts, name, 'b'.repeat(262144))
      }
      write(scripts, 'a-grown.ts', 'g'.repeat(100))
      const read = await readCodeFolders({ scripts }, synced)
      expect(Object.keys(read.files)).toHaveLength(16)
      expect([...read.held.keys()]).toEqual(['scripts/a-grown.ts'])
    })

    it('holds only the five files that the part does not have', async () => {
      const synced: Record<string, string> = {}
      for (let index = 0; index < 1000; index += 1) {
        const name = `f${String(index).padStart(4, '0')}.ts`
        synced[`scripts/${name}`] = 'a'
        write(scripts, name, 'a')
      }
      for (let index = 0; index < 5; index += 1) {
        write(scripts, `a-extra${String(index)}.ts`, 'a')
      }
      const read = await readCodeFolders({ scripts }, synced)
      expect(Object.keys(read.files)).toHaveLength(1000)
      expect([...read.held.keys()]).toEqual(Array.from({ length: 5 }, (_, i) => `scripts/a-extra${String(i)}.ts`))
    })
  })

  it('makes the role unreadable when the folder does not exist', async () => {
    const read = await readCodeFolders({ scripts, views: path.join(root, 'missing') })
    expect(read.unreadable.get('views')?.code).toBe('ENOENT')
    expect(read.unreadable.get('views')?.reason).toContain('ENOENT')
    expect(read.unreadable.has('scripts')).toBe(false)
  })

  it.skipIf(!posix)('reads through a folder that is a link', async () => {
    write(scripts, 'Color.ts', 'color')
    const link = path.join(root, 'link')
    fs.symlinkSync(scripts, link)
    const read = await readCodeFolders({ scripts: link })
    expect(read.files).toEqual({ 'scripts/Color.ts': 'color' })
  })

  it.skipIf(!posix || isRoot)('holds a file with no read permission, with the message of the error', async () => {
    write(scripts, 'Locked.ts', 'locked')
    fs.chmodSync(path.join(scripts, 'Locked.ts'), 0o000)
    const read = await readCodeFolders({ scripts })
    expect(read.held.get('scripts/Locked.ts')).toContain('EACCES')
  })

  it.skipIf(!posix)('holds a synced file whose lstat fails, and keeps the other files and the role', async () => {
    write(scripts, 'Bad.ts', 'bad')
    write(scripts, 'Good.ts', 'good')
    const original = fs.lstatSync
    vi.spyOn(fs, 'lstatSync').mockImplementation(((file: fs.PathLike, ...rest: unknown[]) => {
      if (String(file).endsWith('Bad.ts')) {
        throw Object.assign(new Error('EACCES: mocked lstat'), { code: 'EACCES' })
      }
      return (original as (...a: unknown[]) => unknown)(file, ...rest)
    }) as typeof fs.lstatSync)
    const read = await readCodeFolders({ scripts }, { 'scripts/Bad.ts': 'bad', 'scripts/Good.ts': 'good' })
    expect(read.unreadable.size).toBe(0)
    expect(read.files).toEqual({ 'scripts/Good.ts': 'good' })
    expect(read.held.get('scripts/Bad.ts')).toBe('EACCES: mocked lstat')
  })

  it('holds a file that does not exist after the listing', async () => {
    write(scripts, 'Gone.ts', 'gone')
    const original = fs.lstatSync
    vi.spyOn(fs, 'lstatSync').mockImplementation(((file: fs.PathLike, ...rest: unknown[]) => {
      const result = (original as (...a: unknown[]) => unknown)(file, ...rest)
      fs.unlinkSync(file)
      return result
    }) as typeof fs.lstatSync)
    const read = await readCodeFolders({ scripts })
    expect(read.files).toEqual({})
    expect(read.held.get('scripts/Gone.ts')).toBe('the file does not exist')
  })
})

describe('readCodeFileSync', () => {
  let root: string

  beforeEach(() => {
    root = fs.mkdtempSync(path.join(os.tmpdir(), 'code-file-'))
  })

  afterEach(() => {
    vi.restoreAllMocks()
    fs.rmSync(root, { recursive: true, force: true })
  })

  it('gives the text of a regular file', () => {
    const file = path.join(root, 'Color.ts')
    fs.writeFileSync(file, '﻿color\r\n')
    expect(readCodeFileSync(file)).toEqual({ kind: 'text', text: '﻿color\r\n' })
  })

  it('gives a reason for a file above the limit, a text that is not UTF-8, and a text with U+0000', () => {
    const large = path.join(root, 'Large.ts')
    fs.writeFileSync(large, 'a'.repeat(262145))
    const bad = path.join(root, 'Bad.ts')
    fs.writeFileSync(bad, Buffer.from([0xff]))
    const nul = path.join(root, 'Nul.ts')
    fs.writeFileSync(nul, '\u0000')
    expect(readCodeFileSync(large)).toEqual({ kind: 'reason', reason: 'it has more than 262144 bytes' })
    expect(readCodeFileSync(bad)).toEqual({ kind: 'reason', reason: 'it is not UTF-8 text' })
    expect(readCodeFileSync(nul)).toEqual({ kind: 'reason', reason: 'it is not UTF-8 text' })
  })

  it('gives a reason for a folder', () => {
    expect(readCodeFileSync(root)).toEqual({ kind: 'reason', reason: NOT_REGULAR })
  })

  it.skipIf(!posix)('gives a reason for a link, and reads no target', () => {
    const target = path.join(root, 'target.txt')
    fs.writeFileSync(target, 'secret')
    const link = path.join(root, 'Link.ts')
    fs.symlinkSync(target, link)
    const opened = vi.spyOn(fs, 'openSync')
    expect(readCodeFileSync(link)).toEqual({ kind: 'reason', reason: NOT_REGULAR })
    expect(opened).not.toHaveBeenCalled()
  })

  it.skipIf(!posix || isRoot)('gives the message and the code of an error', () => {
    const file = path.join(root, 'Locked.ts')
    fs.writeFileSync(file, 'locked')
    fs.chmodSync(file, 0o000)
    const result = readCodeFileSync(file)
    expect(result).toMatchObject({ kind: 'reason', code: 'EACCES' })
  })

  it('gives absent for a path with no entry', () => {
    expect(readCodeFileSync(path.join(root, 'None.ts'))).toEqual({ kind: 'absent' })
  })

  it.skipIf(!posix)('does not follow a link that replaces the file between the lstat and the open', () => {
    const file = path.join(root, 'Color.ts')
    const target = path.join(root, 'target.txt')
    fs.writeFileSync(file, 'color')
    fs.writeFileSync(target, 'LEAK')
    const original = fs.lstatSync
    vi.spyOn(fs, 'lstatSync').mockImplementation(((p: fs.PathLike, ...rest: unknown[]) => {
      const result = (original as (...a: unknown[]) => unknown)(p, ...rest)
      fs.unlinkSync(p)
      fs.symlinkSync(target, p)
      return result
    }) as typeof fs.lstatSync)
    expect(readCodeFileSync(file)).toEqual({ kind: 'reason', reason: NOT_REGULAR })
  })

  it.skipIf(!posix)(
    'does not block on a FIFO that replaces the file between the lstat and the open',
    () => {
      const here = path.dirname(fileURLToPath(import.meta.url))
      const source = path.join(here, 'code-folders.ts')
      const file = path.join(root, 'Pipe.ts')
      const script = `
        import fs from 'node:fs'
        import { spawnSync } from 'node:child_process'
        import { registerHooks } from 'node:module'
        registerHooks({
          resolve: (specifier, context, next) => {
            try {
              return next(specifier, context)
            } catch (error) {
              if (error.code === 'ERR_MODULE_NOT_FOUND' && /^\\.{1,2}\\/.+\\.js$/.test(specifier)) {
                return next(specifier.replace(/\\.js$/, '.ts'), context)
              }
              throw error
            }
          },
        })
        const { readCodeFileSync } = await import(${JSON.stringify(source)})
        const file = ${JSON.stringify(file)}
        fs.writeFileSync(file, 'color')
        const original = fs.lstatSync
        fs.lstatSync = (...args) => {
          const result = original(...args)
          fs.unlinkSync(file)
          spawnSync('mkfifo', [file])
          return result
        }
        console.log(JSON.stringify(readCodeFileSync(file)))
      `
      const run = spawnSync(process.execPath, ['--conditions=source', '--input-type=module', '-e', script], {
        encoding: 'utf8',
        timeout: 30_000,
        killSignal: 'SIGKILL',
      })
      expect(run.stderr).toBe('')
      expect(JSON.parse(run.stdout)).toEqual({ kind: 'reason', reason: NOT_REGULAR })
    },
    60_000,
  )
})
