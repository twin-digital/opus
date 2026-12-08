import { fork } from 'node:child_process'
import type { ChildProcess } from 'node:child_process'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

import { codeInputs, createCode, createStore, validateModel } from '@thrashplay/wishem-core'
import type { Model } from '@thrashplay/wishem-core'
import { createHub, hubInputs } from '@thrashplay/wishem-hub'
import { afterEach, describe, expect, it, vi } from 'vitest'

import { readCodeFolders } from './code-folders.js'
import { attachCodeStorage } from './code-storage.js'
import { attachModelFolderStorage } from './model-folder-storage.js'
import { readModelFolder } from './read-model-folder.js'
import { repairCodeFolders } from './repair-code-folders.js'
import { useControlled } from './test/code.js'
import { comp } from './test/components.js'

vi.mock('./read-model-folder.js', async (importOriginal) => {
  const actual = await importOriginal<typeof import('./read-model-folder.js')>()
  return { ...actual, readModelFolder: vi.fn(actual.readModelFolder) }
})

const A = 'export const a = 1\n'
const B = 'export const b = 2\n'
const C = 'export const c = 3\n'
const HAND = 'export const hand = 4\n'
const HAND2 = 'export const hand = 5\n'
const PERSON = 'export const person = 6\n'
const STAMP = /^\d{4}-\d\d-\d\dT\d\d-\d\d-\d\d-\d{3}Z-[0-9a-f]{4}$/

const errno = (code: string) => Object.assign(new Error(`${code}: mocked`), { code })

