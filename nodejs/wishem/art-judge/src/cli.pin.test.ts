import { spawn } from 'node:child_process'
import { createHash } from 'node:crypto'
import { existsSync } from 'node:fs'
import { appendFile, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, describe, expect, it } from 'vitest'
import { freshCopy } from '@thrashplay/wishem-trial-game/project'
import { createPinFixture, type PinFixture } from '@thrashplay/wishem-trial-game/trial-pin.fixture'

const PKG = new URL('../', import.meta.url).pathname
const BIN = join(PKG, 'bin', 'wishem-art-judge.js')
const BRIEF = join(PKG, 'fixtures', 'brief.json')

// One bin run with `--pin` takes 2 s at the most. Each wait has 80 % of the test timeout.
const STEP = { timeout: 30_000, wait: 24_000 }

interface Run {
  code: number | null
  stdout: string
  stderr: string
}

const groups = new Set<number>()
const folders: string[] = []
const cleanups: (() => Promise<void>)[] = []

afterEach(async () => {
  for (const pid of groups) {
    try {
      process.kill(-pid, 'SIGKILL')
    } catch {
      // The group has ended already.
    }
  }
  groups.clear()
  while (cleanups.length > 0) {
    await cleanups.pop()?.()
  }
  while (folders.length > 0) {
    await rm(folders.pop() as string, { recursive: true, force: true })
  }
})

const run = async (args: string[], cwd: string, env: Record<string, string> = {}): Promise<Run> => {
  const child = spawn(process.execPath, [BIN, ...args], {
    cwd,
    detached: true,
    stdio: ['ignore', 'pipe', 'pipe'],
    env: { ...process.env, ...env },
  })
  const pid = child.pid as number
  groups.add(pid)
  let stdout = ''
  let stderr = ''
  child.stdout.on('data', (chunk: Buffer) => (stdout += chunk.toString()))
  child.stderr.on('data', (chunk: Buffer) => (stderr += chunk.toString()))
  const timer = setTimeout(() => {
    try {
      process.kill(-pid, 'SIGKILL')
    } catch {
      // The group has ended already.
    }
  }, STEP.wait)
  const code = await new Promise<number | null>((resolve) => child.on('close', resolve))
  clearTimeout(timer)
  groups.delete(pid)
  return { code, stdout, stderr }
}

const temporary = async (): Promise<string> => {
  const folder = await mkdtemp(join(tmpdir(), 'art-judge-cli-pin-'))
  folders.push(folder)
  return folder
}

interface Setup {
  pin: PinFixture
  copy: string
  out: string
  args: (verb: string) => string[]
}

const setup = async (): Promise<Setup> => {
  const pin = await createPinFixture('gate-check')
  cleanups.push(pin.cleanup)
  const base = await temporary()
  const copy = await freshCopy(join(base, 'copy'))
  const out = join(base, 'out')
  const args = (verb: string) => [
    verb,
    '--set',
    join(copy, 'product', 'model', 'assets'),
    '--manifest',
    join(copy, 'asset-slots.json'),
    '--brief',
    BRIEF,
    '--pin',
    pin.folder,
    '--out',
    out,
  ]
  return { pin, copy, out, args }
}

const judgeVersionOf = (stdout: string) => /judge (\S+)/.exec(stdout)?.[1]

describe('wishem-art-judge --pin', () => {
  it(
    'records the pin in result.json and prints the pin line',
    async () => {
      const { pin, out, args } = await setup()
      const result = await run(args('measure'), pin.repo)
      expect(result.code, result.stderr).toBe(0)
      const lines = result.stdout.trim().split('\n')
      expect(lines).toHaveLength(3)
      expect(lines[0]).toMatch(/^floors /)
      const sha256 = createHash('sha256')
        .update(await readFile(join(pin.folder, 'trial-pin.json')))
        .digest('hex')
      expect(lines[1]).toBe(`pin gate-check ${pin.commit} ${sha256}`)
      expect(lines[2]).toMatch(/^wrote .*result\.json and .*sheet\.png$/)
      const json = JSON.parse(await readFile(join(out, 'result.json'), 'utf8')) as {
        pin: unknown
        judgeVersion: string
      }
      expect(json.pin).toEqual({
        trial: 'gate-check',
        tag: 'wishem/trial/gate-check',
        commit: pin.commit,
        sha256,
      })
      expect(Object.keys(json).slice(0, 3)).toEqual(['judgeVersion', 'input', 'pin'])
    },
    STEP.timeout,
  )

  it(
    'keeps the judge version of a run with no pin, and gives pin null',
    async () => {
      const { pin, copy, out, args } = await setup()
      const withPin = await run(args('measure'), pin.repo)
      expect(withPin.code, withPin.stderr).toBe(0)
      const plainOut = join(await temporary(), 'plain')
      const plain = await run(
        [
          'measure',
          '--set',
          join(copy, 'product', 'model', 'assets'),
          '--manifest',
          join(copy, 'asset-slots.json'),
          '--brief',
          BRIEF,
          '--out',
          plainOut,
        ],
        pin.repo,
      )
      expect(plain.code, plain.stderr).toBe(0)
      expect(plain.stdout).not.toContain('\npin ')
      expect(judgeVersionOf(plain.stdout)).toBe(judgeVersionOf(withPin.stdout))
      expect((JSON.parse(await readFile(join(plainOut, 'result.json'), 'utf8')) as { pin: unknown }).pin).toBeNull()
      expect(existsSync(join(out, 'result.json'))).toBe(true)
    },
    STEP.timeout,
  )

  it(
    'refuses a changed archive byte and writes no file',
    async () => {
      const { pin, out, args } = await setup()
      await appendFile(join(pin.folder, pin.pin.archive), 'x')
      const result = await run(args('measure'), pin.repo)
      expect(result.code).toBe(1)
      expect(result.stderr).toContain('has sha256')
      const lines = result.stderr.trim().split('\n')
      expect(lines.at(-1)).toBe(`wishem-art-judge: the pin ${pin.folder} does not agree, so no result is written`)
      expect(existsSync(join(out, 'result.json'))).toBe(false)
      expect(existsSync(join(out, 'sheet.png'))).toBe(false)
    },
    STEP.timeout,
  )

  it(
    'refuses a pin for judge before any model run',
    async () => {
      const { pin, out, args } = await setup()
      const base = await temporary()
      const marker = join(base, 'marker')
      const launcher = join(base, 'claude.sh')
      await writeFile(launcher, `#!/bin/sh\necho started > '${marker}'\nexit 1\n`, { mode: 0o755 })
      await appendFile(join(pin.folder, pin.pin.archive), 'x')
      const result = await run(args('judge'), pin.repo, { WISHEM_ART_JUDGE_CLAUDE: launcher })
      expect(result.code).toBe(1)
      expect(result.stderr).toContain('has sha256')
      expect(existsSync(join(out, 'result.json'))).toBe(false)
      expect(existsSync(marker)).toBe(false)
    },
    STEP.timeout,
  )

  it(
    'refuses a run outside any repository',
    async () => {
      const { pin, out, args } = await setup()
      const outside = await temporary()
      const result = await run(args('measure'), outside)
      expect(result.code).toBe(1)
      expect(result.stderr).toContain(`wishem-art-judge: --pin needs a git repository at`)
      expect(existsSync(join(out, 'result.json'))).toBe(false)
      expect(pin.repo).not.toBe(outside)
    },
    STEP.timeout,
  )
})
