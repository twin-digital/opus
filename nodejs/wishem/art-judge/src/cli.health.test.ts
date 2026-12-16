import { spawn } from 'node:child_process'
import { existsSync } from 'node:fs'
import { mkdtemp, readFile, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest'

const PKG = new URL('../', import.meta.url).pathname
const BIN = join(PKG, 'bin', 'wishem-art-judge.js')
// The CLI process runs each fake model call itself. A program of this name is not on the path.
const IN_PROCESS = {
  WISHEM_ART_JUDGE_CLAUDE: 'wishem-fake-claude-in-process',
  NODE_OPTIONS: `${process.env.NODE_OPTIONS ?? ''} --import ${new URL('../fake/in-process.mjs', import.meta.url).href}`,
}

/**
 * File time on one machine: 37 s with a process for each model call, 14 s with the calls in the CLI process.
 * Step 8, short form. The limits are more than 3 times the run time.
 */
const HEALTH = { timeout: 450_000, wait: 390_000 }
const SHORT = { timeout: 10_000, wait: 8_000 }

const groups = new Set<number>()

const killGroup = (pid: number) => {
  try {
    process.kill(-pid, 'SIGKILL')
  } catch {
    // The group has ended already.
  }
}

const run = async (args: string[], wait: number, env: Record<string, string> = {}) => {
  const child = spawn(process.execPath, [BIN, ...args], {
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
    killGroup(pid)
  }, wait)
  try {
    const code = await new Promise<number | null>((done) => {
      child.once('error', () => {
        done(null)
      })
      child.once('close', (status) => {
        done(status)
      })
    })
    return { code, stdout, stderr }
  } finally {
    clearTimeout(timer)
    killGroup(pid)
    groups.delete(pid)
  }
}

afterEach(() => {
  for (const pid of groups) {
    killGroup(pid)
  }
  groups.clear()
})

let folder = ''

beforeAll(async () => {
  expect(existsSync(join(PKG, 'dist', 'cli.js')), 'build the package before this test').toBe(true)
  folder = await mkdtemp(join(tmpdir(), 'art-judge-health-'))
})

afterAll(async () => {
  if (folder !== '') {
    await rm(folder, { recursive: true, force: true })
  }
})

interface Health {
  judgeVersion: string
  repeats: number
  levels: { level: number; s: { mean: number; sd: number }; rating: { mean: number; sd: number } }[]
  rankStability: number
  hSpread: number
  minDiff: number
  ratingMinDiff: number
}

describe('wishem-art-judge health', () => {
  it(
    'writes health.json with the fake command, with 2 repeats and 3 samples of the levels 0, 1, and 3',
    async () => {
      const out = join(folder, 'health')
      const result = await run(
        ['health', '--repeats', '2', '--samples', '3', '--levels', '0,1,3', '--out', out],
        HEALTH.wait,
        { ...IN_PROCESS, FAKE_CLAUDE_STATE: join(folder, 'state.json') },
      )
      expect(result.stderr).toBe('')
      expect(result.code).toBe(0)
      expect(result.stdout.split('\n')[0]).toMatch(
        /^rank stability \d\.\d{2} · H spread 0 · noise S \d+\.\d{2}, rating \d+\.\d{2} · judge h2-[0-9a-f]{12}$/,
      )
      expect(result.stdout.split('\n')[1]).toBe(`wrote ${join(out, 'health.json')}`)
      const health = JSON.parse(await readFile(join(out, 'health.json'), 'utf8')) as Health
      expect(health.repeats).toBe(2)
      expect(health.levels.map((level) => level.level)).toEqual([0, 1, 3])
      expect(health.rankStability).toBeGreaterThanOrEqual(0.8)
      expect(health.hSpread).toBe(0)
      expect(health.minDiff).toBeGreaterThan(0)
      expect(health.ratingMinDiff).toBeGreaterThan(0)
      expect(health.judgeVersion).toMatch(/^h2-[0-9a-f]{12}$/)
    },
    HEALTH.timeout,
  )

  it(
    'exits with 1 and writes no health.json when a level has no valid pairwise answer',
    async () => {
      const out = join(folder, 'health-garbage')
      const result = await run(
        ['health', '--repeats', '1', '--samples', '1', '--levels', '0', '--out', out],
        SHORT.wait * 2,
        { ...IN_PROCESS, FAKE_CLAUDE_MODE: 'garbage' },
      )
      expect(result.code).toBe(1)
      expect(result.stderr).toContain('no valid answer from the model in the pairwise part (level 0, repeat 1')
      expect(existsSync(join(out, 'health.json'))).toBe(false)
    },
    SHORT.timeout * 4,
  )

  it(
    'exits with 2 when --out is missing or --levels is wrong',
    async () => {
      const missing = await run(['health'], SHORT.wait)
      expect(missing.code).toBe(2)
      expect(missing.stderr).toContain('health needs')
      const wrong = await run(['health', '--out', join(folder, 'x'), '--levels', '0,9'], SHORT.wait)
      expect(wrong.code).toBe(2)
      expect(wrong.stderr).toContain('--levels')
    },
    SHORT.timeout,
  )
})
