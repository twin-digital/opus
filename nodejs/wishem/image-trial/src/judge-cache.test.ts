import { mkdtemp, readdir, readFile, rm, stat, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import type { JudgeResult } from '@thrashplay/wishem-image-pipeline/node'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { createJudgeCache } from './judge-cache.js'

const request = (over: Partial<{ model: string; system: string; text: string; images: Uint8Array[] }> = {}) => ({
  model: 'm',
  system: 'system',
  text: 'Slot: a.',
  images: [new Uint8Array([1, 2, 3])],
  ...over,
})

const result: JudgeResult = {
  score: 70,
  spread: 2,
  notes: ['A note.'],
  held: false,
  refused: 0,
  tokens: 12,
  judge: 'j3/m/c/5/mark',
  rawRefused: [],
}

let folder: string

beforeEach(async () => {
  folder = await mkdtemp(join(tmpdir(), 'judge-cache-'))
})

afterEach(async () => {
  await rm(folder, { recursive: true, force: true })
})

describe('createJudgeCache', () => {
  it('gives another key for another picture, text, system, model, or judge version', () => {
    const cache = createJudgeCache(folder)
    const base = cache.keyOf(request(), 'j1')
    expect(cache.keyOf(request(), 'j1')).toBe(base)
    const others = [
      cache.keyOf(request({ images: [new Uint8Array([1, 2, 4])] }), 'j1'),
      cache.keyOf(request({ text: 'Slot: b.' }), 'j1'),
      cache.keyOf(request({ system: 'other' }), 'j1'),
      cache.keyOf(request({ model: 'n' }), 'j1'),
      cache.keyOf(request(), 'j2'),
    ]
    expect(new Set([base, ...others]).size).toBe(6)
    expect(base).toMatch(/^[0-9a-f]{64}$/)
  })

  it('keeps a result on disk in a private file, and reads it with a new cache', async () => {
    const key = createJudgeCache(folder).keyOf(request(), 'j1')
    await createJudgeCache(folder).put(key, result)
    expect(await readdir(folder)).toEqual([`${key}.json`])
    expect((await stat(join(folder, `${key}.json`))).mode & 0o777).toBe(0o600)
    expect(await createJudgeCache(folder).get(key)).toEqual(result)
  })

  it('gives nothing for a key with no file and for a file that is not a result', async () => {
    const cache = createJudgeCache(folder)
    expect(await cache.get('f'.repeat(64))).toBeUndefined()
    await writeFile(join(folder, `${'a'.repeat(64)}.json`), '{"score": "high"}')
    expect(await cache.get('a'.repeat(64))).toBeUndefined()
    await writeFile(join(folder, `${'b'.repeat(64)}.json`), 'not json')
    expect(await cache.get('b'.repeat(64))).toBeUndefined()
  })

  it('does not write the marks of a cached result', async () => {
    const cache = createJudgeCache(folder)
    const key = cache.keyOf(request(), 'j1')
    await cache.put(key, { ...result, cached: true, tokens: 0 })
    const text = await readFile(join(folder, `${key}.json`), 'utf8')
    expect(text).not.toContain('cached')
  })
})

describe('createJudgeCache with two writes of one key', () => {
  it('keeps one file and no temporary file', async () => {
    const cache = createJudgeCache(folder)
    const key = cache.keyOf(request(), 'j1')
    await Promise.all([cache.put(key, result), cache.put(key, result), cache.put(key, result)])
    expect(await readdir(folder)).toEqual([`${key}.json`])
  })
})
