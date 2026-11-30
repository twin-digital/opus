// Runs steps 5 to 7 of the bytes guide with the command as a child process: the bytes at the link of play.
import { rmSync } from 'node:fs'
import path from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { constructInputs } from '@thrashplay/wishem-construct-manager'
import {
  H1,
  H2,
  HOOK_TIMEOUT_MS,
  RING,
  RING2,
  alive,
  baseOf,
  bytesHeaders,
  bytesOf,
  connect,
  endRuns,
  line,
  makeFolders,
  refuses,
  request,
  save,
  started,
  stopped,
  welcome,
  within,
  writeProduct,
  type Folders,
  type Run,
} from './test/bytes-guide.js'

const ZEROS = `sha256-${'0'.repeat(64)}`
const PLAY_LINE = /wishem: construct play runs, link at (ws:\/\/127\.0\.0\.1:\d+\/link)\n/

describe('the bytes guide: the command serves the bytes at the link of play', () => {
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

  // Waits of 5 s: 1 start, 1 connect, 3 scan lines, 2 play lines, 3 submits, 1 stop line, 1 welcome, 1 stop (13: 65 s).
  // 13 requests and 2 refused connections of at most 1.5 s (23 s).
  it('does the steps 5 to 7', { timeout: 95000 }, async () => {
    const { product } = folders
    const assetFile = path.join(product, 'assets', 'ring.png')
    const scan = /wishem: test: asset scan of product: read [1-9]\d*, sent \d+\n/
    const scanTwo = /wishem: test: asset scan of product: read [1-9]\d*, sent 2\n/

    // The state before step 5: the byte index has H1 and H2, and the value has the hash of RING.
    writeProduct(product, H1)
    save(assetFile, bytesOf(RING))
    const { run, address } = await started(runs, folders)
    let mark = run.output().length
    save(assetFile, bytesOf(RING2))
    await line(run, scanTwo, mark)
    expect(Object.keys((await welcome(address)).state['product-bytes'] as object)).toContain(H2)

    // Step 5: play starts. At the port of its link, H1 and H2 give 200, and unknown hash gives 404.
    const command = await within(connect(address, 'guide-command'), 'the link of the command')
    expect(
      await within(command.port.submit(constructInputs.start('play', { running: false })), 'the start of play'),
    ).toMatchObject({ ok: true })
    const firstEnd = await line(run, PLAY_LINE)
    const playBase = baseOf(PLAY_LINE.exec(run.output().slice(0, firstEnd))?.[1] ?? '')
    const pid = Number(/construct play runs in the process (\d+)/.exec(run.output())?.[1])
    expect(Number.isFinite(pid)).toBe(true)
    expect(playBase).not.toBe('')
    expect(playBase).not.toBe(baseOf(address))
    const read = async (base: string) => {
      const one = await request(base, `/bytes/${H1}`)
      expect(one.status).toBe(200)
      expect(one.headers).toMatchObject(bytesHeaders(75))
      expect(one.body.equals(bytesOf(RING))).toBe(true)
      const two = await request(base, `/bytes/${H2}`)
      expect(two.status).toBe(200)
      expect(two.headers).toMatchObject(bytesHeaders(70))
      expect(two.body.equals(bytesOf(RING2))).toBe(true)
    }
    await read(playBase)
    const none = await request(playBase, `/bytes/${ZEROS}`)
    expect(none.status).toBe(404)
    expect(none.body.toString()).toBe('{"error":"No bytes for this hash"}')
    expect(none.headers['cache-control']).toBe('no-store')

    // Step 6: a save of RING while play runs. Both hashes still give 200.
    mark = run.output().length
    save(assetFile, bytesOf(RING))
    await line(run, scan, mark)
    await read(playBase)

    // Step 7: a stop of play closes its port. A new start gives both hashes at the new port.
    mark = run.output().length
    expect(await within(command.port.submit(constructInputs.stop('play')), 'the stop of play')).toMatchObject({
      ok: true,
    })
    await line(run, 'wishem: construct play stopped', mark)
    expect(await refuses(playBase)).toBe(true)
    mark = run.output().length
    expect(
      await within(command.port.submit(constructInputs.start('play', { running: false })), 'the new start of play'),
    ).toMatchObject({ ok: true })
    const secondEnd = await line(run, PLAY_LINE, mark)
    const newPid = Number(/construct play runs in the process (\d+)/.exec(run.output().slice(mark))?.[1])
    expect(Number.isFinite(newPid)).toBe(true)
    expect(newPid).not.toBe(pid)
    const newBase = baseOf(PLAY_LINE.exec(run.output().slice(mark, secondEnd))?.[1] ?? '')
    expect(newBase).not.toBe('')
    await read(newBase)

    command.close()
    expect(await stopped(run)).toBe(0)
    expect(await refuses(newBase)).toBe(true)
    expect(alive(pid)).toBe(false)
    expect(alive(newPid)).toBe(false)
  })
})
