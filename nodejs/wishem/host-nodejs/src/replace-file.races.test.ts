import { spawnSync } from 'node:child_process'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { prepareChange } from './replace-file.js'
import type { CommitStep } from './replace-file.js'

const posix = process.platform !== 'win32'
const S = 'old text S'
const N = 'new text N'
const OUTSIDE = 'text of the file outside'

type Op = 'write' | 'new' | 'removal'
type Point = 'start' | 'moved' | 'compared' | 'placed'
type Action = 'inplace' | 'rename' | 'rmnew' | 'handle' | 'remove' | 'link' | 'fifo' | 'dir'

const OPS: Op[] = ['write', 'new', 'removal']
const POINTS: Point[] = ['start', 'moved', 'compared', 'placed']
const ACTIONS: Action[] = ['inplace', 'rename', 'rmnew', 'handle', 'remove', 'link', 'fifo', 'dir']
const KINDS: Action[] = ['link', 'fifo', 'dir']

interface Expected {
  /**
   * The text at the path, or `absent`, `link`, `fifo`, `dir`.
   */
  path: string
  moved?: string
  result: 'done' | 'edit' | 'failed'
  error?: string
}

/**
 * Tells whether the path has no file at the moment of the point.
 */
const emptyAt = (op: Op, point: Point): boolean => {
  if (op === 'new') {
    return point === 'start'
  }
  if (op === 'write') {
    return false
  }
  return point !== 'start'
}

const expectation = (op: Op, point: Point, action: Action, P: string): Expected | undefined => {
  if (op === 'new' && (point === 'moved' || point === 'compared' || action === 'handle')) {
    return undefined
  }
  const empty = emptyAt(op, point)
  const hasOld = op !== 'new'
  const afterChange = op === 'removal' ? 'absent' : N
  const kind = action
  let error: string | undefined
  if (KINDS.includes(action) && !empty) {
    error = 'EEXIST'
  }
  if ((action === 'remove' || action === 'rmnew') && empty) {
    error = 'ENOENT'
  }
  const make = (value: Expected): Expected => (error === undefined ? value : { ...value, error })
  const writes = action === 'inplace' || action === 'rename' || action === 'rmnew'
  const old = hasOld ? S : undefined

  if (op === 'new') {
    if (point === 'start') {
      if (writes) {
        return make({ path: P, result: 'edit' })
      }
      if (action === 'remove') {
        return make({ path: N, result: 'done' })
      }
      return make({ path: kind, result: 'edit' })
    }
  }
  if (point === 'start') {
    if (writes || action === 'handle') {
      return make({ path: P, result: 'edit' })
    }
    if (action === 'remove') {
      return make({ path: 'absent', result: 'edit' })
    }
    return make({ path: afterChange, moved: S, result: 'done' })
  }
  if (op === 'write' && (point === 'moved' || point === 'compared')) {
    // the moved file is a second name of the file at the path
    if (action === 'handle' || action === 'inplace') {
      return point === 'moved' ? make({ path: P, result: 'edit' }) : make({ path: N, moved: P, result: 'done' })
    }
    if (action === 'rename' || action === 'rmnew') {
      return make({ path: P, moved: S, result: 'edit' })
    }
    if (action === 'remove') {
      return make({ path: 'absent', moved: S, result: 'edit' })
    }
    return make({ path: N, moved: S, result: 'done' })
  }
  if (point === 'moved' || point === 'compared') {
    if (action === 'handle') {
      if (point === 'moved') {
        return make({ path: P, result: 'edit' })
      }
      return make({ path: afterChange, moved: P, result: 'done' })
    }
    if (writes) {
      return make({ path: P, moved: S, result: op === 'write' ? 'edit' : 'done' })
    }
    if (action === 'remove') {
      return make({ path: afterChange, moved: S, result: 'done' })
    }
    return make({ path: kind, moved: S, result: op === 'write' ? 'edit' : 'done' })
  }
  // placed
  if (writes) {
    return make({ path: P, moved: old, result: 'done' })
  }
  if (action === 'handle') {
    return make({ path: afterChange, moved: P, result: 'done' })
  }
  if (action === 'remove') {
    return make({ path: 'absent', moved: old, result: 'done' })
  }
  return make({ path: op === 'removal' ? kind : afterChange, moved: old, result: 'done' })
}

