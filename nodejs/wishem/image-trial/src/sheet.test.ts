import { mkdtemp, readFile, readdir, rm, stat } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { readPng, writePng } from '@thrashplay/wishem-art-judge'
import type { AssetSlots } from '@thrashplay/wishem-trial-game'
import { afterEach, describe, expect, it } from 'vitest'
import { drawScreenshot } from './scene.js'
import { drawSheets, writeContactSheets } from './sheet.js'

const solid = (width: number, height: number, colour: readonly number[]): Uint8Array => {
  const data = new Uint8Array(width * height * 4)
  for (let at = 0; at < data.length; at += 4) {
    data.set(colour, at)
  }
  return writePng({ width, height, data })
}

const pixel = (image: ReturnType<typeof readPng>, x: number, y: number): number[] => [
  ...image.data.subarray((y * image.width + x) * 4, (y * image.width + x) * 4 + 4),
]

const SLOTS = [
  { name: 'ship', width: 4, height: 4 },
  { name: 'shot', width: 2, height: 3 },
  { name: 'floor-base', width: 2, height: 2 },
]

describe('drawSheets', () => {
  const files = new Map([
    ['ship', solid(4, 4, [255, 0, 0, 255])],
    ['shot', solid(2, 3, [0, 255, 0, 0])],
    ['floor-base', solid(2, 2, [0, 0, 255, 255])],
  ])

  it('draws each slot at its size on the floor-base ground, in the order of the manifest', () => {
    const one = readPng(drawSheets(SLOTS, files).one)

    expect(one.width).toBe(3 * (4 + 2) + 2)
    expect(one.height).toBe(4 + 2 * 2)
    expect(pixel(one, 2, 2)).toEqual([255, 0, 0, 255])
    expect(pixel(one, 10, 2)).toEqual([0, 0, 255, 255])
    expect(pixel(one, 8, 2)).toEqual([0, 0, 255, 255])
    expect(pixel(one, 14, 2)).toEqual([0, 0, 255, 255])
  })

  it('doubles each pixel in the sheet of scale 2', () => {
    const { one, two } = drawSheets(SLOTS, files)
    const small = readPng(one)
    const big = readPng(two)

    expect([big.width, big.height]).toEqual([small.width * 2, small.height * 2])
    expect(pixel(big, 4, 4)).toEqual(pixel(small, 2, 2))
    expect(pixel(big, 5, 5)).toEqual(pixel(small, 2, 2))
  })

  it('leaves a missing or broken picture with the ground only', () => {
    const broken = new Map([...files, ['ship', Buffer.from('no png')]])
    const gone = new Map([['floor-base', files.get('floor-base') ?? new Uint8Array()]])

    expect(pixel(readPng(drawSheets(SLOTS, broken).one), 2, 2)).toEqual([0, 0, 255, 255])
    expect(pixel(readPng(drawSheets(SLOTS, gone).one), 2, 2)).toEqual([0, 0, 255, 255])
  })

  it('uses black when floor-base is missing', () => {
    const none = new Map([['ship', files.get('ship') ?? new Uint8Array()]])

    expect(pixel(readPng(drawSheets(SLOTS, none).one), 8, 2)).toEqual([0, 0, 0, 255])
  })
})

describe('the ground of a cell', () => {
  it('repeats the floor-base picture from the left top corner of the cell', () => {
    const tile = new Uint8Array([10, 0, 0, 255, 20, 0, 0, 255, 30, 0, 0, 255, 40, 0, 0, 255])
    const slots = [
      { name: 'ship', width: 1, height: 1 },
      { name: 'floor-base', width: 2, height: 2 },
    ]
    const files = new Map([
      ['floor-base', writePng({ width: 2, height: 2, data: tile })],
      ['ship', solid(1, 1, [255, 255, 255, 0])],
    ])
    const sheet = readPng(drawSheets([slots[0], { name: 'other', width: 5, height: 3 }], files).one)

    // cell 5 x 3 at (2, 2)
    expect(pixel(sheet, 2, 2)).toEqual([10, 0, 0, 255])
    expect(pixel(sheet, 3, 2)).toEqual([20, 0, 0, 255])
    expect(pixel(sheet, 4, 2)).toEqual([10, 0, 0, 255])
    expect(pixel(sheet, 2, 3)).toEqual([30, 0, 0, 255])
    expect(pixel(sheet, 2, 4)).toEqual([10, 0, 0, 255])
  })

  it('is black when there is no floor-base picture', () => {
    const slots = [{ name: 'ship', width: 3, height: 3 }]
    const sheet = readPng(drawSheets(slots, new Map([['ship', solid(1, 1, [9, 9, 9, 255])]])).one)

    expect(pixel(sheet, 3, 3)).toEqual([0, 0, 0, 255])
  })
})

