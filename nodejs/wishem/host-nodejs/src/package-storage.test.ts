import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'

import { createPackages, PACKAGE_LIMITS, PACKAGES_ID, packagesInputs } from '@thrashplay/wishem-core'
import type { InstalledVersions, InstallState, PackagesPart } from '@thrashplay/wishem-core'
import { createHub, hubInputs } from '@thrashplay/wishem-hub'
import type { Hub, Port } from '@thrashplay/wishem-hub'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'

import { attachPackageStorage, readPackageFiles } from './package-storage.js'
import type { InstallOutcome, PackageInstall, PackageStorage } from './package-storage.js'

const WB = 'workbench/package.json'
const PR = 'product/package.json'
const LOCK = 'pnpm-lock.yaml'
// Each wait is shorter than the 60 s test timeout, also for a larger PACKAGE_STORAGE_WAIT_MS.
const waitMs = (value: string | undefined) => {
  const n = Number(value)
  return Number.isFinite(n) && n > 0 ? Math.min(n, 30_000) : 15_000
}
const WAIT_MS = waitMs(process.env.PACKAGE_STORAGE_WAIT_MS)

const WB_TEXT = '{\n  "name": "workbench"\n}\n'
const PR_TEXT = '{\n  "name": "product"\n}\n'
const LOCK_TEXT = "lockfileVersion: '9.0'\n"
const HAND_TEXT = '{\n  "name": "product",\n  "version": "1.2.3"\n}\n'
const WORKSPACE = 'packages:\n  - workbench\n  - product\n'

const EMPTY: InstalledVersions = { workbench: {}, product: {} }

const write = (root: string, file: string, text: string) => {
  fs.mkdirSync(path.dirname(path.join(root, file)), { recursive: true })
  fs.writeFileSync(path.join(root, file), text)
}

/**
 * The folders of the project and the model folder, with a clean state.
 */
const makeProject = (root: string) => {
  write(root, WB, WB_TEXT)
  write(root, PR, PR_TEXT)
  write(root, LOCK, LOCK_TEXT)
  write(root, 'pnpm-workspace.yaml', WORKSPACE)
  fs.mkdirSync(path.join(root, 'model'), { recursive: true })
}

interface Call {
  force: boolean
  signal: AbortSignal
  finish: (outcome?: Partial<InstallOutcome>, lockfile?: string) => void
}

describe('waitMs', () => {
  it.each([
    ['-5', 15_000],
    ['0', 15_000],
    ['abc', 15_000],
    ['', 15_000],
    [undefined, 15_000],
    ['1e9', 30_000],
    ['NaN', 15_000],
    ['Infinity', 15_000],
    ['2500', 2500],
  ])('maps %j to %j', (value, expected) => {
    expect(waitMs(value)).toBe(expected)
  })
})

describe('readPackageFiles', () => {
  let root: string

  beforeEach(() => {
    root = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'package-files-')))
  })

  afterEach(() => {
    fs.rmSync(root, { recursive: true, force: true })
  })

  it('reads the three texts of the project', () => {
    makeProject(root)
    expect(readPackageFiles(root)).toEqual({ [WB]: WB_TEXT, [PR]: PR_TEXT, [LOCK]: LOCK_TEXT })
  })

  it('gives null for each file that does not exist', () => {
    write(root, PR, PR_TEXT)
    expect(readPackageFiles(root)).toEqual({ [WB]: null, [PR]: PR_TEXT, [LOCK]: null })
  })
})

