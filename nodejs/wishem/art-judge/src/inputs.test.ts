import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { InputError, readBrief, readManifest, readSet } from './inputs.js'
import { writePng } from './png.js'
import { solidImage } from './test-images.js'

const fixtures = new URL('../fixtures/', import.meta.url).pathname

let folder = ''

beforeEach(async () => {
  folder = await mkdtemp(join(tmpdir(), 'art-judge-inputs-'))
})

afterEach(async () => {
  await rm(folder, { recursive: true, force: true })
})

const writeJson = async (name: string, value: unknown) => {
  const file = join(folder, name)
  await writeFile(file, JSON.stringify(value))
  return file
}

const goodSlots = [
  { name: 'player-ship', width: 16, height: 16, description: 'The ship.' },
  { name: 'background', width: 8, height: 8, description: 'The field.' },
]

const goodBrief = () => ({
  palette: ['#1a1c2c', '#f4f4f4'],
  pixelScale: 1,
  outline: { rule: 'required' },
  light: 'top-left',
  mood: 'tense',
  background: 'background',
  slots: { 'player-ship': 'a small ship', background: 'a star field' },
})

const fault = async (promise: Promise<unknown>) => {
  const error = await promise.then(
    () => undefined,
    (e: unknown) => e,
  )
  expect(error).toBeInstanceOf(InputError)
  return (error as InputError).message
}

describe('readManifest', () => {
  it('reads the fixture with 35 slots', async () => {
    const slots = await readManifest(`${fixtures}asset-slots.json`)
    expect(slots).toHaveLength(35)
    expect(slots[0]).toEqual({
      name: 'player-ship',
      width: 64,
      height: 64,
      description: 'The ship of the player, at the bottom of the stage.',
    })
    expect(slots.at(-1)).toMatchObject({ name: 'floor-corner-sw', width: 32, height: 32 })
  })

  it('names the file and the slot for a slot with no width', async () => {
    const file = await writeJson('asset-slots.json', {
      slots: [goodSlots[0], goodSlots[1], { name: 'x', height: 4, description: 'd' }],
    })
    expect(await fault(readManifest(file))).toBe('asset-slots.json: slot 3 has no width')
  })

  it('refuses a duplicate slot name', async () => {
    const file = await writeJson('asset-slots.json', { slots: [goodSlots[0], goodSlots[0]] })
    expect(await fault(readManifest(file))).toBe('asset-slots.json: slot 2 repeats the name player-ship')
  })

  it('refuses a name that is not kebab-case', async () => {
    const file = await writeJson('asset-slots.json', { slots: [{ ...goodSlots[0], name: 'Player Ship' }] })
    expect(await fault(readManifest(file))).toBe('asset-slots.json: slot 1 has a bad name "Player Ship"')
  })

  it('refuses a size that is not a whole number from 1 to 4096', async () => {
    for (const width of [0, 4097, 1.5, '16']) {
      const file = await writeJson('asset-slots.json', { slots: [{ ...goodSlots[0], width }] })
      expect(await fault(readManifest(file))).toBe('asset-slots.json: slot 1 has a bad width')
    }
    const file = await writeJson('asset-slots.json', { slots: [{ ...goodSlots[0], height: 0 }] })
    expect(await fault(readManifest(file))).toBe('asset-slots.json: slot 1 has a bad height')
  })

  it('refuses a manifest with no slots, and a file that is not JSON', async () => {
    const empty = await writeJson('asset-slots.json', { slots: [] })
    expect(await fault(readManifest(empty))).toBe('asset-slots.json: has no slots')
    const bad = join(folder, 'bad.json')
    await writeFile(bad, '{ nope')
    expect(await fault(readManifest(bad))).toBe('bad.json: not valid JSON')
    expect(await fault(readManifest(join(folder, 'none.json')))).toBe('none.json: cannot be read')
  })
})

