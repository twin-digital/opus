// The bytes of play: `wishem start --product` gives `/bytes/<hash>` at the address of the link of `play`.
import { rmSync } from 'node:fs'
import path from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { constructInputs } from '@thrashplay/wishem-construct-manager'
import {
  H1,
  H2,
  HOOK_TIMEOUT_MS,
  RING,
  alive,
  bytesOf,
  connect,
  endRuns,
  line,
  makeFolders,
  save,
  started,
  stopped,
  writeProduct,
  type Folders,
  type Run,
} from './test/bytes-guide.js'

const FETCH_MS = 10000

describe('the bytes of a product construct of the command', () => {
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

  it('gives the bytes of H1 at the link of play, and 404 for a hash with no entry', { timeout: 60000 }, async () => {
    const { product } = folders
    writeProduct(product, H1)
    save(path.join(product, 'assets', 'ring.png'), bytesOf(RING))
    const { run, address } = await started(runs, folders)
    const command = await connect(address, 'guide-command')
    expect(await command.port.submit(constructInputs.start('play', { running: false }))).toMatchObject({ ok: true })
    await line(run, /wishem: construct play runs, link at ws:\/\/127\.0\.0\.1:\d+\/link\n/)
    const playAddress =
      /wishem: construct play runs, link at (ws:\/\/127\.0\.0\.1:\d+\/link)\n/.exec(run.output())?.[1] ?? ''
    const pid = Number(/construct play runs in the process (\d+)/.exec(run.output())?.[1])
    const base = playAddress.replace(/^ws:/, 'http:').replace(/\/link$/, '')

    const found = await fetch(`${base}/bytes/${H1}`, { signal: AbortSignal.timeout(FETCH_MS) })
    expect(found.status).toBe(200)
    expect(found.headers.get('content-type')).toBe('image/png')
    expect(new Uint8Array(await found.arrayBuffer())).toEqual(new Uint8Array(bytesOf(RING)))

    const missing = await fetch(`${base}/bytes/${H2}`, { signal: AbortSignal.timeout(FETCH_MS) })
    expect(missing.status).toBe(404)

    command.close()
    expect(await stopped(run)).toBe(0)
    expect(alive(pid)).toBe(false)
  })
})
