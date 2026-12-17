/**
 * Replays a record of a workbench with a product in a new hub, and prints the joined state as JSON.
 * The hub has the model subsystems of the workbench and no executor, so the replay runs no task and reads no store.
 * Usage: node replay-record.ts <record.json>. The packages come from `dist/`.
 */
import { readFile } from 'node:fs/promises'
import { createChangeList, createWishList } from '@thrashplay/wishem-agent'
import { createConstructList } from '@thrashplay/wishem-construct-manager'
import { recordedLibrary } from '@thrashplay/wishem-construct-manager/node'
import {
  createAssetFilesPart,
  createByteIndex,
  createCode,
  createModelLoad,
  createProblems,
  createStore,
  PRODUCT_LOADER_ID,
} from '@thrashplay/wishem-core'
import type { AssetFilesPart, ByteIndexPart, CodePart, Model } from '@thrashplay/wishem-core'
import { createHub, type HubRecord } from '@thrashplay/wishem-hub'
import { stagesFolder } from '@thrashplay/wishem-image-pipeline/node'
import { createTasks, createUpdateSubsystem, createWritesStore } from '@thrashplay/wishem-update'

const record = JSON.parse(await readFile(process.argv[2] ?? '', 'utf8')) as HubRecord
const { state } = record.start
const library = await recordedLibrary({ record, part: 'code', builtInScripts: stagesFolder })
const store = createStore({ model: state.store as Model, byteIndex: 'bytes' })
const product = createStore({ id: 'product', model: state.product as Model, byteIndex: 'product-bytes' })
const update = createUpdateSubsystem({
  store,
  library,
  targets: [createStore({ id: 'product', byteIndex: 'product-bytes' })],
})
// A record from a hub with no part of the asset files has no such key.
const assetFiles = (id: string) =>
  id in state ? [createAssetFilesPart({ id, paths: state[id] as AssetFilesPart })] : []
const hub = createHub({
  subsystems: [
    createByteIndex({ id: 'bytes', entries: state.bytes as ByteIndexPart }),
    update,
    createWritesStore(store),
    ...assetFiles('asset-files'),
    createByteIndex({ id: 'product-bytes', entries: state['product-bytes'] as ByteIndexPart }),
    createWritesStore(product, { owner: 'store', inputs: update.inputs }),
    ...assetFiles('product-asset-files'),
    createCode({ id: 'code', files: state.code as CodePart }),
    // A workbench with no product script and no product view has no such part.
    ...('product-code' in state ? [createCode({ id: 'product-code', files: state['product-code'] as CodePart })] : []),
    ...('problems' in state ? [createProblems()] : []),
    // A workbench with a product that starts with a correct model has the part `product-load` too.
    ...('product-load' in state ?
      [
        createModelLoad({
          store: 'product',
          loader: PRODUCT_LOADER_ID,
          loaded: (state['product-load'] as { loaded: boolean }).loaded,
        }),
      ]
    : []),
    createConstructList(),
    createWishList(),
    createChangeList(),
    createTasks({ inputs: update.inputs }),
  ],
  record,
})
process.stdout.write(JSON.stringify(hub.read()))