describe('readBrief', () => {
  it('reads the fixture brief for the fixture manifest', async () => {
    const slots = await readManifest(`${fixtures}asset-slots.json`)
    const brief = await readBrief(`${fixtures}brief.json`, slots)
    expect(brief.palette).toHaveLength(16)
    expect(brief.pixelScale).toBe(1)
    expect(brief.outline.rule).toBe('required')
    expect(brief.light).toBe('top-left')
    expect(Object.keys(brief.slots)).toHaveLength(35)
  })

  it('names the file for a brief with no palette colour', async () => {
    const file = await writeJson('brief.json', { ...goodBrief(), palette: [] })
    expect(await fault(readBrief(file, goodSlots))).toBe('brief.json: palette has no colour')
  })

  it('refuses a bad #rrggbb, a repeated colour, and more than 256 colours', async () => {
    const bad = await writeJson('brief.json', { ...goodBrief(), palette: ['#1a1c2c', '#12345'] })
    expect(await fault(readBrief(bad, goodSlots))).toBe('brief.json: palette has a bad colour #12345')
    const twice = await writeJson('brief.json', { ...goodBrief(), palette: ['#1a1c2c', '#1A1C2C'] })
    expect(await fault(readBrief(twice, goodSlots))).toBe('brief.json: palette repeats the colour #1a1c2c')
    const many = await writeJson('brief.json', {
      ...goodBrief(),
      palette: Array.from({ length: 257 }, (_, i) => `#${i.toString(16).padStart(6, '0')}`),
    })
    expect(await fault(readBrief(many, goodSlots))).toBe('brief.json: palette has more than 256 colours')
  })

  it('refuses a pixel scale out of 1 to 8', async () => {
    for (const pixelScale of [0, 9, 1.5]) {
      const file = await writeJson('brief.json', { ...goodBrief(), pixelScale })
      expect(await fault(readBrief(file, goodSlots))).toBe('brief.json: pixelScale is not a whole number from 1 to 8')
    }
  })

  it('refuses an unknown outline rule, and a bad outline colour', async () => {
    const rule = await writeJson('brief.json', { ...goodBrief(), outline: { rule: 'maybe' } })
    expect(await fault(readBrief(rule, goodSlots))).toBe('brief.json: outline.rule is not required or none')
    const colour = await writeJson('brief.json', { ...goodBrief(), outline: { rule: 'required', colour: 'red' } })
    expect(await fault(readBrief(colour, goodSlots))).toBe('brief.json: outline.colour is not #rrggbb')
  })

  it('refuses an unknown light', async () => {
    const file = await writeJson('brief.json', { ...goodBrief(), light: 'above' })
    expect(await fault(readBrief(file, goodSlots))).toBe('brief.json: light is unknown: above')
  })

  it('refuses a background that is no slot', async () => {
    const file = await writeJson('brief.json', { ...goodBrief(), background: 'sky' })
    expect(await fault(readBrief(file, goodSlots))).toBe('brief.json: background sky is not a slot')
  })

  it('refuses a slot with no words, and words for no slot', async () => {
    const none = await writeJson('brief.json', { ...goodBrief(), slots: { background: 'a star field' } })
    expect(await fault(readBrief(none, goodSlots))).toBe('brief.json: slot player-ship has no words')
    const empty = await writeJson('brief.json', {
      ...goodBrief(),
      slots: { 'player-ship': '  ', background: 'a star field' },
    })
    expect(await fault(readBrief(empty, goodSlots))).toBe('brief.json: slot player-ship has no words')
    const extra = await writeJson('brief.json', { ...goodBrief(), slots: { ...goodBrief().slots, ghost: 'boo' } })
    expect(await fault(readBrief(extra, goodSlots))).toBe('brief.json: slot ghost is not in the manifest')
  })

  it('refuses a permit that names no slot', async () => {
    const file = await writeJson('brief.json', { ...goodBrief(), permit: { blend: ['ghost'] } })
    expect(await fault(readBrief(file, goodSlots))).toBe('brief.json: permit.blend names ghost, which is not a slot')
  })

  it('reads a permit', async () => {
    const file = await writeJson('brief.json', { ...goodBrief(), permit: { halfAlpha: ['player-ship'] } })
    expect((await readBrief(file, goodSlots)).permit).toEqual({ halfAlpha: ['player-ship'] })
  })

  it('refuses a mood that is not text', async () => {
    const file = await writeJson('brief.json', { ...goodBrief(), mood: 3 })
    expect(await fault(readBrief(file, goodSlots))).toBe('brief.json: mood is not text')
  })

  it('keeps the fixture in step with the test (the file is JSON)', async () => {
    expect(JSON.parse(await readFile(`${fixtures}brief.json`, 'utf8'))).toHaveProperty('palette')
  })
})

describe('readSet', () => {
  it('reads each slot file', async () => {
    await writeFile(join(folder, 'player-ship.png'), writePng(solidImage(2, 2, '#112233')))
    await writeFile(join(folder, 'background.png'), writePng(solidImage(3, 3, '#112233')))
    const set = await readSet(folder, goodSlots)
    expect([...set.images.keys()]).toEqual(['player-ship', 'background'])
    expect(set.images.get('background')?.width).toBe(3)
    expect(set.missing).toEqual([])
    expect(set.ignored).toEqual([])
  })

  it('marks a slot with no file as missing, and still reads the others', async () => {
    await writeFile(join(folder, 'background.png'), writePng(solidImage(3, 3, '#112233')))
    const set = await readSet(folder, goodSlots)
    expect(set.missing).toEqual(['player-ship'])
    expect([...set.images.keys()]).toEqual(['background'])
  })

  it('lists a file that no slot names in ignored, and reads nothing from it', async () => {
    await writeFile(join(folder, 'player-ship.png'), writePng(solidImage(2, 2, '#112233')))
    await writeFile(join(folder, 'background.png'), writePng(solidImage(2, 2, '#112233')))
    await writeFile(join(folder, 'extra.png'), 'not even a png')
    await writeFile(join(folder, 'notes.txt'), 'hello')
    await mkdir(join(folder, 'sub'))
    const set = await readSet(folder, goodSlots)
    expect(set.ignored).toEqual(['extra.png', 'notes.txt'])
    expect([...set.images.keys()]).toEqual(['player-ship', 'background'])
  })

  it('names the file when a slot file is not a PNG', async () => {
    await writeFile(join(folder, 'player-ship.png'), 'not a png')
    expect(await fault(readSet(folder, goodSlots))).toBe('player-ship.png: not a PNG file')
  })

  it('refuses a set folder that does not exist', async () => {
    expect(await fault(readSet(join(folder, 'none'), goodSlots))).toBe('none: cannot be read')
  })
})
