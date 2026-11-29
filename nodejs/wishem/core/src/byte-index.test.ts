import { createHub } from '@thrashplay/wishem-hub'
import { describe, expect, it } from 'vitest'
import { byteIndexInputs, bytesProblems, createByteIndex, normalizeMediaType } from './byte-index.js'
import type { ByteEntry, ByteIndexPart } from './byte-index.js'
import { ModelError } from './errors.js'
import type { Model } from './model.js'

const H1 = 'sha256-e10544b438d900eec0fafef3aac64a68857cd189e4ba24d0a84985931bcdd228'
const H2 = 'sha256-41ac191451363711c1db22216e91eed834d33e80357885581766ab2ffc2007d0'
const H3 = 'sha256-ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad'
const RING: ByteEntry = { mediaType: 'image/png', size: 75, width: 2, height: 2 }
const RING2: ByteEntry = { mediaType: 'image/png', size: 70, width: 3, height: 1 }

const start = (entries?: ByteIndexPart, id = 'bytes') => {
  const hub = createHub({ subsystems: [createByteIndex({ id, entries })] })
  const form = hub.attach({ id: 'form', kind: 'input' })
  hub.start()
  return { hub, form, inputs: byteIndexInputs(id), part: () => hub.read()[id] as ByteIndexPart }
}

describe('normalizeMediaType', () => {
  it.each([
    ['Image/PNG; x=1', 'image/png'],
    ['image/png', 'image/png'],
    ['  Audio/WAV  ', 'audio/wav'],
    ['image/svg+xml', 'image/svg+xml'],
    ['image/png;', 'image/png'],
    ['png', undefined],
    ['image/', undefined],
    ['/png', undefined],
    ['', undefined],
    ['image/png/x', undefined],
  ])('gives %j for %j', (text, expected) => {
    expect(normalizeMediaType(text)).toBe(expected)
  })
})

describe('createByteIndex', () => {
  it('holds one first entry with only the four keys', () => {
    const { part } = start({ [H1]: RING })
    expect(part()).toEqual({ [H1]: RING })
    expect(Object.keys(part()[H1] ?? {})).toEqual(['mediaType', 'size', 'width', 'height'])
  })

  it('has an empty part with no first entries', () => {
    expect(start(undefined, 'product-bytes').part()).toEqual({})
  })

  it('does not make a byte index with a hash in uppercase', () => {
    let error: unknown
    try {
      createByteIndex({ id: 'bytes', entries: { [H1.toUpperCase()]: RING } })
    } catch (thrown) {
      error = thrown
    }
    expect(error).toBeInstanceOf(ModelError)
    expect((error as ModelError).problems[0]?.message).toContain('is not "sha256-" and 64 hexadecimal digits')
  })

  it('does not make a byte index with a first entry that is not correct', () => {
    expect(() => createByteIndex({ id: 'bytes', entries: { [H1]: { mediaType: 'png', size: 1 } } })).toThrow(ModelError)
  })

  it('freezes the part and each entry', () => {
    const { part } = start({ [H1]: RING })
    expect(Object.isFrozen(part())).toBe(true)
    expect(Object.isFrozen(part()[H1])).toBe(true)
  })

  it('adds an entry and keeps the other entry as the same object', async () => {
    const { form, inputs, part } = start({ [H1]: RING })
    const before = part()[H1]
    const result = await form.submit(inputs.add({ hash: H2, ...RING2 }))
    expect(result).toMatchObject({ ok: true })
    expect(part()).toEqual({ [H1]: RING, [H2]: RING2 })
    expect(part()[H1]).toBe(before)
    expect(Object.isFrozen(part())).toBe(true)
    expect(Object.isFrozen(part()[H2])).toBe(true)
  })

  it('adds bytes with no picture size as an entry with two keys', async () => {
    const { form, inputs, part } = start()
    await form.submit(inputs.add({ hash: H3, mediaType: 'audio/wav', size: 44 }))
    expect(part()[H3]).toEqual({ mediaType: 'audio/wav', size: 44 })
    expect(Object.keys(part()[H3] ?? {})).toEqual(['mediaType', 'size'])
  })

  it('keeps only the four keys of an entry', async () => {
    const { form, part } = start()
    await form.submit({ type: 'bytes/add', payload: { hash: H1, ...RING, extra: 'x' } })
    expect(Object.keys(part()[H1] ?? {}).sort()).toEqual(['height', 'mediaType', 'size', 'width'])
  })

  it('accepts the same entry again and keeps the same part object', async () => {
    const { form, inputs, part } = start({ [H1]: RING })
    const before = part()
    expect(await form.submit(inputs.add({ hash: H1, ...RING }))).toMatchObject({ ok: true })
    expect(part()).toBe(before)
  })

  it('refuses a different entry for a hash and names the hash', async () => {
    const { form, inputs, part } = start({ [H1]: RING })
    const before = part()
    const result = await form.submit(inputs.add({ hash: H1, ...RING, size: 76 }))
    expect(result).toEqual({
      ok: false,
      reason: 'invalid',
      problems: [
        { message: `The byte index "bytes" has the bytes "${H1}" with a different entry`, path: ['payload', 'hash'] },
      ],
    })
    expect(part()).toBe(before)
  })

  it('refuses an input type that is not add', async () => {
    const { form } = start()
    expect(await form.submit({ type: 'bytes/other', payload: {} })).toMatchObject({ ok: false })
  })

  const refused = async (payload: unknown) => {
    const { form, part } = start()
    const result = await form.submit({ type: 'bytes/add', payload })
    expect(part()).toEqual({})
    return result.ok ? [] : result.problems
  }

  it('refuses a media type with a parameter', async () => {
    expect(await refused({ hash: H1, ...RING, mediaType: 'image/png; x=1' })).toEqual([
      {
        message: 'The media type "image/png; x=1" is not "<type>/<subtype>" in lowercase with no parameters',
        path: ['payload', 'mediaType'],
      },
    ])
  })

  it('refuses a width with no height', async () => {
    expect(await refused({ hash: H1, mediaType: 'image/png', size: 75, width: 2 })).toEqual([
      { message: 'The entry has a width and no height', path: ['payload', 'height'] },
    ])
  })

  it('refuses a height with no width', async () => {
    expect(await refused({ hash: H1, mediaType: 'image/png', size: 75, height: 2 })).toEqual([
      { message: 'The entry has a height and no width', path: ['payload', 'width'] },
    ])
  })

  it('refuses a size that is not an integer', async () => {
    expect(await refused({ hash: H1, mediaType: 'image/png', size: 1.5 })).toEqual([
      { message: 'The size 1.5 is not an integer of 0 or more', path: ['payload', 'size'] },
    ])
  })

  it('refuses a hash in uppercase, a negative size, and a width and a height that are not positive', async () => {
    const hash = H1.toUpperCase()
    expect(await refused({ hash, mediaType: 'image/png', size: -1, width: 0, height: 1.5 })).toEqual([
      {
        message: `The hash "${hash}" is not "sha256-" and 64 hexadecimal digits in lowercase`,
        path: ['payload', 'hash'],
      },
      { message: 'The size -1 is not an integer of 0 or more', path: ['payload', 'size'] },
      { message: 'The width 0 is not a positive integer', path: ['payload', 'width'] },
      { message: 'The height 1.5 is not a positive integer', path: ['payload', 'height'] },
    ])
  })

  it('refuses a payload that is not an object', async () => {
    expect(await refused('x')).toEqual([{ message: 'The payload is not an object', path: ['payload'] }])
  })
})

