import { imageSize } from 'image-size'
import { SVG } from 'image-size/types/svg'
import { describe, expect, it } from 'vitest'

import { contentHash } from './content-hash.js'
import { describeBytes } from './describe-bytes.js'
import {
  BMP_WIDTH_0,
  RING,
  RING2,
  RING2_HASH,
  RING_HASH,
  SVG_NO_SIZE,
  SVG_SIZED,
  TGA_BYTES,
  gif,
  jpeg,
  webp,
} from './test/bytes.js'

const text = (value: string) => new TextEncoder().encode(value)

describe('the library of the picture size', () => {
  it('gives the size of RING', () => {
    expect(imageSize(RING)).toMatchObject({ type: 'png', width: 2, height: 2 })
  })

  it('gives SVG.validate', () => {
    expect(SVG.validate(SVG_NO_SIZE)).toBe(true)
    expect(SVG.validate(text('abc'))).toBe(false)
  })

  it('finds the fixtures of the odd cases', () => {
    expect(imageSize(TGA_BYTES).type).toBe('tga')
    expect(imageSize(BMP_WIDTH_0).type).toBe('bmp')
    expect(() => imageSize(text('abc'))).toThrow(RangeError)
    expect(imageSize(jpeg(30, 20, 6))).toMatchObject({ type: 'jpg', width: 30, height: 20, orientation: 6 })
  })
})

describe('contentHash', () => {
  it('gives the hash of RING and RING2', () => {
    expect(contentHash(RING)).toBe(RING_HASH)
    expect(contentHash(RING2)).toBe(RING2_HASH)
  })
})

describe('describeBytes of an image', () => {
  it.each([
    ['png', RING, 'image/png', 2, 2],
    ['jpeg', jpeg(30, 20), 'image/jpeg', 30, 20],
    ['gif', gif(7, 5), 'image/gif', 7, 5],
    ['webp', webp(9, 4), 'image/webp', 9, 4],
    ['svg', SVG_SIZED, 'image/svg+xml', 30, 20],
  ])('finds %s', (_name, data, mediaType, width, height) => {
    expect(describeBytes(data)).toEqual({ mediaType, size: data.length, width, height })
  })

  it('finds an SVG with no size', () => {
    expect(describeBytes(SVG_NO_SIZE)).toEqual({ mediaType: 'image/svg+xml', size: SVG_NO_SIZE.length })
  })

  it.each([
    ['a width of 0', gif(0, 5)],
    ['a height of 0', gif(5, 0)],
  ])('gives no size for an image with %s', (_name, data) => {
    expect(describeBytes(data)).toEqual({ mediaType: 'image/gif', size: data.length })
  })

  it('does not swap the size of a JPEG for its orientation', () => {
    expect(describeBytes(jpeg(30, 20, 6))).toMatchObject({ mediaType: 'image/jpeg', width: 30, height: 20 })
  })

  it('takes the media type of an image from the bytes, not from the writer or the extension', () => {
    expect(describeBytes(RING, { mediaType: 'image/jpeg', extension: '.gif' }).mediaType).toBe('image/png')
  })
})

describe('describeBytes of an image with a wrong signature', () => {
  const changed = (data: Uint8Array, index: number) => {
    const copy = new Uint8Array(data)
    copy[index] = (copy[index] ?? 0) ^ 0xff
    return copy
  }

  const signatures: [string, string, Uint8Array, number[]][] = [
    ['png', 'image/png', RING, [0, 1, 2, 3, 4, 5, 6, 7]],
    ['jpeg', 'image/jpeg', jpeg(30, 20), [0, 1, 2]],
    ['gif', 'image/gif', gif(7, 5), [0, 1, 2, 3, 4, 5]],
    ['webp', 'image/webp', webp(9, 4), [0, 1, 2, 3, 8, 9, 10, 11]],
  ]

  it.each(
    signatures.flatMap(([name, mediaType, data, indexes]) =>
      indexes.map((index) => [name, index, mediaType, data] as const),
    ),
  )('does not find %s when the byte %i is wrong', (_name, index, mediaType, data) => {
    const entry = describeBytes(changed(data, index))
    expect(entry.mediaType).not.toBe(mediaType)
    expect(entry).toEqual({ mediaType: 'application/octet-stream', size: data.length })
  })
})

describe('describeBytes of other bytes', () => {
  it('gives application/octet-stream for text in a file with the extension png', () => {
    expect(describeBytes(text('hello'), { extension: '.png' })).toEqual({
      mediaType: 'application/octet-stream',
      size: 5,
    })
  })

  it('gives application/octet-stream for the three bytes abc', () => {
    expect(describeBytes(text('abc'))).toEqual({ mediaType: 'application/octet-stream', size: 3 })
  })

  it('gives no size for bytes that the library finds as tga', () => {
    expect(describeBytes(TGA_BYTES)).toEqual({ mediaType: 'application/octet-stream', size: TGA_BYTES.length })
  })

  it('gives no size and application/octet-stream for a BMP', () => {
    expect(describeBytes(BMP_WIDTH_0)).toEqual({ mediaType: 'application/octet-stream', size: BMP_WIDTH_0.length })
  })

  it('normalizes the media type of the writer', () => {
    expect(describeBytes(text('RIFF'), { mediaType: 'Audio/WAV' })).toEqual({ mediaType: 'audio/wav', size: 4 })
  })

  it('does not take a media type of an image from the writer for bytes that are not an image', () => {
    expect(describeBytes(text('hello'), { mediaType: 'image/png' }).mediaType).toBe('application/octet-stream')
  })

  it.each(['image/png', 'image/jpeg', 'image/gif', 'image/webp', 'image/svg+xml'])(
    'does not take the media type %s from the writer for text',
    (mediaType) => {
      expect(describeBytes(text('hello'), { mediaType })).toEqual({ mediaType: 'application/octet-stream', size: 5 })
    },
  )

  it('ignores a media type of the writer that is not valid', () => {
    expect(describeBytes(text('hello'), { mediaType: 'wav', extension: '.wav' }).mediaType).toBe('audio/wav')
  })

  it.each([
    ['.wav', 'audio/wav'],
    ['.ogg', 'audio/ogg'],
    ['.mp3', 'audio/mpeg'],
    ['.OGG', 'audio/ogg'],
    ['.txt', 'application/octet-stream'],
  ])('takes the media type of the extension %s', (extension, mediaType) => {
    expect(describeBytes(text('hello'), { extension }).mediaType).toBe(mediaType)
  })

  it('prefers the media type of the writer over the extension', () => {
    expect(describeBytes(text('hello'), { mediaType: 'audio/flac', extension: '.ogg' }).mediaType).toBe('audio/flac')
  })
})
