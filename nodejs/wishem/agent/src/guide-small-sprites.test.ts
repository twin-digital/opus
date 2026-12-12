import { readFile } from 'node:fs/promises'
import { join } from 'node:path'
import { runInThisContext } from 'node:vm'
import { decode, encode } from 'fast-png'
import ts from 'typescript'
import { beforeAll, describe, expect, it } from 'vitest'
import { GUIDE_FOLDER } from './guide.js'
import { blocksOf } from '../tests/markdown-blocks.js'

let pixellab = ''
let filters = ''

beforeAll(async () => {
  pixellab = await readFile(join(GUIDE_FOLDER, 'pixellab.md'), 'utf8')
  filters = await readFile(join(GUIDE_FOLDER, 'image-filters.md'), 'utf8')
})

const sectionOf = (text: string, title: string): string => {
  const start = text.indexOf(`\n## ${title}\n`)
  expect(start, `section ${title}`).toBeGreaterThanOrEqual(0)
  const rest = text.slice(start + 1)
  const next = rest.indexOf('\n## ', 1)
  return next < 0 ? rest : rest.slice(0, next)
}

describe('the section Small sprites of the topic pixellab', () => {
  it('names the limit of the service and the limit that is a choice of Wishem', () => {
    const body = sectionOf(pixellab, 'Small sprites')
    expect(body).toContain('The lower limit of the service is 16 pixels, and only for a square image.')
    expect(body).toContain('The limit of 32 pixels is a choice of Wishem.')
  })

  it('gives one method for a narrow slot and one for a small square slot', () => {
    const body = sectionOf(pixellab, 'Small sprites')
    expect(body).toContain('### A narrow slot')
    expect(body).toContain('### A small square slot')
    expect(body).toContain('step `Fit` of the topic `image-filters`')
    expect(body).toMatch(/Do not crop or stretch/)
  })

  it('says when the outline step must not run and that it keeps the inner colors', () => {
    const body = sectionOf(pixellab, 'Small sprites')
    expect(body).toContain('### The outline')
    expect(body).toMatch(/Do not run an outline step on a slot that is narrower than 8 pixels/)
    expect(body).toMatch(/changes no visible pixel/)
  })
})

/**
 * Runs the task of the `Fit` block on the images of `inputs`. Gives the result of `eachImage`.
 */
const fitOf = async (
  inputs: readonly Uint8Array[],
  props: { width?: number; height?: number; outline?: string },
): Promise<{ image?: Uint8Array; drop?: string; notes?: Record<string, unknown> }[]> => {
  const block = blocksOf(sectionOf(filters, 'A fit step')).find((item) => item.language === 'ts')
  expect(block, 'the ts block of the section A fit step').toBeDefined()
  const { outputText } = ts.transpileModule(block?.text ?? '', {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  })
  const exports: { default?: { changed: (props: object, context: object) => Promise<unknown> } } = {}
  const load = runInThisContext(`(exports, require) => {${outputText}}`) as (
    target: object,
    require: (name: string) => object,
  ) => void
  load(exports, (name) => (name === 'fast-png' ? { decode, encode } : { task: (handler: unknown) => handler }))
  let results: { image?: Uint8Array; drop?: string; notes?: Record<string, unknown> }[] = []
  const eachImage = (items: readonly { image: Uint8Array }[], fn: (image: Uint8Array) => unknown) => {
    results = items.map((item) => fn(item.image) as (typeof results)[number])
    return Promise.resolve(items)
  }
  await exports.default?.changed(
    { images: inputs.map((image) => ({ image, notes: {} })), target: 'cmp_1', ...props },
    { eachImage },
  )
  return results
}

/**
 * A PNG from rows of text: `.` is transparent, `r` is red, `g` is green, and `b` is blue.
 */
const png = (rows: readonly string[]): Uint8Array => {
  const colors: Record<string, number[]> = { r: [255, 0, 0, 255], g: [0, 255, 0, 255], b: [0, 0, 255, 255] }
  const data = new Uint8Array(rows[0].length * rows.length * 4)
  rows.forEach((row, y) => {
    row.split('').forEach((letter, x) => {
      if (letter !== '.') {
        data.set(colors[letter], (y * row.length + x) * 4)
      }
    })
  })
  return encode({ width: rows[0].length, height: rows.length, data, channels: 4, depth: 8 })
}

/**
 * The rows of text of a PNG. An outline pixel (white) is `o`.
 */
const rowsOf = (bytes: Uint8Array | undefined): string[] => {
  const { width, height, data } = decode(bytes ?? new Uint8Array())
  const names: Record<string, string> = { '255,0,0': 'r', '0,255,0': 'g', '0,0,255': 'b', '255,255,255': 'o' }
  return Array.from({ length: height }, (_row, y) =>
    Array.from({ length: width }, (_cell, x) => {
      const at = (y * width + x) * 4
      return data[at + 3] === 0 ? '.' : (names[`${data[at]},${data[at + 1]},${data[at + 2]}`] ?? '?')
    }).join(''),
  )
}

const THIN = ['........', '...rr...', '...gg...', '...bb...', '...rr...', '........']

describe('the Fit block', () => {
  it('trims the empty margin and puts the subject in the middle of the slot', async () => {
    const [result] = await fitOf([png(THIN)], { width: 4, height: 6 })
    expect(rowsOf(result.image)).toEqual(['....', '.rr.', '.gg.', '.bb.', '.rr.', '....'])
    expect(result.drop).toBeUndefined()
  })

  it('never crops or scales the subject: it drops an image that does not fit', async () => {
    const [result] = await fitOf([png(THIN)], { width: 1, height: 16 })
    expect(result.image).toBeUndefined()
    expect(result.drop).toContain('2 by 4')
    expect(result.drop).toContain('1 by 16')
  })

  it('drops an image with no visible pixel', async () => {
    const [result] = await fitOf([png(['....', '....'])], { width: 4, height: 4 })
    expect(result.drop).toContain('no visible pixel')
  })

  it('draws the outline on transparent pixels only and keeps each inner color', async () => {
    const [result] = await fitOf([png(THIN)], { width: 6, height: 8, outline: '#ffffff' })
    expect(rowsOf(result.image)).toEqual([
      '......',
      '..oo..',
      '.orro.',
      '.oggo.',
      '.obbo.',
      '.orro.',
      '..oo..',
      '......',
    ])
  })

  it('counts the two columns of the outline: a subject that is 2 wide does not fit 3 columns', async () => {
    const [result] = await fitOf([png(THIN)], { width: 3, height: 8, outline: '#ffffff' })
    expect(result.drop).toContain('4 by 6')
  })
})
