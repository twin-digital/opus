// Runs the steps 9 and 10 and the stop of step 11 of the test guide of the change 896 with the command as a child process.
import { rmSync } from 'node:fs'
import path from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { constructInputs } from '@thrashplay/wishem-construct-manager'
import { storeInputs, type Model } from '@thrashplay/wishem-core'
import { hubInputs } from '@thrashplay/wishem-hub'
import { COUNT_FIELD } from '@thrashplay/wishem-sample-product'
import {
  ENTRY_1,
  ENTRY_2,
  H1,
  H2,
  HOOK_TIMEOUT_MS,
  RING,
  RING2,
  alive,
  bytesOf,
  connect,
  endRuns,
  line,
  makeFolders,
  partWhen,
  save,
  started,
  stopped,
  welcome,
  writeProduct,
  type Folders,
  type Run,
} from './test/bytes-guide.js'

const COUNT_COMPONENT = 'c_3b9f1d2e-6a4c-4e7b-8d05-2f1a9c6e4b73'

describe('the test guide: the command with the bytes of an asset file and a product construct', () => {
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

  // 7 waits of at most 10 seconds each, and the starts, the writes, the reads, and the cleanup.
  it('does the steps 9 and 10, and the stop of step 11', { timeout: 100000 }, async () => {
    const { product } = folders
    const assetFile = path.join(product, 'assets', 'ring.png')
    writeProduct(product, H1)
    save(assetFile, bytesOf(RING))
    const { run, address } = await started(runs, folders)

    // The session has the entries of RING and RING2, and the value has the hash of RING.
    let mark = run.output().length
    save(assetFile, bytesOf(RING2))
    await line(run, /wishem: test: asset scan of product: read [1-9]\d*, sent 2\n/, mark)
    const saved = await welcome(address)
    const command = await connect(address, 'guide-command')
    mark = run.output().length
    expect(await command.port.submit(hubInputs.rewind(saved.seq - 1))).toMatchObject({ ok: true })
    await line(run, 'wishem: test: asset write of product: wrote 1, removed 0\n', mark)

    // Step 9: play runs, and its part bytes has the entries of the session.
    expect(await command.port.submit(constructInputs.start('play', { running: false }))).toMatchObject({ ok: true })
    await line(run, /wishem: construct play runs, link at ws:\/\/127\.0\.0\.1:\d+\/link\n/)
    const playAddress =
      /wishem: construct play runs, link at (ws:\/\/127\.0\.0\.1:\d+\/link)\n/.exec(run.output())?.[1] ?? ''
    expect(playAddress).not.toBe('')
    const pid = Number(/construct play runs in the process (\d+)/.exec(run.output())?.[1])
    const play = await connect(playAddress, 'guide-play')
    expect(play.port.read().bytes).toEqual({ [H1]: ENTRY_1, [H2]: ENTRY_2 })
    const count = (model: Model) =>
      Number(new RegExp(`"${COUNT_FIELD}":(\\d+)`).exec(JSON.stringify(model.entities))?.[1])
    const hashes = (model: Model) => JSON.stringify(model.assets[0].components[0].fields)
    expect(hashes(play.port.read().store as Model)).toContain(H1)
    const setCount = constructInputs.send(
      'play',
      storeInputs().setField({ component: COUNT_COMPONENT, field: COUNT_FIELD, value: 25 }),
    )
    expect(await command.port.submit(setCount)).toMatchObject({ ok: true })
    await partWhen(play.port, () => count(play.port.read().store as Model) === 25, 'no count 25 in play')

    // Step 10: a save of RING2 reaches play as a field input, and the live count stays.
    save(assetFile, bytesOf(RING2))
    await partWhen(play.port, () => hashes(play.port.read().store as Model).includes(H2), 'no new hash in play')
    expect(hashes(play.port.read().store as Model)).not.toContain(H1)
    expect(count(play.port.read().store as Model)).toBe(25)

    // Step 11: a stop ends play and the command.
    play.close()
    command.close()
    expect(await stopped(run)).toBe(0)
    expect(run.output()).toContain('wishem: construct play stopped')
    expect(alive(pid)).toBe(false)
  })
})