describe('races of prepareChange', () => {
  let root: string
  let code: string
  let target: string
  let outside: string

  const read = (file: string) => fs.readFileSync(file, 'utf8')

  beforeEach(() => {
    root = fs.mkdtempSync(path.join(os.tmpdir(), 'replace-races-'))
    code = path.join(root, 'scripts')
    fs.mkdirSync(code)
    target = path.join(code, 'Color.ts')
    outside = path.join(root, 'outside.txt')
    fs.writeFileSync(outside, OUTSIDE)
  })

  afterEach(() => {
    vi.restoreAllMocks()
    fs.rmSync(root, { recursive: true, force: true })
  })

  /**
   * Acts as a person, with synchronous calls. Gives the code of the error of the call, if any.
   */
  const act = (action: Action, text: string, fd: number | undefined): string | undefined => {
    const exists = fs.lstatSync(target, { throwIfNoEntry: false }) !== undefined
    let error: string | undefined
    try {
      switch (action) {
        case 'inplace':
          fs.writeFileSync(target, text)
          break
        case 'rename': {
          const pending = path.join(code, '.person.tmp')
          fs.writeFileSync(pending, text)
          fs.renameSync(pending, target)
          break
        }
        case 'rmnew':
          try {
            fs.unlinkSync(target)
          } catch (e) {
            error = (e as NodeJS.ErrnoException).code
          }
          fs.writeFileSync(target, text, { flag: 'wx' })
          break
        case 'handle':
          fs.ftruncateSync(fd as number, 0)
          fs.writeSync(fd as number, text, 0)
          break
        case 'remove':
          fs.unlinkSync(target)
          break
        case 'link':
          fs.symlinkSync(outside, target)
          break
        case 'fifo':
          if (exists) {
            return 'EEXIST'
          }
          spawnSync('mkfifo', [target])
          break
        case 'dir':
          fs.mkdirSync(target)
          break
      }
    } catch (e) {
      return (e as NodeJS.ErrnoException).code
    }
    return error
  }

  const observe = (file: string): string => {
    const info = fs.lstatSync(file, { throwIfNoEntry: false })
    if (info === undefined) {
      return 'absent'
    }
    if (info.isSymbolicLink()) {
      return 'link'
    }
    if (info.isFIFO()) {
      return 'fifo'
    }
    if (info.isDirectory()) {
      return 'dir'
    }
    return read(file)
  }

  interface Run {
    result: 'done' | 'edit' | 'failed'
    path: string
    moved?: string
    movedFile?: string
    error?: string
    stray: string[]
    steps: CommitStep[]
  }

  const run = async (op: Op, point: Point, action: Action, text: string, hardLinks: boolean): Promise<Run> => {
    if (op !== 'new') {
      fs.writeFileSync(target, S)
    }
    const fd = action === 'handle' && op !== 'new' ? fs.openSync(target, 'r+') : undefined
    let error: string | undefined
    let fired = false
    const steps: CommitStep[] = []
    try {
      const prepared = await prepareChange({
        target,
        text: op === 'removal' ? null : N,
        expected: op === 'new' ? undefined : S,
        hardLinks,
        onStep: (step) => {
          steps.push(step)
          if (step === point && !fired) {
            fired = true
            error = act(action, text, fd)
          }
        },
      })
      const result = prepared.commit()
      const movedFile = result.moved ?? result.aside
      const known = new Set(['Color.ts'])
      if (movedFile !== undefined) {
        known.add(path.basename(movedFile))
      }
      return {
        result: result.result,
        path: observe(target),
        moved: movedFile !== undefined && fs.existsSync(movedFile) ? read(movedFile) : undefined,
        movedFile,
        error,
        stray: fs.readdirSync(code).filter((name) => !known.has(name)),
        steps,
      }
    } finally {
      if (fd !== undefined) {
        fs.closeSync(fd)
      }
    }
  }

  const cells = OPS.flatMap((op) =>
    POINTS.flatMap((point) => ACTIONS.map((action) => ({ op, point, action, name: `${op} / ${point} / ${action}` }))),
  )
    .filter(({ action }) => posix || !['fifo'].includes(action))
    .filter(({ op, point, action }) => expectation(op, point, action, 'person text') !== undefined)

  describe('with hard links', () => {
    it.each(cells)('$name', async ({ op, point, action }) => {
      const P = `person text ${op}/${point}/${action}`
      const expected = expectation(op, point, action, P) as Expected
      const observed = await run(op, point, action, P, true)
      expect({ path: observed.path, moved: observed.moved, result: observed.result, error: observed.error }).toEqual({
        path: expected.path,
        moved: expected.moved,
        result: expected.result,
        error: expected.error,
      })
      expect(observed.stray).toEqual([])
      expect(read(outside)).toBe(OUTSIDE)
    })
  })

  describe('with no hard links', () => {
    it.each(cells)('$name loses no save', async ({ op, point, action }) => {
      const P = `person text ${op}/${point}/${action}`
      const observed = await run(op, point, action, P, false)
      expect(observed.stray).toEqual([])
      expect(read(outside)).toBe(OUTSIDE)
      // a held handle of the replaced file has no way to reach a copy
      const lostHandle = op === 'write' && point === 'placed' && action === 'handle'
      if (observed.error === undefined && !lostHandle && ['inplace', 'rename', 'rmnew', 'handle'].includes(action)) {
        expect([observed.path, observed.moved]).toContain(P)
      }
      // a write through the handle changes the moved file itself
      const keepsS =
        ['remove', 'link', 'fifo', 'dir'].includes(action) ?
          !(point === 'start' && action === 'remove')
        : action !== 'handle' && point !== 'start'
      if (op === 'write' && keepsS) {
        expect([observed.path, observed.moved]).toContain(S)
      }
    })
  })

  it('puts a regular file back by a link, so no rename can lose a save before it', async () => {
    fs.writeFileSync(target, S)
    const original = fs.renameSync
    const state = { saved: false }
    vi.spyOn(fs, 'renameSync').mockImplementation((from: fs.PathLike, to: fs.PathLike) => {
      if (String(from).endsWith('.wishem-old') && !state.saved) {
        state.saved = true
        fs.writeFileSync(target, 'save before the rename')
      }
      original(from, to)
    })
    const prepared = await prepareChange({
      target,
      text: null,
      expected: S,
      hardLinks: true,
      onStep: (step) => {
        if (step === 'start') {
          fs.writeFileSync(target, 'save at the start')
        }
      },
    })
    const result = prepared.commit()
    const texts = [read(target), result.moved === undefined ? undefined : read(result.moved)]
    expect(texts).toContain('save at the start')
    expect(state.saved).toBe(false)
  })

  it('gives no ENOENT to an open with r+ while a replace is between its steps', async () => {
    fs.writeFileSync(target, S)
    const errors: (string | undefined)[] = []
    const prepared = await prepareChange({
      target,
      text: N,
      expected: S,
      hardLinks: true,
      onStep: () => {
        try {
          fs.closeSync(fs.openSync(target, 'r+'))
          errors.push(undefined)
        } catch (e) {
          errors.push((e as NodeJS.ErrnoException).code)
        }
      },
    })
    expect(prepared.commit().result).toBe('done')
    expect(errors.length).toBeGreaterThan(0)
    expect(errors.every((error) => error === undefined)).toBe(true)
    expect(read(target)).toBe(N)
  })

  it('gives ENOENT to an open with r+ while a removal has no file at the path', async () => {
    fs.writeFileSync(target, S)
    let error: string | undefined
    const prepared = await prepareChange({
      target,
      text: null,
      expected: S,
      hardLinks: true,
      onStep: (step) => {
        if (step === 'moved') {
          try {
            fs.closeSync(fs.openSync(target, 'r+'))
          } catch (e) {
            error = (e as NodeJS.ErrnoException).code
          }
        }
      },
    })
    expect(prepared.commit().result).toBe('done')
    expect(error).toBe('ENOENT')
    expect(fs.existsSync(target)).toBe(false)
  })

  it('gives no error to a removal that ignores a missing file', async () => {
    fs.writeFileSync(target, S)
    let error: unknown
    const prepared = await prepareChange({
      target,
      text: null,
      expected: S,
      hardLinks: true,
      onStep: (step) => {
        if (step === 'moved') {
          try {
            fs.rmSync(target, { force: true })
          } catch (e) {
            error = e
          }
        }
      },
    })
    expect(prepared.commit().result).toBe('done')
    expect(error).toBeUndefined()
    expect(fs.existsSync(target)).toBe(false)
  })
})
