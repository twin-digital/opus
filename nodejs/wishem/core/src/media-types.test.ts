import { describe, expect, it } from 'vitest'
import {
  acceptsMediaType,
  AUDIO_MEDIA_TYPES,
  audioMediaTypeOf,
  coversMediaType,
  isBytesHash,
  isMediaTypePattern,
} from './media-types.js'

const HASH = 'sha256-e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855'

describe('isBytesHash', () => {
  it('accepts a hash in lowercase', () => {
    expect(isBytesHash(HASH)).toBe(true)
  })

  it('refuses a hash in uppercase', () => {
    expect(isBytesHash(HASH.toUpperCase())).toBe(false)
    expect(isBytesHash(`sha256-${HASH.slice(7).toUpperCase()}`)).toBe(false)
  })

  it('refuses a hash of 8 digits', () => {
    expect(isBytesHash('sha256-e3b0c442')).toBe(false)
  })

  it('refuses a hash of 65 digits', () => {
    expect(isBytesHash(`${HASH}0`)).toBe(false)
  })

  it('refuses 64 digits with no prefix', () => {
    expect(isBytesHash(HASH.slice(7))).toBe(false)
  })

  it('refuses a digit that is not hexadecimal', () => {
    expect(isBytesHash(`sha256-g${HASH.slice(8)}`)).toBe(false)
  })

  it('refuses a text around the hash', () => {
    expect(isBytesHash(` ${HASH}`)).toBe(false)
    expect(isBytesHash(`${HASH}\n`)).toBe(false)
  })

  it('refuses a number and other values', () => {
    expect(isBytesHash(42)).toBe(false)
    expect(isBytesHash(undefined)).toBe(false)
    expect(isBytesHash(null)).toBe(false)
    expect(isBytesHash([HASH])).toBe(false)
  })
})

describe('isMediaTypePattern', () => {
  it.each(['image/png', 'image/*', '*/*', 'image/svg+xml', 'application/vnd.api+json', 'audio/x-wav'])(
    'accepts %s',
    (value) => {
      expect(isMediaTypePattern(value)).toBe(true)
    },
  )

  it.each(['a/b', '3/4', 'audio/3gpp', 'image/x!y', 'a/b+c'])('accepts the short or special name %s', (value) => {
    expect(isMediaTypePattern(value)).toBe(true)
  })

  it.each(['image', '*/png', 'Image/PNG', 'image/', '/png', 'image/png/x', 'image/p ng', '', 'image/*+xml', '*'])(
    'refuses %j',
    (value) => {
      expect(isMediaTypePattern(value)).toBe(false)
    },
  )

  it('refuses a value that is not a string', () => {
    expect(isMediaTypePattern(1)).toBe(false)
    expect(isMediaTypePattern(undefined)).toBe(false)
    expect(isMediaTypePattern(['image/png'])).toBe(false)
  })
})

describe('acceptsMediaType', () => {
  it('accepts each image with image/*', () => {
    expect(acceptsMediaType(['image/*'], 'image/png')).toBe(true)
    expect(acceptsMediaType(['image/*'], 'audio/ogg')).toBe(false)
  })

  it('accepts each media type with */*', () => {
    expect(acceptsMediaType(['*/*'], 'image/png')).toBe(true)
    expect(acceptsMediaType(['*/*'], 'audio/ogg')).toBe(true)
  })

  it('accepts one media type', () => {
    expect(acceptsMediaType(['image/png'], 'image/png')).toBe(true)
    expect(acceptsMediaType(['image/png'], 'image/jpeg')).toBe(false)
  })

  it('accepts when one item of the list matches', () => {
    expect(acceptsMediaType(['audio/ogg', 'image/png'], 'image/png')).toBe(true)
    expect(acceptsMediaType(['audio/ogg', 'image/png'], 'video/mp4')).toBe(false)
  })

  it('accepts nothing for an empty list', () => {
    expect(acceptsMediaType([], 'image/png')).toBe(false)
  })

  it('accepts no media type with uppercase letters or parameters', () => {
    expect(acceptsMediaType(['image/*'], 'Image/PNG')).toBe(false)
    expect(acceptsMediaType(['image/png'], 'image/png; charset=utf-8')).toBe(false)
    expect(acceptsMediaType(['*/*'], 'Image/PNG')).toBe(false)
    expect(acceptsMediaType(['*/*'], 'image/png; charset=utf-8')).toBe(false)
  })

  it('does not match a part of a type name', () => {
    expect(acceptsMediaType(['image/*'], 'imagery/png')).toBe(false)
    expect(acceptsMediaType(['image/png'], 'image/png2')).toBe(false)
  })

  it('refuses a media type of the wrong form', () => {
    expect(acceptsMediaType(['*/*'], 'image')).toBe(false)
    expect(acceptsMediaType(['*/*'], '')).toBe(false)
    expect(acceptsMediaType(['*/*'], ' image/png')).toBe(false)
    expect(acceptsMediaType(['*/*'], 'image/png ')).toBe(false)
  })
})

