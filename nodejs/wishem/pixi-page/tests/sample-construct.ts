import { fileURLToPath } from 'node:url'
import { startProductConstruct } from '@thrashplay/wishem-construct-manager/node'
import type { ProductConstruct } from '@thrashplay/wishem-construct-manager/node'
import { validateModel } from '@thrashplay/wishem-core'
import { readModelFolder } from '@thrashplay/wishem-host-nodejs'
import { createByteStore } from '@thrashplay/wishem-host-nodejs/byte-store'
import { readModelBytes } from '@thrashplay/wishem-host-nodejs/model-bytes'
import { createModelBytesReader } from '@thrashplay/wishem-host-nodejs/model-files'
import { loadScripts } from '@thrashplay/wishem-scripts/node'

const MODEL_FOLDER = fileURLToPath(new URL('../../sample-product/model', import.meta.url))
const SCRIPTS_FOLDER = fileURLToPath(new URL('../../sample-product/scripts', import.meta.url))

type StartOptions = Parameters<typeof startProductConstruct>[0]

export interface SampleConstructOptions {
  /**
   * Default 0: the system selects a port.
   */
  port?: number
  /**
   * Default `false`.
   */
  paused?: boolean
  /**
   * The model folder to serve. Default: the model folder of the sample product.
   */
  modelFolder?: string
  /**
   * The byte entries of the construct. Default: the entries of the model folder.
   */
  bytes?: StartOptions['bytes']
  /**
   * Reads the bytes of a hash. Default: the asset files, the byte files, then the hidden store of the model folder.
   */
  readBytes?: StartOptions['readBytes']
}

/**
 * Starts the sample construct with a clock of 500 milliseconds. It serves the bytes of the model folder.
 */
export const startSampleConstruct = async (options: SampleConstructOptions = {}): Promise<ProductConstruct> => {
  const modelFolder = options.modelFolder ?? MODEL_FOLDER
  const { data, problems } = await readModelFolder(modelFolder)
  if (data === undefined) {
    throw new Error(`cannot read the model folder of the sample product: ${problems.map((p) => p.message).join('; ')}`)
  }
  const checked = validateModel(data)
  if (!checked.ok) {
    throw new Error(
      `the model folder of the sample product is not correct: ${checked.problems.map((p) => p.message).join('; ')}`,
    )
  }
  const { model } = checked
  const found = await readModelBytes(modelFolder, model)
  const readAsset = await createModelBytesReader({
    folder: modelFolder,
    model,
    files: new Map([...found.files, ...found.byteFiles]),
  })
  const store = createByteStore({ folder: modelFolder })
  return startProductConstruct({
    id: 'sample',
    model,
    bytes: options.bytes ?? found.entries,
    readBytes: options.readBytes ?? (async (hash) => (await readAsset(hash)) ?? store.read(hash)),
    scripts: await loadScripts(SCRIPTS_FOLDER),
    running: options.paused !== true,
    stepMs: 500,
    port: options.port ?? 0,
  })
}
