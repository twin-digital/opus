import fs from 'node:fs'
import path from 'node:path'

import { hubInputs } from '@thrashplay/wishem-hub'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import type { OnCommitStep } from './replace-file.js'
import type { Rig, RigOptions } from './test/code.js'
import { makeRig, mockWatch } from './test/code.js'

const A = 'export const a = 1\n'
const B = 'export const b = 1\n'

describe('code storage jobs (mocked watch, fake timers)', () => {
  let rig: Rig
  let mock: ReturnType<typeof mockWatch>

  beforeEach(() => {
    mock = mockWatch()
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] })
  })

  afterEach(async () => {
    await rig.close()
    vi.useRealTimers()
    vi.restoreAllMocks()
  })

  const start = async (options: RigOptions = {}, watching = true) => {
    rig = await makeRig(options)
    if (watching) {
      rig.storage.watch()
      await rig.waitSyncs(1)
    }
    return rig
  }

  /** Fires the watch of a file and the quiet timer, and waits for the job that follows. */
  const settle = async (folder: string, name: string | null = null, check?: () => boolean) => {
    const before = rig.syncs.length
    mock.fire(folder, name)
    await vi.advanceTimersByTimeAsync(50)
    if (check === undefined) {
      await rig.waitSyncs(before + 1)
    } else {
      await rig.until(check)
    }
  }

  /** Runs an action, waits for the job that follows, and then lets the quiet time pass. */
  const afterJob = async (action: () => Promise<unknown>) => {
    const count = rig.syncs.length
    await action()
    await rig.until(() => rig.syncs.length > count)
    await vi.advanceTimersByTimeAsync(50)
  }

  const target = (name: string) => path.join(rig.scripts, name)
  const read = (name: string) => fs.readFileSync(target(name), 'utf8')

  it('requests one quiet job at watch() and watches each folder', async () => {
    await start({ scripts: { 'A.ts': A } })
    expect(rig.syncs).toEqual([{ cause: 'quiet', taken: [], written: [], removed: [], held: [] }])
    expect(mock.watchers.map((entry) => entry.watcher.folder).sort()).toEqual([rig.scripts, rig.views].sort())
  })

  it('takes a hand edit after 50 ms as one input', async () => {
    await start({ scripts: { 'A.ts': A } })
    fs.writeFileSync(target('A.ts'), B)
    fs.writeFileSync(target('New.ts'), A)
    mock.fire(rig.scripts, 'A.ts')
    mock.fire(rig.scripts, 'New.ts')
    await vi.advanceTimersByTimeAsync(49)
    expect(rig.sent()).toHaveLength(0)
    await settle(rig.scripts, null)
    expect(rig.sent()).toHaveLength(1)
    expect(rig.part()).toEqual({ 'scripts/A.ts': B, 'scripts/New.ts': A })
    expect([...(rig.syncs.at(-1)?.taken ?? [])].sort()).toEqual(['scripts/A.ts', 'scripts/New.ts'])
  })

  it('ignores a file name that is not a code file, and counts a null name', async () => {
    await start({ scripts: { 'A.ts': A } })
    mock.fire(rig.scripts, 'A.script.gen.ts')
    await vi.advanceTimersByTimeAsync(100)
    expect(rig.syncs).toHaveLength(1)
    mock.fire(rig.scripts, null)
    await vi.advanceTimersByTimeAsync(50)
    await rig.waitSyncs(2)
  })

  it('writes at once for a change of the part, with the line', async () => {
    await start({ scripts: { 'A.ts': A } })
    await rig.send({ 'scripts/A.ts': B, 'scripts/N.ts': A })
    await rig.waitSyncs(2)
    expect(rig.syncs[1]).toMatchObject({ cause: 'change', written: ['scripts/A.ts', 'scripts/N.ts'] })
    expect(read('A.ts')).toBe(B)
    expect(read('N.ts')).toBe(A)
    expect(rig.lines).toContain(`wishem: wrote ${target('N.ts')}`)
    expect(rig.lines.some((line) => line.startsWith(`wishem: wrote ${target('A.ts')} (the file before it: `))).toBe(
      true,
    )
    expect(rig.replaced()).toEqual([`scripts/A.ts=${A}`])
  })

  it('removes a file with a line', async () => {
    await start({ scripts: { 'A.ts': A } })
    await rig.send({ 'scripts/A.ts': null })
    await rig.waitSyncs(2)
    expect(fs.existsSync(target('A.ts'))).toBe(false)
    expect(rig.syncs[1].removed).toEqual(['scripts/A.ts'])
    expect(rig.lines.some((line) => line.startsWith(`wishem: removed ${target('A.ts')} (the file before it: `))).toBe(
      true,
    )
  })

  it('sends no job for an input that changes no code', async () => {
    await start({ scripts: { 'A.ts': A } })
    await rig.tick()
    await rig.send({ 'scripts/A.ts': A })
    await vi.advanceTimersByTimeAsync(100)
    expect(rig.syncs).toHaveLength(1)
  })

  it('ends a change job with no write when a file has an edit, and writes after the quiet time', async () => {
    await start({ scripts: { 'A.ts': A, 'B.ts': B } })
    fs.writeFileSync(target('A.ts'), 'hand\n')
    await rig.send({ 'scripts/B.ts': 'part\n' })
    await rig.waitSyncs(2)
    expect(rig.syncs[1]).toMatchObject({ cause: 'change', written: [], taken: [] })
    expect(read('B.ts')).toBe(B)
    await vi.advanceTimersByTimeAsync(50)
    await rig.waitSyncs(3)
    expect(rig.syncs[2].cause).toBe('quiet')
    expect(rig.syncs[2].taken).toEqual(['scripts/A.ts'])
    await rig.waitSyncs(4)
    expect(read('B.ts')).toBe('part\n')
    expect(read('A.ts')).toBe('hand\n')
    expect(rig.part()['scripts/A.ts']).toBe('hand\n')
  })

  it('prints the line for an edit at the same time as a change of the same file', async () => {
    await start({ scripts: { 'A.ts': A } })
    fs.writeFileSync(target('A.ts'), 'hand\n')
    await rig.send({ 'scripts/A.ts': 'part\n' })
    await rig.waitSyncs(2)
    await vi.advanceTimersByTimeAsync(50)
    await rig.waitSyncs(3)
    expect(rig.lines).toContain(`wishem: ${target('A.ts')} was edited by hand at the same time, so the edit stays`)
    expect(read('A.ts')).toBe('hand\n')
    expect(rig.part()['scripts/A.ts']).toBe('hand\n')
  })

  it('sends a removal of a file as null', async () => {
    await start({ scripts: { 'A.ts': A } })
    fs.rmSync(target('A.ts'))
    await settle(rig.scripts, 'A.ts')
    expect(rig.sent()[0].payload).toEqual({ files: { 'scripts/A.ts': null } })
    expect(rig.part()).toEqual({})
  })

  it('runs one job at a time and one more after a request, with one holdWrite for each job', async () => {
    const held: (readonly string[])[] = []
    let release: () => void = () => undefined
    let gate = new Promise<void>((resolve) => {
      release = resolve
    })
    let entered: () => void = () => undefined
    const first = new Promise<void>((resolve) => {
      entered = resolve
    })
    await start({
      scripts: { 'A.ts': A },
      holdWrite: async (paths) => {
        held.push(paths)
        entered()
        await gate
      },
    })
    await rig.send({ 'scripts/A.ts': B })
    await first
    expect(rig.syncs).toHaveLength(1)
    await rig.send({ 'scripts/A.ts': 'again\n' })
    expect(rig.syncs).toHaveLength(1)
    gate = Promise.resolve()
    release()
    await rig.waitSyncs(3)
    expect(held.map((paths) => [...paths])).toEqual([['scripts/A.ts'], ['scripts/A.ts']])
    expect(read('A.ts')).toBe('again\n')
  })

  it('writes the files that are not sidecars first, and removes the sidecars first', async () => {
    const steps: string[] = []
    await start({
      scripts: { 'Old.ts': A, 'Old.script.json': '{}' },
      onCommitStep: (step, file) => {
        if (step === 'start') {
          steps.push(path.basename(file))
        }
      },
    })
    await rig.send({
      'scripts/Old.ts': null,
      'scripts/Old.script.json': null,
      'scripts/New.script.json': '{}',
      'scripts/New.ts': B,
    })
    await rig.waitSyncs(2)
    expect(steps).toEqual(['New.ts', 'New.script.json', 'Old.script.json', 'Old.ts'])
  })

  it('writes nothing in pass 1 when a file changed during the hold, and starts again', async () => {
    let gateOpen = false
    await start({
      scripts: { 'A.ts': A, 'B.ts': B },
      holdWrite: () => {
        if (!gateOpen) {
          gateOpen = true
          fs.writeFileSync(target('B.ts'), 'hand\n')
        }
        return Promise.resolve()
      },
    })
    await rig.send({ 'scripts/A.ts': 'part\n', 'scripts/B.ts': 'part\n' })
    await rig.waitSyncs(2)
    expect(rig.syncs[1].written).toEqual([])
    expect(read('A.ts')).toBe(A)
    expect(read('B.ts')).toBe('hand\n')
  })

  it('does not write the next files in pass 2 after an edit at the first commit', async () => {
    let done = false
    await start({
      scripts: { 'A.ts': A, 'B.ts': B },
      onCommitStep: (step, file) => {
        if (step === 'done' && !done && file === target('A.ts')) {
          done = true
          fs.writeFileSync(target('B.ts'), 'hand\n')
        }
      },
    })
    await rig.send({ 'scripts/A.ts': 'part\n', 'scripts/B.ts': 'part\n' })
    await rig.waitSyncs(2)
    expect(rig.syncs[1].written).toEqual(['scripts/A.ts'])
    expect(read('A.ts')).toBe('part\n')
    expect(read('B.ts')).toBe('hand\n')
  })

  it('removes a path that differs in case directly before the write, after the temporary file exists', async () => {
    const seen: string[] = []
    await start({
      scripts: { 'color.ts': A },
      onCommitStep: (step, file) => {
        if (step === 'start') {
          seen.push(
            `${path.basename(file)}:${String(fs.readdirSync(rig.scripts).some((name) => /^\.Color\.ts\..*\.tmp$/.test(name)))}`,
          )
        }
      },
    })
    await rig.send({ 'scripts/color.ts': null, 'scripts/Color.ts': B })
    await rig.waitSyncs(2)
    expect(seen).toEqual(['color.ts:true', 'Color.ts:true'])
    expect(fs.readdirSync(rig.scripts)).toEqual(['Color.ts'])
    expect(rig.replaced()).toEqual([`scripts/color.ts=${A}`])
  })

  it('puts the removed file of a pair back when the write fails, and keeps its S', async () => {
    await start({ scripts: { 'color.ts': A } })
    const link = vi.spyOn(fs, 'linkSync')
    link.mockImplementation((existing, to) => {
      if (String(to) === target('Color.ts')) {
        throw Object.assign(new Error('EACCES: permission denied, link'), { code: 'EACCES' })
      }
      fs.copyFileSync(String(existing), String(to))
    })
    await rig.send({ 'scripts/color.ts': null, 'scripts/Color.ts': B })
    await rig.waitSyncs(2)
    expect(read('color.ts')).toBe(A)
    expect(fs.existsSync(target('Color.ts'))).toBe(false)
    expect(rig.lines.some((line) => line.startsWith(`wishem: cannot write ${target('Color.ts')}: `))).toBe(true)
    link.mockRestore()
    // the next change tries again, and S of color.ts is still A
    await rig.send({ 'scripts/N.ts': A })
    await rig.until(() => fs.existsSync(target('Color.ts')) && fs.existsSync(target('N.ts')))
    expect(fs.existsSync(target('color.ts'))).toBe(false)
  })

  it('holds a new file that gives EEXIST two times, prints one line, and writes the other files', async () => {
    await start({ scripts: {} })
    let calls = 0
    vi.spyOn(fs, 'linkSync').mockImplementation((existing: fs.PathLike, to: fs.PathLike) => {
      calls += 1
      if (calls > 10) {
        throw new Error('more than 10 calls')
      }
      if (String(to) === target('Color.ts')) {
        throw Object.assign(new Error('EEXIST: file already exists, link'), { code: 'EEXIST' })
      }
      fs.copyFileSync(existing, to)
    })
    await rig.send({ 'scripts/Color.ts': A, 'scripts/Other.ts': B })
    await rig.until(() => fs.existsSync(target('Other.ts')) && rig.lines.some((line) => line.includes('Color.ts')))
    expect(rig.lines.filter((line) => line.includes('Color.ts'))).toHaveLength(1)
    const count = rig.syncs.length
    await rig.send({ 'scripts/Third.ts': A })
    await rig.until(() => fs.existsSync(target('Third.ts')) && rig.syncs.length > count)
    expect(rig.lines.filter((line) => line.includes('Color.ts'))).toHaveLength(1)
    expect(calls).toBeLessThan(10)
  })

  it('holds a path whose prepare gives ENAMETOOLONG, writes the others, and tries again at a change', async () => {
    await start({ scripts: {} })
    let broken = true
    const real = fs.promises.open.bind(fs.promises)
    vi.spyOn(fs.promises, 'open').mockImplementation(((file: fs.PathLike, ...rest: unknown[]) => {
      if (broken && String(file).includes('Long.ts')) {
        return Promise.reject(Object.assign(new Error('ENAMETOOLONG: name too long, open'), { code: 'ENAMETOOLONG' }))
      }
      return (real as (...args: unknown[]) => Promise<unknown>)(file, ...rest)
    }) as never)
    await rig.send({ 'scripts/Long.ts': A, 'scripts/Other.ts': B })
    await rig.until(() => fs.existsSync(target('Other.ts')) && rig.lines.some((line) => line.includes('Long.ts')))
    await rig.send({ 'scripts/Third.ts': A })
    await rig.until(() => fs.existsSync(target('Third.ts')))
    expect(rig.lines.filter((line) => line.includes('Long.ts'))).toHaveLength(1)
    expect(fs.existsSync(target('Long.ts'))).toBe(false)
    broken = false
    await rig.send({ 'scripts/Long.ts': B })
    await rig.until(() => fs.existsSync(target('Long.ts')))
    expect(read('Long.ts')).toBe(B)
  })

  it('holds a path whose move gives ENAMETOOLONG, and writes the others', async () => {
    await start({ scripts: { 'A.ts': A } })
    const rename = vi.spyOn(fs, 'renameSync')
    const real = rename.getMockImplementation()
    void real
    const actual = fs.renameSync.bind(fs)
    rename.mockImplementation((from: fs.PathLike, to: fs.PathLike) => {
      if (String(to).endsWith('.wishem-old')) {
        throw Object.assign(new Error('ENAMETOOLONG: name too long, rename'), { code: 'ENAMETOOLONG' })
      }
      actual(from, to)
    })
    await rig.send({ 'scripts/A.ts': B, 'scripts/Other.ts': B })
    await rig.until(() => fs.existsSync(target('Other.ts')) && rig.lines.some((line) => line.includes('A.ts')))
    expect(read('A.ts')).toBe(A)
    const lines = rig.lines.length
    await rig.send({ 'scripts/Third.ts': A })
    await rig.until(() => fs.existsSync(target('Third.ts')))
    expect(rig.lines.slice(lines).filter((line) => line.includes('A.ts'))).toEqual([])
  })

  describe('each result of step 6', () => {
    const enametoolong = () => Object.assign(new Error('ENAMETOOLONG: name too long, rename'), { code: 'ENAMETOOLONG' })
    /** Fires one more watch event and waits for its sync, so a job that a wrong code started is in the counts. */
    const barrier = async () => {
      await vi.advanceTimersByTimeAsync(5000)
      await settle(rig.scripts, 'Z.ts')
    }
    const eacces = () => Object.assign(new Error('EACCES: permission denied, link'), { code: 'EACCES' })

    /** Fails the placing of a temporary file at `A.ts` the first `times` calls. */
    const failPlace = (times: number) => {
      const actual = fs.linkSync.bind(fs)
      const state = { left: times, calls: 0 }
      vi.spyOn(fs, 'linkSync').mockImplementation((from: fs.PathLike, to: fs.PathLike) => {
        if (String(from).endsWith('.tmp') && String(to) === target('A.ts')) {
          state.calls += 1
          if (state.left > 0) {
            state.left -= 1
            throw eacces()
          }
        }
        actual(from, to)
      })
      return state
    }

    const rows: {
      result: string
      arrange?: () => void
      commitStep?: () => OnCommitStep
      jobsEnd: boolean
      lines: number
      starts: number
      text: string
    }[] = [
      { result: 'done', jobsEnd: false, lines: 0, starts: 1, text: B },
      {
        result: 'edit',
        commitStep: () => {
          let first = true
          return (step, file) => {
            if (step === 'compared' && first) {
              first = false
              fs.writeFileSync(file, 'later save\n')
            }
          }
        },
        jobsEnd: false,
        lines: 0,
        starts: 1,
        text: 'later save\n',
      },
      { result: 'failed', arrange: () => failPlace(100), jobsEnd: true, lines: 2, starts: 2, text: A },
      {
        result: 'blocked',
        arrange: () => {
          const actual = fs.renameSync.bind(fs)
          vi.spyOn(fs, 'renameSync').mockImplementation((from: fs.PathLike, to: fs.PathLike) => {
            if (String(to).endsWith('.wishem-old')) {
              throw enametoolong()
            }
            actual(from, to)
          })
        },
        jobsEnd: false,
        lines: 1,
        starts: 1,
        text: A,
      },
    ]

    it.each(rows)('ends the job and tries again only at a change: $result', async (row) => {
      const starts: string[] = []
      const extra = row.commitStep?.()
      await start({
        scripts: { 'A.ts': A },
        onCommitStep: (step, file) => {
          if (step === 'start') {
            starts.push(file)
          }
          extra?.(step, file)
        },
      })
      row.arrange?.()
      await rig.send({ 'scripts/A.ts': B })
      await rig.waitSyncs(2)
      const count = rig.syncs.length
      if (row.jobsEnd) {
        expect(vi.getTimerCount()).toBe(0)
      }
      await barrier()
      if (row.jobsEnd) {
        expect(rig.syncs).toHaveLength(count + 1)
      }
      expect(starts.filter((file) => file === target('A.ts'))).toHaveLength(row.starts)
      expect(rig.lines.filter((line) => line.startsWith(`wishem: cannot write ${target('A.ts')}`))).toHaveLength(
        row.lines,
      )
      expect(read('A.ts')).toBe(row.text)
    })

    it('does not write again after a failed write, prints one line, and does not start the quiet timer', async () => {
      await start({ scripts: { 'A.ts': A } })
      const place = failPlace(100)
      await rig.send({ 'scripts/A.ts': B })
      await rig.waitSyncs(2)
      expect(rig.syncs[1].written).toEqual([])
      expect(vi.getTimerCount()).toBe(0)
      // The barrier job is a new job: it tries once, so a job that ended at the failure has 2 calls.
      await barrier()
      expect(place.calls).toBe(2)
      expect(rig.syncs).toHaveLength(3)
      expect(rig.lines.filter((line) => line.startsWith('wishem: cannot write '))).toHaveLength(2)
    })

    it('tries again after a failed write at a change of the part', async () => {
      await start({ scripts: { 'A.ts': A } })
      const place = failPlace(1)
      await rig.send({ 'scripts/A.ts': B })
      await rig.waitSyncs(2)
      await rig.send({ 'scripts/A.ts': 'next\n' })
      await rig.until(() => read('A.ts') === 'next\n')
      expect(place.calls).toBe(2)
    })

    it('tries again after a failed write at an event of the folder', async () => {
      await start({ scripts: { 'A.ts': A } })
      const place = failPlace(1)
      await rig.send({ 'scripts/A.ts': B })
      await rig.waitSyncs(2)
      mock.fire(rig.scripts, 'A.ts')
      await vi.advanceTimersByTimeAsync(50)
      await rig.until(() => read('A.ts') === B)
      expect(place.calls).toBe(2)
    })

    it('puts the moved file of a write in the replaced folder when the write fails and a save took its place', async () => {
      let seen: string[] = []
      let failed = false
      await start({
        scripts: { 'A.ts': A },
        onSync: () => {
          seen = rig.replaced()
        },
        onCommitStep: (step, file) => {
          if (step === 'moved' && !failed) {
            fs.writeFileSync(file, 'saved\n')
          }
        },
      })
      const actual = fs.linkSync.bind(fs)
      vi.spyOn(fs, 'linkSync').mockImplementation((from: fs.PathLike, to: fs.PathLike) => {
        if (!failed && String(from).endsWith('.tmp') && !path.basename(String(from)).startsWith('.wishem.')) {
          failed = true
          throw eacces()
        }
        actual(from, to)
      })
      await rig.send({ 'scripts/A.ts': B })
      await rig.until(() => failed && rig.syncs.length >= 2)
      expect(seen).toEqual([`scripts/A.ts=${A}`])
      expect(read('A.ts')).toBe('saved\n')
      expect(rig.lines.filter((line) => line.startsWith('wishem: cannot write '))).toHaveLength(1)
    })

    it('puts the moved file of a removal in the replaced folder when the write of its pair fails and a save took its place', async () => {
      let armed = true
      let seen: string[] = []
      await start({
        scripts: { 'color.ts': A },
        onSync: () => {
          seen = rig.replaced()
        },
        onCommitStep: (step, file) => {
          if (step === 'start' && armed && file === target('Color.ts')) {
            armed = false
            fs.writeFileSync(target('color.ts'), 'saved\n')
          }
        },
      })
      const actual = fs.linkSync.bind(fs)
      let linked = false
      vi.spyOn(fs, 'linkSync').mockImplementation((from: fs.PathLike, to: fs.PathLike) => {
        if (!linked && String(to) === target('Color.ts')) {
          linked = true
          throw eacces()
        }
        actual(from, to)
      })
      await rig.send({ 'scripts/color.ts': null, 'scripts/Color.ts': B })
      await rig.until(() => linked && rig.syncs.length >= 2)
      expect(seen).toEqual([`scripts/color.ts=${A}`])
      expect(read('color.ts')).toBe('saved\n')
      expect(fs.readdirSync(rig.scripts).filter((name) => name.endsWith('.wishem-old'))).toEqual([])
    })
  })

  describe('a mock of fs with no case', () => {
    /** The folder has one name for names that differ only in case. */
    const plain = (file: fs.PathLike) => path.basename(String(file)).replace(/\.[0-9a-f]{8}\./, '.')
    const noCase = (log: string[], failLink: () => boolean) => {
      const link = fs.linkSync.bind(fs)
      const rename = fs.renameSync.bind(fs)
      const taken = (to: string) =>
        fs.readdirSync(path.dirname(to)).some((name) => name.toLowerCase() === path.basename(to).toLowerCase())
      vi.spyOn(fs, 'linkSync').mockImplementation((from: fs.PathLike, to: fs.PathLike) => {
        if (path.basename(String(from)).startsWith('.wishem.')) {
          link(from, to)
          return
        }
        log.push(`link ${plain(from)} ${plain(to)}`)
        if (String(from).endsWith('.tmp') && failLink()) {
          throw Object.assign(new Error('EACCES: permission denied, link'), { code: 'EACCES' })
        }
        if (taken(String(to))) {
          throw Object.assign(new Error('EEXIST: file already exists, link'), { code: 'EEXIST' })
        }
        link(from, to)
      })
      vi.spyOn(fs, 'renameSync').mockImplementation((from: fs.PathLike, to: fs.PathLike) => {
        log.push(`rename ${plain(from)} ${plain(to)}`)
        rename(from, to)
      })
    }

    const arrange = async (log: string[], fail: boolean) => {
      const tmpBefore: boolean[] = []
      await start({
        scripts: { 'color.ts': A },
        onCommitStep: (step, file) => {
          if (step === 'start' && path.basename(file) === 'color.ts') {
            tmpBefore.push(fs.readdirSync(rig.scripts).some((name) => /^\.Color\.ts\..*\.tmp$/.test(name)))
          }
        },
      })
      let failing = fail
      noCase(log, () => failing)
      return {
        tmpBefore,
        stop: () => {
          failing = false
        },
      }
    }

    it('has the temporary file before the removal and the removal directly before the write', async () => {
      const log: string[] = []
      const { tmpBefore } = await arrange(log, false)
      await rig.send({ 'scripts/color.ts': null, 'scripts/Color.ts': B })
      await rig.waitSyncs(2)
      expect(tmpBefore).toEqual([true])
      expect(log.slice(0, 2)).toEqual(['rename color.ts .color.ts.wishem-old', 'link .Color.ts.tmp Color.ts'])
      expect(fs.readdirSync(rig.scripts)).toEqual(['Color.ts'])
      expect(read('Color.ts')).toBe(B)
    })

    it('puts the old file back with its S when the write fails', async () => {
      const log: string[] = []
      const { stop } = await arrange(log, true)
      await rig.send({ 'scripts/color.ts': null, 'scripts/Color.ts': B })
      await rig.waitSyncs(2)
      expect(fs.readdirSync(rig.scripts)).toEqual(['color.ts'])
      expect(read('color.ts')).toBe(A)
      expect(rig.replaced()).toEqual([])
      stop()
      await rig.send({ 'scripts/Other.ts': A })
      await rig.until(() => fs.existsSync(target('Color.ts')))
      // S of color.ts was A, so the file before it is kept
      expect(rig.replaced()).toEqual([`scripts/color.ts=${A}`])
    })
  })

  it('has the moved file of a removal in the replaced folder when onSync runs', async () => {
    const places: string[][] = []
    const holder: { current?: Rig } = {}
    await start({ scripts: { 'A.ts': A } })
    holder.current = rig
    await rig.send({ 'scripts/A.ts': null })
    await rig.waitSyncs(2)
    places.push(rig.replaced())
    expect(places[0]).toEqual([`scripts/A.ts=${A}`])
  })

  it('has the moved file of a write that ends with edit in the replaced folder at onSync', async () => {
    let first = true
    await start({
      scripts: { 'A.ts': A },
      onCommitStep: (step, file) => {
        // a save between the move and the link, with a different file at the path
        if (step === 'compared' && first) {
          first = false
          fs.writeFileSync(file, 'later save\n')
        }
      },
    })
    const seen: string[][] = []
    await rig.send({ 'scripts/A.ts': B })
    await rig.until(() => rig.syncs.length >= 2)
    seen.push(rig.replaced())
    expect(read('A.ts')).toBe('later save\n')
    expect(seen[0]).toEqual([`scripts/A.ts=${A}`])
  })

  it('reads the replaced file of a write after its job ended (the second read) and prints one line for a changed text', async () => {
    await start({ scripts: { 'A.ts': A } })
    await rig.send({ 'scripts/A.ts': B })
    await rig.waitSyncs(2)
    const base = path.join(rig.model, '.wishem', 'replaced')
    const folder = path.join(base, fs.readdirSync(base)[0], 'scripts', 'A.ts')
    fs.writeFileSync(folder, 'saved late\n')
    await vi.advanceTimersByTimeAsync(50)
    await rig.until(() => rig.lines.some((line) => line.includes('was saved during its write')))
    expect(rig.lines.filter((line) => line.includes('was saved during its write'))).toEqual([
      `wishem: ${target('A.ts')} was saved during its write. The save is in ${folder}`,
    ])
    expect(rig.sent()).toHaveLength(0)
  })

  it('does nothing for a missing replaced file at the second read', async () => {
    await start({ scripts: { 'A.ts': A } })
    await rig.send({ 'scripts/A.ts': B })
    await rig.waitSyncs(2)
    fs.rmSync(path.join(rig.model, '.wishem'), { recursive: true })
    const lines = rig.lines.length
    const count = rig.syncs.length
    await vi.advanceTimersByTimeAsync(50)
    await rig.until(() => rig.syncs.some((sync, index) => index >= count && sync.cause === 'quiet'))
    expect(rig.lines).toHaveLength(lines)
  })

  it('counts one input for a burst, a save in place, and two removals', async () => {
    await start({ scripts: { 'A.ts': A, 'A.script.json': '{}' } })
    for (let index = 0; index < 20; index += 1) {
      fs.writeFileSync(target('A.ts'), `save ${String(index)}\n`)
      mock.fire(rig.scripts, 'A.ts')
    }
    fs.writeFileSync(target('A.script.json'), '{"a":1}')
    mock.fire(rig.scripts, 'A.script.json')
    await settle(rig.scripts, null, () => rig.part()['scripts/A.ts'] === 'save 19\n')
    expect(rig.sent()).toHaveLength(1)
    expect(rig.part()).toMatchObject({ 'scripts/A.ts': 'save 19\n', 'scripts/A.script.json': '{"a":1}' })
    fs.rmSync(target('A.ts'))
    fs.rmSync(target('A.script.json'))
    mock.fire(rig.scripts, 'A.ts')
    await settle(rig.scripts, 'A.script.json', () => !('scripts/A.ts' in rig.part()))
    expect(rig.sent()).toHaveLength(2)
    expect(rig.sent()[1].payload).toEqual({ files: { 'scripts/A.ts': null, 'scripts/A.script.json': null } })
  })

  it('holds a path that is not a regular file once, and does not write it', async () => {
    await start({ scripts: { 'A.ts': A } })
    fs.symlinkSync(target('A.ts'), target('L.ts'))
    await settle(rig.scripts, 'L.ts')
    await settle(rig.scripts, 'L.ts')
    expect(rig.lines.filter((line) => line.includes('L.ts'))).toEqual([
      `wishem: ${target('L.ts')} is not kept in the state: it is not a regular file`,
    ])
    expect(rig.syncs.at(-1)?.held).toEqual(['scripts/L.ts'])
    await rig.send({ 'scripts/L.ts': B })
    await rig.until(() => rig.lines.some((line) => line.includes('is not written')))
    expect(fs.lstatSync(target('L.ts')).isSymbolicLink()).toBe(true)
    expect(rig.lines).toContain(`wishem: ${target('L.ts')} is not written: it is not a regular file`)
  })

  it('does not write a file that is now a link at a rewind, and keeps the link and its target', async () => {
    await start({ scripts: { 'A.ts': A, 'T.ts': B } })
    await rig.send({ 'scripts/A.ts': B })
    await rig.until(() => fs.readFileSync(target('A.ts'), 'utf8') === B)
    fs.rmSync(target('A.ts'))
    fs.symlinkSync(target('T.ts'), target('A.ts'))
    await settle(rig.scripts, 'A.ts')
    const named = () => rig.lines.filter((line) => line.includes(target('A.ts')))
    const before = named().length
    await rig.person.submit(hubInputs.rewind(0))
    await rig.until(() => rig.part()['scripts/A.ts'] === A)
    await rig.until(() => named().length > before)
    // One line names the path, in either variant.
    expect(named().slice(before)).toHaveLength(1)
    expect(named()[before]).toMatch(/ is not (written|kept in the state): it is not a regular file$/)
    expect(fs.lstatSync(target('A.ts')).isSymbolicLink()).toBe(true)
    expect(fs.readlinkSync(target('A.ts'))).toBe(target('T.ts'))
    expect(fs.readFileSync(target('T.ts'), 'utf8')).toBe(B)
  })

  it('holds a text that the hub refuses, prints the problem once, and takes the other files', async () => {
    await start({ scripts: { 'A.ts': A } })
    fs.writeFileSync(target('Big.ts'), 'a'.repeat(262145))
    fs.writeFileSync(target('B.ts'), 'ok\n')
    await settle(rig.scripts, 'B.ts', () => 'scripts/B.ts' in rig.part())
    expect(rig.part()['scripts/Big.ts']).toBeUndefined()
    expect(rig.lines.filter((line) => line.includes('Big.ts'))).toHaveLength(1)
  })

  describe('a folder that is only read', () => {
    const entries = () =>
      fs.readdirSync(rig.views).map((name) => {
        const info = fs.statSync(path.join(rig.views, name), { bigint: true })
        return `${name}:${String(info.ino)}:${String(info.mtimeNs)}`
      })
    const viewFile = (name: string) => path.join(rig.views, name)

    it('keeps a hand edit over a rewind and prints one line', async () => {
      await start({ views: { 'AppBar.tsx': A }, readOnly: ['views'] })
      fs.writeFileSync(viewFile('AppBar.tsx'), B)
      await settle(rig.views, 'AppBar.tsx', () => rig.part()['views/AppBar.tsx'] === B)
      const before = entries()
      await afterJob(() => rig.person.submit(hubInputs.rewind(0)))
      await rig.until(
        () => rig.part()['views/AppBar.tsx'] === B && rig.lines.some((line) => line.includes('only read')),
      )
      expect(entries()).toEqual(before)
      expect(rig.lines.filter((line) => line.includes('is only read'))).toEqual([
        `wishem: the folder ${rig.views} is only read, so the state follows its files`,
      ])
      expect(fs.existsSync(path.join(rig.model, '.wishem'))).toBe(false)
    })

    it('follows the disk after an input of a different subsystem that changes, adds, and removes a file', async () => {
      await start({ views: { 'AppBar.tsx': A, 'AppBar.view.json': '{}' }, readOnly: ['views'] })
      const before = entries()
      await afterJob(() => rig.send({ 'views/AppBar.tsx': B, 'views/New.tsx': A, 'views/AppBar.view.json': null }))
      await rig.until(() => rig.part()['views/AppBar.tsx'] === A && Object.keys(rig.part()).length === 2)
      expect(rig.part()).toEqual({ 'views/AppBar.tsx': A, 'views/AppBar.view.json': '{}' })
      expect(entries()).toEqual(before)
      expect(rig.lines.filter((line) => line.includes('is only read'))).toHaveLength(1)
    })

    it('does not send a held path and sends the disk for a refused text, with no write', async () => {
      await start({ views: { 'AppBar.tsx': A }, readOnly: ['views'] })
      fs.symlinkSync(viewFile('AppBar.tsx'), viewFile('L.tsx'))
      await settle(rig.views, 'L.tsx')
      await afterJob(() => rig.send({ 'views/L.tsx': B, 'views/Other.tsx': B }))
      await rig.until(() => !('views/Other.tsx' in rig.part()))
      expect(rig.part()['views/L.tsx']).toBe(B)
      expect(fs.lstatSync(viewFile('L.tsx')).isSymbolicLink()).toBe(true)
      expect(fs.readdirSync(rig.views).sort()).toEqual(['AppBar.tsx', 'L.tsx'])
    })

    it('rewinds the script and keeps the view of the disk with two folders', async () => {
      await start({ scripts: { 'S.ts': A }, views: { 'V.tsx': A }, readOnly: ['views'] })
      fs.writeFileSync(target('S.ts'), B)
      await settle(rig.scripts, 'S.ts', () => rig.part()['scripts/S.ts'] === B)
      fs.writeFileSync(viewFile('V.tsx'), B)
      await settle(rig.views, 'V.tsx', () => rig.part()['views/V.tsx'] === B)
      await afterJob(() => rig.person.submit(hubInputs.rewind(0)))
      await rig.until(() => fs.readFileSync(target('S.ts'), 'utf8') === A && rig.part()['views/V.tsx'] === B)
      expect(fs.readFileSync(viewFile('V.tsx'), 'utf8')).toBe(B)
    })
  })

  /**
   * Makes a write end with a moved file that cannot go back: a save lands before the move, and each way back fails.
   */
  const makeAside = async () => {
    let armed = true
    await start({
      scripts: { 'A.ts': A },
      onCommitStep: (step, file) => {
        if (step === 'start' && armed) {
          armed = false
          fs.writeFileSync(file, 'hand\n')
        }
      },
    })
    const actual = fs.renameSync.bind(fs)
    const link = vi.spyOn(fs, 'linkSync').mockImplementation((from: fs.PathLike) => {
      if (String(from).endsWith('.wishem-old')) {
        throw Object.assign(new Error('EACCES: permission denied, link'), { code: 'EACCES' })
      }
      throw Object.assign(new Error('EEXIST'), { code: 'EEXIST' })
    })
    const rename = vi.spyOn(fs, 'renameSync').mockImplementation((from: fs.PathLike, to: fs.PathLike) => {
      if (String(from).endsWith('.wishem-old') && !String(to).endsWith('.wishem-old')) {
        throw Object.assign(new Error('EACCES: permission denied, rename'), { code: 'EACCES' })
      }
      actual(from, to)
    })
    await rig.send({ 'scripts/A.ts': B })
    await rig.until(() => rig.lines.some((line) => line.includes('cannot put back')))
    // The job that follows the failed write runs with the broken calls, and ends with the file aside.
    await rig.until(() => rig.syncs.length >= 3)
    const moved = fs.readdirSync(rig.scripts).find((name) => name.endsWith('.wishem-old')) as string
    return {
      moved: path.join(rig.scripts, moved),
      repair: () => {
        link.mockRestore()
        rename.mockRestore()
      },
    }
  }

  it('prints one line for a file that cannot go back, holds the path, and sends no null', async () => {
    const { moved } = await makeAside()
    expect(rig.lines.some((line) => line.startsWith(`wishem: cannot put back ${target('A.ts')}: `))).toBe(true)
    expect(rig.lines.find((line) => line.includes('cannot put back'))).toContain(moved)
    expect(fs.existsSync(target('A.ts'))).toBe(false)
    expect(rig.sent()).toHaveLength(0)
  })

  it('puts the file back at the next job and takes it as an edit', async () => {
    const { repair } = await makeAside()
    repair()
    await vi.advanceTimersByTimeAsync(50)
    await rig.until(() => fs.existsSync(target('A.ts')))
    await vi.advanceTimersByTimeAsync(50)
    await rig.until(() => rig.part()['scripts/A.ts'] === 'hand\n')
    expect(read('A.ts')).toBe('hand\n')
    expect(rig.sent()).toHaveLength(1)
  })

  it('sends no null when a person moves the moved file back, and then takes a hand edit', async () => {
    const { moved, repair } = await makeAside()
    repair()
    fs.renameSync(moved, target('A.ts'))
    await vi.advanceTimersByTimeAsync(50)
    await rig.until(() => rig.sent().length === 1)
    // the file is the hand edit that the person moved back: one input, not a null
    expect(rig.sent()[0].payload).toEqual({ files: { 'scripts/A.ts': 'hand\n' } })
    fs.writeFileSync(target('A.ts'), 'hand again\n')
    await settle(rig.scripts, 'A.ts', () => rig.part()['scripts/A.ts'] === 'hand again\n')
  })

  it('sends one null when a person removes the moved file that could not go back', async () => {
    const { moved, repair } = await makeAside()
    repair()
    fs.rmSync(moved)
    await vi.advanceTimersByTimeAsync(50)
    await rig.until(() => rig.sent().length === 1)
    expect(rig.sent()[0].payload).toEqual({ files: { 'scripts/A.ts': null } })
  })
})