describe('the files that the storage replaces', () => {
  const { state, start, settle, afterJob } = useControlled()
  const file = (name: string, folder = state.rig.scripts) => path.join(folder, name)
  const base = () => path.join(state.rig.model, '.wishem', 'replaced')
  const folders = () => (fs.existsSync(base()) ? fs.readdirSync(base()).sort() : [])
  const wrote = (name: string) => state.rig.lines.filter((line) => line.startsWith(`wishem: wrote ${file(name)}`))
  const rewindLines = () => state.rig.lines.filter((line) => line.startsWith('wishem: the rewind replaced'))

  /**
   * A hand edit that the storage took.
   */
  const hand = async (name: string, text: string, role: 'scripts' | 'views' = 'scripts') => {
    const rig = state.rig
    const folder = role === 'scripts' ? rig.scripts : rig.views
    fs.writeFileSync(file(name, folder), text)
    await settle(folder, name, () => rig.part()[`${role}/${name}`] === text)
  }

  /**
   * A rewind, and the end of the job that writes after it.
   */
  const rewind = async (seq: number, end: () => boolean) => {
    const count = state.rig.syncs.length
    await state.rig.person.submit(hubInputs.rewind(seq))
    await state.rig.until(() => state.rig.syncs.length > count && end())
    await vi.advanceTimersByTimeAsync(50)
  }

  const replacedBytes = (...names: string[]) =>
    state.rig.replaced().filter((entry) => names.some((n) => entry.includes(n)))

  describe('the file before a write or a removal', () => {
    it('keeps the hand edit that a rewind replaces, with a line that names the replaced file', async () => {
      await start({ scripts: { 'Color.ts': A } })
      await hand('Color.ts', HAND)
      await rewind(0, () => wrote('Color.ts').length > 0)
      expect(fs.readFileSync(file('Color.ts'), 'utf8')).toBe(A)
      expect(state.rig.replaced()).toEqual([`scripts/Color.ts=${HAND}`])
      const place = path.join(base(), folders()[0], 'scripts', 'Color.ts')
      expect(wrote('Color.ts')).toEqual([`wishem: wrote ${file('Color.ts')} (the file before it: ${place})`])
    })

    it('keeps the replaced file after the storage closes and after the next start', async () => {
      await start({ scripts: { 'Color.ts': A } })
      await hand('Color.ts', HAND)
      await rewind(0, () => wrote('Color.ts').length > 0)
      const rig = state.rig
      await rig.storage.close()
      expect(rig.replaced()).toEqual([`scripts/Color.ts=${HAND}`])
      const first = await readCodeFolders(rig.folders)
      const hub = createHub({ subsystems: [createCode({ id: 'code', files: first.files })] })
      const lines: string[] = []
      const next = attachCodeStorage({
        hub,
        id: 'code',
        folders: rig.folders,
        modelFolder: rig.model,
        first,
        log: (line) => lines.push(line),
      })
      hub.start()
      expect(rig.replaced()).toEqual([`scripts/Color.ts=${HAND}`])
      expect(JSON.stringify(hub.read())).not.toContain('hand')
      await next.close()
      hub.stop()
    })

    it('keeps a file that a rewind removes', async () => {
      await start({ scripts: { 'Color.ts': A } })
      await hand('New.ts', HAND)
      await rewind(0, () => state.rig.lines.some((line) => line.startsWith('wishem: removed')))
      expect(fs.existsSync(file('New.ts'))).toBe(false)
      expect(state.rig.replaced()).toEqual([`scripts/New.ts=${HAND}`])
      expect(state.rig.lines.filter((line) => line.startsWith('wishem: removed'))).toEqual([
        `wishem: removed ${file('New.ts')} (the file before it: ${path.join(base(), folders()[0], 'scripts', 'New.ts')})`,
      ])
    })

    it('puts the files of one step in one folder and the file of a second step in a different folder', async () => {
      await start({ scripts: { 'Color.ts': A, 'Color.script.json': '{"a":1}\n' } })
      await hand('Color.ts', HAND)
      await hand('Color.script.json', '{"a":2}\n')
      await rewind(0, () => wrote('Color.script.json').length > 0 && wrote('Color.ts').length > 0)
      expect(folders()).toHaveLength(1)
      expect(fs.readdirSync(path.join(base(), folders()[0], 'scripts')).sort()).toEqual([
        'Color.script.json',
        'Color.ts',
      ])
      await hand('Color.ts', HAND2)
      await rewind(0, () => wrote('Color.ts').length > 1)
      expect(folders()).toHaveLength(2)
      expect(state.rig.replaced().sort()).toEqual(
        [`scripts/Color.script.json={"a":2}\n`, `scripts/Color.ts=${HAND}`, `scripts/Color.ts=${HAND2}`].sort(),
      )
    })

    it('keeps the bytes of a file with a byte order mark and CRLF', async () => {
      await start({ scripts: { 'Color.ts': A } })
      const bytes = Buffer.from('﻿export const bom = 1\r\nexport const two = 2\r\n', 'utf8')
      fs.writeFileSync(file('Color.ts'), bytes)
      await settle(state.rig.scripts, 'Color.ts', () => state.rig.part()['scripts/Color.ts'] === bytes.toString('utf8'))
      await rewind(0, () => wrote('Color.ts').length > 0)
      const place = path.join(base(), folders()[0], 'scripts', 'Color.ts')
      expect(fs.readFileSync(place).equals(bytes)).toBe(true)
    })

    it('makes a new folder for each write of the same text', async () => {
      await start({ scripts: { 'Color.ts': A } })
      await hand('Color.ts', HAND)
      await rewind(0, () => wrote('Color.ts').length > 0)
      await hand('Color.ts', HAND)
      await rewind(0, () => wrote('Color.ts').length > 1)
      expect(folders()).toHaveLength(2)
      expect(state.rig.replaced()).toEqual([`scripts/Color.ts=${HAND}`, `scripts/Color.ts=${HAND}`])
    })

    it('has the form <time>-<4 hex> for the name of a replaced folder', async () => {
      await start({ scripts: { 'Color.ts': A } })
      await hand('Color.ts', HAND)
      await rewind(0, () => wrote('Color.ts').length > 0)
      expect(folders()).toHaveLength(1)
      expect(folders()[0]).toMatch(STAMP)
    })

    it('makes no folder for a new file', async () => {
      await start({ scripts: { 'Color.ts': A } })
      await state.rig.send({ 'scripts/New.ts': B })
      await state.rig.until(() => wrote('New.ts').length > 0)
      expect(wrote('New.ts')).toEqual([`wishem: wrote ${file('New.ts')}`])
      expect(folders()).toEqual([])
    })

    it('removes the empty replaced folder after a write that gives edit', async () => {
      let first = true
      await start({
        scripts: { 'Color.ts': A },
        onCommitStep: (step, target) => {
          if (step === 'start' && first) {
            first = false
            fs.writeFileSync(target, PERSON)
          }
        },
      })
      await state.rig.send({ 'scripts/Color.ts': B })
      await state.rig.until(() => state.rig.syncs.length >= 2)
      expect(fs.readFileSync(file('Color.ts'), 'utf8')).toBe(PERSON)
      expect(folders()).toEqual([])
    })

    it('names the moved file when the move to the replaced folder fails and it is not EXDEV', async () => {
      await start({ scripts: { 'Color.ts': A } })
      const real = fs.renameSync.bind(fs)
      vi.spyOn(fs, 'renameSync').mockImplementation((from, to) => {
        if (String(to).includes(`${path.sep}.wishem${path.sep}replaced${path.sep}`)) {
          throw errno('EACCES')
        }
        real(from, to)
      })
      await state.rig.send({ 'scripts/Color.ts': B })
      await state.rig.until(() => wrote('Color.ts').length > 0)
      const left = fs.readdirSync(state.rig.scripts).filter((name) => name.endsWith('.wishem-old'))
      expect(left).toHaveLength(1)
      expect(
        state.rig.lines.some(
          (line) => line.startsWith(`wishem: the file before ${file('Color.ts')} stays in `) && line.includes(left[0]),
        ),
      ).toBe(true)
    })
  })

  describe('a replaced file is never overwritten', () => {
    it('keeps each text of two writes of one path in one job, also the hand edit', async () => {
      let done = false
      await start({
        scripts: { 'Color.ts': A },
        onCommitStep: (step, target) => {
          if (step === 'done' && !done && target.endsWith('Color.ts')) {
            done = true
            void state.rig.person.submit(codeInputs('code').setFiles({ 'scripts/Color.ts': C }))
          }
        },
      })
      await hand('Color.ts', HAND)
      await rewind(0, () => wrote('Color.ts').length > 1)
      expect(fs.readFileSync(file('Color.ts'), 'utf8')).toBe(C)
      expect(folders()).toHaveLength(2)
      expect(state.rig.replaced().sort()).toEqual([`scripts/Color.ts=${A}`, `scripts/Color.ts=${HAND}`].sort())
      const texts = folders().map((name) => fs.readFileSync(path.join(base(), name, 'scripts', 'Color.ts'), 'utf8'))
      expect(texts.sort()).toEqual([A, HAND].sort())
    })

    it('uses a new folder after a restart of step 6 and keeps each text', async () => {
      let late = false
      await start({
        scripts: { 'A.ts': A, 'B.ts': B },
        onCommitStep: (step, target) => {
          if (step === 'start' && target.endsWith('B.ts') && !late) {
            late = true
            fs.writeFileSync(target, PERSON)
            void state.rig.person.submit(codeInputs('code').setFiles({ 'scripts/A.ts': C }))
          }
        },
      })
      await hand('A.ts', HAND)
      await hand('B.ts', HAND2)
      await rewind(0, () => state.rig.lines.some((line) => line.includes('wishem: wrote') && line.includes('A.ts')))
      await vi.advanceTimersByTimeAsync(50)
      await state.rig.until(() => fs.readFileSync(file('A.ts'), 'utf8') === C)
      expect(fs.readFileSync(file('B.ts'), 'utf8')).toBe(PERSON)
      expect(folders()).toHaveLength(2)
      expect(state.rig.replaced().sort()).toEqual([`scripts/A.ts=${A}`, `scripts/A.ts=${HAND}`].sort())
    })

    it('keeps each file when two storages write one path with one model folder', async () => {
      await start({ scripts: { 'Color.ts': A } })
      const rig = state.rig
      const first = await readCodeFolders(rig.folders)
      const hub = createHub({ subsystems: [createCode({ id: 'code', files: first.files })] })
      const next = attachCodeStorage({
        hub,
        id: 'code',
        folders: rig.folders,
        modelFolder: rig.model,
        first,
        log: () => undefined,
      })
      hub.start()
      const person = hub.attach({ id: 'person', kind: 'input' })
      await Promise.all([
        rig.send({ 'scripts/Color.ts': B }),
        person.submit(codeInputs('code').setFiles({ 'scripts/Color.ts': B })),
      ])
      await rig.until(() => fs.readFileSync(file('Color.ts'), 'utf8') === B)
      await vi.advanceTimersByTimeAsync(200)
      expect(fs.readFileSync(file('Color.ts'), 'utf8')).toBe(B)
      await next.close()
      await rig.storage.close()
      hub.stop()
      expect(rig.replaced()).toEqual([`scripts/Color.ts=${A}`])
      expect(fs.readdirSync(rig.scripts).filter((name) => /^\..*\.(tmp|wishem-old)$/.test(name))).toEqual([])
    })

    it('keeps a replaced file that a person made in the folder of the job, and uses a new folder', async () => {
      let made = ''
      await start({
        scripts: { 'Color.ts': A },
        onCommitStep: (step, target) => {
          if (step === 'done' && made === '' && target.endsWith('Color.ts')) {
            const [folder] = folders()
            made = folder
            fs.mkdirSync(path.join(base(), folder, 'scripts'), { recursive: true })
            fs.writeFileSync(path.join(base(), folder, 'scripts', 'Color.ts'), PERSON)
          }
        },
      })
      await state.rig.send({ 'scripts/Color.ts': B })
      await state.rig.until(() => wrote('Color.ts').length > 0)
      expect(folders()).toHaveLength(2)
      expect(fs.readFileSync(path.join(base(), made, 'scripts', 'Color.ts'), 'utf8')).toBe(PERSON)
      expect(state.rig.replaced().sort()).toEqual([`scripts/Color.ts=${A}`, `scripts/Color.ts=${PERSON}`].sort())
      const [other] = folders().filter((name) => name !== made)
      expect(wrote('Color.ts')[0]).toContain(path.join(base(), other, 'scripts', 'Color.ts'))
    })

    it('copies after EXDEV with a second write of the path before the copy, and keeps each text', async () => {
      await start({ scripts: { 'Color.ts': A } })
      const real = fs.renameSync.bind(fs)
      vi.spyOn(fs, 'renameSync').mockImplementation((from, to) => {
        if (String(to).includes(`${path.sep}.wishem${path.sep}replaced${path.sep}`)) {
          throw errno('EXDEV')
        }
        real(from, to)
      })
      await state.rig.send({ 'scripts/Color.ts': B })
      await state.rig.until(() => wrote('Color.ts').length > 0)
      await state.rig.send({ 'scripts/Color.ts': C })
      await state.rig.until(() => wrote('Color.ts').length > 1)
      expect(fs.readdirSync(state.rig.scripts).filter((name) => name.endsWith('.wishem-old'))).toHaveLength(2)
      await vi.advanceTimersByTimeAsync(50)
      await state.rig.until(
        () => fs.readdirSync(state.rig.scripts).filter((name) => name.endsWith('.wishem-old')).length === 0,
      )
      expect(folders()).toHaveLength(2)
      expect(state.rig.replaced().sort()).toEqual([`scripts/Color.ts=${A}`, `scripts/Color.ts=${B}`].sort())
    })
  })

  describe('no program reads a replaced file', () => {
    it('adds no text of a replaced file to the part, also after a second rewind', async () => {
      await start({ scripts: { 'Color.ts': A } })
      await hand('Color.ts', HAND)
      await rewind(0, () => wrote('Color.ts').length > 0)
      const inputs = state.rig.sent().length
      fs.writeFileSync(path.join(base(), folders()[0], 'scripts', 'Color.ts'), PERSON)
      state.mock.fire(state.rig.scripts, null)
      await vi.advanceTimersByTimeAsync(200)
      await state.rig.tick()
      expect(state.rig.sent()).toHaveLength(inputs)
      expect(Object.keys(state.rig.part()).sort()).toEqual(['scripts/Color.ts'])
      expect(state.rig.part()['scripts/Color.ts']).toBe(A)
    })

    it('writes after a person removed the folder of the replaced files, with a new folder', async () => {
      await start({ scripts: { 'Color.ts': A } })
      await hand('Color.ts', HAND)
      await rewind(0, () => wrote('Color.ts').length > 0)
      fs.rmSync(path.join(state.rig.model, '.wishem'), { recursive: true })
      const inputs = state.rig.sent().length
      await hand('Color.ts', HAND2)
      await rewind(0, () => wrote('Color.ts').length > 1)
      expect(state.rig.replaced()).toEqual([`scripts/Color.ts=${HAND2}`])
      expect(state.rig.sent().length).toBe(inputs + 1)
    })
  })

  describe('the line of the rewind', () => {
    const lineOf = (paths: string, seq: number) =>
      new RegExp(
        `^wishem: the rewind replaced hand edits of ${paths}\\. They are in ${path
          .join(base(), '')
          .replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\S+\\. A rewind to ${String(seq)} restores them\\.$`,
      )

    it('names two paths, the folder, and the number before the rewind, and a rewind to it gives the hand edits', async () => {
      await start({ scripts: { 'Color.ts': A, 'Count.ts': B } })
      await hand('Color.ts', HAND)
      await hand('Count.ts', HAND2)
      const before = state.rig.hub.seq
      await rewind(0, () => rewindLines().length > 0)
      expect(rewindLines()).toHaveLength(1)
      expect(rewindLines()[0]).toMatch(lineOf('scripts/Color\\.ts, scripts/Count\\.ts', before))
      expect(fs.readFileSync(file('Color.ts'), 'utf8')).toBe(A)
      await rewind(before, () => state.rig.lines.filter((line) => line.startsWith('wishem: wrote')).length >= 4)
      expect(fs.readFileSync(file('Color.ts'), 'utf8')).toBe(HAND)
      expect(fs.readFileSync(file('Count.ts'), 'utf8')).toBe(HAND2)
      expect(rewindLines()).toHaveLength(1)
    })

    it('names a path of a folder of views with its role', async () => {
      await start({ scripts: { 'Color.ts': A }, views: { 'Count.tsx': B } })
      await hand('Color.ts', HAND)
      await hand('Count.tsx', HAND2, 'views')
      const before = state.rig.hub.seq
      await rewind(0, () => rewindLines().length > 0)
      expect(rewindLines()[0]).toMatch(lineOf('scripts/Color\\.ts, views/Count\\.tsx', before))
    })

    it('uses the first number when two rewinds come before one job', async () => {
      let hold: (() => void) | undefined
      let holds = 0
      let reach: () => void = () => undefined
      const reached = new Promise<void>((resolve) => {
        reach = resolve
      })
      await start({
        scripts: { 'Color.ts': A },
        holdWrite: () =>
          new Promise<void>((resolve) => {
            holds += 1
            if (holds === 1) {
              hold = resolve
              reach()
            } else {
              resolve()
            }
          }),
      })
      await hand('Color.ts', HAND)
      await hand('Color.ts', HAND2)
      const edit = state.rig.hub.seq
      await state.rig.person.submit(hubInputs.rewind(edit - 1))
      await reached
      await state.rig.person.submit(hubInputs.rewind(0))
      hold?.()
      await state.rig.until(() => rewindLines().length > 0)
      expect(rewindLines()).toHaveLength(1)
      expect(rewindLines()[0]).toMatch(lineOf('scripts/Color\\.ts', edit))
    })

    it('prints no line for a rewind forward before the job', async () => {
      let hold: (() => void) | undefined
      let reach: () => void = () => undefined
      const reached = new Promise<void>((resolve) => {
        reach = resolve
      })
      await start({
        scripts: { 'Color.ts': A },
        holdWrite: () =>
          new Promise<void>((resolve) => {
            hold = resolve
            reach()
          }),
      })
      await hand('Color.ts', HAND)
      const edit = state.rig.hub.seq
      await state.rig.person.submit(hubInputs.rewind(0))
      await reached
      await state.rig.person.submit(hubInputs.rewind(edit))
      hold?.()
      await state.rig.until(() => state.rig.syncs.length >= 3)
      await vi.advanceTimersByTimeAsync(100)
      expect(fs.readFileSync(file('Color.ts'), 'utf8')).toBe(HAND)
      expect(rewindLines()).toEqual([])
      expect(state.rig.replaced()).toEqual([])
    })

    it('leaves out a path with a hand edit that wins', async () => {
      await start({ scripts: { 'Color.ts': A, 'Count.ts': B } })
      await hand('Color.ts', HAND)
      await hand('Count.ts', HAND2)
      const before = state.rig.hub.seq
      fs.writeFileSync(file('Color.ts'), PERSON)
      await state.rig.person.submit(hubInputs.rewind(0))
      await state.rig.until(() => state.rig.part()['scripts/Color.ts'] === A)
      await vi.advanceTimersByTimeAsync(50)
      await state.rig.until(() => rewindLines().length > 0)
      expect(rewindLines()).toHaveLength(1)
      expect(rewindLines()[0]).toMatch(lineOf('scripts/Count\\.ts', before))
      expect(fs.readFileSync(file('Color.ts'), 'utf8')).toBe(PERSON)
    })

    it('prints one line for an undo, none for a redo, and one for a second undo', async () => {
      await start({ scripts: { 'Color.ts': A } })
      await hand('Color.ts', HAND)
      const edit = state.rig.hub.seq
      await rewind(0, () => rewindLines().length === 1)
      await rewind(edit, () => wrote('Color.ts').length === 2)
      expect(fs.readFileSync(file('Color.ts'), 'utf8')).toBe(HAND)
      expect(rewindLines()).toHaveLength(1)
      const redone = state.rig.hub.seq
      await rewind(0, () => rewindLines().length === 2)
      expect(rewindLines()[0]).toMatch(lineOf('scripts/Color\\.ts', edit))
      expect(rewindLines()[1]).toMatch(lineOf('scripts/Color\\.ts', redone))
    })

    it('prints the line wrote and no line of the rewind for a file that a person removed', async () => {
      await start({ scripts: { 'Color.ts': A } })
      fs.rmSync(file('Color.ts'))
      await settle(state.rig.scripts, 'Color.ts', () => !('scripts/Color.ts' in state.rig.part()))
      await rewind(0, () => wrote('Color.ts').length > 0)
      expect(fs.readFileSync(file('Color.ts'), 'utf8')).toBe(A)
      expect(rewindLines()).toEqual([])
    })

    it('prints the line wrote and no line of the rewind for a text that a different subsystem made', async () => {
      await start({ scripts: { 'Color.ts': A } })
      await afterJob(() => state.rig.send({ 'scripts/Color.ts': B }))
      await state.rig.until(() => wrote('Color.ts').length > 0)
      await rewind(0, () => wrote('Color.ts').length > 1)
      expect(fs.readFileSync(file('Color.ts'), 'utf8')).toBe(A)
      expect(rewindLines()).toEqual([])
    })

    it('prints the line for a hand edit of a text that a different program wrote and the storage took', async () => {
      await start({ scripts: { 'Color.ts': A } })
      await hand('Color.ts', B)
      const before = state.rig.hub.seq
      await rewind(0, () => rewindLines().length > 0)
      expect(rewindLines()[0]).toMatch(lineOf('scripts/Color\\.ts', before))
    })

    it('does not name a path that was removed by a person and then written by a rewind', async () => {
      await start({ scripts: { 'Color.ts': A, 'Count.ts': B } })
      await hand('Count.ts', HAND)
      fs.rmSync(file('Color.ts'))
      await settle(state.rig.scripts, 'Color.ts', () => !('scripts/Color.ts' in state.rig.part()))
      const before = state.rig.hub.seq
      await rewind(0, () => rewindLines().length > 0)
      expect(rewindLines()[0]).toMatch(lineOf('scripts/Count\\.ts', before))
      expect(wrote('Color.ts')).toHaveLength(1)
    })
  })

  describe('a folder with no hard links', () => {
    const makes = (calls: unknown[][], folder: string) =>
      calls.filter(([name]) => String(name).startsWith(`${folder}${path.sep}.wishem.`))

    it('makes no file in a code folder at a start, at a hand edit, and at a stop', async () => {
      const opened: string[] = []
      const real = fs.openSync.bind(fs)
      vi.spyOn(fs, 'openSync').mockImplementation(((name: fs.PathLike, flags?: fs.OpenMode, mode?: fs.Mode) => {
        if (typeof flags === 'string' && /[wa]/.test(flags)) {
          opened.push(String(name))
        }
        return real(name, flags as fs.OpenMode, mode)
      }) as typeof fs.openSync)
      const link = vi.spyOn(fs, 'linkSync')
      await start({ scripts: { 'Color.ts': A } })
      await hand('Color.ts', HAND)
      await state.rig.storage.close()
      expect(opened.filter((name) => name.startsWith(state.rig.root))).toEqual([])
      expect(link).not.toHaveBeenCalled()
      expect(fs.readdirSync(state.rig.scripts)).toEqual(['Color.ts'])
    })

    it('checks one time, before the first prepared change', async () => {
      const opened: string[] = []
      const real = fs.openSync.bind(fs)
      vi.spyOn(fs, 'openSync').mockImplementation(((name: fs.PathLike, flags?: fs.OpenMode, mode?: fs.Mode) => {
        if (typeof flags === 'string' && flags === 'wx') {
          opened.push(path.basename(String(name)))
        }
        return real(name, flags as fs.OpenMode, mode)
      }) as typeof fs.openSync)
      await start({ scripts: { 'Color.ts': A } })
      await state.rig.send({ 'scripts/Color.ts': B })
      await state.rig.until(() => wrote('Color.ts').length > 0)
      await state.rig.send({ 'scripts/Color.ts': C })
      await state.rig.until(() => wrote('Color.ts').length > 1)
      const checks = opened.filter((name) => name.startsWith('.wishem.'))
      expect(checks).toHaveLength(1)
      expect(opened.indexOf(checks[0])).toBe(0)
    })

    it('asks again at the next job when the file of the check cannot be made, and uses a link', async () => {
      const asked: string[] = []
      const real = fs.openSync.bind(fs)
      vi.spyOn(fs, 'openSync').mockImplementation(((name: fs.PathLike, flags?: fs.OpenMode, mode?: fs.Mode) => {
        if (path.basename(String(name)).startsWith('.wishem.')) {
          asked.push(String(name))
          if (asked.length === 1) {
            throw errno('EACCES')
          }
        }
        return real(name, flags as fs.OpenMode, mode)
      }) as typeof fs.openSync)
      await start({ scripts: { 'Color.ts': A } })
      await state.rig.send({ 'scripts/Color.ts': B })
      await state.rig.until(() => wrote('Color.ts').length > 0)
      expect(asked).toHaveLength(1)
      await state.rig.send({ 'scripts/Color.ts': C })
      await state.rig.until(() => wrote('Color.ts').length > 1)
      expect(asked).toHaveLength(2)
      await state.rig.send({ 'scripts/Color.ts': A })
      await state.rig.until(() => wrote('Color.ts').length > 2)
      expect(asked).toHaveLength(2)
      expect(state.rig.lines.filter((line) => line.includes('no hard links'))).toEqual([])
    })

    it('gets no check for a folder that is only read', async () => {
      const asked: string[] = []
      const real = fs.openSync.bind(fs)
      vi.spyOn(fs, 'openSync').mockImplementation(((name: fs.PathLike, flags?: fs.OpenMode, mode?: fs.Mode) => {
        if (path.basename(String(name)).startsWith('.wishem.')) {
          asked.push(String(name))
        }
        return real(name, flags as fs.OpenMode, mode)
      }) as typeof fs.openSync)
      await start({ scripts: { 'Color.ts': A }, views: { 'View.tsx': A }, readOnly: ['views'] })
      await afterJob(() => state.rig.send({ 'views/View.tsx': B, 'scripts/Color.ts': B }))
      await state.rig.until(() => wrote('Color.ts').length > 0)
      await vi.advanceTimersByTimeAsync(100)
      expect(makes([asked], state.rig.views)).toEqual([])
      expect(asked.every((name) => name.startsWith(state.rig.scripts))).toBe(true)
      expect(asked).toHaveLength(1)
    })

    describe('when each link fails', () => {
      const noLinks = () => {
        const real = fs.linkSync.bind(fs)
        vi.spyOn(fs, 'linkSync').mockImplementation((from, to) => {
          if (String(to).startsWith(state.rig.scripts)) {
            throw errno('EPERM')
          }
          real(from, to)
        })
      }

      it('prints one line before the write, keeps the hand edit in a replaced file, and writes the earlier text', async () => {
        await start({ scripts: { 'Color.ts': A } })
        noLinks()
        await hand('Color.ts', HAND)
        await rewind(0, () => wrote('Color.ts').length > 0)
        const line = `wishem: the folder ${state.rig.scripts} has no hard links, so a save at the moment of a write can be lost`
        expect(state.rig.lines.filter((entry) => entry.includes('no hard links'))).toEqual([line])
        expect(state.rig.lines.indexOf(line)).toBeLessThan(
          state.rig.lines.findIndex((entry) => entry.startsWith('wishem: wrote')),
        )
        expect(fs.readFileSync(file('Color.ts'), 'utf8')).toBe(A)
        expect(state.rig.replaced()).toEqual([`scripts/Color.ts=${HAND}`])
        await hand('Color.ts', HAND2)
        await rewind(0, () => wrote('Color.ts').length > 1)
        expect(state.rig.lines.filter((entry) => entry.includes('no hard links'))).toHaveLength(1)
      })

      it('keeps a save that comes after the move and before the last look at the path, and takes it as an input', async () => {
        let saved = false
        await start({
          scripts: { 'Color.ts': A },
          onCommitStep: (step, target) => {
            if (step === 'compared' && !saved && target.endsWith('Color.ts')) {
              saved = true
              fs.writeFileSync(target, PERSON)
            }
          },
        })
        noLinks()
        await state.rig.send({ 'scripts/Color.ts': B })
        await state.rig.until(() => state.rig.syncs.length >= 2)
        expect(fs.readFileSync(file('Color.ts'), 'utf8')).toBe(PERSON)
        await vi.advanceTimersByTimeAsync(50)
        await state.rig.until(() => state.rig.part()['scripts/Color.ts'] === PERSON)
        expect(fs.readdirSync(state.rig.scripts)).toEqual(['Color.ts'])
      })
    })
  })
})