const CT = 'ct_44444444-5555-4666-8777-888888888888'
const BYTES = 'fld_66666666-7777-4888-8999-aaaaaaaaaaaa'
const TEXT = 'fld_77777777-8888-4999-8aaa-bbbbbbbbbbbb'
const A1 = 'a_5f0e1d2c-3b4a-4c5d-9e8f-7a6b5c4d3e2f'
const E1 = 'e_c0d5e6f1-7a82-4b93-a104-5d6e7f8091a2'
const C1 = 'c_9d8c7b6a-5f4e-4d3c-8b2a-1f0e9d8c7b6a'
const C2 = 'c_0e9d8c7b-6a5f-4e4d-9c3b-2a1f0e9d8c7b'

const modelWith = (accept: string[], hashes: { asset?: string; entity?: string } = {}): Model => ({
  definitions: [
    {
      id: CT,
      label: 'Image',
      fields: [
        { id: BYTES, label: 'bytes', type: 'bytes', accept },
        { id: TEXT, label: 'name', type: 'string' },
      ],
    },
  ],
  assets: [
    {
      id: A1,
      enabled: true,
      components: [
        {
          id: C1,
          type: CT,
          enabled: true,
          fields: { [TEXT]: 'x', ...(hashes.asset === undefined ? {} : { [BYTES]: hashes.asset }) },
        },
      ],
    },
  ],
  entities: [
    {
      id: E1,
      enabled: true,
      components: [
        { id: C2, type: CT, enabled: true, fields: hashes.entity === undefined ? {} : { [BYTES]: hashes.entity } },
      ],
    },
  ],
})

describe('bytesProblems', () => {
  it('names an asset value with no entry', () => {
    expect(bytesProblems(modelWith(['image/*'], { asset: H3 }), { [H1]: RING }, 'bytes')).toEqual([
      {
        severity: 'error',
        message: `Asset ${A1} has the value "${H3}" for the field "bytes" of "Image", and the byte index "bytes" has no bytes with that hash`,
        path: ['assets', 0, 'components', 0, 'fields', BYTES],
      },
    ])
  })

  it('names an entity value with no entry, with the index ID of the third argument', () => {
    expect(bytesProblems(modelWith(['image/*'], { entity: H3 }), {}, 'product-bytes')).toEqual([
      {
        severity: 'error',
        message: `Entity ${E1} has the value "${H3}" for the field "bytes" of "Image", and the byte index "product-bytes" has no bytes with that hash`,
        path: ['entities', 0, 'components', 0, 'fields', BYTES],
      },
    ])
  })

  it('names a media type that accept does not accept', () => {
    const index = { [H3]: { mediaType: 'audio/wav', size: 44 } }
    expect(bytesProblems(modelWith(['image/*'], { asset: H3 }), index, 'bytes')).toEqual([
      {
        severity: 'error',
        message: `Asset ${A1} has the value "${H3}" for the field "bytes" of "Image", which is bytes of the media type "audio/wav", and the field accepts only "image/*"`,
        path: ['assets', 0, 'components', 0, 'fields', BYTES],
      },
    ])
  })

  it('lists two accept items in the text', () => {
    const index = { [H3]: { mediaType: 'audio/wav', size: 44 } }
    const [problem] = bytesProblems(modelWith(['image/png', 'image/jpeg'], { asset: H3 }), index, 'bytes')
    expect(problem.message).toContain('the field accepts only "image/png", "image/jpeg"')
  })

  it('gives no problem for a value with an entry that accept accepts', () => {
    expect(bytesProblems(modelWith(['image/*'], { asset: H1, entity: H1 }), { [H1]: RING }, 'bytes')).toEqual([])
  })

  it('gives no problem for a model with no bytes value', () => {
    expect(bytesProblems(modelWith(['image/*']), {}, 'bytes')).toEqual([])
  })
})
