// @vitest-environment node
/**
 * Tests the audio files of the tests. The longest test makes a 3.5 MB OGG file (about 5 s). The test timeout is 60 s.
 */
import { mkdtemp, readFile, readdir, rm, stat } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { describe, expect, it, vi } from 'vitest'
import { makeAudioFile, writeAudioFiles } from './audio-files.js'

vi.setConfig({ testTimeout: 60_000, hookTimeout: 10_000 })

const text = (bytes: Uint8Array, start: number, end: number) =>
  Buffer.from(bytes.subarray(start, end)).toString('latin1')

describe('makeAudioFile', () => {
  it.each([1_600_000, 3_500_000])('makes an OGG file of at least %i bytes', async (target) => {
    const bytes = await makeAudioFile('ogg', target)
    expect(bytes.length).toBeGreaterThanOrEqual(target)
    expect(text(bytes, 0, 4)).toBe('OggS')
  })

  it('makes an MP3 file that starts with ID3 or a layer III frame', async () => {
    const bytes = await makeAudioFile('mp3', 1000)
    expect(bytes.length).toBeGreaterThanOrEqual(1000)
    const id3 = text(bytes, 0, 3) === 'ID3'
    const frame = Buffer.from(bytes).readUInt8(0) === 0xff && (Buffer.from(bytes).readUInt8(1) & 0xe6) === 0xe2
    expect(id3 || frame).toBe(true)
  })

  it('makes a WAV file with RIFF and WAVE', async () => {
    const bytes = await makeAudioFile('wav', 5000)
    expect(bytes.length).toBeGreaterThanOrEqual(5000)
    expect(text(bytes, 0, 4)).toBe('RIFF')
    expect(text(bytes, 8, 12)).toBe('WAVE')
  })

  it.each(['ogg', 'mp3', 'wav'] as const)('gives the same %s bytes for the same arguments', async (kind) => {
    const first = await makeAudioFile(kind, 20_000)
    const second = await makeAudioFile(kind, 20_000)
    expect(Buffer.from(first).equals(Buffer.from(second))).toBe(true)
  })
})

describe('writeAudioFiles', () => {
  it('writes the five files of the guide', async () => {
    const folder = await mkdtemp(join(tmpdir(), 'wishem-audio-'))
    try {
      await writeAudioFiles(folder)
      expect((await readdir(folder)).sort()).toEqual(['battle.ogg', 'coin.wav', 'step.mp3', 'theme.ogg', 'x.ogg'])
      expect((await stat(join(folder, 'theme.ogg'))).size).toBeGreaterThanOrEqual(1_600_000)
      expect((await stat(join(folder, 'battle.ogg'))).size).toBeGreaterThanOrEqual(3_500_000)
      expect(text(await readFile(join(folder, 'x.ogg')), 1, 4)).toBe('PNG')
    } finally {
      await rm(folder, { recursive: true, force: true })
    }
  })
})
