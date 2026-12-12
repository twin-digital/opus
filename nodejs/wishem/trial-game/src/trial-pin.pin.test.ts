import { watch, writeFileSync } from 'node:fs'
import { mkdir, mkdtemp, readdir, readFile, rm, stat, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { afterEach, describe, expect, it } from 'vitest'
import {
  checkPin,
  defaultRunner,
  pinTrial,
  TrialPinError,
  type CommandResult,
  type PinOptions,
  type Runner,
} from './trial-pin.js'
import { git, writeFakeInstall } from './trial-pin.fixture.js'

const TEST_TIMEOUT_MS = 60_000
const WAIT_LIMIT_MS = 10_000
const HEAVY = '/fake/heavy.mjs'
const STORE = '/fake/pnpm-store'
const LIB = '@thrashplay/wishem-lib'
const MID = '@thrashplay/wishem-mid'
const APP = '@thrashplay/wishem'
const VERSION_PATTERN = /^\d+\.\d+\.\d+(?:-[0-9A-Za-z.-]+)?$/
const IDENTITY = {
  GIT_AUTHOR_NAME: 'Trial',
  GIT_AUTHOR_EMAIL: 'trial@example.invalid',
  GIT_COMMITTER_NAME: 'Trial',
  GIT_COMMITTER_EMAIL: 'trial@example.invalid',
}

interface TestRepo {
  base: string
  repo: string
  origin: string
  out: string
  commits: string[]
}

const bases: string[] = []

afterEach(async () => {
  const folders = bases.splice(0)
  await Promise.all(
    folders.map(async (base) => {
      await git(join(base, 'repo'), 'worktree', 'prune').catch(() => '')
      await rm(base, { recursive: true, force: true })
    }),
  )
})

const makeRepo = async (ignore = true): Promise<TestRepo> => {
  const base = await mkdtemp(join(tmpdir(), 'trial-pin-test-'))
  bases.push(base)
  const repo = join(base, 'repo')
  const origin = join(base, 'origin.git')
  await mkdir(repo)
  await mkdir(origin)
  await git(origin, 'init', '--quiet', '--bare', '--initial-branch=main')
  await git(repo, 'init', '--quiet', '--initial-branch=main')
  await git(repo, 'remote', 'add', 'origin', origin)
  if (ignore) {
    await writeFile(join(repo, '.gitignore'), '.claude/*\n')
  }
  await writeFile(join(repo, 'file.txt'), 'one\n')
  await git(repo, 'add', '.')
  await git(repo, 'commit', '--quiet', '--no-gpg-sign', '-m', 'one')
  const first = await git(repo, 'rev-parse', 'HEAD')
  await writeFile(join(repo, 'file.txt'), 'two\n')
  await git(repo, 'commit', '--quiet', '--no-gpg-sign', '-am', 'two')
  const second = await git(repo, 'rev-parse', 'HEAD')
  await git(repo, 'push', '--quiet', 'origin', 'main')
  return { base, repo, origin, out: join(base, 'out', 'pin-1'), commits: [first, second] }
}

interface Behavior {
  /**
   * The exit code of the n-th heavy call (from 1) of a label (a package or `archive`).
   */
  heavy?: (label: string, attempt: number) => number
  installCode?: number
  stores?: (cwd: string) => string
  /**
   * Runs at the start of the heavy call of a label. May wait for the signal.
   */
  onHeavy?: (label: string, signal?: AbortSignal) => Promise<number | undefined>
}

interface Fake {
  run: Runner
  /**
   * One line for each call: `<command> <args>`.
   */
  calls: string[]
  heavyLabels: string[]
}

const waitForAbort = (signal?: AbortSignal): Promise<void> =>
  new Promise((resolve) => {
    if (signal === undefined || signal.aborted) {
      resolve()
      return
    }
    signal.addEventListener(
      'abort',
      () => {
        resolve()
      },
      { once: true },
    )
  })

const waitForFile = (file: string): Promise<void> =>
  new Promise((resolve, reject) => {
    const watcher = watch(dirname(file), () => {
      void exists(file).then((found) => {
        if (found) {
          done()
          resolve()
        }
      })
    })
    const timer = setTimeout(() => {
      done()
      reject(new Error(`${file} did not appear`))
    }, WAIT_LIMIT_MS)
    const done = (): void => {
      clearTimeout(timer)
      watcher.close()
    }
    void exists(file).then((found) => {
      if (found) {
        done()
        resolve()
      }
    })
  })

const dryJson = JSON.stringify({
  tasks: [
    { package: APP, taskId: `${APP}#build`, task: 'build', dependencies: [`${MID}#build`, `${LIB}#build`] },
    { package: LIB, taskId: `${LIB}#build`, task: 'build', dependencies: [] },
    { package: MID, taskId: `${MID}#build`, task: 'build', dependencies: [`${LIB}#build`] },
  ],
})

const argAfter = (args: readonly string[], name: string): string => {
  const index = args.indexOf(name)
  const value = index < 0 ? undefined : args[index + 1]
  if (value === undefined) {
    throw new Error(`no ${name} in ${args.join(' ')}`)
  }
  return value
}

const makeFake = (behavior: Behavior = {}): Fake => {
  const calls: string[] = []
  const heavyLabels: string[] = []
  const attempts = new Map<string, number>()
  const ok: CommandResult = { code: 0, stdout: '', stderr: '' }
  const run: Runner = async (command, args, options) => {
    calls.push(`${command} ${args.join(' ')}`)
    if (command === 'git') {
      return defaultRunner(command, args, {
        ...options,
        env: { ...process.env, ...IDENTITY, ...options.env },
        timeoutMs: WAIT_LIMIT_MS,
      })
    }
    if (command === 'pnpm' && args[0] === 'store') {
      return { ...ok, stdout: `${behavior.stores?.(options.cwd) ?? STORE}\n` }
    }
    if (command === 'pnpm' && args[0] === 'install') {
      expect(options.env?.HUSKY).toBe('0')
      return ok
    }
    if (command === 'node' && args[0] === HEAVY) {
      const rest = args.slice(1)
      const archive = rest.some((arg) => arg.endsWith('write-archive.ts'))
      const filter = rest.find((arg) => arg.startsWith('--filter='))
      const label = archive ? 'archive' : (filter?.slice('--filter='.length) ?? 'unknown')
      heavyLabels.push(label)
      const attempt = (attempts.get(label) ?? 0) + 1
      attempts.set(label, attempt)
      const held = await behavior.onHeavy?.(label, options.signal)
      if (held !== undefined) {
        return { ...ok, code: held }
      }
      const code = behavior.heavy?.(label, attempt) ?? 0
      if (code === 0 && archive) {
        const out = argAfter(rest, '--out')
        await mkdir(out, { recursive: true })
        await writeFile(join(out, `wishem-workbench-${argAfter(rest, '--version')}.tgz`), 'fake archive\n')
      }
      return { ...ok, code }
    }
    if (command === 'pnpm' && args[0] === 'exec') {
      return { ...ok, stdout: dryJson }
    }
    if (command === 'npm') {
      if ((behavior.installCode ?? 0) !== 0) {
        return { ...ok, code: behavior.installCode ?? 1 }
      }
      const prefix = argAfter(args, '--prefix')
      const archive = (await readdir(prefix)).find((name) => name.endsWith('.tgz')) ?? ''
      await writeFakeInstall(prefix, archive.slice('wishem-workbench-'.length, -'.tgz'.length))
      return ok
    }
    return defaultRunner(command, args, { ...options, timeoutMs: WAIT_LIMIT_MS })
  }
  return { run, calls, heavyLabels }
}

const options = (made: TestRepo, fake: Fake, extra: Partial<PinOptions> = {}): PinOptions => ({
  trial: 'asset-trial-1',
  out: made.out,
  repo: made.repo,
  heavy: HEAVY,
  run: fake.run,
  now: () => new Date('2026-12-12T03:00:00.000Z'),
  ...extra,
})

const exists = async (path: string): Promise<boolean> => {
  try {
    await stat(path)
    return true
  } catch {
    return false
  }
}

const failureOf = async (promise: Promise<unknown>): Promise<TrialPinError> => {
  try {
    await promise
  } catch (error) {
    if (error instanceof TrialPinError) {
      return error
    }
    throw error
  }
  throw new Error('the pin did not fail')
}

const expectNoState = async (made: TestRepo, tag: string | null = null): Promise<void> => {
  const list = await git(made.repo, 'worktree', 'list', '--porcelain')
  expect(list.split('\n').filter((line) => line.startsWith('worktree '))).toHaveLength(1)
  const folder = join(made.repo, '.claude', 'worktrees')
  const names = (await exists(folder)) ? await readdir(folder) : []
  expect(names.filter((name) => name.startsWith('trial-pin-'))).toEqual([])
  const siblings = (await exists(join(made.base, 'out'))) ? await readdir(join(made.base, 'out')) : []
  expect(siblings.filter((name) => name.includes('.pin-'))).toEqual([])
  const tags = await git(made.repo, 'tag', '--list', 'wishem/trial/*')
  expect(tags).toBe(tag ?? '')
}

describe('pinTrial', () => {
  it(
    'pins origin/main with no commit argument, passes checkPin, and pushes no tag',
    async () => {
      const made = await makeRepo()
      const fake = makeFake()
      const lines: string[] = []
      const { pin, pinSha256 } = await pinTrial(options(made, fake, { log: (line) => lines.push(line) }))
      const head = made.commits[1] ?? ''
      expect(pin.commit).toBe(head)
      expect(pin.version).toBe(`0.0.0-asset-trial-1.g${head.slice(0, 12)}`)
      expect(pin.tag).toBe('wishem/trial/asset-trial-1')
      expect(fake.calls).toContain('git fetch origin main')
      const check = await checkPin(made.out, { repo: made.repo, run: fake.run })
      expect(check).toEqual({ ok: true, pin, pinSha256 })
      expect(lines).toEqual([`trial-pin: asset-trial-1 ${head} ${pinSha256}`])
      expect(await git(made.repo, 'cat-file', '-t', 'refs/tags/wishem/trial/asset-trial-1')).toBe('tag')
      expect(await git(made.repo, 'ls-remote', '--tags', made.origin)).toBe('')
      await expectNoState(made, 'wishem/trial/asset-trial-1')
    },
    TEST_TIMEOUT_MS,
  )

  it(
    'pins an older commit given by --commit',
    async () => {
      const made = await makeRepo()
      const first = made.commits[0] ?? ''
      const { pin } = await pinTrial(options(made, makeFake(), { commit: first }))
      expect(pin.commit).toBe(first)
      expect(await git(made.repo, 'rev-parse', 'refs/tags/wishem/trial/asset-trial-1^{commit}')).toBe(first)
    },
    TEST_TIMEOUT_MS,
  )

  it(
    'builds the packages in the order of the dependencies, then the archive',
    async () => {
      const made = await makeRepo()
      const fake = makeFake()
      await pinTrial(options(made, fake))
      expect(fake.heavyLabels).toEqual([LIB, MID, APP, 'archive'])
    },
    TEST_TIMEOUT_MS,
  )

  it(
    'runs a heavy call again on exit code 75',
    async () => {
      const made = await makeRepo()
      const fake = makeFake({ heavy: (label, attempt) => (label === LIB && attempt === 1 ? 75 : 0) })
      await pinTrial(options(made, fake))
      expect(fake.heavyLabels).toEqual([LIB, LIB, MID, APP, 'archive'])
    },
    TEST_TIMEOUT_MS,
  )

  it(
    'stops with reason build after 40 calls with exit code 75',
    async () => {
      const made = await makeRepo()
      const fake = makeFake({ heavy: (label) => (label === LIB ? 75 : 0) })
      const error = await failureOf(pinTrial(options(made, fake)))
      expect(error.reason).toBe('build')
      expect(error.message).toBe(`trial-pin: build of ${LIB} failed (exit 75)`)
      expect(fake.heavyLabels).toHaveLength(40)
      await expectNoState(made)
      expect(await exists(made.out)).toBe(false)
    },
    TEST_TIMEOUT_MS,
  )

  it(
    'stops on exit code 124 and on another exit code, with no retry',
    async () => {
      for (const code of [124, 1]) {
        const made = await makeRepo()
        const fake = makeFake({ heavy: (label) => (label === MID ? code : 0) })
        const error = await failureOf(pinTrial(options(made, fake)))
        expect(error.reason).toBe('build')
        expect(error.message).toBe(`trial-pin: build of ${MID} failed (exit ${String(code)})`)
        expect(fake.heavyLabels).toEqual([LIB, MID])
        await expectNoState(made)
      }
    },
    TEST_TIMEOUT_MS,
  )

  it(
    'pins into out given with a trailing slash and leaves no staging folder',
    async () => {
      const made = await makeRepo()
      const fake = makeFake()
      await pinTrial(options(made, fake, { out: `${made.out}/` }))
      expect(await exists(join(made.out, 'trial-pin.json'))).toBe(true)
      expect(await readdir(dirname(made.out))).toEqual(['pin-1'])
      await expectNoState(made, 'wishem/trial/asset-trial-1')
    },
    TEST_TIMEOUT_MS,
  )

  it(
    'stops with the usage reason before any runner call on a bad argument',
    async () => {
      const made = await makeRepo()
      const cases: Partial<PinOptions>[] = [
        { trial: 'Trial-1' },
        { trial: '007' },
        { trial: 'a'.repeat(41) },
        { out: 'relative/pin' },
      ]
      for (const extra of cases) {
        const fake = makeFake()
        const error = await failureOf(pinTrial(options(made, fake, extra)))
        expect(error.reason).toBe('usage')
        expect(fake.calls).toEqual([])
      }
    },
    TEST_TIMEOUT_MS,
  )

  it(
    'stops with reason exists before any runner call when the folder is not empty',
    async () => {
      const made = await makeRepo()
      await mkdir(made.out, { recursive: true })
      await writeFile(join(made.out, 'keep.txt'), 'keep\n')
      const fake = makeFake()
      const error = await failureOf(pinTrial(options(made, fake)))
      expect(error.reason).toBe('exists')
      expect(error.message).toBe(`trial-pin: ${made.out} exists and is not empty`)
      expect(fake.calls).toEqual([])
      expect(await readFile(join(made.out, 'keep.txt'), 'utf8')).toBe('keep\n')
    },
    TEST_TIMEOUT_MS,
  )

  it(
    'stops with reason commit when the ref is not a commit',
    async () => {
      const made = await makeRepo()
      const error = await failureOf(pinTrial(options(made, makeFake(), { commit: 'no-such-ref' })))
      expect(error.reason).toBe('commit')
      expect(error.message).toBe('trial-pin: no-such-ref is not a commit')
    },
    TEST_TIMEOUT_MS,
  )

  it(
    'stops before any build when the tag is on another commit',
    async () => {
      const made = await makeRepo()
      const [first = '', second = ''] = made.commits
      await git(made.repo, 'tag', '-a', '--no-sign', 'wishem/trial/asset-trial-1', '-m', 'old', first)
      const fake = makeFake()
      const error = await failureOf(pinTrial(options(made, fake, { commit: second })))
      expect(error.reason).toBe('tag')
      expect(error.message).toBe(`trial-pin: tag wishem/trial/asset-trial-1 exists on ${first}`)
      expect(fake.calls.filter((call) => !call.startsWith('git '))).toEqual([])
      expect(await exists(made.out)).toBe(false)
    },
    TEST_TIMEOUT_MS,
  )

  it(
    'keeps a tag on the same commit',
    async () => {
      const made = await makeRepo()
      const first = made.commits[0] ?? ''
      await git(made.repo, 'tag', '-a', '--no-sign', 'wishem/trial/asset-trial-1', '-m', 'old', first)
      const before = await git(made.repo, 'rev-parse', 'refs/tags/wishem/trial/asset-trial-1')
      await pinTrial(options(made, makeFake(), { commit: first }))
      expect(await git(made.repo, 'rev-parse', 'refs/tags/wishem/trial/asset-trial-1')).toBe(before)
    },
    TEST_TIMEOUT_MS,
  )

  it(
    'gives reason install on a failed install and leaves no state',
    async () => {
      const made = await makeRepo()
      const error = await failureOf(pinTrial(options(made, makeFake({ installCode: 1 }))))
      expect(error.reason).toBe('install')
      expect(error.message).toBe('trial-pin: install failed (exit 1)')
      await expectNoState(made)
      expect(await exists(made.out)).toBe(false)
    },
    TEST_TIMEOUT_MS,
  )

  it(
    'stops with exit 1 before git worktree add when git does not ignore the build path',
    async () => {
      const made = await makeRepo(false)
      const fake = makeFake()
      const error = await failureOf(pinTrial(options(made, fake)))
      expect(error.reason).toBe('build')
      expect(error.message).toMatch(/^trial-pin: .*trial-pin-[0-9a-f]{8} is not ignored by git$/)
      expect(fake.calls.some((call) => call.startsWith('git worktree add'))).toBe(false)
      await expectNoState(made)
    },
    TEST_TIMEOUT_MS,
  )

  it(
    'fails with the reason exists when a file is at the output path, before any command',
    async () => {
      const made = await makeRepo()
      await mkdir(dirname(made.out), { recursive: true })
      await writeFile(made.out, 'file\n')
      const fake = makeFake()
      const error = await failureOf(pinTrial(options(made, fake)))
      expect(error.reason).toBe('exists')
      expect(fake.calls).toEqual([])
    },
    TEST_TIMEOUT_MS,
  )

  it(
    'stops before pnpm install on two different store paths and leaves no worktree',
    async () => {
      const made = await makeRepo()
      const fake = makeFake({ stores: (cwd) => (cwd === made.repo ? '/store/a' : '/store/b') })
      const error = await failureOf(pinTrial(options(made, fake)))
      expect(error.reason).toBe('build')
      expect(error.message).toMatch(/the build tree uses the pnpm store \/store\/b, not \/store\/a$/)
      expect(fake.calls.some((call) => call.startsWith('pnpm install'))).toBe(false)
      await expectNoState(made)
    },
    TEST_TIMEOUT_MS,
  )

  describe('an abort', () => {
    const abortAt = async (label: string): Promise<void> => {
      const made = await makeRepo()
      const controller = new AbortController()
      let started = (): void => undefined
      const startedPromise = new Promise<void>((resolve) => {
        started = resolve
      })
      const fake = makeFake({
        onHeavy: async (current, signal) => {
          if (current !== label) {
            return undefined
          }
          started()
          await waitForAbort(signal)
          return 143
        },
      })
      const pinning = failureOf(pinTrial(options(made, fake, { signal: controller.signal })))
      let timer: NodeJS.Timeout | undefined
      const limit = new Promise<never>((_resolve, reject) => {
        timer = setTimeout(() => {
          reject(new Error('the heavy call did not start'))
        }, WAIT_LIMIT_MS)
      })
      try {
        await Promise.race([startedPromise, limit])
      } finally {
        clearTimeout(timer)
      }
      controller.abort()
      const error = await pinning
      expect(error.reason).toBe('build')
      await expectNoState(made)
      expect(await exists(made.out)).toBe(false)
    }

    it('during the heavy call of the second package leaves no state', () => abortAt(MID), TEST_TIMEOUT_MS)
    it('during the archive step leaves no state', () => abortAt('archive'), TEST_TIMEOUT_MS)

    const abortAfterGit = async (subcommand: string): Promise<void> => {
      const made = await makeRepo()
      const controller = new AbortController()
      const fake = makeFake()
      let aborted = false
      const run: Runner = async (command, args, runOptions) => {
        const result = await fake.run(command, args, runOptions)
        if (command === 'git' && args[0] === subcommand && result.code === 0) {
          aborted = true
          controller.abort()
        }
        return result
      }
      const error = await failureOf(pinTrial(options(made, fake, { signal: controller.signal, run })))
      expect(aborted).toBe(true)
      expect(error.message).toBe('trial-pin: aborted')
      await expectNoState(made)
      expect(await exists(made.out)).toBe(false)
    }

    it('after git worktree add ended leaves no worktree', () => abortAfterGit('worktree'), TEST_TIMEOUT_MS)
    it('after git tag ended leaves no tag', () => abortAfterGit('tag'), TEST_TIMEOUT_MS)

    it(
      'at the hold point leaves no state',
      async () => {
        const made = await makeRepo()
        const controller = new AbortController()
        const hold = join(made.base, 'hold')
        const fake = makeFake()
        const pinning = failureOf(pinTrial(options(made, fake, { signal: controller.signal, hold })))
        await waitForFile(hold)
        expect(fake.calls.some((call) => call.startsWith('pnpm install'))).toBe(false)
        controller.abort()
        const error = await pinning
        expect(error.reason).toBe('build')
        await expectNoState(made)
        expect(await exists(made.out)).toBe(false)
      },
      TEST_TIMEOUT_MS,
    )
  })

  describe('a restore', () => {
    it(
      'leaves an empty folder that existed',
      async () => {
        const made = await makeRepo()
        await mkdir(made.out, { recursive: true })
        await failureOf(pinTrial(options(made, makeFake({ installCode: 1 }))))
        expect(await readdir(made.out)).toEqual([])
      },
      TEST_TIMEOUT_MS,
    )

    it(
      'leaves a tag of the same commit that existed before a failed install',
      async () => {
        const made = await makeRepo()
        const first = made.commits[0] ?? ''
        await git(made.repo, 'tag', '-a', '--no-sign', 'wishem/trial/asset-trial-1', '-m', 'old', first)
        await failureOf(pinTrial(options(made, makeFake({ installCode: 1 }), { commit: first })))
        expect(await git(made.repo, 'rev-parse', 'refs/tags/wishem/trial/asset-trial-1^{commit}')).toBe(first)
      },
      TEST_TIMEOUT_MS,
    )

    it(
      'leaves a tag of the same commit that existed when now throws',
      async () => {
        const made = await makeRepo()
        const first = made.commits[0] ?? ''
        await git(made.repo, 'tag', '-a', '--no-sign', 'wishem/trial/asset-trial-1', '-m', 'old', first)
        const failing = pinTrial(
          options(made, makeFake(), {
            commit: first,
            now: () => {
              throw new Error('no clock')
            },
          }),
        )
        await expect(failing).rejects.toThrow('no clock')
        expect(await git(made.repo, 'rev-parse', 'refs/tags/wishem/trial/asset-trial-1^{commit}')).toBe(first)
      },
      TEST_TIMEOUT_MS,
    )

    it(
      'does not remove an existing folder that gets content before the rename',
      async () => {
        const made = await makeRepo()
        await mkdir(made.out, { recursive: true })
        const failing = pinTrial(
          options(made, makeFake(), {
            now: () => {
              writeFileSync(join(made.out, 'late.txt'), 'late\n')
              return new Date('2026-12-12T03:00:00.000Z')
            },
          }),
        )
        await expect(failing).rejects.toThrow()
        expect(await readdir(made.out)).toEqual(['late.txt'])
        await expectNoState(made)
      },
      TEST_TIMEOUT_MS,
    )

    it(
      'pins into an existing empty folder',
      async () => {
        const made = await makeRepo()
        await mkdir(made.out, { recursive: true })
        await pinTrial(options(made, makeFake()))
        expect(await exists(join(made.out, 'trial-pin.json'))).toBe(true)
      },
      TEST_TIMEOUT_MS,
    )

    it(
      'removes the new tag and leaves no folder when now throws',
      async () => {
        const made = await makeRepo()
        const failing = pinTrial(
          options(made, makeFake(), {
            now: () => {
              throw new Error('no clock')
            },
          }),
        )
        await expect(failing).rejects.toThrow('no clock')
        await expectNoState(made)
        expect(await exists(made.out)).toBe(false)
      },
      TEST_TIMEOUT_MS,
    )
  })

  it(
    'gives a valid version with no leading zero for the trial names',
    async () => {
      for (const trial of ['asset-trial-1', 'a', 'x'.repeat(40)]) {
        const made = await makeRepo()
        const { pin } = await pinTrial(options(made, makeFake(), { trial }))
        expect(pin.version).toMatch(VERSION_PATTERN)
        const prerelease = pin.version.split('-').slice(1).join('-')
        for (const identifier of prerelease.split('.')) {
          expect(identifier).not.toMatch(/^0\d+$/)
        }
        expect(pin.archive).toBe(`wishem-workbench-${pin.version}.tgz`)
      }
    },
    TEST_TIMEOUT_MS,
  )
})
