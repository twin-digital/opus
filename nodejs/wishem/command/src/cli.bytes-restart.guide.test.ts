// Runs the steps 11 and 12 of the test guide of the change 896 with the command as a child process.
import { cpSync, readFileSync, readdirSync, rmSync } from 'node:fs'
import path from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import {
  ENTRY_1,
  ENTRY_2,
  H1,
  H2,
  HOOK_TIMEOUT_MS,
  RING,
  RING2,
  bytesOf,
  endRuns,
  line,
  makeFolders,
  save,
  started,
  stopped,
  welcome,
  writeBlob,
  writeMap,
  writeProduct,
  type Folders,
  type Run,
} from './test/bytes-guide.js'

describe('the test guide: the command starts again with the bytes of an asset file', () => {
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

  // 6 waits of at most 10 seconds each, and the starts, the writes, the reads, and the cleanup.
  it('does the steps 11 and 12', { timeout: 100000 }, async () => {
    const { folder, model, product } = folders
    const assetFile = path.join(product, 'assets', 'ring.png')
    const stateFile = path.join(product, 'state.json')

    // The state after the step 10: the value has the hash of RING2, and the hidden store has both files.
    writeProduct(product, H2)
    save(assetFile, bytesOf(RING2))
    writeMap(product)
    writeBlob(product, H1, RING)
    writeBlob(product, H2, RING2)

    // Step 11: a clone with the map and with no cache starts with the same model.
    const clone = path.join(folder, 'clone')
    cpSync(product, clone, { recursive: true })
    rmSync(path.join(clone, '.wishem'), { recursive: true })
    const first = await started(runs, { model, product: clone })
    expect(first.run.output().split('\n').slice(0, 5)).toEqual([
      `wishem: model ${model}`,
      `wishem: product ${clone}`,
      // 6 types of the model and the 8 check stages of builtInDefinitions (image-pipeline)
      'wishem: 16 component types, 1 entity',
      'wishem: product: 4 component types, 1 entity, 1 asset',
      `wishem: link at ${first.address}`,
    ])
    expect(first.run.output()).not.toMatch(/problem|changed while no construct ran/)
    expect(readdirSync(path.join(clone, '.wishem', 'blobs'))).toEqual([H2])
    expect((await welcome(first.address)).state['product-bytes']).toEqual({ [H2]: ENTRY_2 })
    expect(await stopped(first.run)).toBe(0)

    // Step 12: a save while no construct runs reaches the model at the next start.
    save(assetFile, bytesOf(RING))
    const { run, address } = await started(runs, folders)
    const changed = `wishem: ${assetFile} changed while no construct ran, so its new bytes are sent`
    expect(run.output().split('\n').slice(0, 6)).toEqual([
      `wishem: model ${model}`,
      `wishem: product ${product}`,
      changed,
      // 6 types of the model and the 8 check stages of builtInDefinitions (image-pipeline)
      'wishem: 16 component types, 1 entity',
      'wishem: product: 4 component types, 1 entity, 1 asset',
      `wishem: link at ${address}`,
    ])
    const scanEnd = await line(run, /wishem: test: asset scan of product: read [1-9]\d*, sent 2\n/)
    const hasHash = (hash: string) => readFileSync(stateFile, 'utf8').includes(hash)
    // The write job after the scan ends with a test line, and the file has the hash after that line.
    await line(run, /wishem: test: asset write of product: wrote \d+, removed \d+\n/, scanEnd)
    expect(hasHash(H1)).toBe(true)
    expect(hasHash(H2)).toBe(false)
    expect((await welcome(address)).state['product-bytes']).toEqual({ [H1]: ENTRY_1, [H2]: ENTRY_2 })
    expect(await stopped(run)).toBe(0)
  })
})