const here = path.dirname(fileURLToPath(import.meta.url))
const STORAGE_CHILD = path.join(here, 'fixtures', 'storage-child.mjs')
const KILL_MS = 60_000
const STEP_MS = 20_000
const OLD = { 'A.ts': 'export const a = 1\n', 'B.ts': 'export const b = 2\n', 'C.ts': 'export const c = 3\n' }
const HANDS = { 'A.ts': 'export const a = 11\n', 'B.ts': 'export const b = 12\n', 'C.ts': 'export const c = 13\n' }

describe.skipIf(process.platform === 'win32')('a kill in a rewind of three files, in a child process', () => {
  const children = new Set<ChildProcess>()
  const roots: string[] = []

  afterEach(() => {
    for (const child of children) {
      child.kill('SIGKILL')
    }
    children.clear()
    for (const root of roots.splice(0)) {
      fs.rmSync(root, { recursive: true, force: true })
    }
  })

  const cases: [string, { stopAt?: { step: string; name: string }; stopAfterLine?: string }][] = [
    ['start', { stopAt: { step: 'start', name: 'B.ts' } }],
    ['moved', { stopAt: { step: 'moved', name: 'B.ts' } }],
    ['compared', { stopAt: { step: 'compared', name: 'B.ts' } }],
    ['placed', { stopAt: { step: 'placed', name: 'B.ts' } }],
    ['done', { stopAt: { step: 'done', name: 'B.ts' } }],
    ['the line of the rewind', { stopAfterLine: 'the rewind replaced' }],
  ]

  it.each(cases)(
    'leaves the old or the new text of each file after a kill at %s, and a new storage agrees',
    async (_name, stop) => {
      const root = fs.mkdtempSync(path.join(os.tmpdir(), 'storage-kill-'))
      roots.push(root)
      const child = fork(STORAGE_CHILD, [JSON.stringify({ root, files: OLD, quietMs: 100, ...stop })], {
        execArgv: ['--conditions=source'],
        stdio: ['ignore', 'ignore', 'inherit', 'ipc'],
      })
      children.add(child)
      const killer = setTimeout(() => child.kill('SIGKILL'), KILL_MS)
      const messages: { op: string; code?: Record<string, string> }[] = []
      const waiters: (() => void)[] = []
      const watcher = fs.watch(root, (_event, name) => {
        if (name === 'frozen') {
          messages.push({ op: 'frozen' })
          for (const waiter of [...waiters]) {
            waiter()
          }
        }
      })
      child.on('message', (message: { op: string }) => {
        messages.push(message)
        for (const waiter of [...waiters]) {
          waiter()
        }
      })
      const until = (check: () => boolean) =>
        new Promise<void>((resolve, reject) => {
          const timer = setTimeout(() => {
            reject(new Error(`the child gave no message in time: ${JSON.stringify(messages)}`))
          }, STEP_MS)
          const test = () => {
            if (check()) {
              clearTimeout(timer)
              waiters.splice(waiters.indexOf(test), 1)
              resolve()
            }
          }
          child.once('exit', () => {
            clearTimeout(timer)
            reject(new Error('the child ended'))
          })
          waiters.push(test)
          test()
        })
      const scripts = path.join(root, 'scripts')
      const model = path.join(root, 'model')
      try {
        await until(() => messages.some((message) => message.op === 'ready'))
        for (const [name, text] of Object.entries(HANDS)) {
          fs.writeFileSync(path.join(scripts, name), text)
        }
        // The hub holds the full text of each hand edit: no later job takes a hand edit.
        await until(() =>
          messages.some(
            (message) =>
              message.op === 'sync' &&
              Object.entries(HANDS).every(([name, text]) => message.code?.[`scripts/${name}`] === text),
          ),
        )
        child.send({ op: 'rewind', seq: 0 })
        await until(() => messages.some((message) => message.op === 'frozen'))
        const exited = new Promise<void>((resolve) => {
          child.once('exit', () => {
            resolve()
          })
        })
        child.kill('SIGKILL')
        await exited
      } finally {
        clearTimeout(killer)
        watcher.close()
      }

      const lines: string[] = []
      await repairCodeFolders({ folders: { scripts }, modelFolder: model, log: (line) => lines.push(line) })
      const first = await readCodeFolders({ scripts })
      const replacedTexts: string[] = []
      const replaced = path.join(model, '.wishem', 'replaced')
      if (fs.existsSync(replaced)) {
        for (const stamp of fs.readdirSync(replaced)) {
          for (const name of fs.existsSync(path.join(replaced, stamp, 'scripts')) ?
            fs.readdirSync(path.join(replaced, stamp, 'scripts'))
          : []) {
            replacedTexts.push(fs.readFileSync(path.join(replaced, stamp, 'scripts', name), 'utf8'))
          }
        }
      }
      for (const name of Object.keys(OLD)) {
        const text = first.files[`scripts/${name}`]
        expect([OLD[name as keyof typeof OLD], HANDS[name as keyof typeof HANDS]]).toContain(text)
        const hand = HANDS[name as keyof typeof HANDS]
        expect(text === hand || replacedTexts.includes(hand)).toBe(true)
      }
      const hidden = fs.readdirSync(scripts).filter((name) => name.startsWith('.'))
      // A temporary file that was never linked stays (no state); no file is a second name of a path.
      expect(hidden.filter((name) => name.endsWith('.wishem-old'))).toEqual([])
      expect(hidden.filter((name) => fs.statSync(path.join(scripts, name)).nlink > 1)).toEqual([])

      const hub = createHub({ subsystems: [createCode({ id: 'code', files: first.files })] })
      const next = attachCodeStorage({
        hub,
        id: 'code',
        folders: { scripts },
        modelFolder: model,
        first,
        log: () => undefined,
      })
      hub.start()
      next.watch()
      await next.close()
      expect(hub.read().code).toEqual(first.files)
      expect(hub.record()).toEqual([])
      expect((await readCodeFolders({ scripts })).files).toEqual(first.files)
      hub.stop()
    },
    90_000,
  )
})

