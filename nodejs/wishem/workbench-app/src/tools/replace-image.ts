import { acceptsMediaType, type Id, type SetFieldPayload } from '@thrashplay/wishem-core'
import type { ChangeOutcome } from '../components/FieldRow.js'
import { IMPORT_TYPES, mediaTypeOf, typesText } from './import-type.js'
import { fileProblem, uploadImage, type UploadOptions } from './upload.js'

export interface ReplaceTarget {
  component: Id
  field: Id
  /**
   * The `accept` list of the `bytes` field.
   */
  accept: readonly string[]
}

const NOT_IMAGE = 'The file is not a PNG, JPEG, or WebP image.'
const FAILED = 'The workbench did not import the file.'

/**
 * Uploads an image file and sets its hash on the `bytes` field of the target. Never rejects.
 *
 * The page refuses an empty file, a file over 32 MiB, a file that is not a PNG, JPEG, or WebP image, and a type that
 * the field does not accept. It sends no upload and no input for them.
 */
export const replaceImage = async (
  file: File,
  target: ReplaceTarget,
  send: (change: { operation: 'set-field'; payload: SetFieldPayload }) => Promise<ChangeOutcome>,
  options?: UploadOptions,
): Promise<ChangeOutcome> => {
  const problem = fileProblem(file)
  if (problem !== undefined) {
    return { saved: false, reason: problem }
  }
  let head: Uint8Array
  try {
    head = new Uint8Array(await file.slice(0, 12).arrayBuffer())
  } catch {
    return { saved: false, reason: FAILED }
  }
  const mediaType = mediaTypeOf(head)
  if (!mediaType) {
    return { saved: false, reason: NOT_IMAGE }
  }
  if (!acceptsMediaType(target.accept, mediaType)) {
    const accepted = IMPORT_TYPES.filter((type) => acceptsMediaType(target.accept, type))
    return {
      saved: false,
      reason:
        accepted.length === 0 ?
          'The field accepts no PNG, JPEG, or WebP file.'
        : `The field accepts only ${typesText(accepted)} files.`,
    }
  }
  const uploaded = await uploadImage(file, mediaType, options)
  if (!uploaded.ok) {
    return { saved: false, reason: uploaded.text }
  }
  return send({
    operation: 'set-field',
    payload: { component: target.component, field: target.field, value: uploaded.hash },
  })
}
