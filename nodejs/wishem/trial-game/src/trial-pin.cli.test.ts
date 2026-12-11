import { spawn, type ChildProcess } from 'node:child_process'
import { watch } from 'node:fs'
import { access, mkdir, mkdtemp, readdir, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { afterEach, describe, expect, it } from 'vitest'
import { createPinFixture, git, type PinFixture } from './trial-pin.fixture.js'

const TEST_TIMEOUT_MS = 60_000
const RUN_LIMIT_MS = 20_000
const WAIT_LIMIT_MS = 10_000
const KILL_LIMIT_MS = 5_000
const PACKAGE = join(dirname(fileURLToPath(import.meta.url)), '..')
const SCRIPT = join(PACKAGE, 'scripts', 'trial-pin.ts')

interface Run {
  code: number | null
  stdout: string
  stderr: string
}

const bases: string[] = []
const fixtures: PinFixture[] = []
const children = new Set<ChildProcess>()

const exited = (child: ChildProcess): Promise<void> =>
  new Promise((resolve) => {
    if (child.exitCode !== null || child.signalCode !== null) {
      resolve()
      return
    }
    child.once('close', () => {
      resolve()
    })
  })

const limit = <T>(promise: Promise<T>, ms: number, what: string): Promise<T> => {
  let timer: NodeJS.Timeout | undefined
  const timeout = new Promise<never>((_, reject) => {
    timer = setTimeout(() => {
      reject(new Error(`timeout: ${what}`))
    }, ms)
  })
  return Promise.race([promise, timeout]).finally(() => {
    clearTimeout(timer)
  })
}

afterEach(async () => {
  const alive = [...children]
  children.clear()
  for (const child of alive) {
    child.kill('SIGKILL')
  }
  await Promise.all(alive.map((child) => limit(exited(child), KILL_LIMIT_MS, 'child exit').catch(() => undefined)))
  await Promise.all(fixtures.splice(0).map((made) => made.cleanup()))
  for (const base of bases.splice(0)) {
    await git(join(base, 'repo'), 'worktree', 'prune').catch(() => '')
    await rm(base, { recursive: true, force: true })
  }
})

const start = (args: string[], env: Record<string, string> = {}): { child: ChildProcess; done: Promise<Run> } => {
  const child = spawn('node', [SCRIPT, ...args], {
    cwd: PACKAGE,
    env: { ...process.env, ...env },
    stdio: ['ignore', 'pipe', 'pipe'],
  })
  children.add(child)
  let stdout = ''
  let stderr = ''
  child.stdout.on('data', (data: Buffer) => {
    stdout += data.toString()
  })
  child.stderr.on('data', (data: Buffer) => {
    stderr += data.toString()
  })
  const done = new Promise<Run>((resolve) => {
    child.once('close', (code) => {
      resolve({ code, stdout, stderr })
    })
  })
  return { child, done }
}

const run = (args: string[], env: Record<string, string> = {}): Promise<Run> =>
  limit(start(args, env).done, RUN_LIMIT_MS, `trial-pin ${args.join(' ')}`)

const fixture = async (): Promise<PinFixture> => {
  const made = await createPinFixture()
  fixtures.push(made)
  return made
}

const exists = (path: string): Promise<boolean> =>
  access(path).then(
    () => true,
    () => false,
  )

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
      reject(new Error(`timeout: marker ${file}`))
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

describe('trial-pin script: arguments', () => {
  it(
    'gives the usage and exit 2 for no argument and for an unknown command',
    async () => {
      for (const args of [[], ['frobnicate']]) {
        const result = await run(args)
        expect(result.code).toBe(2)
        expect(result.stderr).toContain('usage: trial-pin pin <trial> --out <folder> [--commit <ref>]')
        expect(result.stderr).toContain('trial-pin check <folder>')
      }
    },
    TEST_TIMEOUT_MS,
  )

  it(
    'gives exit 2 for a bad trial name and for a relative folder',
    async () => {
      const bad = await run(['pin', 'Trial-1', '--out', join(tmpdir(), 'trial-pin-cli-never')])
      expect(bad.code).toBe(2)
      expect(bad.stderr).toContain('trial-pin: the trial name Trial-1 is not valid')
      expect(bad.stderr).toContain('usage: trial-pin pin <trial> --out <folder> [--commit <ref>]')
      expect(bad.stderr).toContain('trial-pin check <folder>')
      const relative = await run(['pin', 't', '--out', 'relative'])
      expect(relative.code).toBe(2)
      expect(relative.stderr).toContain('trial-pin: relative is not an absolute path')
      expect(relative.stderr).toContain('usage: trial-pin pin <trial> --out <folder> [--commit <ref>]')
    },
    TEST_TIMEOUT_MS,
  )
})

describe('trial-pin script: check', () => {
  it(
    'names the missing record and exits 1',
    async () => {
      const made = await fixture()
      const empty = join(made.folder, '..', 'empty')
      await mkdir(empty)
      const result = await run(['check', empty], { WISHEM_TRIAL_PIN_REPO: made.repo })
      expect(result.code).toBe(1)
      expect(result.stderr).toContain(`trial-pin: ${join(empty, 'trial-pin.json')} does not exist`)
    },
    TEST_TIMEOUT_MS,
  )

  it(
    'prints the ok line of a pin and exits 0',
    async () => {
      const made = await fixture()
      const result = await run(['check', made.folder], { WISHEM_TRIAL_PIN_REPO: made.repo })
      expect(result.code).toBe(0)
      expect(result.stdout).toMatch(new RegExp(`^trial-pin: ok ${made.pin.trial} ${made.commit} [0-9a-f]{64}\\n$`))
    },
    TEST_TIMEOUT_MS,
  )

  it(
    'names the missing tag and exits 1',
    async () => {
      const made = await fixture()
      await git(made.repo, 'tag', '-d', made.pin.tag)
      const result = await run(['check', made.folder], { WISHEM_TRIAL_PIN_REPO: made.repo })
      expect(result.code).toBe(1)
      expect(result.stderr).toContain(`trial-pin: tag ${made.pin.tag} does not exist`)
    },
    TEST_TIMEOUT_MS,
  )
})

describe('trial-pin script: signals', () => {
  const signalCases: [NodeJS.Signals, number][] = [
    ['SIGTERM', 143],
    ['SIGINT', 130],
  ]

  it.each(signalCases)(
    'cleans up and exits with the code of %s',
    async (signal, code) => {
      const base = await mkdtemp(join(tmpdir(), 'trial-pin-cli-'))
      bases.push(base)
      const repo = join(base, 'repo')
      await mkdir(repo)
      await git(repo, 'init', '--quiet', '--initial-branch=main')
      await writeFile(join(repo, '.gitignore'), '.claude/*\n')
      await git(repo, 'add', '.')
      await git(repo, 'commit', '--quiet', '--no-gpg-sign', '-m', 'one')
      const marker = join(base, 'hold')
      const out = join(base, 'out')
      const { child, done } = start(['pin', 't1', '--out', out, '--commit', 'HEAD'], {
        WISHEM_TRIAL_PIN_REPO: repo,
        WISHEM_TRIAL_PIN_HOLD: marker,
      })
      await waitForFile(marker)
      expect(await git(repo, 'worktree', 'list')).toContain('trial-pin-')
      child.kill(signal)
      const result = await limit(done, RUN_LIMIT_MS, 'exit after the signal')
      expect(result.code).toBe(code)
      expect((await git(repo, 'worktree', 'list')).split('\n')).toHaveLength(1)
      const folders = await readdir(join(repo, '.claude', 'worktrees')).catch(() => [])
      expect(folders.filter((name) => name.startsWith('trial-pin-'))).toEqual([])
      expect(await git(repo, 'tag', '--list', 'wishem/trial/t1')).toBe('')
      expect(await exists(out)).toBe(false)
    },
    TEST_TIMEOUT_MS,
  )
})
