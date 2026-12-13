import { mkdir, mkdtemp, readdir, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import type { HResult } from './measure.js'
import { buildResult, hashFile, writeOutput } from './result.js'
import { solidImage } from './test-images.js'

const h: HResult = {
  slots: [],
  set: { sameScale: 1, sameColour: 1, spread: { colours: 0, meanL: 0, coverage: 0, fill: 0, contrast: 0, mean: 0 } },
  floors: { pass: true, failed: {} },
  h: 91.4,
}

const PIN = {
  trial: 'asset-trial-1',
  tag: 'wishem/trial/asset-trial-1',
  commit: 'a'.repeat(40),
  sha256: 'b'.repeat(64),
}

const build = (pin?: typeof PIN | null) =>
  buildResult({
    judgeVersion: 'h1-aaaaaaaaaaaa',
    input: { set: ['a.png'], manifest: 'asset-slots.json', brief: 'brief.json', sha256: { 'a.png': 'x' } },
    ignored: ['extra.png'],
    h,
    ...(pin === undefined ? {} : { pin }),
  })

let folder = ''
beforeEach(async () => {
  folder = await mkdtemp(join(tmpdir(), 'art-judge-result-'))
})
afterEach(async () => {
  await rm(folder, { recursive: true, force: true })
})

describe('buildResult', () => {
  it('has the keys in the fixed order', () => {
    expect(Object.keys(build())).toEqual([
      'judgeVersion',
      'input',
      'pin',
      'ignored',
      'slots',
      'set',
      'floors',
      'totals',
      's',
    ])
    expect(Object.keys(build().input)).toEqual(['set', 'manifest', 'brief', 'sha256'])
  })

  it('has pin null with no pin, and the pin when it is given', () => {
    expect(build().pin).toBeNull()
    expect(build(PIN).pin).toEqual(PIN)
    expect(Object.keys(build(PIN))[2]).toBe('pin')
  })

  it('has the Part H total and no Part S', () => {
    const result = build()
    expect(result.totals).toEqual({ h: 91.4, s: null, rating: null })
    expect(Object.keys(result.totals)).toEqual(['h', 's', 'rating'])
    expect(result.s).toBeNull()
  })

  it('has no time and no absolute path', () => {
    const text = JSON.stringify(build())
    expect(text).not.toMatch(/\d{4}-\d{2}-\d{2}T/)
    expect(text).not.toContain('/')
  })
})

describe('hashFile', () => {
  it('gives the sha256 of the bytes', async () => {
    const file = join(folder, 'x.txt')
    await writeFile(file, 'abc')
    expect(await hashFile(file)).toBe('ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad')
  })
})

describe('writeOutput', () => {
  it('writes result.json and sheet.png in a new folder and leaves no temporary file', async () => {
    const out = join(folder, 'deep', 'out')
    await writeOutput(out, build(), solidImage(2, 2, '#1a1c2c'))
    expect((await readdir(out)).sort()).toEqual(['result.json', 'sheet.png'])
    const text = await readFile(join(out, 'result.json'), 'utf8')
    expect(JSON.parse(text)).toEqual(build())
    expect(text.endsWith('\n')).toBe(true)
  })

  it('replaces the files of an earlier run', async () => {
    await mkdir(folder, { recursive: true })
    await writeFile(join(folder, 'result.json'), 'old')
    await writeOutput(folder, build(), solidImage(2, 2, '#1a1c2c'))
    expect(await readFile(join(folder, 'result.json'), 'utf8')).toContain('"judgeVersion"')
  })
})
