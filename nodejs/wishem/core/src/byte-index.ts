import { InputRefusedError } from '@thrashplay/wishem-hub'
import type { Input, InputProblem, ModelSubsystem, RecordedInput } from '@thrashplay/wishem-hub'
import { ModelError } from './errors.js'
import { deepFreeze } from './equality.js'
import { acceptsMediaType, isBytesHash } from './media-types.js'
import type { ComponentOwner, Id, ImageItem, Model, Problem } from './model.js'

export interface ByteEntry {
  /**
   * `<type>/<subtype>` in lowercase with no parameters.
   */
  readonly mediaType: string
  /**
   * The number of bytes.
   */
  readonly size: number
  /**
   * Only for bytes with a known picture size, with `height`.
   */
  readonly width?: number
  readonly height?: number
}

/**
 * The part of a byte index: one entry for each content hash.
 */
export type ByteIndexPart = Readonly<Record<string, ByteEntry>>

export interface AddBytesPayload extends ByteEntry {
  hash: string
}

/**
 * A hash of a `bytes` value, or of the image of an item when `item` is set.
 */
export interface ModelHash {
  list: 'entities' | 'assets'
  ownerIndex: number
  ownerId: Id
  componentIndex: number
  componentId: Id
  fieldId: Id
  fieldLabel: string
  typeLabel: string
  hash: string
  /**
   * The index of the item in an `image-list` value.
   */
  item?: number
}

export interface ByteIndexOptions {
  /**
   * For example `bytes` or `product-bytes`.
   */
  id: string
  /**
   * Default: no entries.
   */
  entries?: ByteIndexPart
}

export interface ByteIndexInputs {
  add(payload: AddBytesPayload): Input
}

const NAME = '[a-z0-9][a-z0-9!#$&^_.+-]*'
const CONCRETE = new RegExp(`^${NAME}/${NAME}$`)

/**
 * `Image/PNG; x=1` gives `image/png`. Gives `undefined` when the text is not `<type>/<subtype>`.
 */
export const normalizeMediaType = (text: string): string | undefined => {
  const semicolon = text.indexOf(';')
  const base = (semicolon < 0 ? text : text.slice(0, semicolon)).trim().toLowerCase()
  return CONCRETE.test(base) ? base : undefined
}

const describeValue = (value: unknown): string =>
  typeof value === 'string' ? `"${value}"`
  : typeof value === 'number' ? String(value)
  : JSON.stringify(value)

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value)

const isPositiveInteger = (value: unknown): value is number => Number.isInteger(value) && (value as number) > 0

/**
 * The problems of one entry. `at` is the path of the entry in the input.
 */
const entryProblems = (hash: unknown, entry: Record<string, unknown>, at: (key: string) => (string | number)[]) => {
  const problems: InputProblem[] = []
  if (!isBytesHash(hash)) {
    problems.push({
      message: `The hash ${describeValue(hash)} is not "sha256-" and 64 hexadecimal digits in lowercase`,
      path: at('hash'),
    })
  }
  const { mediaType, size, width, height } = entry
  if (typeof mediaType !== 'string' || normalizeMediaType(mediaType) !== mediaType) {
    problems.push({
      message: `The media type ${describeValue(mediaType)} is not "<type>/<subtype>" in lowercase with no parameters`,
      path: at('mediaType'),
    })
  }
  if (typeof size !== 'number' || !Number.isInteger(size) || size < 0) {
    problems.push({ message: `The size ${describeValue(size)} is not an integer of 0 or more`, path: at('size') })
  }
  if (width !== undefined && height === undefined) {
    problems.push({ message: 'The entry has a width and no height', path: at('height') })
  } else if (height !== undefined && width === undefined) {
    problems.push({ message: 'The entry has a height and no width', path: at('width') })
  }
  if (width !== undefined && !isPositiveInteger(width)) {
    problems.push({ message: `The width ${describeValue(width)} is not a positive integer`, path: at('width') })
  }
  if (height !== undefined && !isPositiveInteger(height)) {
    problems.push({ message: `The height ${describeValue(height)} is not a positive integer`, path: at('height') })
  }
  return problems
}

/**
 * Keeps only the four keys of an entry.
 */
const toEntry = (entry: Record<string, unknown>): ByteEntry =>
  deepFreeze({
    mediaType: entry.mediaType as string,
    size: entry.size as number,
    ...(entry.width === undefined ? {} : { width: entry.width as number, height: entry.height as number }),
  })

const sameEntry = (a: ByteEntry, b: ByteEntry) =>
  a.mediaType === b.mediaType && a.size === b.size && a.width === b.width && a.height === b.height

/**
 * Throws a `ModelError` when a first entry is not correct.
 */