const CT = 'ct_3f2a9c1e-8b47-4d0a-9e51-6c2f7a1b0d34'
const FLD = 'fld_b81d04e7-2c6f-4a39-8d15-0e9a7f3c5b62'
const ENTITY = 'e_c0d5e6f1-7a82-4b93-a104-5d6e7f8091a2'
const WATCH_MS = 10_000

describe('a model folder storage with a real watch', () => {
  it('reads nothing for a replaced file, up to a later known event', async () => {
    const folder = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'model-replaced-')))
    const definition = { id: CT, label: 'Label', fields: [{ id: FLD, label: 'title', type: 'string' }] }
    const state = (title: string) => ({
      entities: [{ id: ENTITY, enabled: true, components: [comp(ENTITY, CT, { [FLD]: title })] }],
    })
    fs.mkdirSync(path.join(folder, 'definitions'))
    fs.mkdirSync(path.join(folder, '.wishem', 'replaced'), { recursive: true })
    fs.writeFileSync(path.join(folder, 'definitions', `${CT}.json`), JSON.stringify(definition))
    fs.writeFileSync(path.join(folder, 'state.json'), JSON.stringify(state('first')))
    const actualRead = (await vi.importActual<typeof import('./read-model-folder.js')>('./read-model-folder.js'))
      .readModelFolder
    const checked = validateModel((await actualRead(folder)).data)
    if (!checked.ok) {
      throw new Error('the fixture is not correct')
    }
    const hub = createHub({ subsystems: [createStore({ model: checked.model })] })
    const storage = attachModelFolderStorage({ folder, hub, first: checked.model, log: () => undefined })
    hub.start()
    storage.watch()
    const title = () =>
      (hub.read().store as Model).entities[0]?.components.find((component) => component.type === CT)?.fields[FLD]
    const waitFor = (check: () => boolean) =>
      new Promise<void>((resolve, reject) => {
        const timer = setTimeout(() => {
          clearInterval(tick)
          reject(new Error('the condition was not true in time'))
        }, WATCH_MS)
        const tick = setInterval(() => {
          if (check()) {
            clearTimeout(timer)
            clearInterval(tick)
            resolve()
          }
        }, 20)
      })
    try {
      // The first reads end before the replaced file exists.
      await waitFor(() => vi.mocked(readModelFolder).mock.calls.length > 0)
      const settled = vi.mocked(readModelFolder).mock.calls.length
      const inputs = hub.record().length
      const replaced = path.join(folder, '.wishem', 'replaced', 'stamp', 'scripts')
      fs.mkdirSync(replaced, { recursive: true })
      fs.writeFileSync(path.join(replaced, 'Color.ts'), A)
      fs.writeFileSync(path.join(replaced, 'Color.ts'), B)
      // The watch has 50 ms of settle time: 300 ms is six times that.
      // eslint-disable-next-line wishem/no-fixed-wait -- a quiet window: the test proves that nothing happens
      await new Promise((resolve) => setTimeout(resolve, 300))
      expect(vi.mocked(readModelFolder).mock.calls.length).toBe(settled)
      expect(hub.record().length).toBe(inputs)
      // A later known event: a hand edit of the state.
      fs.writeFileSync(path.join(folder, 'state.json'), JSON.stringify(state('second')))
      await waitFor(() => title() === 'second')
      expect(hub.record().length).toBe(inputs + 1)
      expect(vi.mocked(readModelFolder).mock.calls.length - settled).toBe(1)
    } finally {
      await storage.close()
      hub.stop()
      fs.rmSync(folder, { recursive: true, force: true })
    }
  }, 30_000)
})