describe('writeContactSheets', () => {
  const folders: string[] = []
  afterEach(async () => {
    await Promise.all(folders.splice(0).map((folder) => rm(folder, { recursive: true, force: true })))
  })
  const made = async (): Promise<string> => {
    const folder = await mkdtemp(join(tmpdir(), 'sheet-test-'))
    folders.push(folder)
    return folder
  }

  const manifest: AssetSlots = {
    slots: [
      { name: 'floor-base', width: 2, height: 2, description: '' },
      { name: 'walk', width: 4, height: 4, description: '' },
      { name: 'walk-2', width: 4, height: 4, description: '' },
      { name: 'cut', width: 4, height: 4, description: '' },
      { name: 'cut-2', width: 4, height: 4, description: '' },
    ],
    animations: [
      { name: 'walk', frames: ['walk', 'walk-2'], loop: true, frameTicks: null },
      { name: 'cut', frames: ['cut', 'cut-2'], loop: false, frameTicks: null },
    ],
    floor: {
      tile: 2,
      columns: 1,
      rows: 1,
      patch: { column: 0, row: 0, size: 1 },
      tiles: { a: 'floor-base' },
      layout: ['a'],
    },
  }
  const files = new Map<string, Uint8Array>([
    ['floor-base', solid(2, 2, [0, 0, 255, 255])],
    ['walk', solid(4, 4, [255, 0, 0, 255])],
    ['walk-2', solid(4, 4, [0, 255, 0, 255])],
    ['cut', solid(4, 4, [1, 1, 1, 255])],
  ])

  it('writes the sheets, one strip for each complete animation, and the screenshot, with mode 0600', async () => {
    const folder = await made()
    await writeContactSheets(folder, manifest, files)

    expect((await readdir(folder)).sort()).toEqual([
      'animation-walk.png',
      'screenshot.png',
      'sheet-2x.png',
      'sheet.png',
    ])
    for (const name of await readdir(folder)) {
      expect((await stat(join(folder, name))).mode & 0o777).toBe(0o600)
    }
  })

  it('draws the frames left to right at scale 2 with a gap of 4 black pixels (2 at scale 1) on the floor-base ground', async () => {
    const folder = await made()
    await writeContactSheets(folder, manifest, files)
    const strip = readPng(await readFile(join(folder, 'animation-walk.png')))

    expect([strip.width, strip.height]).toEqual([8 + 4 + 8, 8])
    expect(pixel(strip, 0, 0)).toEqual([255, 0, 0, 255])
    expect(pixel(strip, 7, 7)).toEqual([255, 0, 0, 255])
    expect(pixel(strip, 8, 0)).toEqual([0, 0, 0, 255])
    expect(pixel(strip, 11, 7)).toEqual([0, 0, 0, 255])
    expect(pixel(strip, 12, 0)).toEqual([0, 255, 0, 255])
    expect(pixel(strip, 19, 7)).toEqual([0, 255, 0, 255])
  })

  it('writes the screenshot that drawScreenshot draws from the same files', async () => {
    const folder = await made()
    await writeContactSheets(folder, manifest, files)
    const { sceneOf } = await import('@thrashplay/wishem-trial-game')
    const pictures = new Map([...files].map(([name, bytes]) => [name, readPng(bytes)]))
    const expected = drawScreenshot(sceneOf(manifest), pictures)
    const shot = readPng(await readFile(join(folder, 'screenshot.png')))

    expect([shot.width, shot.height]).toEqual([expected.width, expected.height])
    expect(Buffer.from(shot.data).equals(Buffer.from(expected.data))).toBe(true)
  })
})