export const createByteIndex = (options: ByteIndexOptions): ModelSubsystem<ByteIndexPart> => {
  const { id } = options
  const type = `${id}/add`
  const first: Record<string, ByteEntry> = {}
  const problems: Problem[] = []
  for (const [hash, entry] of Object.entries(options.entries ?? {})) {
    const found = entryProblems(hash, entry as unknown as Record<string, unknown>, (key) => [
      'entries',
      hash,
      ...(key === 'hash' ? [] : [key]),
    ])
    problems.push(
      ...found.map(({ message, path }) => ({ severity: 'error' as const, message, path: [...(path ?? [])] })),
    )
    if (found.length === 0) {
      first[hash] = toEntry(entry as unknown as Record<string, unknown>)
    }
  }
  if (problems.length > 0) {
    throw new ModelError(problems)
  }

  return {
    id,
    inputs: [type],
    initial: deepFreeze(first),
    apply: (part: ByteIndexPart, input: RecordedInput): ByteIndexPart => {
      if (input.type !== type) {
        throw new InputRefusedError([
          { message: `The byte index "${id}" does not apply the input type "${input.type}"`, path: ['type'] },
        ])
      }
      if (!isRecord(input.payload)) {
        throw new InputRefusedError([{ message: 'The payload is not an object', path: ['payload'] }])
      }
      const payload = input.payload
      const found = entryProblems(payload.hash, payload, (key) => ['payload', key])
      if (found.length > 0) {
        throw new InputRefusedError(found)
      }
      const hash = payload.hash as string
      const entry = toEntry(payload)
      const existing = Object.hasOwn(part, hash) ? part[hash] : undefined
      if (existing !== undefined) {
        if (sameEntry(existing, entry)) {
          return part
        }
        throw new InputRefusedError([
          {
            message: `The byte index "${id}" has the bytes "${hash}" with a different entry`,
            path: ['payload', 'hash'],
          },
        ])
      }
      return deepFreeze({ ...part, [hash]: entry })
    },
  }
}

/**
 * The functions that make the inputs of a byte index.
 */
export const byteIndexInputs = (id: string): ByteIndexInputs => ({
  add: (payload) => ({ type: `${id}/add`, payload }),
})

/**
 * Each hash of the model, in the order of the owners, the components, the fields, and the items.
 */
export const modelHashes = (model: Model): ModelHash[] => {
  const hashes: ModelHash[] = []
  for (const list of ['entities', 'assets'] as const) {
    model[list].forEach((owner, ownerIndex) => {
      owner.components.forEach((component, componentIndex) => {
        const type = model.definitions.find((definition) => definition.id === component.type)
        for (const field of type?.fields ?? []) {
          const fieldId = field.id
          const value = Object.hasOwn(component.fields, fieldId) ? component.fields[fieldId] : undefined
          if (type === undefined || value === undefined) {
            continue
          }
          const place = {
            list,
            ownerIndex,
            ownerId: owner.id,
            componentIndex,
            componentId: component.id,
            fieldId,
            fieldLabel: field.label,
            typeLabel: type.label,
          }
          if (field.type === 'bytes' && typeof value === 'string') {
            hashes.push({ ...place, hash: value })
          } else if (field.type === 'image-list' && Array.isArray(value)) {
            ;(value as ImageItem[]).forEach((item, position) => {
              hashes.push({ ...place, hash: item.image, item: position })
            })
          }
        }
      })
    })
  }
  return hashes
}

/**
 * The problems of each `bytes` value and of each item image of the entities and the assets of a correct model whose
 * hash has no entry in `index`, or whose media type the field does not accept (an item image accepts only `image/*`).
 * Each problem has the path of the value, or of the `image` of the item.
 * `indexId` is the ID of the byte index in the problem texts.
 * An item image that an item of `before` (the part before the input) holds gives no problem for a missing entry.
 */
export const bytesProblems = (model: Model, index: ByteIndexPart, indexId: string, before?: Model): Problem[] => {
  const problems: Problem[] = []
  const held = new Set(
    before === undefined ? [] : modelHashes(before).flatMap(({ hash, item }) => (item === undefined ? [] : [hash])),
  )
  const kinds = [
    ['entities', 'Entity'],
    ['assets', 'Asset'],
  ] as const
  for (const [list, kind] of kinds) {
    model[list].forEach((owner: ComponentOwner, ownerIndex) => {
      owner.components.forEach((component, componentIndex) => {
        const type = model.definitions.find((definition) => definition.id === component.type)
        for (const [fieldId, value] of Object.entries(component.fields)) {
          const field = type?.fields.find((candidate) => candidate.id === fieldId)
          if (type !== undefined && field?.type === 'image-list' && Array.isArray(value)) {
            ;(value as ImageItem[]).forEach((item, itemIndex) => {
              const text = `${kind} ${owner.id} has the image "${item.image}" at the index ${itemIndex} of the field "${field.label}" of "${type.label}"`
              const path = [list, ownerIndex, 'components', componentIndex, 'fields', fieldId, itemIndex, 'image']
              const entry = Object.hasOwn(index, item.image) ? index[item.image] : undefined
              if (entry === undefined) {
                if (!held.has(item.image)) {
                  problems.push({
                    severity: 'error',
                    message: `${text}, and the byte index "${indexId}" has no bytes with that hash`,
                    path,
                  })
                }
              } else if (!acceptsMediaType(['image/*'], entry.mediaType)) {
                problems.push({
                  severity: 'error',
                  message: `${text}, which is bytes of the media type "${entry.mediaType}", and an item of a list of images accepts only "image/*"`,
                  path,
                })
              }
            })
            continue
          }
          if (type === undefined || field?.type !== 'bytes' || typeof value !== 'string') {
            continue
          }
          const text = `${kind} ${owner.id} has the value "${value}" for the field "${field.label}" of "${type.label}"`
          const path = [list, ownerIndex, 'components', componentIndex, 'fields', fieldId]
          const entry = Object.hasOwn(index, value) ? index[value] : undefined
          if (entry === undefined) {
            problems.push({
              severity: 'error',
              message: `${text}, and the byte index "${indexId}" has no bytes with that hash`,
              path,
            })
          } else if (!acceptsMediaType(field.accept ?? [], entry.mediaType)) {
            const accepted = (field.accept ?? []).map((item) => `"${item}"`).join(', ')
            problems.push({
              severity: 'error',
              message: `${text}, which is bytes of the media type "${entry.mediaType}", and the field accepts only ${accepted}`,
              path,
            })
          }
        }
      })
    })
  }
  return problems
}
