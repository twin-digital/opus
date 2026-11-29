// Runs the steps 6 to 8 of the test guide of the change 896 with the command as a child process.
import { readFileSync, rmSync } from 'node:fs'
import path from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import {
  ASSET,
  H1,
  HOOK_TIMEOUT_MS,
  RING,
  RING2,
  bytesOf,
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

const ABC_HASH = 'sha256-ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad'

describe('the test guide: the command refuses, repairs, and ignores asset files', () => {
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
  it('does the steps 6 to 8', { timeout: 100000 }, async () => {
    const { product } = folders
    const assetFile = path.join(product, 'assets', 'ring.png')
    const blob = (hash: string) => path.join(product, '.wishem', 'blobs', hash)
    const hashOf = (state: unknown) =>
      JSON.stringify((state as { assets: { id: string; components: { fields: object }[] }[] }).assets[0].components[0])
    writeProduct(product, H1)
    save(assetFile, bytesOf(RING))
    const { run, address } = await started(runs, folders)

    // Step 6: a save that the store refuses. The file keeps the text, and the model keeps the hash.
    let mark = run.output().length
    save(assetFile, 'abc')
    await line(run, /wishem: test: asset scan of product: read [1-9]\d*, sent 2\n/, mark)
    const refusedLines = run.output().slice(mark).split('\n')
    expect(refusedLines).toContain(
      `wishem: problem in ${assetFile}: Asset ${ASSET} has the value "${ABC_HASH}" for the field "bytes" of "Image", which is bytes of the media type "application/octet-stream", and the field accepts only "image/*"`,
    )
    expect(refusedLines.some((text) => text.endsWith('the last correct model stays'))).toBe(true)
    expect(readFileSync(assetFile, 'utf8')).toBe('abc')
    const refused = await welcome(address)
    expect(hashOf(refused.state.product)).toContain(H1)
    // The byte index keeps the entry of the refused bytes, and no value has its hash.
    expect(Object.keys(refused.state['product-bytes'] as object).sort()).toEqual([H1, ABC_HASH].sort())
    expect(readFileSync(path.join(product, 'state.json'), 'utf8')).toContain(H1)

    // Step 7: RING again sends no input, and a removed file is written again from the hidden store.
    mark = run.output().length
    save(assetFile, bytesOf(RING))
    await line(run, /wishem: test: asset scan of product: read [1-9]\d*, sent 0\n/, mark)
    expect((await welcome(address)).seq).toBe(refused.seq)
    mark = run.output().length
    rmSync(assetFile)
    await line(run, 'wishem: test: asset write of product: wrote 1, removed 0\n', mark)
    expect(readFileSync(assetFile).equals(readFileSync(blob(H1)))).toBe(true)

    // Step 8: a file that no asset has gives the warning one time.
    mark = run.output().length
    const stray = path.join(product, 'assets', 'notes.png')
    save(stray, bytesOf(RING2))
    const warning = `wishem: warning in ${stray}: no asset has this file, so it is ignored\n`
    const afterWarning = await line(run, warning, mark)
    await line(run, /wishem: test: asset scan of product: read [1-9]\d*, sent 0\n/, afterWarning)
    expect(run.output().split(warning)).toHaveLength(2)
    expect(Object.keys((await welcome(address)).state['product-bytes'] as object).sort()).toEqual([H1, ABC_HASH].sort())
    rmSync(stray)
  })
})
