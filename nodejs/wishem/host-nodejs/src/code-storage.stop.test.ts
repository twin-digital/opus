import { execFileSync } from 'node:child_process'
import fs from 'node:fs'
import path from 'node:path'
import { setTimeout as pause } from 'node:timers/promises'

import { hubInputs } from '@thrashplay/wishem-hub'
import type { Hub } from '@thrashplay/wishem-hub'
import { describe, expect, it, vi } from 'vitest'

import { readCodeFolders } from './code-folders.js'
import { attachCodeStorage } from './code-storage.js'
import { fillTotal, useControlled } from './test/code.js'

const A = 'export const a = 1\n'
const B = 'export const b = 2\n'
const HAND = 'export const hand = 4\n'
const PERSON = 'export const person = 6\n'
const BIG = 'a'.repeat(256 * 1024 + 1)

const errno = (code: string) => Object.assign(new Error(`${code}: mocked`), { code })

describe('the stop of the code storage', () => {
  const { state, start, settle } = useControlled()
  const file = (name: string, folder = state.rig.scripts) => path.join(folder, name)
  const text = (name: string, folder = state.rig.scripts) => fs.readFileSync(file(name, folder), 'utf8')
  const stopLines = () => state.rig.lines.filter((line) => line.includes('does not hold the last change'))
  const stopLine = (name: string, folder = state.rig.scripts) =>
    `wishem: the process stops, and ${file(name, folder)} does not hold the last change of the code`

  /**
   * A hold at `holdWrite` that the test ends.
   */
  const holder = () => {
    const state2 = { release: (() => undefined) as () => void, reached: Promise.resolve() }
    let reach: () => void = () => undefined
    let used = false
    state2.reached = new Promise<void>((resolve) => {
      reach = resolve
    })
    return {
      state: state2,
      holdWrite: () => {
        if (used) {
          return Promise.resolve()
        }
        used = true
        return new Promise<void>((resolve) => {
          state2.release = resolve
          reach()
        })
      },
    }
  }

  const hand = async (name: string, content: string) => {
    fs.writeFileSync(file(name), content)
    await settle(state.rig.scripts, name, () => state.rig.part()[`scripts/${name}`] === content)
  }

  it('writes the restored text of a rewind before close() ends', async () => {
    await start({ scripts: { 'Color.ts': A } })
    await hand('Color.ts', HAND)
    await state.rig.person.submit(hubInputs.rewind(0))
    await state.rig.storage.close()
    expect(text('Color.ts')).toBe(A)
    expect(stopLines()).toEqual([])
  })

  it('ends the running job, then writes the change that the hold delayed', async () => {
    const held = holder()
    await start({ scripts: { 'Color.ts': A, 'Other.ts': A }, holdWrite: held.holdWrite })
    await hand('Color.ts', HAND)
    await state.rig.person.submit(hubInputs.rewind(0))
    await held.state.reached
    const closing = state.rig.storage.close()
    await state.rig.send({ 'scripts/Other.ts': B })
    held.state.release()
    await closing
    expect(text('Color.ts')).toBe(A)
    expect(text('Other.ts')).toBe(B)
    expect(fs.readdirSync(state.rig.scripts).filter((name) => name.startsWith('.'))).toEqual([])
  })

  it('keeps the text of a person who saved at the hold, and prints one line', async () => {
    const held = holder()
    await start({ scripts: { 'Color.ts': A }, holdWrite: held.holdWrite })
    await hand('Color.ts', HAND)
    await state.rig.person.submit(hubInputs.rewind(0))
    await held.state.reached
    fs.writeFileSync(file('Color.ts'), PERSON)
    const closing = state.rig.storage.close()
    held.state.release()
    await closing
    expect(text('Color.ts')).toBe(PERSON)
    expect(stopLines()).toEqual([stopLine('Color.ts')])
  })

  it('prints no line for a link, a file that is too large, and a hand edit that was not taken', async () => {
    await start({
      scripts: { 'Color.ts': A },
      prepare: ({ scripts }) => {
        fs.writeFileSync(path.join(scripts, '..', 'target.txt'), 'x')
        fs.symlinkSync(path.join(scripts, '..', 'target.txt'), path.join(scripts, 'Link.ts'))
        fs.writeFileSync(path.join(scripts, 'Big.ts'), BIG)
      },
    })
    fs.writeFileSync(file('Color.ts'), HAND)
    state.mock.fire(state.rig.scripts, 'Color.ts')
    await state.rig.storage.close()
    expect(stopLines()).toEqual([])
    expect(text('Color.ts')).toBe(HAND)
    expect(fs.lstatSync(file('Link.ts')).isSymbolicLink()).toBe(true)
    expect(text('Big.ts')).toBe(BIG)
  })

  it('prints no line for a refused file with P = S', async () => {
    await start({ scripts: { 'Color.ts': A } })
    await fillTotal(state.rig.hub, 10)
    await state.rig.until(() => state.rig.syncs.length >= 2)
    await vi.advanceTimersByTimeAsync(50)
    state.rig.lines.length = 0
    fs.writeFileSync(file('Color.ts'), 'x'.repeat(1000))
    await settle(state.rig.scripts, 'Color.ts')
    const before = state.rig.lines.length
    await state.rig.storage.close()
    expect(stopLines()).toEqual([])
    expect(state.rig.lines.length).toBeGreaterThanOrEqual(before)
    expect(text('Color.ts')).toBe('x'.repeat(1000))
  })

  it('writes the other files at a stop in the quiet time with an edit, and keeps the edit', async () => {
    await start({ scripts: { 'Color.ts': A, 'Other.ts': A } })
    fs.writeFileSync(file('Color.ts'), HAND)
    state.mock.fire(state.rig.scripts, 'Color.ts')
    await state.rig.send({ 'scripts/Other.ts': B })
    await state.rig.storage.close()
    expect(text('Color.ts')).toBe(HAND)
    expect(text('Other.ts')).toBe(B)
    expect(stopLines()).toEqual([])
  })

  it('prints one line for a file with an edit and a change of the part', async () => {
    await start({ scripts: { 'Color.ts': A } })
    fs.writeFileSync(file('Color.ts'), HAND)
    state.mock.fire(state.rig.scripts, 'Color.ts')
    await state.rig.send({ 'scripts/Color.ts': B })
    await state.rig.storage.close()
    expect(text('Color.ts')).toBe(HAND)
    expect(stopLines()).toEqual([stopLine('Color.ts')])
  })

  describe('the subsystems and the running job', () => {
    it('closes the input and the writer of the storage', async () => {
      await start({ scripts: { 'Color.ts': A }, attach: false }, false)
      const { hub, folders, model } = state.rig
      const closed: string[] = []
      const spied = {
        ...hub,
        attach: (options: Parameters<Hub['attach']>[0]) => {
          const port = hub.attach(options)
          const close = port.close.bind(port)
          port.close = () => {
            closed.push(options.id)
            close()
          }
          return port
        },
      }
      const first = await readCodeFolders(folders)
      const storage = attachCodeStorage({
        hub: spied,
        id: 'code',
        folders,
        modelFolder: model,
        first,
        log: () => undefined,
      })
      expect(closed).toEqual([])
      await storage.close()
      expect(closed.sort()).toEqual(['code-files', 'code-files-writer'])
    })

    it('does not end close() or start the last job before the running job ends', async () => {
      let released = false
      let overlap = false
      let calls = 0
      let release: () => void = () => undefined
      let reach: () => void = () => undefined
      const reached = new Promise<void>((resolve) => {
        reach = resolve
      })
      await start({
        scripts: { 'Color.ts': A },
        holdWrite: () => {
          calls += 1
          if (calls > 1) {
            overlap ||= !released
            return Promise.resolve()
          }
          return new Promise<void>((resolve) => {
            release = () => {
              released = true
              resolve()
            }
            reach()
          })
        },
      })
      await hand('Color.ts', HAND)
      await state.rig.person.submit(hubInputs.rewind(0))
      await reached
      let ended = false
      const closing = state.rig.storage.close().then(() => {
        ended = true
      })
      // A job that overlaps reaches holdWrite within this time: 20 times its usual time.
      // eslint-disable-next-line wishem/no-fixed-wait -- a quiet window: the test proves that nothing happens
      await pause(200)
      expect(overlap).toBe(false)
      expect(ended).toBe(false)
      release()
      await closing
      expect(overlap).toBe(false)
      expect(text('Color.ts')).toBe(A)
    })
  })

  describe('a folder that is only read', () => {
    it('writes nothing at the stop and prints one line', async () => {
      await start({ views: { 'AppBar.tsx': A }, readOnly: ['views'] })
      fs.writeFileSync(file('AppBar.tsx', state.rig.views), HAND)
      await settle(state.rig.views, 'AppBar.tsx', () => state.rig.part()['views/AppBar.tsx'] === HAND)
      await state.rig.person.submit(hubInputs.rewind(0))
      const changes: string[] = []
      for (const name of [
        'writeFileSync',
        'linkSync',
        'renameSync',
        'copyFileSync',
        'unlinkSync',
        'rmSync',
        'mkdirSync',
      ] as const) {
        const real = fs[name] as (...args: unknown[]) => unknown
        vi.spyOn(fs, name).mockImplementation((...args: unknown[]) => {
          if (args.some((arg) => typeof arg === 'string' && arg.startsWith(state.rig.views))) {
            changes.push(`${name} ${String(args[0])}`)
          }
          return real(...args)
        })
      }
      await state.rig.storage.close()
      expect(changes).toEqual([])
      expect(text('AppBar.tsx', state.rig.views)).toBe(HAND)
      expect(stopLines()).toEqual([stopLine('AppBar.tsx', state.rig.views)])
      expect(fs.readdirSync(state.rig.views)).toEqual(['AppBar.tsx'])
    })
  })

  describe('the second read', () => {
    it('reads the kept file at close() and prints one line for a text that a program wrote through its handle', async () => {
      await start({ scripts: { 'Color.ts': A } })
      const handle = fs.openSync(file('Color.ts'), 'r+')
      try {
        await state.rig.send({ 'scripts/Color.ts': B })
        await state.rig.until(() => state.rig.lines.some((line) => line.startsWith('wishem: wrote')))
        fs.writeSync(handle, 'through the handle\n', 0)
      } finally {
        fs.closeSync(handle)
      }
      await state.rig.storage.close()
      const place = path.join(state.rig.model, '.wishem', 'replaced')
      const stamp = fs.readdirSync(place)[0]
      expect(fs.readFileSync(path.join(place, stamp, 'scripts', 'Color.ts'), 'utf8')).toContain('through the handle')
      expect(
        state.rig.lines.filter(
          (line) =>
            line ===
            `wishem: ${file('Color.ts')} was saved during its write. The save is in ${path.join(place, stamp, 'scripts', 'Color.ts')}`,
        ),
      ).toHaveLength(1)
    })

    it('copies a moved file that waits for its copy', async () => {
      await start({ scripts: { 'Color.ts': A } })
      const real = fs.renameSync.bind(fs)
      vi.spyOn(fs, 'renameSync').mockImplementation((from, to) => {
        if (String(to).includes(`${path.sep}.wishem${path.sep}replaced${path.sep}`)) {
          throw errno('EXDEV')
        }
        real(from, to)
      })
      await state.rig.send({ 'scripts/Color.ts': B })
      await state.rig.until(() => state.rig.lines.some((line) => line.startsWith('wishem: wrote')))
      expect(fs.readdirSync(state.rig.scripts).filter((name) => name.endsWith('.wishem-old'))).toHaveLength(1)
      await state.rig.storage.close()
      expect(fs.readdirSync(state.rig.scripts)).toEqual(['Color.ts'])
      expect(state.rig.replaced()).toEqual([`scripts/Color.ts=${A}`])
    })
  })

  describe('the handles', () => {
    it.skipIf(process.platform !== 'linux')(
      'leaves no open handle of a folder when watch() was not called',
      async () => {
        await start({ scripts: { 'Color.ts': A }, views: { 'V.tsx': A } }, false)
        const open = () =>
          fs.readdirSync('/proc/self/fd').flatMap((fd) => {
            try {
              return [fs.readlinkSync(path.join('/proc/self/fd', fd))]
            } catch {
              return []
            }
          })
        expect(open().filter((name) => name === state.rig.scripts || name === state.rig.views)).toHaveLength(2)
        await state.rig.storage.close()
        expect(open().filter((name) => name === state.rig.scripts || name === state.rig.views)).toEqual([])
      },
    )

    it('gives the same promise on each call', async () => {
      await start({ scripts: { 'Color.ts': A } })
      const first = state.rig.storage.close()
      const second = state.rig.storage.close()
      expect(second).toBe(first)
      await first
      expect(state.rig.storage.close()).toBe(first)
    })

    it('writes the last change when the hub stopped before close()', async () => {
      await start({ scripts: { 'Color.ts': A } })
      await hand('Color.ts', HAND)
      await state.rig.person.submit(hubInputs.rewind(0))
      const { hub, root } = state.rig
      state.rig.close = () => {
        fs.rmSync(root, { recursive: true, force: true })
        return Promise.resolve()
      }
      hub.stop()
      await vi.waitFor(() => {
        expect(hub.status).toBe('stopped')
      })
      await state.rig.storage.close()
      expect(text('Color.ts')).toBe(A)
    })

    it('makes no extra line for a FIFO at the stop', async () => {
      await start({
        scripts: { 'Color.ts': A },
        prepare: ({ scripts }) => {
          execFileSync('mkfifo', [path.join(scripts, 'Pipe.ts')])
        },
      })
      await state.rig.storage.close()
      expect(stopLines()).toEqual([])
    })
  })
})
