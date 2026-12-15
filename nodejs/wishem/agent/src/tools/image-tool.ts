import { SESSION_CLOSED } from './change.js'
import { checkSvg, pixelsToPng } from './image.js'
import type { ImageBytes } from './image.js'
import type { PutImageArgs } from './schemas.js'
import { resolveTarget } from './target.js'
import type { ByteWriter, PutBytesOptions, PutBytesResult, ToolContext, ToolResult } from './types.js'

const EXACTLY_ONE = 'The call needs exactly one of the arguments "pixels" and "svg".'
const NOT_KNOWN_SVG = 'The bytes are not an SVG image that the byte index knows.'
const DIFFERENT_HASHES = 'The byte storages gave different hashes for the same image.'
const BAD_NAME = 'The argument "name" is not correct: it has 1 to 64 characters and no control character.'
const MAX_NAME = 64

const problemLine = ({ message, path }: { message: string; path?: readonly (string | number)[] }): string =>
  path === undefined ? `- ${message}` : `- ${message} (at ${path.join('.')})`

// eslint-disable-next-line no-control-regex
const CONTROL = /[\u0000-\u001f\u007f-\u009f]/u

const isNameCorrect = (name: string): boolean => {
  const length = Array.from(name).length
  return length >= 1 && length <= MAX_NAME && !CONTROL.test(name)
}

const imageOf = (args: PutImageArgs): ImageBytes => {
  if ((args.pixels === undefined) === (args.svg === undefined)) {
    return { ok: false, text: EXACTLY_ONE }
  }
  if (args.name !== undefined && !isNameCorrect(args.name)) {
    return { ok: false, text: BAD_NAME }
  }
  return args.pixels === undefined ? checkSvg(args.svg ?? '') : pixelsToPng(args.pixels)
}

const refused = (result: Extract<PutBytesResult, { ok: false }>): Extract<ToolResult, { ok: false }> => {
  if (result.reason === 'not-running') {
    return { ok: false, text: 'The workbench is stopping, so the image was not kept.' }
  }
  return {
    ok: false,
    text: [`The byte storage refused the image: ${result.reason}`, ...result.problems.map(problemLine)].join('\n'),
    value: { ok: false, reason: result.reason, problems: result.problems },
  }
}

type Kept = { ok: true; put: Extract<PutBytesResult, { ok: true }> } | Extract<ToolResult, { ok: false }>

const keep = async (writer: ByteWriter, data: Uint8Array, options: PutBytesOptions): Promise<Kept> => {
  let result: PutBytesResult
  try {
    result = await writer.put(data, options)
  } catch (error) {
    return {
      ok: false,
      text: `The byte storage could not keep the image: ${error instanceof Error ? error.message : String(error)}`,
    }
  }
  return result.ok ? { ok: true, put: result } : refused(result)
}

/**
 * Keeps an image in the byte storage of the target and gives its hash.
 * An image of the workbench also goes into the byte storage of the product.
 * The tool sends no input of the wish. The agent sends the hash with `addAsset` or `setField`.
 */
export const putImage = async (context: ToolContext, args: PutImageArgs): Promise<ToolResult> => {
  const image = imageOf(args)
  if (!image.ok) {
    return image
  }
  const resolved = resolveTarget(context, args.target)
  if (!resolved.ok) {
    return resolved
  }
  const writer = context.bytes[args.target]
  if (writer === undefined) {
    return { ok: false, text: `The ${args.target} has no byte storage.` }
  }
  await context.holdBeforeSubmit?.('putImage')
  if (!context.isOpen()) {
    return { ok: false, text: SESSION_CLOSED }
  }
  const options = { mediaType: image.mediaType, ...(args.name === undefined ? {} : { name: args.name }) }
  const kept = await keep(writer, image.data, options)
  if (!kept.ok) {
    return kept
  }
  const result = kept.put
  if (image.mediaType === 'image/svg+xml' && result.entry.mediaType !== 'image/svg+xml') {
    return { ok: false, text: NOT_KNOWN_SVG }
  }
  // A workbench script can write the hash into a product asset.
  const product = args.target === 'workbench' ? context.bytes.product : undefined
  if (product !== undefined) {
    const copy = await keep(product, image.data, options)
    if (!copy.ok) {
      return copy
    }
    if (copy.put.hash !== result.hash) {
      return { ok: false, text: DIFFERENT_HASHES }
    }
  }
  const { mediaType, size, width, height } = result.entry
  context.onImageCall?.({ wish: context.wish, tool: 'putImage', hash: result.hash })
  return {
    ok: true,
    value: {
      ok: true,
      hash: result.hash,
      mediaType,
      size,
      ...(width === undefined || height === undefined ? {} : { width, height }),
    },
  }
}
