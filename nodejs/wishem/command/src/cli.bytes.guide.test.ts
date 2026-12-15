// Runs the steps 1 to 5 of the test guide of the change 896 with the command as a child process.
import { readFileSync, readdirSync, rmSync } from 'node:fs'
import path from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { hubInputs } from '@thrashplay/wishem-hub'
import {
  ENTRY_1,
  ENTRY_2,
  H1,
  H2,
  HOOK_TIMEOUT_MS,
  RING,
  RING2,
  bytesOf,
  connect,
  endRuns,
  line,
  makeFolders,
  save,
  started,
  welcome,
  writeProduct,
  type Folders,
  type Run,
} from './test/bytes-guide.js'

describe('the test guide: the command with the bytes of an asset file', () => {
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

  // 5 waits of at most 10 seconds each, and the starts, the writes, the reads, and the cleanup.
  it('does the steps 1 to 5', { timeout: 90000 }, async () => {
    const { model, product } = folders
    const assetFile = path.join(product, 'assets', 'ring.png')
    const stateFile = path.join(product, 'state.json')
    const blob = (hash: string) => path.join(product, '.wishem', 'blobs', hash)
    const productBytes = async (address: string) => (await welcome(address)).state['product-bytes']

    // Step 1: the types, the asset with the hash of RING, and the bytes of RING in the asset file.
    writeProduct(product, H1)
    save(assetFile, bytesOf(RING))

    // Step 2: the five lines of the start, the asset file, the map, and the hidden store.
    const { run, address } = await started(runs, folders)
    expect(run.output()).not.toContain('wishem: warning')
    const lines = run.output().split('\n')
    expect(lines.slice(0, 5)).toEqual([
      `wishem: model ${model}`,
      `wishem: product ${product}`,
      // 6 types of the model and the 8 check stages of builtInDefinitions (image-pipeline)
      'wishem: 14 component types, 1 entity',
      'wishem: product: 4 component types, 1 entity, 1 asset',
      `wishem: link at ${address}`,
    ])
    expect(run.output()).not.toContain('problem')
    await line(run, 'wishem: test: asset write of product: ')
    expect(readdirSync(path.join(product, 'assets'))).toEqual(['ring.png'])
    expect(readdirSync(product)).toContain('asset-files.json')
    expect(readdirSync(path.join(product, '.wishem', 'blobs'))).toEqual([H1])

    // Step 3: the byte index of the product has the entry of RING.
    expect(await productBytes(address)).toEqual({ [H1]: ENTRY_1 })

    // Step 4: a save of RING2 adds its entry, and the value of the asset has the new hash.
    let mark = run.output().length
    save(assetFile, bytesOf(RING2))
    const scanEnd = await line(run, /wishem: test: asset scan of product: read [1-9]\d*, sent 2\n/, mark)
    expect(await productBytes(address)).toEqual({ [H1]: ENTRY_1, [H2]: ENTRY_2 })
    const hasHash = (hash: string) => readFileSync(stateFile, 'utf8').includes(hash)
    // The write job after the scan ends with a test line, and the file has the hash after that line.
    await line(run, /wishem: test: asset write of product: wrote \d+, removed \d+\n/, scanEnd)
    expect(hasHash(H2)).toBe(true)
    expect(readdirSync(path.join(product, '.wishem', 'blobs')).sort()).toEqual([H1, H2].sort())
    const saved = await welcome(address)

    // Step 5: the undo restores RING, and the restored hash differs from the hash of step 4.
    const command = await connect(address, 'guide-command')
    mark = run.output().length
    expect(await command.port.submit(hubInputs.rewind(saved.seq - 1))).toMatchObject({ ok: true })
    command.close()
    await line(run, 'wishem: test: asset write of product: wrote 1, removed 0\n', mark)
    expect(readFileSync(assetFile).equals(readFileSync(blob(H1)))).toBe(true)
    expect(readFileSync(assetFile).equals(bytesOf(RING))).toBe(true)
    expect(hasHash(H1)).toBe(true)
    expect(hasHash(H2)).toBe(false)
  })
})
