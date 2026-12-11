import { execFile } from 'node:child_process'
import { mkdtemp, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { promisify } from 'node:util'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { spriteRequestImage } from './absolute.js'
import { readBrief, readManifest } from './inputs.js'
import type { Brief, Slot } from './inputs.js'
import { generateLadder } from './ladder.js'
import type { Ladder } from './ladder.js'
import { writePng } from './png.js'
import type { Image } from './png.js'
import { renderSheet } from './sheet.js'

const FIXTURES = new URL('../fixtures/', import.meta.url).pathname
const FAKE = new URL('../fake/fake-claude.mjs', import.meta.url).pathname
const exec = promisify(execFile)

// One fake process takes about 0.1 s; 36 processes run in a test. The limits are at least 3 times the run time.
const LIMIT = { timeout: 60_000, wait: 30_000 }

let slots: Slot[] = []
let brief: Brief
let ladder: Ladder
let folder = ''

beforeAll(async () => {
  slots = await readManifest(`${FIXTURES}asset-slots.json`)
  brief = await readBrief(`${FIXTURES}brief.json`, slots)
  ladder = generateLadder(brief, slots)
  folder = await mkdtemp(join(tmpdir(), 'art-judge-fake-'))
})

afterAll(async () => {
  if (folder !== '') {
    await rm(folder, { recursive: true, force: true })
  }
})

// Asks which image is better, with the first image damaged more than the second.
const betterOf = async (name: string, damaged: Image, good: Image): Promise<string> => {
  const dir = join(folder, name)
  await exec('mkdir', ['-p', dir])
  await writeFile(join(dir, 'a.png'), writePng(damaged))
  await writeFile(join(dir, 'b.png'), writePng(good))
  const text = [
    'Compare two sets. The files are a.png and b.png.',
    `Palette: ${brief.palette.join(', ')}`,
    `Light: ${brief.light}`,
    'Answer with {"better":"a"} or {"better":"b"}.',
  ].join('\n')
  const { stdout } = await exec(FAKE, ['-p', text], { cwd: dir, timeout: LIMIT.wait })
  const outer = JSON.parse(stdout.trim()) as { result: string }
  return (JSON.parse(outer.result) as { better: string }).better
}

/**
 * Pairs [better level, worse level] where the quality of the fake falls strictly. The pairs 1 to 2 and 3 to 4
 * are not in the list: the noise of the ladder keeps the quality, and the removed outline shows the background.
 */
const PAIRS = [
  [0, 1],
  [1, 3],
  [2, 3],
] as const

describe('fake-claude quality', () => {
  it(
    'falls strictly over the levels of the pairs for each sprite render',
    async () => {
      const background = ladder.levels[0]?.images.get(brief.background)
      const sprites = slots.filter((slot) => slot.name !== brief.background)
      for (const slot of sprites) {
        for (const [better, worse] of PAIRS) {
          const damaged = spriteRequestImage(ladder.levels[worse]?.images.get(slot.name) as Image, background)
          const good = spriteRequestImage(ladder.levels[better]?.images.get(slot.name) as Image, background)
          expect(
            await betterOf(`s-${slot.name}-${better}-${worse}`, damaged, good),
            `${slot.name} ${better}>${worse}`,
          ).toBe('b')
        }
      }
    },
    LIMIT.timeout,
  )

  it(
    'falls strictly over the levels of the pairs for the sheets',
    async () => {
      const sheets = ladder.levels.map(({ images }) => renderSheet({ images, slots, brief }))
      for (const [better, worse] of PAIRS) {
        expect(
          await betterOf(`sheet-${better}-${worse}`, sheets[worse], sheets[better]),
          `sheet ${better}>${worse}`,
        ).toBe('b')
      }
    },
    LIMIT.timeout,
  )

  describe('on equal quality', () => {
    // Asks several times about two equal images. One fake process takes about 0.1 s.
    const picks = async (name: string, env: Record<string, string>, calls = 12): Promise<string[]> => {
      const dir = join(folder, name)
      await exec('mkdir', ['-p', dir])
      const image = spriteRequestImage(ladder.levels[0]?.images.get(slots[0]?.name ?? '') as Image, undefined)
      await writeFile(join(dir, 'a.png'), writePng(image))
      await writeFile(join(dir, 'b.png'), writePng(image))
      const text = `Palette: ${brief.palette.join(', ')}\nLight: ${brief.light}\nAnswer with {"better":"a"} or {"better":"b"}.`
      const out: string[] = []
      for (let call = 0; call < calls; call++) {
        const { stdout } = await exec(FAKE, ['-p', text], {
          cwd: dir,
          timeout: LIMIT.wait,
          env: { ...process.env, FAKE_CLAUDE_STATE: undefined, ...env },
        })
        const outer = JSON.parse(stdout.trim()) as { result: string }
        out.push((JSON.parse(outer.result) as { better: string }).better)
      }
      return out
    }

    it(
      'varies the pick with the call count when FAKE_CLAUDE_STATE is set',
      async () => {
        const state = join(folder, 'equal-state.json')
        await writeFile(state, JSON.stringify({ count: 0, calls: [] }))
        const answers = await picks('equal-state', { FAKE_CLAUDE_STATE: state, FAKE_CLAUDE_SEED: '1' })
        expect(new Set(answers)).toEqual(new Set(['a', 'b']))
      },
      LIMIT.timeout,
    )

    it(
      'gives one stable pick for a seed without state, and the pick varies with the seed',
      async () => {
        const fixed = await picks('equal-nostate', { FAKE_CLAUDE_SEED: '1' }, 6)
        expect(new Set(fixed).size).toBe(1)
        const seeds = new Set<string>()
        for (const seed of ['1', '2', '3', '4', '5', '6']) {
          const first = (await picks(`equal-seed-${seed}`, { FAKE_CLAUDE_SEED: seed }, 1))[0]
          seeds.add(first)
        }
        expect(seeds.size).toBe(2)
      },
      LIMIT.timeout * 3,
    )
  })

  describe('in the mode pair-garbage', () => {
    it(
      'answers a pair prompt with text that is not JSON and a one-image prompt with a score',
      async () => {
        const dir = join(folder, 'pair-garbage')
        await exec('mkdir', ['-p', dir])
        const image = spriteRequestImage(ladder.levels[0]?.images.get(slots[0]?.name ?? '') as Image, undefined)
        await writeFile(join(dir, 'a.png'), writePng(image))
        const env = { ...process.env, FAKE_CLAUDE_STATE: undefined, FAKE_CLAUDE_MODE: 'pair-garbage' }
        const ask = async (text: string) => {
          const { stdout } = await exec(FAKE, ['-p', text], { cwd: dir, timeout: LIMIT.wait, env })
          return (JSON.parse(stdout.trim()) as { result: string }).result
        }
        expect(await ask('Palette: #000000\nAnswer with {"better":"a"} or {"better":"b"}.')).toBe('not json')
        const score = JSON.parse(await ask('Palette: #000000\nScore the image.')) as Record<string, number>
        expect(Object.keys(score).sort()).toEqual(['fit', 'form', 'mood', 'set', 'style'])
      },
      LIMIT.timeout,
    )
  })
})