describe('attachPackageStorage', { timeout: 60_000 }, () => {
  let root: string
  let hub: Hub
  let storage: PackageStorage | undefined
  let person: Port
  let lines: string[]
  let syncs: number
  let waiters: (() => void)[]
  let calls: Call[]
  let jobs: { force: boolean; installed: boolean; lockSent: boolean }[]
  let held: number
  let release: () => void
  let gate: Promise<void>

  const notify = () => {
    for (const waiter of [...waiters]) {
      waiter()
    }
  }

  const until = (check: () => boolean, what: string, limit = WAIT_MS) =>
    new Promise<void>((resolve, reject) => {
      const timer = setTimeout(() => {
        waiters.splice(waiters.indexOf(test), 1)
        reject(new Error(`no ${what} in ${String(limit)} ms`))
      }, limit)
      const test = () => {
        if (check()) {
          clearTimeout(timer)
          waiters.splice(waiters.indexOf(test), 1)
          resolve()
        }
      }
      waiters.push(test)
      test()
    })

  const fakeInstall: PackageInstall = ({ force, signal }) =>
    new Promise<InstallOutcome>((resolve) => {
      calls.push({
        force,
        signal,
        finish: (outcome, lockfile) => {
          if (lockfile !== undefined) {
            write(root, LOCK, lockfile)
          }
          resolve({ run: { ok: true }, installed: EMPTY, restart: [], ...outcome })
        },
      })
      notify()
    })

  const start = (options: { install?: InstallState; hold?: boolean; workspaceText?: string } = {}) => {
    const npmrc = path.join(root, '.npmrc')
    const files = readPackageFiles(root)
    hub = createHub({
      subsystems: [createPackages({ files, install: options.install, installed: EMPTY })],
    })
    storage = attachPackageStorage({
      hub,
      root,
      modelFolder: path.join(root, 'model'),
      workspaceText: options.workspaceText ?? WORKSPACE,
      npmrcText: fs.existsSync(npmrc) ? fs.readFileSync(npmrc, 'utf8') : undefined,
      install: fakeInstall,
      holdInstall:
        options.hold === true ?
          () => {
            held += 1
            notify()
            return gate
          }
        : undefined,
      onJob: (job) => {
        jobs.push(job)
        notify()
      },
      log: (line) => {
        lines.push(line)
        notify()
      },
      onSync: () => {
        syncs += 1
        notify()
      },
    })
    person = hub.attach({ id: 'person', kind: 'input' })
    person.subscribe(notify)
    hub.start()
    storage.watch()
  }

  const part = () => hub.read()[PACKAGES_ID] as PackagesPart
  const types = () => hub.record().map((input) => input.type)

  beforeEach(() => {
    root = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'package-storage-')))
    makeProject(root)
    lines = []
    syncs = 0
    waiters = []
    calls = []
    jobs = []
    held = 0
    gate = new Promise<void>((resolve) => {
      release = resolve
    })
    storage = undefined
  })

  afterEach(async () => {
    person.close()
    await storage?.close()
    fs.rmSync(root, { recursive: true, force: true })
  })

  describe('The watch', () => {
    it('sends one packages/set-files with the source packages-files for a hand edit', async () => {
      start()
      const before = syncs
      write(root, PR, HAND_TEXT)
      await until(() => part().files[PR] === HAND_TEXT, 'the hand edit in the part')
      await until(() => syncs > before, 'the sync')
      expect(hub.record().map(({ type, source }) => ({ type, source }))).toEqual([
        { type: 'packages/set-files', source: 'packages-files' },
      ])
      expect(part().install).toEqual({ status: 'needed' })
      expect(fs.readFileSync(path.join(root, PR), 'utf8')).toBe(HAND_TEXT)
    })

    it('sends null for a removed file', async () => {
      start()
      fs.rmSync(path.join(root, LOCK))
      await until(() => part().files[LOCK] === null, 'the removal in the part')
      expect(hub.record().at(-1)?.payload).toEqual({ files: { [LOCK]: null } })
    })

    it('sends nothing for a file over the limit, and prints its line once', async () => {
      start()
      const text = 'x'.repeat(PACKAGE_LIMITS.manifestBytes + 1)
      const before = syncs
      write(root, WB, text)
      await until(() => syncs > before, 'the first sync')
      write(root, WB, `${text}y`)
      const second = syncs
      await until(() => syncs > second, 'the second sync')
      expect(types()).toEqual([])
      expect(part().files[WB]).toBe(WB_TEXT)
      expect(lines).toEqual([
        `wishem: ${WB} has ${String(PACKAGE_LIMITS.manifestBytes + 1)} bytes, and the limit is ${String(PACKAGE_LIMITS.manifestBytes)}. The workbench does not keep it.`,
      ])
    })
  })

  describe('The job', () => {
    const LOCK_1 = 'lockfileVersion: 9\nalpha@1.0.0\n'
    const LOCK_2 = 'lockfileVersion: 9\nalpha@1.0.0\nnoise@1.0.0\npng@1.0.0\n'
    const VERSIONS: InstalledVersions = { workbench: {}, product: { noise: '1.0.0' } }

    const add = (name: string, side: 'workbench' | 'product' = 'product') =>
      person.submit(packagesInputs.add({ name, range: '^1.0.0', side }))
    const manifest = (side: string) =>
      JSON.parse(fs.readFileSync(path.join(root, side, 'package.json'), 'utf8')) as Record<string, unknown>
    const reports = () =>
      hub
        .record()
        .filter((input) => input.type === 'packages/report')
        .map((input) => (input.payload as { install: InstallState }).install)
    const callAt = async (index: number) => {
      await until(() => calls.length > index, `the install call ${String(index + 1)}`)
      return calls[index]
    }
    const tree = () => fs.readdirSync(root, { recursive: true }).map(String).sort()

    it('writes an add, installs, sends the lockfile, and reports installed', async () => {
      start()
      expect((await add('noise')).ok).toBe(true)
      const call = await callAt(0)
      expect(call.force).toBe(false)
      expect(part().install).toEqual({ status: 'running' })
      expect(manifest('product')).toEqual({ name: 'product', dependencies: { noise: '^1.0.0' } })
      call.finish({ installed: VERSIONS }, LOCK_1)
      await until(() => part().install.status === 'installed' && jobs.length > 0, 'the end of the job')
      expect(part().files[LOCK]).toBe(LOCK_1)
      expect(part().installed).toEqual(VERSIONS)
      expect(types()).toEqual(['packages/add', 'packages/report', 'packages/lock', 'packages/report'])
      expect(jobs).toEqual([{ force: false, installed: true, lockSent: true }])
    })

    it('sends nothing for the write of the storage', async () => {
      start()
      await add('noise')
      ;(await callAt(0)).finish({ installed: VERSIONS }, LOCK_1)
      await until(() => part().install.status === 'installed' && jobs.length > 0, 'the end of the job')
      const before = syncs
      write(root, WB, HAND_TEXT)
      await until(() => part().files[WB] === HAND_TEXT && syncs > before, 'the marker edit')
      const edits = hub.record().filter((input) => input.type === 'packages/set-files')
      expect(edits.map((input) => input.payload)).toEqual([{ files: { [WB]: HAND_TEXT } }])
    })

    it('installs with no write for packages/install, and passes force through', async () => {
      start()
      await person.submit(packagesInputs.install({ force: true }))
      const call = await callAt(0)
      expect(call.force).toBe(true)
      expect(readPackageFiles(root)).toEqual({ [WB]: WB_TEXT, [PR]: PR_TEXT, [LOCK]: LOCK_TEXT })
      call.finish()
      await until(() => part().install.status === 'installed' && jobs.length > 0, 'the end of the job')
      expect(types()).toEqual(['packages/install', 'packages/report', 'packages/report'])
      expect(jobs).toEqual([{ force: true, installed: true, lockSent: false }])
    })

    it('starts no install for a bad range by hand, and reports the message', async () => {
      start()
      write(root, PR, '{\n  "name": "product",\n  "dependencies": { "x": "link:../outside" }\n}\n')
      await until(() => part().install.status === 'needed', 'the hand edit')
      await person.submit(packagesInputs.install())
      await until(() => part().install.status === 'failed', 'the failure')
      expect(part().install).toEqual({
        status: 'failed',
        message:
          'product/package.json has "x": "link:../outside". While the workbench runs, it installs only packages of the registry. Correct the file, or restart the workbench to install it.',
        lines: [],
      })
      expect(calls).toHaveLength(0)
      expect(reports().map((report) => report.status)).toEqual(['failed'])
      expect(jobs).toEqual([{ force: false, installed: false, lockSent: false }])
    })

    it('gives one more install for two adds during a held install, with no lockfile of the first', async () => {
      start({ hold: true })
      await add('alpha')
      await until(() => held === 1, 'the hold')
      await add('png')
      await add('noise')
      release()
      const first = await callAt(0)
      first.finish({}, LOCK_1)
      const second = await callAt(1)
      second.finish({ installed: VERSIONS }, LOCK_2)
      await until(() => part().install.status === 'installed' && jobs.length === 2, 'the end of both jobs')
      expect(calls).toHaveLength(2)
      expect(hub.record().filter((input) => input.type === 'packages/lock')).toHaveLength(1)
      expect(part().files[LOCK]).toBe(LOCK_2)
      expect(fs.readFileSync(path.join(root, LOCK), 'utf8')).toBe(LOCK_2)
      expect(reports().filter((report) => report.status === 'installed')).toHaveLength(1)
      expect(Object.keys(manifest('product').dependencies as object)).toEqual(['alpha', 'noise', 'png'])
      expect(jobs).toEqual([
        { force: false, installed: true, lockSent: false },
        { force: false, installed: true, lockSent: true },
      ])
      expect(fs.existsSync(path.join(root, 'model', '.wishem'))).toBe(false)
    })

    it('gives one more install with force for packages/install with force during a held install', async () => {
      start({ hold: true })
      await add('alpha')
      await until(() => held === 1, 'the hold')
      await person.submit(packagesInputs.install({ force: true }))
      release()
      ;(await callAt(0)).finish({}, LOCK_1)
      const second = await callAt(1)
      expect(second.force).toBe(true)
      second.finish()
      await until(() => part().install.status === 'installed' && jobs.length === 2, 'the end of both jobs')
      expect(calls.map((call) => call.force)).toEqual([false, true])
      expect(part().install).toEqual({ status: 'installed' })
    })

    it.each([
      ['no .npmrc', undefined],
      ['an unchanged .npmrc', 'registry=https://registry.example/\n'],
    ])('installs with %s in the root', async (_kind, text) => {
      if (text !== undefined) {
        write(root, '.npmrc', text)
      }
      start()
      await person.submit(packagesInputs.install())
      ;(await callAt(0)).finish()
      await until(() => part().install.status === 'installed' && jobs.length > 0, 'the end of the job')
    })

    it.each([
      ['new', undefined, 'registry=https://other.example/\n'],
      ['new and empty', undefined, ''],
      ['changed', 'registry=https://registry.example/\n', 'registry=https://other.example/\n'],
      ['removed', 'registry=https://registry.example/\n', undefined],
    ])('starts no install for a %s .npmrc in the root', async (_kind, before, after) => {
      if (before !== undefined) {
        write(root, '.npmrc', before)
      }
      start()
      if (after === undefined) {
        fs.rmSync(path.join(root, '.npmrc'))
      } else {
        write(root, '.npmrc', after)
      }
      await person.submit(packagesInputs.install())
      await until(() => jobs.length > 0 || calls.length > 0, 'the job or the install')
      expect(calls).toHaveLength(0)
      expect(part().install).toEqual({
        status: 'failed',
        message:
          '.npmrc of the root changed while the workbench runs. Restore the file, or restart the workbench to install with it.',
        lines: [],
      })
      expect(jobs).toEqual([{ force: false, installed: false, lockSent: false }])
    })

    it.each(['package.yaml', 'package.json5'])('starts no install for a %s in the root', async (name) => {
      start()
      write(root, name, 'x: link:../outside\n')
      await person.submit(packagesInputs.install())
      await until(() => part().install.status === 'failed', 'the root failure')
      expect(part().install).toEqual({
        status: 'failed',
        message: `${name} at the root of the project is not part of a workbench project. Remove the file, or restart the workbench to install it.`,
        lines: [],
      })
      expect(jobs).toHaveLength(1)
    })

    it('starts no install for a package.json in the root, and for a changed workspace line', async () => {
      start()
      write(root, 'package.json', '{}\n')
      await person.submit(packagesInputs.install())
      await until(() => part().install.status === 'failed', 'the root failure')
      expect(part().install).toEqual({
        status: 'failed',
        message:
          'package.json at the root of the project is not part of a workbench project. Remove the file, or restart the workbench to install it.',
        lines: [],
      })
      fs.rmSync(path.join(root, 'package.json'))
      const changed = `${WORKSPACE}overrides:\n  noise: file:../outside\n`
      write(root, 'pnpm-workspace.yaml', changed)
      await person.submit(packagesInputs.install())
      await until(() => jobs.length === 2, 'the second job')
      expect(part().install).toEqual({
        status: 'failed',
        message:
          'pnpm-workspace.yaml has the line "overrides:", which the workbench did not write. Restore the file, or restart the workbench to install it.',
        lines: [],
      })
      expect(fs.readFileSync(path.join(root, 'pnpm-workspace.yaml'), 'utf8')).toBe(changed)
      expect(calls).toHaveLength(0)
    })

    describe('The check of the package files', () => {
      const HOSTILE_NAMES = [
        ['a path traversal', '../evil'],
        ['a URL form', 'https://example.test/a.tgz'],
        ['an uppercase letter and a space', 'Bad Name'],
        ['a scope trick', '@scope/../../evil'],
      ] as const
      const SIDES_UNDER_TEST = ['workbench', 'product'] as const

      const manifestFor = (side: string, dependencies: unknown) => `${JSON.stringify({ name: side, dependencies })}\n`
      const expectRefused = async (side: (typeof SIDES_UNDER_TEST)[number], text: string, message: string) => {
        start()
        write(root, `${side}/package.json`, text)
        await until(() => part().files[`${side}/package.json`] === text, 'the hand edit')
        await person.submit(packagesInputs.install())
        await until(() => part().install.status === 'failed', 'the failure')
        expect(part().install).toMatchObject({ status: 'failed', message })
        expect(calls).toHaveLength(0)
        expect(jobs).toEqual([{ force: false, installed: false, lockSent: false }])
      }

      for (const side of SIDES_UNDER_TEST) {
        for (const [kind, name] of HOSTILE_NAMES) {
          it(`starts no install for ${kind} as a name on the ${side} side`, async () => {
            await expectRefused(
              side,
              manifestFor(side, { [name]: '^1.0.0' }),
              `${side}/package.json has "${name}": "^1.0.0". While the workbench runs, it installs only packages of the registry. Correct the file, or restart the workbench to install it.`,
            )
          })
        }

        for (const [kind, text] of [
          ['a text that is not JSON', '{ not json'],
          ['a JSON array', '[]\n'],
          ['a dependency field that is not an object', '{"dependencies": "x"}\n'],
        ] as const) {
          it(`starts no install for ${kind} on the ${side} side`, async () => {
            await expectRefused(side, text, `${side}/package.json is not a JSON object. Correct the file.`)
          })
        }
      }
    })

    it('installs when the root has no package.json and the workspace file holds only its lines', async () => {
      start({ workspaceText: `# the workbench\n${WORKSPACE}` })
      write(root, 'pnpm-workspace.yaml', `# a note\n\n${WORKSPACE}`)
      await person.submit(packagesInputs.install())
      ;(await callAt(0)).finish()
      await until(() => part().install.status === 'installed' && jobs.length > 0, 'the end of the job')
    })

    it('writes only the three files and the replaced folder of the model folder', async () => {
      start()
      const before = tree()
      await add('noise')
      ;(await callAt(0)).finish({ installed: VERSIONS }, LOCK_1)
      await until(() => part().install.status === 'installed' && jobs.length > 0, 'the end of the job')
      expect(tree()).toEqual(before)
    })

    it('sends a hand edit during the install as set-files after the report', async () => {
      start({ hold: true })
      await add('noise')
      await until(() => held === 1, 'the hold')
      write(root, WB, HAND_TEXT)
      release()
      ;(await callAt(0)).finish({ installed: VERSIONS }, LOCK_1)
      await until(() => part().files[WB] === HAND_TEXT, 'the hand edit in the part')
      expect(types()).toEqual([
        'packages/add',
        'packages/report',
        'packages/lock',
        'packages/report',
        'packages/set-files',
      ])
      expect(part().install).toEqual({ status: 'needed' })
      expect(calls).toHaveLength(1)
    })

    it('reports failed with the message and the lines, and keeps the files', async () => {
      start()
      await add('missing')
      ;(await callAt(0)).finish({
        run: {
          ok: false,
          message: 'pnpm ended with the exit code 1.',
          lines: ['ERR_PNPM_NO_MATCHING_VERSION missing'],
        },
      })
      await until(() => part().install.status === 'failed', 'the failure')
      expect(part().install).toEqual({
        status: 'failed',
        message: 'pnpm ended with the exit code 1.',
        lines: ['ERR_PNPM_NO_MATCHING_VERSION missing'],
      })
      expect(manifest('product').dependencies).toEqual({ missing: '^1.0.0' })
      expect(part().files[PR]).toContain('missing')
    })

    it('aborts the signal at a close during an install, and sends no report', async () => {
      start()
      await add('noise')
      const call = await callAt(0)
      call.signal.addEventListener('abort', () => {
        call.finish({ run: { ok: false, stopped: true } })
      })
      expect(call.signal.aborted).toBe(false)
      await storage?.close()
      expect(call.signal.aborted).toBe(true)
      expect(reports().map((report) => report.status)).toEqual(['running'])
      expect(types()).not.toContain('packages/lock')
    })

    describe('A write over a hand edit outside a rewind', () => {
      const replacedCopies = () => {
        const base = path.join(root, 'model', '.wishem', 'replaced')
        return fs.existsSync(base) ? fs.readdirSync(base).map((name) => path.join(base, name)) : []
      }

      it('copies a hand edit that the storage sent, and prints no line', async () => {
        start()
        write(root, PR, HAND_TEXT)
        await until(() => part().files[PR] === HAND_TEXT, 'the hand edit in the part')
        await add('noise')
        ;(await callAt(0)).finish({ installed: VERSIONS }, LOCK_1)
        await until(() => part().install.status === 'installed' && jobs.length > 0, 'the end of the job')
        const [folder] = replacedCopies()
        expect(replacedCopies()).toHaveLength(1)
        expect(fs.readFileSync(path.join(folder, 'packages', 'product', 'package.json'), 'utf8')).toBe(HAND_TEXT)
        expect(manifest('product')).toEqual({ name: 'product', version: '1.2.3', dependencies: { noise: '^1.0.0' } })
        expect(lines).toEqual([])
      })

      it('copies a hand edit that the storage did not send yet, and prints no line', async () => {
        start({ hold: true })
        await add('png')
        await until(() => held === 1, 'the hold')
        await add('noise')
        write(root, PR, HAND_TEXT)
        release()
        ;(await callAt(0)).finish({}, LOCK_1)
        ;(await callAt(1)).finish({ installed: VERSIONS }, LOCK_2)
        await until(() => part().install.status === 'installed' && jobs.length === 2, 'the end of both jobs')
        const [folder] = replacedCopies()
        expect(replacedCopies()).toHaveLength(1)
        expect(fs.readFileSync(path.join(folder, 'packages', 'product', 'package.json'), 'utf8')).toBe(HAND_TEXT)
        expect(lines).toEqual([])
      })
    })
  })

  describe('The rewind', () => {
    const LOCK_1 = 'lockfileVersion: 9\nnoise@1.0.0\n'
    const VERSIONS: InstalledVersions = { workbench: {}, product: { noise: '1.0.0' } }

    const rewind = async (seq: number) => {
      expect((await person.submit(hubInputs.rewind(seq))).ok).toBe(true)
    }
    const callAt = async (index: number) => {
      await until(() => calls.length > index, `the install call ${String(index + 1)}`)
      return calls[index]
    }
    const settled = (count: number) =>
      until(() => part().install.status === 'installed' && jobs.length === count, `the end of job ${String(count)}`)
    const disk = (file: string) => fs.readFileSync(path.join(root, file), 'utf8')
    const replaced = () => {
      const base = path.join(root, 'model', '.wishem', 'replaced')
      return fs.existsSync(base) ? fs.readdirSync(base).map((name) => path.join(base, name)) : []
    }

    it('writes the files of an undo and a redo, and installs after each', async () => {
      start()
      await person.submit(packagesInputs.add({ name: 'noise', range: '^1.0.0', side: 'product' }))
      ;(await callAt(0)).finish({ installed: VERSIONS }, LOCK_1)
      await settled(1)
      const after = hub.record().length
      const withNoise = disk(PR)
      expect(withNoise).toContain('noise')
      await rewind(0)
      ;(await callAt(1)).finish({ installed: EMPTY })
      await settled(2)
      expect(disk(PR)).toBe(PR_TEXT)
      expect(disk(LOCK)).toBe(LOCK_TEXT)
      await rewind(after)
      ;(await callAt(2)).finish({ installed: VERSIONS })
      await settled(3)
      expect(disk(PR)).toBe(withNoise)
      expect(disk(LOCK)).toBe(LOCK_1)
      expect(part().installed).toEqual(VERSIONS)
    })

    it('keeps a copy of a hand edit that the rewind replaces, and prints the line', async () => {
      start()
      write(root, PR, HAND_TEXT)
      await until(() => part().files[PR] === HAND_TEXT, 'the hand edit in the part')
      await rewind(0)
      await until(() => lines.length > 0, 'the line')
      const [folder] = replaced()
      expect(replaced()).toHaveLength(1)
      expect(fs.readFileSync(path.join(folder, 'packages', 'product', 'package.json'), 'utf8')).toBe(HAND_TEXT)
      expect(lines).toEqual([
        `wishem: the rewind replaced hand edits of ${PR}. They are in ${folder}. A rewind to 1 restores them.`,
      ])
      ;(await callAt(0)).finish()
      await settled(1)
      expect(disk(PR)).toBe(PR_TEXT)
    })

    it('waits for the running install, sends no lockfile of it, and installs the earlier files', async () => {
      start({ hold: true })
      await person.submit(packagesInputs.add({ name: 'noise', range: '^1.0.0', side: 'product' }))
      await until(() => held === 1, 'the hold')
      await rewind(0)
      release()
      ;(await callAt(0)).finish({ installed: VERSIONS }, LOCK_1)
      ;(await callAt(1)).finish({ installed: EMPTY })
      await settled(2)
      expect(types()).not.toContain('packages/lock')
      expect(disk(PR)).toBe(PR_TEXT)
      expect(disk(LOCK)).toBe(LOCK_TEXT)
      expect(replaced()).toEqual([])
    })

    it('removes a file at a rewind to null', async () => {
      fs.rmSync(path.join(root, LOCK))
      start()
      await person.submit(packagesInputs.add({ name: 'noise', range: '^1.0.0', side: 'product' }))
      ;(await callAt(0)).finish({ installed: VERSIONS }, LOCK_1)
      await settled(1)
      expect(disk(LOCK)).toBe(LOCK_1)
      await rewind(0)
      ;(await callAt(1)).finish({ installed: EMPTY })
      await settled(2)
      expect(fs.existsSync(path.join(root, LOCK))).toBe(false)
      expect(part().files[LOCK]).toBeNull()
    })

    it('reports its last state again after a rewind that changes no file', async () => {
      start()
      await person.submit(packagesInputs.add({ name: 'noise', range: '^1.0.0', side: 'product' }))
      ;(await callAt(0)).finish({ installed: VERSIONS })
      await settled(1)
      expect(hub.record().map((input) => input.type)).toEqual(['packages/add', 'packages/report', 'packages/report'])
      await rewind(2)
      await until(() => part().install.status === 'installed', 'the report again')
      expect(part().installed).toEqual(VERSIONS)
      expect(types().slice(3)).toEqual(['hub/rewind', 'packages/report'])
      expect(calls).toHaveLength(1)
    })

    it('reports the running install again after a rewind to an earlier status during the install', async () => {
      start()
      await person.submit(packagesInputs.install())
      ;(await callAt(0)).finish()
      await settled(1)
      const earlier = hub.record().length
      await person.submit(packagesInputs.install())
      await callAt(1)
      expect(part().install.status).toBe('running')
      await rewind(earlier)
      await until(() => part().install.status === 'running', 'the running status again')
      expect(calls).toHaveLength(2)
      ;(await callAt(1)).finish()
      await settled(2)
    })
  })

  describe('loaded', () => {
    const VERSIONS: InstalledVersions = { workbench: { png: '2.0.0' }, product: { noise: '2.0.0' } }
    const noise = { side: 'product', name: 'noise' } as const
    const png = { side: 'workbench', name: 'png' } as const

    const installed = async (restart: InstallOutcome['restart']) => {
      start()
      await person.submit(packagesInputs.install())
      await until(() => calls.length === 1, 'the install call')
      calls[0].finish({ installed: VERSIONS, restart })
      await until(() => part().install.status === 'installed' && jobs.length === 1, 'the end of the job')
    }
    const lastReport = () => hub.record().at(-1)?.payload

    it('submits packages/report with no restart entry of the side and the same installed versions', async () => {
      await installed([noise, png])
      const count = types().length
      await storage?.loaded('workbench')
      expect(types().slice(count)).toEqual(['packages/report'])
      expect(lastReport()).toEqual({ install: { status: 'installed', restart: [noise] }, installed: VERSIONS })
      expect(part().install).toEqual({ status: 'installed', restart: [noise] })
    })

    it('submits a report with no restart when no entry stays', async () => {
      await installed([png])
      await storage?.loaded('workbench')
      expect(lastReport()).toEqual({ install: { status: 'installed' }, installed: VERSIONS })
      expect(part().install).toEqual({ status: 'installed' })
    })

    it('submits nothing with no entry of the side', async () => {
      await installed([noise])
      const count = types().length
      await storage?.loaded('workbench')
      expect(types()).toHaveLength(count)
    })

    it('submits nothing for a status that is not installed', async () => {
      start()
      await storage?.loaded('workbench')
      await person.submit(packagesInputs.install())
      await until(() => calls.length === 1, 'the install call')
      const count = types().length
      await storage?.loaded('workbench')
      expect(types()).toHaveLength(count)
      calls[0].finish()
      await until(() => jobs.length === 1, 'the end of the job')
    })
  })
})
