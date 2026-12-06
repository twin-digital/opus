import { spawnSync } from 'node:child_process'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { copyMoved, keepMoved, makeReplacedFolder, prepareChange, putBack } from './replace-file.js'
import type { CommitStep } from './replace-file.js'

const random = vi.hoisted(() => ({ queue: [] as string[] }))

vi.mock('node:crypto', async (importOriginal) => {
  const actual = await importOriginal<typeof import('node:crypto')>()
  return {
    ...actual,
    randomBytes: (size: number) => {
      const next = random.queue.shift()
      return next === undefined ? actual.randomBytes(size) : Buffer.from(next, 'hex')
    },
  }
})

const posix = process.platform !== 'win32'
const S = 'old text S'
const N = 'new text N'

const errno = (code: string) => Object.assign(new Error(`${code}: mocked`), { code })

type FsName = 'renameSync' | 'linkSync' | 'unlinkSync' | 'openSync' | 'copyFileSync' | 'mkdirSync' | 'lstatSync'

/**
 * Makes a call of `fs` fail when `when` is true, and passes the other calls on.
 */
const failOn = (name: FsName, when: (args: unknown[]) => boolean, code: string) => {
  const original = fs[name] as (...args: unknown[]) => unknown
  return vi.spyOn(fs, name as 'renameSync').mockImplementation((...args: unknown[]) => {
    if (when(args)) {
      throw errno(code)
    }
    return original(...args)
  })
}

