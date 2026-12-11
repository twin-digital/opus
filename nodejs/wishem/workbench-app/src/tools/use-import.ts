import type { ComponentTypeDefinition } from '@thrashplay/wishem-core'
import { sendInput, type InputPort } from '@thrashplay/wishem-renderer-react'
import { useEffect, useRef, useState } from 'react'
import type { ImportControlsProps } from '../components/ImportControls.js'
import { outcomeText } from '../outcome-text.js'
import { createImportQueue, type ImportQueue, type ImportState } from './import-queue.js'
import { importTarget, type ImportTarget } from './import-type.js'
import { uploadPng } from './upload.js'

const NO_TARGET =
  'The product has no component type for PNG images. Make the wish "Add an image type for PNG files", and then import the file again.'
const IDLE: ImportState = { results: [], skipped: 0, running: false }

/**
 * The import of files into the product. The type and the input port are read at the time of each file.
 * Gives the props of `ImportControls` and the function for dropped files.
 */
export const useImport = (
  input: InputPort | undefined,
  definitions: readonly ComponentTypeDefinition[],
  note?: string,
): { controls: ImportControlsProps; onFiles: ((files: File[]) => void) | undefined } => {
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
        target.current = importTarget(definitionsRef.current, 'image/png')
        if (!target.current) {
          return NO_TARGET
        }
        return inputRef.current ? undefined : outcomeText({ ok: false, reason: 'not-running', problems: [] })
      },
      upload: (file, signal) => uploadPng(file, { signal }),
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
