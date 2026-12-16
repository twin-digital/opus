import type { ComponentTypeDefinition } from '@thrashplay/wishem-core'
import { sendInput, type InputPort } from '@thrashplay/wishem-renderer-react'
import { useEffect, useRef, useState } from 'react'
import type { ImportControlsProps } from '../components/ImportControls.js'
import { outcomeText } from '../outcome-text.js'
import { createImportQueue, type ImportQueue, type ImportState } from './import-queue.js'
import { importTarget, importTypes, mediaTypeOf, typesText, type ImportTarget } from './import-type.js'
import { uploadImage } from './upload.js'

const NO_TARGET =
  'The product has no component type for images. Make the wish "Add an image type for PNG, JPEG, and WebP files", and then import the file again.'
const GENERAL = 'The workbench did not import the file.'
const IDLE: ImportState = { results: [], skipped: 0, running: false }

/**
 * The import of files into the product. The type and the input port are read at the time of each file.
 * Gives the props of `ImportControls`, without the dialog, and the function for dropped files.
 */
export const useImport = (
  input: InputPort | undefined,
  definitions: readonly ComponentTypeDefinition[],
  note?: string,
): {
  controls: Omit<ImportControlsProps, 'renderNewImage' | 'onGenerate' | 'problem'>
  onFiles: ((files: File[]) => void) | undefined
} => {
  const [state, setState] = useState<ImportState>(IDLE)
  const [queue, setQueue] = useState<ImportQueue>()
  const inputRef = useRef(input)
  const definitionsRef = useRef(definitions)
  const target = useRef<ImportTarget>(undefined)

  useEffect(() => {
    inputRef.current = input
    definitionsRef.current = definitions
  })

  useEffect(() => {
    const created = createImportQueue({
      precheck: () => {
        if (importTypes(definitionsRef.current).length === 0) {
          return NO_TARGET
        }
        return inputRef.current ? undefined : outcomeText({ ok: false, reason: 'not-running', problems: [] })
      },
      classify: async (file) => {
        let head: Uint8Array
        try {
          head = new Uint8Array(await file.slice(0, 12).arrayBuffer())
        } catch {
          return { ok: false, text: GENERAL }
        }
        const mediaType = mediaTypeOf(head)
        const found = mediaType && importTarget(definitionsRef.current, mediaType)
        if (!mediaType || !found) {
          return {
            ok: false,
            text: `The product imports only ${typesText(importTypes(definitionsRef.current))} files.`,
          }
        }
        target.current = found
        return { ok: true, mediaType }
      },
      upload: (file, mediaType, signal) => uploadImage(file, mediaType, { signal }),
      addAsset: async (hash) => {
        const found = target.current
        if (!found) {
          return { ok: false, text: NO_TARGET }
        }
        if (!inputRef.current) {
          return { ok: false, text: outcomeText({ ok: false, reason: 'not-running', problems: [] }) }
        }
        const outcome = await sendInput(inputRef.current, {
          type: 'product/add-asset',
          payload: {
            asset: {
              id: `a_${crypto.randomUUID()}`,
              components: [{ id: `c_${crypto.randomUUID()}`, type: found.type, fields: { [found.field]: hash } }],
            },
          },
        })
        if (outcome.ok) {
          return { ok: true }
        }
        const reason = outcomeText(outcome, 'the assets')
        return { ok: false, text: outcome.reason === 'unknown' ? reason : `The asset is not added. ${reason}` }
      },
      onState: setState,
    })
    setQueue(created)
    return () => {
      created.close()
      setQueue(undefined)
    }
  }, [])

  const onFiles =
    queue &&
    ((files: File[]) => {
      queue.add(files)
    })
  return {
    controls: {
      results: state.results,
      skipped: state.skipped,
      note,
      // A drop with no input port still gives a result.
      onFiles: input ? onFiles : undefined,
      onClear: () => queue?.clear(),
    },
    onFiles,
  }
}
