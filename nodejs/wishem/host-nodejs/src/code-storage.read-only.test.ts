import fs from 'node:fs'
import path from 'node:path'

import { hubInputs } from '@thrashplay/wishem-hub'
import { describe, expect, it, vi } from 'vitest'

import type { Rig } from './test/code.js'
import { useControlled } from './test/code.js'

const A = 'export const a = 1\n'
const B = 'export const b = 2\n'
const C = 'export const c = 3\n'

const CHANGING = [
  'writeFileSync',
  'appendFileSync',
  'writeSync',
  'renameSync',
  'linkSync',
  'symlinkSync',
  'unlinkSync',
  'rmSync',
  'rmdirSync',
  'mkdirSync',
  'chmodSync',
  'chownSync',
  'utimesSync',
  'futimesSync',
  'truncateSync',
  'ftruncateSync',
  'copyFileSync',
  'cpSync',
  'mkdtempSync',
] as const

/** The calls of the person are not calls of the storage. */
const byHand = Object.assign(
  (action: () => void) => {
    byHand.active = true
    try {
      action()
    } finally {
      byHand.active = false
    }
  },
  { active: false },
)

describe('a folder that is only read', () => {
  const { state, start, settle, afterJob } = useControlled()
  const viewPath = (name: string) => path.join(state.rig.views, name)

  /** The names, the bytes, the inode numbers, and the modification times of the folder. */
  const snapshot = () =>
    fs
      .readdirSync(state.rig.views)
      .sort()
      .map((name) => {
        const info = fs.lstatSync(viewPath(name), { bigint: true })
        return `${name}:${fs.readFileSync(viewPath(name), 'utf8')}:${String(info.ino)}:${String(info.mtimeNs)}`
      })

  /** Records each call of `fs` that changes an entry of the folder. */
  const spy = () => {
    const calls: string[] = []
    const inside = (value: unknown) =>
      !byHand.active &&
      typeof value === 'string' &&
      (state.rig as Rig | undefined) !== undefined &&
      value.startsWith(state.rig.views)
    for (const name of CHANGING) {
      const actual = fs[name] as (...args: unknown[]) => unknown
      ;(
        vi.spyOn(fs, name as 'writeFileSync') as { mockImplementation: (fn: (...args: unknown[]) => unknown) => void }
      ).mockImplementation((...args: unknown[]) => {
        if (args.slice(0, 2).some(inside)) {
          calls.push(`${name} ${String(args[0])}`)
        }
        return actual(...args)
      })
    }
    const open = fs.openSync.bind(fs)
    vi.spyOn(fs, 'openSync').mockImplementation((target: fs.PathLike, flags: number | string, ...rest: unknown[]) => {
      const mask =
        fs.constants.O_WRONLY |
        fs.constants.O_RDWR |
        fs.constants.O_CREAT |
        fs.constants.O_TRUNC |
        fs.constants.O_APPEND
      const writes = typeof flags === 'string' ? flags !== 'r' : ((flags as number | undefined) ?? 0) & mask
      if (inside(String(target)) && writes) {
        calls.push(`openSync ${String(target)}`)
      }
      return (open as (...args: unknown[]) => number)(target, flags, ...rest)
    })
    return calls
  }

  it('changes nothing in the folder at a rewind over a hand edit, and keeps the hand edit', async () => {
    const calls = spy()
    await start({ views: { 'AppBar.tsx': A, 'AppBar.view.json': '{}' }, readOnly: ['views'] })
    const rig = state.rig
    byHand(() => {
      fs.writeFileSync(viewPath('AppBar.tsx'), B)
    })
    await settle(rig.views, 'AppBar.tsx', () => rig.part()['views/AppBar.tsx'] === B)
    const edited = rig.hub.record().length
    const before = snapshot()
    await afterJob(() => rig.person.submit(hubInputs.rewind(0)))
    await rig.until(() => rig.lines.some((line) => line.includes('is only read')))
    await vi.advanceTimersByTimeAsync(100)
    expect(snapshot()).toEqual(before)
    expect(rig.part()['views/AppBar.tsx']).toBe(B)
    expect(rig.lines.filter((line) => line.includes('is only read'))).toEqual([
      `wishem: the folder ${rig.views} is only read, so the state follows its files`,
    ])
    // A rewind forward leaves the folder and the part equal.
    await afterJob(() => rig.person.submit(hubInputs.rewind(edited)))
    await vi.advanceTimersByTimeAsync(100)
    expect(snapshot()).toEqual(before)
    expect(rig.part()['views/AppBar.tsx']).toBe(B)
    expect(calls).toEqual([])
    expect(fs.existsSync(path.join(rig.model, '.wishem'))).toBe(false)
  })

  it('takes a hand edit directly after the rewind, with the last text in the part and on the disk', async () => {
    const calls = spy()
    await start({ views: { 'AppBar.tsx': A }, readOnly: ['views'] })
    const rig = state.rig
    byHand(() => {
      fs.writeFileSync(viewPath('AppBar.tsx'), B)
    })
    await settle(rig.views, 'AppBar.tsx', () => rig.part()['views/AppBar.tsx'] === B)
    await rig.person.submit(hubInputs.rewind(0))
    byHand(() => {
      fs.writeFileSync(viewPath('AppBar.tsx'), C)
    })
    await settle(rig.views, 'AppBar.tsx', () => rig.part()['views/AppBar.tsx'] === C)
    await vi.advanceTimersByTimeAsync(100)
    expect(fs.readFileSync(viewPath('AppBar.tsx'), 'utf8')).toBe(C)
    expect(rig.part()['views/AppBar.tsx']).toBe(C)
    expect(calls).toEqual([])
  })

  it('follows the disk after an input of a different subsystem that changes, adds, and removes a file', async () => {
    const calls = spy()
    await start({ views: { 'AppBar.tsx': A, 'AppBar.view.json': '{}' }, readOnly: ['views'] })
    const rig = state.rig
    const before = snapshot()
    await afterJob(() => rig.send({ 'views/AppBar.tsx': B, 'views/New.tsx': A, 'views/AppBar.view.json': null }))
    await rig.until(() => rig.part()['views/AppBar.tsx'] === A && Object.keys(rig.part()).length === 2)
    await vi.advanceTimersByTimeAsync(100)
    expect(rig.part()).toEqual({ 'views/AppBar.tsx': A, 'views/AppBar.view.json': '{}' })
    expect(snapshot()).toEqual(before)
    expect(rig.lines.filter((line) => line.includes('is only read'))).toHaveLength(1)
    expect(calls).toEqual([])
  })

  it('rewinds the script, and keeps the hand edit of the view, with two folders', async () => {
    const calls = spy()
    await start({ scripts: { 'S.ts': A }, views: { 'V.tsx': A }, readOnly: ['views'] })
    const rig = state.rig
    byHand(() => {
      fs.writeFileSync(path.join(rig.scripts, 'S.ts'), B)
    })
    await settle(rig.scripts, 'S.ts', () => rig.part()['scripts/S.ts'] === B)
    byHand(() => {
      fs.writeFileSync(viewPath('V.tsx'), B)
    })
    await settle(rig.views, 'V.tsx', () => rig.part()['views/V.tsx'] === B)
    await afterJob(() => rig.person.submit(hubInputs.rewind(0)))
    await rig.until(
      () => fs.readFileSync(path.join(rig.scripts, 'S.ts'), 'utf8') === A && rig.part()['views/V.tsx'] === B,
    )
    expect(fs.readFileSync(viewPath('V.tsx'), 'utf8')).toBe(B)
    expect(rig.part()['scripts/S.ts']).toBe(A)
    expect(calls).toEqual([])
  })

  it('leaves a moved file and a temporary file in the folder, with no line, and changes nothing at start and stop', async () => {
    const calls = spy()
    await start({
      views: { 'AppBar.tsx': A, '.AppBar.tsx.1a2b3c4d.wishem-old': B, '.AppBar.tsx.1a2b3c4d.tmp': C },
      readOnly: ['views'],
    })
    const rig = state.rig
    const before = snapshot()
    await vi.advanceTimersByTimeAsync(100)
    await rig.storage.close()
    expect(snapshot()).toEqual(before)
    expect(rig.lines).toEqual([])
    expect(calls).toEqual([])
  })
})