describe('coversMediaType', () => {
  it('covers each pattern with */*', () => {
    expect(coversMediaType(['*/*'], '*/*')).toBe(true)
    expect(coversMediaType(['*/*'], 'image/*')).toBe(true)
    expect(coversMediaType(['*/*'], 'image/png')).toBe(true)
  })

  it('covers a type and a subtype with type/*', () => {
    expect(coversMediaType(['image/*'], 'image/*')).toBe(true)
    expect(coversMediaType(['image/*'], 'image/png')).toBe(true)
    expect(coversMediaType(['image/*'], 'audio/ogg')).toBe(false)
    expect(coversMediaType(['image/*'], '*/*')).toBe(false)
  })

  it('covers only itself with type/subtype', () => {
    expect(coversMediaType(['image/png'], 'image/png')).toBe(true)
    expect(coversMediaType(['image/png'], 'image/*')).toBe(false)
    expect(coversMediaType(['image/png'], 'image/jpeg')).toBe(false)
    expect(coversMediaType(['image/png'], '*/*')).toBe(false)
  })

  it('covers a pattern when one item of the list covers it', () => {
    expect(coversMediaType(['audio/*', 'image/png'], 'image/png')).toBe(true)
    expect(coversMediaType(['audio/*', 'image/png'], 'image/jpeg')).toBe(false)
  })

  it('covers nothing with an empty list', () => {
    expect(coversMediaType([], 'image/png')).toBe(false)
  })
})

const ascii = (text: string) => Array.from(text, (char) => char.charCodeAt(0))
const head = (...bytes: number[]) => Uint8Array.from(bytes)
const riff = (kind: string) => head(...ascii('RIFF'), 1, 2, 3, 4, ...ascii(kind))

describe('AUDIO_MEDIA_TYPES', () => {
  it('lists the three audio media types', () => {
    expect(AUDIO_MEDIA_TYPES).toEqual(['audio/ogg', 'audio/mpeg', 'audio/wav'])
  })
})

describe('audioMediaTypeOf', () => {
  it('gives audio/ogg for OggS', () => {
    expect(audioMediaTypeOf(head(...ascii('OggS'), 0, 2))).toBe('audio/ogg')
  })

  it('gives audio/wav for RIFF, 4 bytes, and WAVE', () => {
    expect(audioMediaTypeOf(riff('WAVE'))).toBe('audio/wav')
  })

  it('gives audio/mpeg for ID3', () => {
    expect(audioMediaTypeOf(head(...ascii('ID3'), 4, 0))).toBe('audio/mpeg')
  })

  it.each([
    [0xfb, 'MPEG 1 layer III'],
    [0xf3, 'MPEG 2 layer III'],
    [0xe3, 'MPEG 2.5 layer III'],
    [0xfa, 'MPEG 1 layer III with the protection bit'],
  ])('gives audio/mpeg for FF %s (%s)', (second) => {
    expect(audioMediaTypeOf(head(0xff, second, 0x90, 0x00))).toBe('audio/mpeg')
  })

  it.each([
    ['RIFF, 4 bytes, and AVI ', riff('AVI ')],
    ['FF FE (layer I)', head(0xff, 0xfe)],
    ['FF EA (the reserved version 01)', head(0xff, 0xea)],
    ['Ogg', head(...ascii('Ogg'))],
    ['FF F9 (layer 00)', head(0xff, 0xf9)],
    ['FF 7B (no frame sync)', head(0xff, 0x7b)],
    ['ID', head(...ascii('ID'))],
    ['RIFF and WAVE at byte 4', head(...ascii('RIFFWAVE'), 0, 0, 0, 0)],
    ['a short RIFF', head(...ascii('RIFF'), 1, 2, 3, 4, ...ascii('WAV'))],
    ['FF alone', head(0xff)],
  ])('gives undefined for %s', (_name, bytes) => {
    expect(audioMediaTypeOf(bytes)).toBeUndefined()
  })

  it('gives undefined for the head of a JPEG', () => {
    expect(audioMediaTypeOf(head(0xff, 0xd8, 0xff, 0xe0, 0, 0x10, ...ascii('JFIF')))).toBeUndefined()
  })

  it('gives undefined for an empty head', () => {
    expect(audioMediaTypeOf(new Uint8Array())).toBeUndefined()
  })

  it('reads only the first 12 bytes', () => {
    expect(audioMediaTypeOf(head(...ascii('OggS'), ...new Array<number>(100).fill(7)))).toBe('audio/ogg')
  })
})
