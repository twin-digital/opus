import { fileURLToPath } from 'node:url'
import { startProductConstruct } from '@thrashplay/wishem-construct-manager/node'
import { validateModel } from '@thrashplay/wishem-core'
import { readModelFolder, withSource } from '@thrashplay/wishem-host-nodejs'
import { createByteStore } from '@thrashplay/wishem-host-nodejs/byte-store'
import { formatProblem } from '@thrashplay/wishem-host-nodejs/format'
import { readModelBytes } from '@thrashplay/wishem-host-nodejs/model-bytes'
import { createModelBytesReader } from '@thrashplay/wishem-host-nodejs/model-files'
import type { Hub } from '@thrashplay/wishem-hub'
import { loadScripts } from '@thrashplay/wishem-scripts/node'

/**
 * The default port of the link of the sample construct.
 */
export const DEFAULT_HUB_PORT = 4750

/**
 * The time of one tick of the sample construct, in milliseconds.
 */
export const SAMPLE_STEP_MS = 500

const MODEL_FOLDER = fileURLToPath(new URL('../../sample-product/model', import.meta.url))
const SCRIPTS_FOLDER = fileURLToPath(new URL('../../sample-product/scripts', import.meta.url))

export interface SampleConstructOptions {
  /**
   * Default 4750. Use 0 to let the system select a port.
   */
  port?: number
  /**
   * Default `false`.
   */
  paused?: boolean
  /**
   * The model folder to serve. Default: the model folder of the sample product. Only the tests set it.
   */
  modelFolder?: string
}

export interface SampleConstruct {
  /**
   * For example `ws://127.0.0.1:4750/link`.
   */
  readonly linkUrl: string
  readonly hub: Hub
  /**
   * Stops the clock and the hub and releases the port. Gives the same promise on each call.
   */
  close(): Promise<void>
}

/**
 * Reads the model folder and starts its product construct. The construct serves the bytes of the model at
 * `/bytes/<hash>`. Rejects with `EADDRINUSE` when the port is in use. Rejects with a message, and writes no file, when
 * the model or an asset file is not correct.
 */
export const startSampleConstruct = async (options: SampleConstructOptions = {}): Promise<SampleConstruct> => {
  const { port = DEFAULT_HUB_PORT, paused = false, modelFolder = MODEL_FOLDER } = options
  const read = await readModelFolder(modelFolder)
  const checked = read.data === undefined ? undefined : validateModel(read.data)
  if (checked?.ok !== true) {
    const problems = checked === undefined ? read.problems : withSource(checked.problems, read)
    throw new Error(`the model folder ${modelFolder} is not correct: ${problems.map(formatProblem).join('; ')}`)
  }
  const { model } = checked
  const bytes = await readModelBytes(modelFolder, model)
  const lines = [
    ...bytes.edits.map((edit) => `the asset file ${edit.path} holds bytes that state.json does not name`),
    ...bytes.restores.map((entry) => `the asset file ${entry.path} does not exist`),
    ...bytes.problems.map(formatProblem),
  ]
  if (lines.length > 0) {
    throw new Error(`the bytes of the model folder ${modelFolder} are not correct: ${lines.join('; ')}`)
  }
  const readAsset = await createModelBytesReader({
    folder: modelFolder,
    model,
    files: new Map([...bytes.files, ...bytes.byteFiles]),
  })
  const store = createByteStore({ folder: modelFolder })

  const construct = await startProductConstruct({
    id: 'sample',
    model,
    bytes: bytes.entries,
    readBytes: async (hash) => (await readAsset(hash)) ?? store.read(hash),
    scripts: await loadScripts(SCRIPTS_FOLDER),
    running: !paused,
    stepMs: SAMPLE_STEP_MS,
    port,
  })
  return { linkUrl: construct.linkUrl, hub: construct.hub, close: () => construct.close() }
}