describe('replace-file', () => {
  let root: string
  let code: string
  let target: string

  const read = (file: string) => fs.readFileSync(file, 'utf8')
  const names = (folder: string) => fs.readdirSync(folder).sort()
  const mkfifo = (file: string) => spawnSync('mkfifo', [file])
  const ino = (file: string) => fs.lstatSync(file, { bigint: true }).ino

  beforeEach(() => {
    root = fs.mkdtempSync(path.join(os.tmpdir(), 'replace-file-'))
    code = path.join(root, 'scripts')
    fs.mkdirSync(code)
    target = path.join(code, 'Color.ts')
    random.queue.length = 0
  })

  afterEach(() => {
    vi.restoreAllMocks()
    vi.useRealTimers()
    fs.rmSync(root, { recursive: true, force: true })
  })

  describe('prepareChange', () => {
    it('writes a file and moves the old one aside, with the same inode', async () => {
      fs.writeFileSync(target, S)
      const before = ino(target)
      const prepared = await prepareChange({ target, text: N, expected: S, hardLinks: true })
      expect(names(code).some((name) => name.endsWith('.tmp'))).toBe(true)
      const result = prepared.commit()
      expect(result.result).toBe('done')
      expect(read(target)).toBe(N)
      expect(result.moved).toMatch(/\.Color\.ts\.[0-9a-f]{8}\.wishem-old$/)
      expect(read(result.moved as string)).toBe(S)
      expect(ino(result.moved as string)).toBe(before)
      expect(names(code)).toHaveLength(2)
    })

    it('writes a new file', async () => {
      const prepared = await prepareChange({ target, text: N, expected: undefined, hardLinks: true })
      const result = prepared.commit()
      expect(result).toEqual({ result: 'done' })
      expect(names(code)).toEqual(['Color.ts'])
      expect(read(target)).toBe(N)
    })

    it('removes a file and keeps it aside', async () => {
      fs.writeFileSync(target, S)
      const prepared = await prepareChange({ target, text: null, expected: S, hardLinks: true })
      const result = prepared.commit()
      expect(result.result).toBe('done')
      expect(fs.existsSync(target)).toBe(false)
      expect(read(result.moved as string)).toBe(S)
      expect(names(code)).toHaveLength(1)
    })

    it('has a commit that is synchronous', async () => {
      fs.writeFileSync(target, S)
      const prepared = await prepareChange({ target, text: N, expected: S, hardLinks: true })
      const result = prepared.commit() as unknown
      expect(result).not.toBeInstanceOf(Promise)
      expect((result as { result: string }).result).toBe('done')
    })

    it.skipIf(!posix)('opens the temporary file with the mode of the old file', async () => {
      fs.writeFileSync(target, S)
      fs.chmodSync(target, 0o600)
      const open = vi.spyOn(fs.promises, 'open')
      await prepareChange({ target, text: N, expected: S, hardLinks: true })
      expect(open).toHaveBeenCalledTimes(1)
      expect(open.mock.calls[0][2]).toBe(0o600)
    })

    it.skipIf(!posix)('gives the new file the mode of the old file', async () => {
      for (const mode of [0o755, 0o600]) {
        fs.writeFileSync(target, S)
        fs.chmodSync(target, mode)
        const prepared = await prepareChange({ target, text: N, expected: S, hardLinks: true })
        prepared.commit()
        expect(fs.statSync(target).mode & 0o7777).toBe(mode)
        fs.rmSync(target)
        for (const name of names(code)) {
          fs.rmSync(path.join(code, name))
        }
      }
    })

    it('removes the temporary file on discard', async () => {
      fs.writeFileSync(target, S)
      const prepared = await prepareChange({ target, text: N, expected: S, hardLinks: true })
      prepared.discard()
      expect(names(code)).toEqual(['Color.ts'])
      expect(read(target)).toBe(S)
    })

    it('leaves no temporary file after each result', async () => {
      fs.writeFileSync(target, 'person text')
      const prepared = await prepareChange({ target, text: N, expected: S, hardLinks: true })
      expect(prepared.commit().result).toBe('edit')
      expect(names(code)).toEqual(['Color.ts'])
      fs.rmSync(target)
      const second = await prepareChange({ target, text: N, expected: S, hardLinks: true })
      expect(second.commit().result).toBe('edit')
      expect(names(code)).toEqual([])
    })

    it('calls onStep in order', async () => {
      const steps: [CommitStep, string][] = []
      const onStep = (step: CommitStep, file: string) => steps.push([step, file])
      fs.writeFileSync(target, S)
      const write = await prepareChange({ target, text: N, expected: S, hardLinks: true, onStep })
      write.commit()
      expect(steps).toEqual((['start', 'moved', 'compared', 'placed', 'done'] as const).map((step) => [step, target]))
      steps.length = 0
      fs.rmSync(target)
      const created = await prepareChange({ target, text: N, expected: undefined, hardLinks: true, onStep })
      created.commit()
      expect(steps.map(([step]) => step)).toEqual(['start', 'placed', 'done'])
      steps.length = 0
      const removal = await prepareChange({ target, text: null, expected: N, hardLinks: true, onStep })
      removal.commit()
      expect(steps.map(([step]) => step)).toEqual(['start', 'moved', 'compared', 'placed', 'done'])
    })

    it('gives edit and keeps a file that differs from S, with the steps up to the compare', async () => {
      const steps: string[] = []
      fs.writeFileSync(target, 'person text')
      const before = ino(target)
      const prepared = await prepareChange({
        target,
        text: N,
        expected: S,
        hardLinks: true,
        onStep: (step) => steps.push(step),
      })
      expect(prepared.commit()).toEqual({ result: 'edit' })
      expect(read(target)).toBe('person text')
      expect(ino(target)).toBe(before)
      expect(steps).toEqual(['start', 'moved', 'compared'])
      expect(names(code)).toEqual(['Color.ts'])
    })

    it('gives edit when the file is gone at the move', async () => {
      fs.writeFileSync(target, S)
      const prepared = await prepareChange({ target, text: N, expected: S, hardLinks: true })
      fs.rmSync(target)
      expect(prepared.commit()).toEqual({ result: 'edit' })
      expect(names(code)).toEqual([])
    })

    it('fails with nothing changed when the rename of the new file fails with EBUSY', async () => {
      fs.writeFileSync(target, S)
      const before = ino(target)
      const prepared = await prepareChange({ target, text: N, expected: S, hardLinks: true })
      failOn('renameSync', ([, to]) => to === target, 'EBUSY')
      const result = prepared.commit()
      expect(result.result).toBe('failed')
      expect((result.error as NodeJS.ErrnoException).code).toBe('EBUSY')
      expect(read(target)).toBe(S)
      expect(ino(target)).toBe(before)
      expect(names(code)).toEqual(['Color.ts'])
    })

    it('gives edit and keeps the file at the path when the read of the moved file fails', async () => {
      fs.writeFileSync(target, S)
      const prepared = await prepareChange({ target, text: N, expected: S, hardLinks: true })
      failOn('openSync', ([file]) => String(file).endsWith('.wishem-old'), 'EIO')
      const result = prepared.commit()
      expect(result.result).toBe('edit')
      expect(read(target)).toBe(S)
      expect(names(code)).toEqual(['Color.ts'])
    })

    it('fails with nothing changed when the link of the old file fails with ENOSPC', async () => {
      fs.writeFileSync(target, S)
      const before = ino(target)
      const prepared = await prepareChange({ target, text: N, expected: S, hardLinks: true })
      failOn('linkSync', ([from]) => from === target, 'ENOSPC')
      const result = prepared.commit()
      expect(result.result).toBe('failed')
      expect((result.error as NodeJS.ErrnoException).code).toBe('ENOSPC')
      expect(read(target)).toBe(S)
      expect(ino(target)).toBe(before)
      expect(names(code)).toEqual(['Color.ts'])
    })

    it('gives done when the unlink of the temporary file of a new file fails', async () => {
      const prepared = await prepareChange({ target, text: N, expected: undefined, hardLinks: true })
      failOn('unlinkSync', ([file]) => String(file).endsWith('.tmp'), 'EPERM')
      const result = prepared.commit()
      expect(result.result).toBe('done')
      expect(read(target)).toBe(N)
    })

    it('copies the old file and renames the new file over the path when there are no hard links', async () => {
      fs.writeFileSync(target, S)
      const link = vi.spyOn(fs, 'linkSync')
      const prepared = await prepareChange({ target, text: N, expected: S, hardLinks: false })
      const result = prepared.commit()
      expect(result.result).toBe('done')
      expect(link).not.toHaveBeenCalled()
      expect(read(target)).toBe(N)
      expect(names(code)).toHaveLength(2)
    })

    it('gives edit and keeps a later file when there are no hard links', async () => {
      fs.writeFileSync(target, S)
      const prepared = await prepareChange({
        target,
        text: N,
        expected: S,
        hardLinks: false,
        onStep: (step) => {
          if (step === 'compared') {
            fs.writeFileSync(target, 'later')
          }
        },
      })
      const result = prepared.commit()
      expect(result.result).toBe('edit')
      expect(read(target)).toBe('later')
      expect(read(result.moved as string)).toBe(S)
      expect(names(code).filter((name) => name.endsWith('.tmp'))).toEqual([])
    })

    it('does not use a hex number that a .tmp of the name has', async () => {
      fs.writeFileSync(target, S)
      const taken = path.join(code, '.Color.ts.aabbccdd.tmp')
      fs.writeFileSync(taken, 'KEEP')
      random.queue.push('aabbccdd', '11223344')
      const result = (await prepareChange({ target, text: N, expected: S, hardLinks: true })).commit()
      expect(read(taken)).toBe('KEEP')
      expect(result.moved).toBe(path.join(code, '.Color.ts.11223344.wishem-old'))
    })

    it('does not use a hex number that a .wishem-old of the name has', async () => {
      fs.writeFileSync(target, S)
      const taken = path.join(code, '.Color.ts.aabbccdd.wishem-old')
      fs.writeFileSync(taken, 'KEEP')
      random.queue.push('aabbccdd', '11223344')
      const result = (await prepareChange({ target, text: N, expected: S, hardLinks: true })).commit()
      expect(read(taken)).toBe('KEEP')
      expect(result.moved).toBe(path.join(code, '.Color.ts.11223344.wishem-old'))
    })
  })

  describe('putBack', () => {
    let moved: string
    beforeEach(() => {
      moved = path.join(code, '.Color.ts.aabbccdd.wishem-old')
    })

    it('links a regular file back and unlinks the moved name', () => {
      fs.writeFileSync(moved, S)
      const before = ino(moved)
      const steps: string[] = []
      expect(putBack(moved, target, true, (step, file) => steps.push(`${step}:${file}`))).toBe('back')
      expect(read(target)).toBe(S)
      expect(ino(target)).toBe(before)
      expect(fs.existsSync(moved)).toBe(false)
      expect(steps).toEqual([`back-linked:${target}`])
    })

    it('gives later when the path has a file', () => {
      fs.writeFileSync(moved, S)
      fs.writeFileSync(target, 'later')
      expect(putBack(moved, target, true)).toBe('later')
      expect(read(target)).toBe('later')
      expect(read(moved)).toBe(S)
    })

    it.skipIf(!posix)('puts a link back with a rename', () => {
      const outside = path.join(root, 'outside.txt')
      fs.writeFileSync(outside, 'outside')
      fs.symlinkSync(outside, moved)
      expect(putBack(moved, target, true)).toBe('back')
      expect(fs.lstatSync(target).isSymbolicLink()).toBe(true)
      expect(read(outside)).toBe('outside')
      expect(fs.existsSync(moved)).toBe(false)
    })

    it.skipIf(!posix)('puts a FIFO back with a rename', () => {
      mkfifo(moved)
      expect(putBack(moved, target, true)).toBe('back')
      expect(fs.lstatSync(target).isFIFO()).toBe(true)
    })

    it('puts a folder back with a rename, and not over a folder at the path', () => {
      fs.mkdirSync(moved)
      fs.writeFileSync(path.join(moved, 'inner.txt'), 'inner')
      fs.mkdirSync(target)
      expect(putBack(moved, target, true)).toBe('later')
      fs.rmdirSync(target)
      expect(putBack(moved, target, true)).toBe('back')
      expect(read(path.join(target, 'inner.txt'))).toBe('inner')
    })

    it('uses a rename when the link fails with EPERM', () => {
      fs.writeFileSync(moved, S)
      failOn('linkSync', () => true, 'EPERM')
      expect(putBack(moved, target, true)).toBe('back')
      expect(read(target)).toBe(S)
      expect(fs.existsSync(moved)).toBe(false)
    })

    it('uses a rename and no link when there are no hard links', () => {
      fs.writeFileSync(moved, S)
      const link = vi.spyOn(fs, 'linkSync')
      expect(putBack(moved, target, false)).toBe('back')
      expect(link).not.toHaveBeenCalled()
      fs.writeFileSync(moved, S)
      expect(putBack(moved, target, false)).toBe('later')
    })

    it('gives aside and keeps the bytes when each way fails', () => {
      fs.writeFileSync(moved, S)
      failOn('linkSync', () => true, 'EIO')
      failOn('renameSync', () => true, 'EIO')
      expect(putBack(moved, target, true)).toBe('aside')
      expect(read(moved)).toBe(S)
      expect(fs.existsSync(target)).toBe(false)
    })

    it('gives gone when the moved file does not exist', () => {
      expect(putBack(moved, target, true)).toBe('gone')
      expect(fs.existsSync(target)).toBe(false)
    })
  })

  describe('makeReplacedFolder', () => {
    it('makes a folder with the time and four hex digits', () => {
      vi.useFakeTimers({ toFake: ['Date'] })
      vi.setSystemTime(new Date('2026-12-01T10:15:30.123Z'))
      const folder = makeReplacedFolder(root)
      expect(path.relative(root, folder)).toMatch(/^\.wishem[\\/]replaced[\\/]2026-12-01T10-15-30-123Z-[0-9a-f]{4}$/)
      expect(fs.statSync(folder).isDirectory()).toBe(true)
      expect(fs.readdirSync(folder)).toEqual([])
    })

    it('gives a different folder to each call', () => {
      expect(makeReplacedFolder(root)).not.toBe(makeReplacedFolder(root))
    })

    it('takes a different hex number when the folder exists', () => {
      vi.useFakeTimers({ toFake: ['Date'] })
      vi.setSystemTime(new Date('2026-12-01T10:15:30.123Z'))
      random.queue.push('aabb')
      const first = makeReplacedFolder(root)
      fs.writeFileSync(path.join(first, 'keep.txt'), 'KEEP')
      random.queue.push('aabb', 'ccdd')
      const second = makeReplacedFolder(root)
      expect(second).not.toBe(first)
      expect(read(path.join(first, 'keep.txt'))).toBe('KEEP')
      expect(path.basename(second)).toMatch(/-ccdd$/)
    })

    it('throws when .wishem is a file', () => {
      fs.writeFileSync(path.join(root, '.wishem'), 'file')
      expect(() => makeReplacedFolder(root)).toThrow()
    })
  })

  describe('keepMoved and copyMoved', () => {
    let moved: string
    let folder: string
    const move = (overrides: Partial<Parameters<typeof keepMoved>[0]> = {}) => ({
      moved,
      target,
      folder,
      role: 'scripts' as const,
      modelFolder: root,
      ...overrides,
    })

    beforeEach(() => {
      moved = path.join(code, '.Color.ts.aabbccdd.wishem-old')
      folder = makeReplacedFolder(root)
    })

    it('moves a file with a rename, with the same inode', () => {
      fs.writeFileSync(moved, S)
      const before = ino(moved)
      const kept = keepMoved(move())
      expect(kept).toEqual({ place: path.join(folder, 'scripts', 'Color.ts'), crossDevice: false })
      expect(ino(kept.place as string)).toBe(before)
      expect(fs.existsSync(moved)).toBe(false)
    })

    it('waits for a copy on EXDEV, and copies no FIFO and no link', () => {
      fs.writeFileSync(moved, S)
      failOn('renameSync', ([from]) => from === moved, 'EXDEV')
      const copy = vi.spyOn(fs, 'copyFileSync')
      expect(keepMoved(move())).toEqual({ place: moved, crossDevice: true })
      expect(read(moved)).toBe(S)
      if (posix) {
        fs.rmSync(moved)
        mkfifo(moved)
        const fifo = keepMoved(move())
        expect(fifo.place).toBe(moved)
        expect(fifo.crossDevice).toBe(false)
        expect((fifo.error as NodeJS.ErrnoException).code).toBe('EXDEV')
        fs.rmSync(moved)
        fs.symlinkSync(path.join(root, 'nowhere'), moved)
        const link = keepMoved(move())
        expect(link.place).toBe(moved)
        expect(link.crossDevice).toBe(false)
        expect(fs.lstatSync(moved).isSymbolicLink()).toBe(true)
      }
      expect(copy).not.toHaveBeenCalled()
    })

    it('keeps a replaced file that exists, and uses a new folder', () => {
      fs.mkdirSync(path.join(folder, 'scripts'))
      fs.writeFileSync(path.join(folder, 'scripts', 'Color.ts'), 'KEEP')
      fs.writeFileSync(moved, S)
      const kept = keepMoved(move())
      expect(read(path.join(folder, 'scripts', 'Color.ts'))).toBe('KEEP')
      expect(kept.place).not.toBe(path.join(folder, 'scripts', 'Color.ts'))
      expect(read(kept.place as string)).toBe(S)
      expect(path.basename(kept.place as string)).toBe('Color.ts')
      expect(path.dirname(path.dirname(path.dirname(kept.place as string)))).toBe(path.dirname(folder))
    })

    it('uses a new folder when the name differs only in case', () => {
      fs.writeFileSync(moved, S)
      const original = fs.lstatSync
      const dest = path.join(folder, 'scripts', 'Color.ts')
      vi.spyOn(fs, 'lstatSync').mockImplementation(((file: fs.PathLike, ...rest: unknown[]) =>
        String(file) === dest ? original(root) : (original as (...a: unknown[]) => unknown)(file, ...rest)) as never)
      const kept = keepMoved(move())
      expect(kept.place).not.toBe(dest)
      expect(read(kept.place as string)).toBe(S)
    })

    it('leaves the moved file when a person removed the replaced folder', () => {
      fs.writeFileSync(moved, S)
      fs.rmSync(folder, { recursive: true })
      const kept = keepMoved(move())
      expect(kept.place).toBe(moved)
      expect(kept.error).toBeInstanceOf(Error)
      expect(read(moved)).toBe(S)
    })

    it('gives no place when the moved file does not exist', () => {
      expect(keepMoved(move())).toEqual({ crossDevice: false })
      expect(copyMoved(move())).toEqual({ crossDevice: false })
    })

    it.skipIf(!posix)('drops only the moved name when the moved file is the file of its path', () => {
      fs.writeFileSync(target, S)
      fs.linkSync(target, moved)
      const kept = keepMoved(move())
      expect(kept.place).toBeUndefined()
      expect(fs.existsSync(moved)).toBe(false)
      expect(read(target)).toBe(S)
      expect(fs.readdirSync(folder)).toEqual([])
    })

    it('does not take two files as one when their inode numbers are equal only as numbers', () => {
      fs.writeFileSync(target, 'target')
      fs.writeFileSync(moved, S)
      const original = fs.lstatSync
      vi.spyOn(fs, 'lstatSync').mockImplementation((file: fs.PathLike, ...rest: unknown[]) => {
        const result = (original as (...a: unknown[]) => fs.BigIntStats)(file, ...rest)
        const options = rest[0] as { bigint?: boolean } | undefined
        if (options?.bigint === true && String(file) === moved) {
          result.dev = 1n
          result.ino = 2n ** 63n + 1n
        }
        if (options?.bigint === true && String(file) === target) {
          result.dev = 1n
          result.ino = 2n ** 63n + 2n
        }
        return result
      })
      const kept = keepMoved(move())
      expect(read(kept.place as string)).toBe(S)
      expect(read(target)).toBe('target')
    })

    it('copies the bytes and unlinks the moved file', () => {
      fs.writeFileSync(moved, S)
      const kept = copyMoved(move())
      expect(kept.place).toBe(path.join(folder, 'scripts', 'Color.ts'))
      expect(read(kept.place as string)).toBe(S)
      expect(fs.existsSync(moved)).toBe(false)
    })

    it('loses a late write through a handle after the copy, with no error', () => {
      fs.writeFileSync(moved, S)
      const fd = fs.openSync(moved, 'r+')
      try {
        const kept = copyMoved(move())
        expect(() => fs.writeSync(fd, 'late write', 0)).not.toThrow()
        expect(read(kept.place as string)).toBe(S)
        expect(fs.existsSync(moved)).toBe(false)
      } finally {
        fs.closeSync(fd)
      }
    })

    it('copies to a new folder when the replaced file exists, and keeps its bytes', () => {
      fs.mkdirSync(path.join(folder, 'scripts'))
      fs.writeFileSync(path.join(folder, 'scripts', 'Color.ts'), 'KEEP')
      fs.writeFileSync(moved, S)
      const kept = copyMoved(move())
      expect(read(path.join(folder, 'scripts', 'Color.ts'))).toBe('KEEP')
      expect(kept.place).not.toBe(path.join(folder, 'scripts', 'Color.ts'))
      expect(read(kept.place as string)).toBe(S)
      expect(fs.existsSync(moved)).toBe(false)
    })

    it('leaves the moved file when the copy fails', () => {
      fs.writeFileSync(moved, S)
      failOn('copyFileSync', () => true, 'ENOSPC')
      const kept = copyMoved(move())
      expect(kept.place).toBe(moved)
      expect((kept.error as NodeJS.ErrnoException).code).toBe('ENOSPC')
      expect(read(moved)).toBe(S)
    })

    it.skipIf(!posix)('copies no FIFO and no link', () => {
      mkfifo(moved)
      const copy = vi.spyOn(fs, 'copyFileSync')
      expect(copyMoved(move()).place).toBe(moved)
      fs.rmSync(moved)
      fs.symlinkSync(path.join(root, 'nowhere'), moved)
      expect(copyMoved(move()).place).toBe(moved)
      expect(copy).not.toHaveBeenCalled()
    })

    it('drops only the moved name in a copy when the moved file is the file of its path', () => {
      fs.writeFileSync(target, S)
      fs.linkSync(target, moved)
      expect(copyMoved(move()).place).toBeUndefined()
      expect(fs.existsSync(moved)).toBe(false)
      expect(fs.readdirSync(folder)).toEqual([])
    })
  })
})
