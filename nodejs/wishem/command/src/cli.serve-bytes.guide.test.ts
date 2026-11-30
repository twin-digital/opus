// Runs steps 1 to 4 and 8 of the bytes guide with the command as a child process.
import { createHash } from 'node:crypto'
import { readdirSync, rmSync } from 'node:fs'
import path from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import {
  H1,
  H2,
  HOOK_TIMEOUT_MS,
  RING,
  RING2,
  baseOf,
  bytesHeaders,
  bytesOf,
  endRuns,
  errorHeaders,
  groupAlive,
  line,
  makeFolders,
  request,
  save,
  started,
  stopped,
  welcome,
  writeProduct,
  type Folders,
  type Run,
} from './test/bytes-guide.js'

const ZEROS = `sha256-${'0'.repeat(64)}`
const NOT_FOUND = '{"error":"No bytes for this hash"}'

describe('the bytes guide: the command serves the bytes of the product at its link', () => {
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

  // Waits: 2 starts and 1 stop of at most 5 s each, 1 scan line, 2 welcome reads; 14 requests of at most 1.5 s.
  it('does the steps 1 to 4 and 8', { timeout: 100000 }, async () => {
    const { product } = folders
    const assetFile = path.join(product, 'assets', 'ring.png')

    // Step 1: the start, with the address of the link from the output.
    writeProduct(product, H1)
    save(assetFile, bytesOf(RING))
    const first = await started(runs, folders)
    const base = baseOf(first.address)

    // Step 2: H1 gives 200 with the bytes and the headers; H2 gives 404.
    const found = await request(base, `/bytes/${H1}`)
    expect(found.status).toBe(200)
    expect(found.headers).toMatchObject(bytesHeaders(75))
    expect(found.headers).not.toHaveProperty('etag')
    expect(createHash('sha256').update(found.body).digest('hex')).toBe(H1.slice('sha256-'.length))
    expect(found.body.equals(bytesOf(RING))).toBe(true)
    const missing = await request(base, `/bytes/${H2}`)
    expect(missing.status).toBe(404)
    expect(missing.body.toString()).toBe(NOT_FOUND)

    // Step 3: a hand edit adds H2 after the scan, and H1 stays.
    const mark = first.run.output().length
    save(assetFile, bytesOf(RING2))
    await line(first.run, /wishem: test: asset scan of product: read [1-9]\d*, sent 2\n/, mark)
    expect(Object.keys((await welcome(first.address)).state['product-bytes'] as object)).toContain(H2)
    const second = await request(base, `/bytes/${H2}`)
    expect(second.status).toBe(200)
    expect(second.headers).toMatchObject(bytesHeaders(70))
    expect(second.body.equals(bytesOf(RING2))).toBe(true)
    expect((await request(base, `/bytes/${H1}`)).status).toBe(200)

    // Step 4: the refusals.
    const foreign = await request(base, `/bytes/${H2}`, { origin: 'https://example.com' })
    expect(foreign.status).toBe(403)
    expect(foreign.headers).toMatchObject(errorHeaders())
    expect(foreign.body.toString()).toBe('{"error":"This origin is not allowed"}')
    const post = await request(base, `/bytes/${H2}`, { method: 'POST' })
    expect(post.status).toBe(405)
    expect(post.headers).toMatchObject(errorHeaders({ allow: 'GET, HEAD' }))
    expect(post.body.toString()).toBe('{"error":"Use GET or HEAD"}')
    const outside = await request(base, '/bytes/..%2f..%2fstate.json')
    expect(outside.status).toBe(404)
    expect(outside.body.toString()).toBe(NOT_FOUND)
    expect((await request(base, '/snapshot')).status).toBe(404)
    const zeros = await request(base, `/bytes/${ZEROS}`)
    expect(zeros.status).toBe(404)
    expect(zeros.headers).toMatchObject(errorHeaders())

    // Step 8: an interrupt ends the command, and a new start holds only the hashes of the model.
    const pgid = first.run.child.pid ?? 0
    expect(await stopped(first.run)).toBe(0)
    expect(groupAlive(pgid)).toBe(false)
    const again = await started(runs, folders)
    const base2 = baseOf(again.address)
    // No step 6 here (it saves RING again), so the value of the asset is H2 and H2 is the hash of the model.
    expect((await request(base2, `/bytes/${H2}`)).status).toBe(200)
    const old = await request(base2, `/bytes/${H1}`)
    expect(old.status).toBe(404)
    expect(old.body.toString()).toBe(NOT_FOUND)
    expect(readdirSync(path.join(product, '.wishem', 'blobs')).sort()).toEqual([H1, H2].sort())
  })
})
