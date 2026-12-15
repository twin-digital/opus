// Runs the steps 13 and 14 of the test guide of the change 896 with the command as a child process.
import { readFileSync, readdirSync, rmSync } from 'node:fs'
import path from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import {
  ASSET,
  ASSET_COMPONENT,
  H1,
  H2,
  HOOK_TIMEOUT_MS,
  RING,
  RING2,
  bytesOf,
  endRuns,
  exited,
  line,
  makeFolders,
  save,
  startCommand,
  started,
  stopped,
  writeBlob,
  writeMap,
  writeProduct,
  type Folders,
  type Run,
} from './test/bytes-guide.js'

describe('the test guide: the command starts with a missing asset file or a missing map', () => {
  let folders: Folders
  const runs: Run[] = []

  beforeEach(() => {
    folders = makeFolders()
  })

  afterEach(async () => {
    const problems = await endRuns(runs)
    rmSync(folders.folder, { recursive: true, force: true })
    expect(problems).toEqual([])
  }, HOOK_TIMEOUT_MS)

  // 8 waits of at most 10 seconds each, and the starts, the writes, the reads, and the cleanup.
  it('does the steps 13 and 14', { timeout: 110000 }, async () => {
    const { model, product } = folders
    const assetFile = path.join(product, 'assets', 'ring.png')
    const mapFile = path.join(product, 'asset-files.json')

    // The state after the step 12: the value has the hash of RING, and the hidden store has both files.
    writeProduct(product, H1)
    save(assetFile, bytesOf(RING))
    writeMap(product)
    writeBlob(product, H1, RING)
    writeBlob(product, H2, RING2)

    // Step 13: a removed asset file is written again from the hidden store.
    rmSync(assetFile)
    const again = await started(runs, folders)
    expect(again.run.output().split('\n').slice(0, 6)).toEqual([
      `wishem: model ${model}`,
      `wishem: product ${product}`,
      `wishem: ${assetFile} does not exist, so it is written again from the hidden store`,
      // 6 types of the model and the 8 check stages of builtInDefinitions (image-pipeline)
      'wishem: 14 component types, 1 entity',
      'wishem: product: 4 component types, 1 entity, 1 asset',
      `wishem: link at ${again.address}`,
    ])
    await line(again.run, 'wishem: test: asset write of product: wrote 1, removed 0\n')
    expect(readFileSync(assetFile).equals(readFileSync(path.join(product, '.wishem', 'blobs', H1)))).toBe(true)
    expect(await stopped(again.run)).toBe(0)

    // Step 13: with no hidden store and no asset file, the start fails and names the file.
    rmSync(path.join(product, '.wishem'), { recursive: true })
    rmSync(assetFile)
    const lost = startCommand(runs, folders)
    expect(await exited(lost)).toBe(1)
    expect(lost.output().split('\n')).toContain(
      `wishem: problem in ${mapFile}: The asset file "assets/ring.png" of the asset ${ASSET}, the component ${ASSET_COMPONENT}, and the field "bytes" of "Image" does not exist, and no file of the hidden store holds bytes with the hash "${H1}"`,
    )
    expect(lost.output()).not.toContain('link at')

    // Step 14: a project with no map starts, and the first write job writes the map.
    save(assetFile, bytesOf(RING))
    rmSync(mapFile)
    const mapless = await started(runs, folders)
    expect(mapless.run.output().split('\n').slice(0, 5)).toEqual([
      `wishem: model ${model}`,
      `wishem: product ${product}`,
      // 6 types of the model and the 8 check stages of builtInDefinitions (image-pipeline)
      'wishem: 14 component types, 1 entity',
      'wishem: product: 4 component types, 1 entity, 1 asset',
      `wishem: link at ${mapless.address}`,
    ])
    expect(mapless.run.output()).not.toContain('problem')
    await line(mapless.run, 'wishem: test: asset write of product: ')
    expect(readdirSync(product)).toContain('asset-files.json')
    expect(await stopped(mapless.run)).toBe(0)
  })
})
