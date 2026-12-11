import { spawn } from 'node:child_process'
import { existsSync } from 'node:fs'
import { mkdir, mkdtemp, readdir, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest'
import { readManifest } from './inputs.js'
import type { Slot } from './inputs.js'
import { writePng } from './png.js'
import type { Image } from './png.js'
import { solidImage } from './test-images.js'

const PKG = new URL('../', import.meta.url).pathname
const BIN = join(PKG, 'bin', 'wishem-art-judge.js')
const MANIFEST = join(PKG, 'fixtures', 'asset-slots.json')
const BRIEF = join(PKG, 'fixtures', 'brief.json')

// The expected time of a child process is 0.5 s. Each wait has 80 % of the test timeout.
const STEPS_3_TO_5 = { timeout: 15_000, wait: 12_000 }
const SHORT = { timeout: 10_000, wait: 8_000 }
const STEP_7 = { timeout: 30_000, wait: 24_000 }
// The pairwise rating takes 13 s at the most; the limits are at least 3 times that.
const PAIRWISE = { timeout: 60_000, wait: 48_000 }

interface Run {
  code: number | null
  stdout: string
  stderr: string
}

const groups = new Set<number>()

const killGroup = (pid: number) => {
  try {
    process.kill(-pid, 'SIGKILL')
  } catch {
    // The group has ended already.
  }
}

const FAKE = join(PKG, 'fake', 'fake-claude.mjs')

const run = async (args: string[], wait: number, env: Record<string, string> = {}): Promise<Run> => {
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
let slots: Slot[] = []

beforeAll(async () => {
  expect(existsSync(join(PKG, 'dist', 'cli.js')), 'build the package before this test').toBe(true)
  slots = await readManifest(MANIFEST)
})

afterAll(async () => {
  if (folder !== '') {
    await rm(folder, { recursive: true, force: true })
  }
})

// A sprite of the slot size: a dark border and a light inside, all palette colours.
const spriteImage = (slot: Slot, border: string, inside: string): Image => {
  const image = solidImage(slot.width, slot.height, inside)
  const set = (x: number, y: number) => {
    image.data.set([...Buffer.from(border.slice(1), 'hex'), 255], (y * slot.width + x) * 4)
  }
  for (let x = 0; x < slot.width; x++) {
    set(x, 0)
    set(x, slot.height - 1)
  }
  for (let y = 0; y < slot.height; y++) {
    set(0, y)
    set(slot.width - 1, y)
  }
  return image
}

const writeSet = async (name: string, options: { inside?: string; shipSize?: Slot } = {}) => {
  folder = folder === '' ? await mkdtemp(join(tmpdir(), 'art-judge-cli-')) : folder
  const dir = join(folder, name)
  await mkdir(dir, { recursive: true })
  for (const slot of slots) {
    const shape = slot.name === 'player-ship' && options.shipSize !== undefined ? options.shipSize : slot
    const image = spriteImage(shape, '#1a1c2c', slot.name === 'background' ? '#1a1c2c' : (options.inside ?? '#73eff7'))
    await writeFile(join(dir, `${slot.name}.png`), writePng(image))
  }
  return dir
}

const args = (set: string, out: string) => [
  'measure',
  '--set',
  set,
  '--manifest',
  MANIFEST,
  '--brief',
  BRIEF,
  '--out',
  out,
]

describe('wishem-art-judge measure', () => {
  it(
    'writes equal bytes for equal input, and reports a floor of one slot',
    async () => {
      const good = await writeSet('good')
      const m0 = join(folder, 'm0')
      const first = await run(args(good, m0), STEPS_3_TO_5.wait)
      expect(first.code).toBe(0)
      const lines = first.stdout.trimEnd().split('\n')
      expect(lines[0]).toMatch(/^floors pass · H \d+\.\d{2} · judge h2-[0-9a-f]{12}$/)
      expect(lines[1]).toBe(`wrote ${m0}/result.json and ${m0}/sheet.png`)

      const m0b = join(folder, 'm0b')
      expect((await run(args(good, m0b), STEPS_3_TO_5.wait)).code).toBe(0)
      for (const file of ['result.json', 'sheet.png']) {
        expect(await readFile(join(m0b, file))).toEqual(await readFile(join(m0, file)))
      }

      const wrong = await writeSet('wrong', { shipSize: slots.find((slot) => slot.name === 'lives-icon') })
      const m0c = join(folder, 'm0c')
      const third = await run(args(wrong, m0c), STEPS_3_TO_5.wait)
      expect(third.code).toBe(0)
      expect(third.stdout.split('\n')[0]).toMatch(/^floors fail \(size: 1 slot\) · H /)
      const base = JSON.parse(await readFile(join(m0, 'result.json'), 'utf8')) as { slots: { name: string }[] }
      const edit = JSON.parse(await readFile(join(m0c, 'result.json'), 'utf8')) as typeof base & {
        floors: { pass: boolean; failed: Record<string, string[]> }
      }
      expect(edit.floors).toEqual({ pass: false, failed: { size: ['player-ship'] } })
      expect(edit.slots.find((s) => s.name === 'player-ship')).toMatchObject({
        size: { width: 8, height: 8, expected: { width: 16, height: 16 } },
      })
      for (const slot of edit.slots.filter((s) => s.name !== 'player-ship')) {
        expect(slot).toEqual(base.slots.find((s) => s.name === slot.name))
      }
    },
    STEPS_3_TO_5.timeout,
  )

  it(
    'names the failed floor and the count of slots',
    async () => {
      // player-shot (2 by 8) is all border, so it keeps the palette
      const off = await writeSet('off', { inside: '#ff00ff' })
      const result = await run(args(off, join(folder, 'off-out')), SHORT.wait)
      expect(result.code).toBe(0)
      expect(result.stdout.split('\n')[0]).toMatch(/^floors fail \(palette: 8 slots\) · H \d+\.\d{2} · judge h2-/)
    },
    SHORT.timeout,
  )

  it(
    'exits with 1 and writes nothing for a fault in an input',
    async () => {
      folder = folder === '' ? await mkdtemp(join(tmpdir(), 'art-judge-cli-')) : folder
      const bad = join(folder, 'bad.json')
      await writeFile(
        bad,
        JSON.stringify({
          slots: [
            { name: 'a', width: 1, height: 1 },
            { name: 'b', height: 1 },
          ],
        }),
      )
      const out = join(folder, 'bad-out')
      const result = await run(
        ['measure', '--set', folder, '--manifest', bad, '--brief', BRIEF, '--out', out],
        SHORT.wait,
      )
      expect(result.code).toBe(1)
      expect(result.stderr.trim()).toBe('bad.json: slot 2 has no width')
      expect(existsSync(join(out, 'result.json'))).toBe(false)
    },
    SHORT.timeout,
  )

  it(
    'exits with 2 for a wrong use of the command',
    async () => {
      for (const wrong of [[], ['nothing'], ['measure'], ['measure', '--set', 'x'], ['measure', '--other', 'x']]) {
        const result = await run(wrong, SHORT.wait)
        expect(result.code, wrong.join(' ')).toBe(2)
        expect(result.stderr).toContain('wishem-art-judge')
      }
    },
    SHORT.timeout,
  )
})

const judgeArgs = (set: string, out: string, extra: string[] = []) => [
  'judge',
  '--set',
  set,
  '--manifest',
  MANIFEST,
  '--brief',
  BRIEF,
  '--out',
  out,
  ...extra,
]

type Criteria = Record<'fit' | 'style' | 'set' | 'form' | 'mood', { mean: number; sd: number }>
interface Scored {
  totals: { h: number; s: number | null; rating: number | null }
  s: {
    sprites: Record<string, { criteria: Criteria; total: number; valid: number }>
    set: { criteria: Criteria; total: number; valid: number }
    seed: number
    errors: string[]
  }
}

describe('wishem-art-judge judge', () => {
  it(
    'scores each sprite and the set with the fake command, with no pairwise part',
    async () => {
      const good = await writeSet('judged')
      const out = join(folder, 'j1')
      const result = await run(judgeArgs(good, out, ['--samples', '3', '--no-pairwise']), STEP_7.wait, {
        WISHEM_ART_JUDGE_CLAUDE: FAKE,
      })
      expect(result.stderr).toBe('')
      expect(result.code).toBe(0)
      expect(result.stdout.split('\n')[0]).toMatch(
        /^floors pass · H \d+\.\d{2} · S \d+\.\d{2} · judge h2-[0-9a-f]{12}$/,
      )
      const json = JSON.parse(await readFile(join(out, 'result.json'), 'utf8')) as Scored
      const sprites = Object.entries(json.s.sprites)
      expect(sprites.map(([name]) => name)).toEqual(slots.filter((s) => s.name !== 'background').map((s) => s.name))
      for (const [, score] of [...sprites, ['set', json.s.set] as const]) {
        expect(score.valid).toBe(3)
        for (const criterion of Object.values(score.criteria)) {
          expect(criterion.mean).toBeGreaterThanOrEqual(0)
          expect(criterion.mean).toBeLessThanOrEqual(4)
          expect(criterion.sd).toBeGreaterThanOrEqual(0)
        }
      }
      expect(json.s.errors).toEqual([])
      expect(json.s.seed).toBe(1)
      expect(json.totals.s).toBeGreaterThan(0)
      expect(json.totals.rating).toBeNull()
      expect(existsSync(join(out, 'sheet.png'))).toBe(true)
    },
    STEP_7.timeout,
  )

  it(
    'exits with 1 and writes no result when the Claude command is not on the path',
    async () => {
      const good = await writeSet('none')
      const empty = join(folder, 'empty-path')
      await mkdir(empty, { recursive: true })
      const out = join(folder, 'none-out')
      const result = await run(judgeArgs(good, out), SHORT.wait, {
        PATH: empty,
        WISHEM_ART_JUDGE_CLAUDE: '',
      })
      expect(result.code).toBe(1)
      expect(result.stderr).toContain('Install Claude Code')
      expect(existsSync(join(out, 'result.json'))).toBe(false)
    },
    SHORT.timeout,
  )
})

const anchorsArgs = (out: string) => ['anchors', '--manifest', MANIFEST, '--brief', BRIEF, '--out', out]

describe('wishem-art-judge anchors', () => {
  it(
    'writes 5 levels of 10 files, equal in two runs, with level 0 above the floors and level 4 below',
    async () => {
      folder = folder === '' ? await mkdtemp(join(tmpdir(), 'art-judge-cli-')) : folder
      const first = join(folder, 'ladder')
      const second = join(folder, 'ladder-b')
      const result = await run(anchorsArgs(first), STEPS_3_TO_5.wait)
      expect(result.stderr).toBe('')
      expect(result.code).toBe(0)
      expect((await run(anchorsArgs(second), STEPS_3_TO_5.wait)).code).toBe(0)
      for (let level = 0; level < 5; level++) {
        const files = (await readdir(join(first, `level-${level}`))).sort()
        expect(files).toEqual(slots.map((slot) => `${slot.name}.png`).sort())
        for (const file of files) {
          expect(await readFile(join(second, `level-${level}`, file))).toEqual(
            await readFile(join(first, `level-${level}`, file)),
          )
        }
      }

      const m0 = await run(args(join(first, 'level-0'), join(folder, 'ladder-m0')), STEPS_3_TO_5.wait)
      expect(m0.code).toBe(0)
      expect(m0.stdout.split('\n')[0]).toMatch(/^floors pass · H /)
      const m4 = await run(args(join(first, 'level-4'), join(folder, 'ladder-m4')), STEPS_3_TO_5.wait)
      expect(m4.code).toBe(0)
      expect(m4.stdout.split('\n')[0]).toMatch(/^floors fail \(palette: \d+ slots?, grid: \d+ slots?/)
    },
    STEPS_3_TO_5.timeout,
  )

  it(
    'exits with 2 when an option is missing',
    async () => {
      const result = await run(['anchors', '--manifest', MANIFEST], SHORT.wait)
      expect(result.code).toBe(2)
      expect(result.stderr).toContain('anchors needs')
    },
    SHORT.timeout,
  )
})

describe('wishem-art-judge judge with the pairwise part', () => {
  it(
    'rates the level 0 set at 1750 or more with the fake command',
    async () => {
      folder = folder === '' ? await mkdtemp(join(tmpdir(), 'art-judge-cli-')) : folder
      const ladder = join(folder, 'rated-ladder')
      expect((await run(anchorsArgs(ladder), STEPS_3_TO_5.wait)).code).toBe(0)
      const out = join(folder, 'j-rated')
      const result = await run(judgeArgs(join(ladder, 'level-0'), out, ['--samples', '3']), PAIRWISE.wait, {
        WISHEM_ART_JUDGE_CLAUDE: FAKE,
      })
      expect(result.stderr).toBe('')
      expect(result.code).toBe(0)
      expect(result.stdout.split('\n')[0]).toMatch(
        /^floors pass · H \d+\.\d{2} · S \d+\.\d{2} · rating \d+ · judge h2-[0-9a-f]{12}$/,
      )
      const json = JSON.parse(await readFile(join(out, 'result.json'), 'utf8')) as Scored & {
        s: { comparisons: { level: number; answers: string[]; score: number }[] }
      }
      expect(json.totals.rating).toBeGreaterThanOrEqual(1750)
      expect(json.s.comparisons).toHaveLength(5)
      expect(json.s.errors).toEqual([])
      expect(Object.keys(json.s)).toEqual(['sprites', 'set', 'seed', 'comparisons', 'errors'])
    },
    PAIRWISE.timeout,
  )
})

// Step 9. Measured: 21 s for the test, 10 s for a judge run.
const STEP_9 = { timeout: 120_000, wait: 60_000 }

describe('wishem-art-judge compare', () => {
  it(
    'reports no change below the noise for two judge runs with different seeds',
    async () => {
      folder = folder === '' ? await mkdtemp(join(tmpdir(), 'art-judge-cli-')) : folder
      const ladder = join(folder, 'compare-ladder')
      expect((await run(anchorsArgs(ladder), STEPS_3_TO_5.wait)).code).toBe(0)
      const level0 = join(ladder, 'level-0')
      const one = join(folder, 'cmp-1')
      const two = join(folder, 'cmp-2')
      const first = await run(judgeArgs(level0, one, ['--samples', '3']), STEP_9.wait, {
        WISHEM_ART_JUDGE_CLAUDE: FAKE,
      })
      expect(first.code).toBe(0)
      const second = await run(judgeArgs(level0, two, ['--samples', '3']), STEP_9.wait, {
        WISHEM_ART_JUDGE_CLAUDE: FAKE,
        FAKE_CLAUDE_SEED: '2',
      })
      expect(second.code).toBe(0)
      const { judgeVersion } = JSON.parse(await readFile(join(one, 'result.json'), 'utf8')) as {
        judgeVersion: string
      }
      const healthFile = join(folder, 'health.json')
      await writeFile(healthFile, JSON.stringify({ judgeVersion, minDiff: 50, ratingMinDiff: 500 }))

      const compared = await run(
        ['compare', join(one, 'result.json'), join(two, 'result.json'), '--health', healthFile],
        SHORT.wait,
      )
      expect(compared.stderr).toBe('')
      expect(compared.code).toBe(0)
      const lines = compared.stdout.trimEnd().split('\n')
      expect(lines[0]).toBe('H total: no change (+0.00)')
      expect(lines[1]).toMatch(/^S total: no change \([+-]\d+\.\d, noise 50\.0\)$/)
      expect(lines[2]).toMatch(/^Rating: no change \([+-]\d+\.\d, noise 500\.0\)$/)
      expect(lines).toHaveLength(3)

      await writeFile(healthFile, JSON.stringify({ judgeVersion: 'h2-other', minDiff: 50, ratingMinDiff: 500 }))
      const refused = await run(
        ['compare', join(one, 'result.json'), join(two, 'result.json'), '--health', healthFile],
        SHORT.wait,
      )
      expect(refused.code).toBe(1)
      expect(refused.stderr).toContain('h2-other')
      expect(refused.stderr).toContain(judgeVersion)
    },
    STEP_9.timeout,
  )

  it(
    'exits with 2 when the health file is missing',
    async () => {
      const result = await run(['compare', 'a.json', 'b.json'], SHORT.wait)
      expect(result.code).toBe(2)
      expect(result.stderr).toContain('compare needs')
    },
    SHORT.timeout,
  )
})
