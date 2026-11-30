// Runs the steps 1 to 11 of the test guide of the change 895 with the command as a child process.
import { spawn, type ChildProcess } from 'node:child_process'
import { cpSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, renameSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { constructInputs } from '@thrashplay/wishem-construct-manager'
import type { ConstructEntry, ConstructList } from '@thrashplay/wishem-construct-manager'
import { byteIndexInputs, storeInputs, type Model } from '@thrashplay/wishem-core'
import { hubInputs, openLink, webSocketChannel, type Port } from '@thrashplay/wishem-hub'
import { COUNT_FIELD } from '@thrashplay/wishem-sample-product'

const packageRoot = path.resolve(import.meta.dirname, '..')
const cli = path.join(packageRoot, 'dist', 'cli.js')
const workbenchModel = path.join(packageRoot, '..', 'workbench', 'model')
const sampleModel = path.join(packageRoot, '..', 'sample-product', 'model')

const IMAGE_TYPE = 'ct_0b6c1f4e-2d3a-4e5f-8a9b-1c2d3e4f5a6b'
const IMAGE_BYTES = 'fld_1a2b3c4d-5e6f-4a7b-8c9d-0e1f2a3b4c5d'
const PICTURE_TYPE = 'ct_2c3d4e5f-6a7b-4c8d-9e0f-1a2b3c4d5e6f'
const PICTURE_IMAGE = 'fld_3d4e5f6a-7b8c-4d9e-8f0a-1b2c3d4e5f6a'
const PICTURE_COMPONENT = 'c_4e5f6a7b-8c9d-4e0f-9a1b-2c3d4e5f6a7b'
const ENTITY = 'e_99969ed3-f499-4dbb-bf6d-958db4542884'
const ASSET_1 = 'a_5f0e1d2c-3b4a-4c5d-9e8f-7a6b5c4d3e2f'
const ASSET_1_COMPONENT = 'c_9d8c7b6a-5f4e-4d3c-8b2a-1f0e9d8c7b6a'
const ASSET_2 = 'a_6a1f2e3d-4c5b-4d6e-8f9a-0b1c2d3e4f5a'
const ASSET_2_COMPONENT = 'c_0e9d8c7b-6a5f-4e4d-9c3b-2a1f0e9d8c7b'
// The PNG files RING and RING2 of the design of the change 896, with their hashes.
const RING = 'iVBORw0KGgoAAAANSUhEUgAAAAIAAAACCAIAAAD91JpzAAAAEklEQVR42mM4sUDjxAINBggFAC5OBkHZQ0R9AAAAAElFTkSuQmCC'
const RING2 = 'iVBORw0KGgoAAAANSUhEUgAAAAMAAAABCAIAAACUgoPjAAAADUlEQVR42mPQCDgBQQAQ6gPBPg3YTwAAAABJRU5ErkJggg=='
const H1 = 'sha256-e10544b438d900eec0fafef3aac64a68857cd189e4ba24d0a84985931bcdd228'
const H2 = 'sha256-41ac191451363711c1db22216e91eed834d33e80357885581766ab2ffc2007d0'
const TITLE_COMPONENT = 'c_5d1f8a3e-2b7c-4d90-8e6a-9f4b3c2d1e05'
const TITLE_FIELD = 'fld_b81d04e7-2c6f-4a39-8d15-0e9a7f3c5b62'
const COUNT_COMPONENT = 'c_3b9f1d2e-6a4c-4e7b-8d05-2f1a9c6e4b73'

const H2_UPPER = `sha256-${H2.slice('sha256-'.length).toUpperCase()}`
const BYTES_PROBLEM = `Asset ${ASSET_1} has the value "${H2_UPPER}" for the field "bytes" of "Image", which is not "sha256-" and 64 hexadecimal digits in lowercase`

interface Client {
  port: Port
  close: () => void
}

interface Run {
  child: ChildProcess
  output: () => string
  exit: Promise<number | null>
}

interface Asset {
  id: string
  enabled: boolean
  components: { id: string; type: string; enabled: boolean; fields: Record<string, unknown> }[]
}

interface StateFile {
  entities: { id: string; components: { fields: Record<string, unknown> }[] }[]
  assets?: Asset[]
}

const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms))

/** The limit of a wait: at least 3 times the expected time of less than 0.2 seconds. */
const WAIT_MS = 5000
const STAY_WAIT_MS = 5000
const EXIT_WAIT_MS = 15000
/** More than the sum of the waits of one `afterEach`. */
const HOOK_TIMEOUT_MS = 60000

const until = async (check: () => boolean, describeState: () => string, ms = WAIT_MS) => {
  const deadline = Date.now() + ms
  while (!check()) {
    if (Date.now() > deadline) {
      throw new Error(`timeout: ${describeState()}`)
    }
    await wait(25)
  }
}

const withinLimit = async <T>(promise: Promise<T>, ms: number, describeState: () => string) => {
  let timer: NodeJS.Timeout | undefined
  const limit = new Promise<never>((_resolve, reject) => {
    timer = setTimeout(() => {
      reject(new Error(`timeout: ${describeState()}`))
    }, ms)
  })
  try {
    return await Promise.race([promise, limit])
  } finally {
    clearTimeout(timer)
  }
}

/** The processes of the command that stay alive and are not zombies. */
const alive = (pid: number) => {
  try {
    process.kill(pid, 0)
  } catch {
    return false
  }
  try {
    return !/^\d+ \(.*\) Z /.test(readFileSync(`/proc/${String(pid)}/stat`, 'utf8'))
  } catch {
    return false
  }
}

// eslint-disable-next-line @typescript-eslint/no-unnecessary-type-parameters
const readJson = <T>(file: string) => JSON.parse(readFileSync(file, 'utf8')) as T
// A rename makes the hand edit one change, so the file watch never reads a part of the file.
const writeJson = (file: string, value: unknown) => {
  const part = `${file}.part`
  writeFileSync(part, JSON.stringify(value, null, 2))
  renameSync(part, file)
}

const assetIds = (model: Model) => model.assets.map((asset) => asset.id)
const hashOf = (model: Model, assetId: string) =>
  JSON.stringify(model.assets.find((asset) => asset.id === assetId)?.components[0].fields)
const countOf = (model: Model) =>
  Number(new RegExp(`"${COUNT_FIELD}":(\\d+)`).exec(JSON.stringify(model.entities))?.[1])

describe('the test guide: the command with the assets of a product', () => {
  let folder = ''
  let model = ''
  let product = ''
  const runs: Run[] = []
  const clients: Client[] = []

  const start = (): Run => {
    const child = spawn(process.execPath, [cli, 'start', model, '--product', product, '--port', '0'], {
      detached: true,
      stdio: ['ignore', 'pipe', 'pipe'],
    })
    let text = ''
    child.stdout.on('data', (chunk: Buffer) => (text += chunk.toString()))
    child.stderr.on('data', (chunk: Buffer) => (text += chunk.toString()))
    const run = {
      child,
      output: () => text,
      exit: new Promise<number | null>((resolve) => child.once('close', resolve)),
    }
    runs.push(run)
    return run
  }

  const connect = async (address: string, id: string): Promise<Client> => {
    const socket = new WebSocket(address)
    const link = await openLink(await webSocketChannel(socket), [{ id, kind: 'input' }])
    const client = {
      port: link.ports[id],
      close: () => {
        link.close()
      },
    }
    clients.push(client)
    return client
  }

  // Step 1: the two component types, the asset, and the use.
  const writeProduct = () => {
    const definitions = path.join(product, 'definitions')
    writeJson(path.join(definitions, 'image.json'), {
      id: IMAGE_TYPE,
      label: 'Image',
      fields: [{ id: IMAGE_BYTES, label: 'bytes', type: 'bytes', accept: ['image/*'] }],
    })
    writeJson(path.join(definitions, 'picture.json'), {
      id: PICTURE_TYPE,
      label: 'Picture',
      fields: [{ id: PICTURE_IMAGE, label: 'image', type: 'asset', requires: IMAGE_TYPE }],
    })
    const stateFile = path.join(product, 'state.json')
    const state = readJson<StateFile & { entities: { components: unknown[] }[] }>(stateFile)
    state.entities[0].components.push({
      id: PICTURE_COMPONENT,
      type: PICTURE_TYPE,
      enabled: true,
      fields: { [PICTURE_IMAGE]: ASSET_1 },
    })
    state.assets = [
      {
        id: ASSET_1,
        enabled: true,
        components: [{ id: ASSET_1_COMPONENT, type: IMAGE_TYPE, enabled: true, fields: { [IMAGE_BYTES]: H1 } }],
      },
    ]
    writeJson(stateFile, state)
    // The hidden store holds the bytes of both hashes before the start.
    const blobs = path.join(product, '.wishem', 'blobs')
    mkdirSync(blobs, { recursive: true })
    writeFileSync(path.join(blobs, H1), Buffer.from(RING, 'base64'))
    writeFileSync(path.join(blobs, H2), Buffer.from(RING2, 'base64'))
  }

  beforeEach(() => {
    folder = mkdtempSync(path.join(tmpdir(), 'wishem-command-assets-guide-'))
    model = path.join(folder, 'model')
    product = path.join(folder, 'product')
    cpSync(workbenchModel, model, { recursive: true })
    cpSync(sampleModel, product, { recursive: true })
    writeProduct()
  })

  afterEach(async () => {
    clients.splice(0).forEach((client) => {
      client.close()
    })
    const pids = new Set<number>()
    const commandPids: number[] = []
    for (const run of runs.splice(0)) {
      if (run.child.exitCode === null && run.child.signalCode === null) {
        run.child.kill('SIGKILL')
        await run.exit
      }
      commandPids.push(run.child.pid ?? 0)
      for (const match of run.output().matchAll(/runs in the process (\d+)/g)) {
        pids.add(Number(match[1]))
      }
    }
    for (const pid of pids) {
      if (!Number.isInteger(pid) || pid <= 1) {
        continue
      }
      try {
        process.kill(pid, 'SIGKILL')
      } catch {
        // the process ended
      }
    }
    for (const pid of [...pids, ...commandPids]) {
      if (pid > 1) {
        await until(
          () => !alive(pid),
          () => `process ${String(pid)} stays`,
          STAY_WAIT_MS,
        )
      }
    }
    rmSync(folder, { recursive: true, force: true })
  }, HOOK_TIMEOUT_MS)

  it('does the steps 1 to 11', { timeout: 80000 }, async () => {
    expect(readdirSync(path.join(product, 'definitions'))).toEqual(
      expect.arrayContaining(['image.json', 'picture.json']),
    )

    // Step 2: the lines of the start.
    const run = start()
    await until(
      () => run.output().includes('link at') || run.child.exitCode !== null,
      () => run.output(),
    )
    const lines = run.output().trimEnd().split('\n')
    expect(lines.slice(0, 4)).toEqual([
      `wishem: model ${model}`,
      `wishem: product ${product}`,
      'wishem: 1 component type, 1 entity',
      'wishem: product: 4 component types, 1 entity, 1 asset',
    ])
    expect(lines).toHaveLength(5)
    const address = /^wishem: link at (ws:\/\/127\.0\.0\.1:\d+\/link)$/.exec(lines[4])?.[1] ?? ''
    expect(address).not.toBe('')
    const commandPid = run.child.pid ?? 0
    const command = await connect(address, 'guide-command')
    const productModel = () => command.port.read().product as Model
    const send = (input: object) => command.port.submit(input as never)

    // Step 3: the part product has the asset.
    expect(JSON.stringify(productModel())).toMatch(/"assets":\[\{"id":"a_[^"]*"/)
    expect(assetIds(productModel())).toEqual([ASSET_1])

    // Step 4: a use refuses the removal of its asset.
    const refused = await send(storeInputs('product').removeAsset(ASSET_1))
    expect(refused).toMatchObject({ ok: false, reason: 'invalid' })
    expect(JSON.stringify(refused)).toContain(
      `Entity ${ENTITY} has the field \\"image\\" of \\"Picture\\", which refers to the asset \\"${ASSET_1}\\", and no asset has that ID`,
    )
    expect(assetIds(productModel())).toEqual([ASSET_1])

    // Step 5: add a second asset and use it. The byte index gets the entry of the second picture first.
    expect(
      await send(
        byteIndexInputs('product-bytes').add({ hash: H2, mediaType: 'image/png', size: 70, width: 3, height: 1 }),
      ),
    ).toMatchObject({ ok: true })
    const added = await send(
      storeInputs('product').addAsset({
        id: ASSET_2,
        enabled: true,
        components: [{ id: ASSET_2_COMPONENT, type: IMAGE_TYPE, enabled: true, fields: { [IMAGE_BYTES]: H2 } }],
      }),
    )
    expect(added).toMatchObject({ ok: true })
    const used = await send(
      storeInputs('product').setField({ component: PICTURE_COMPONENT, field: PICTURE_IMAGE, value: ASSET_2 }),
    )
    expect(used).toMatchObject({ ok: true })
    const seq = (used as { seq: number }).seq
    const stateFile = path.join(product, 'state.json')
    const useOf = (state: StateFile) => Object.values(state.entities[0].components[2].fields)[0]
    await until(
      () => useOf(readJson<StateFile>(stateFile)) === ASSET_2,
      () => readFileSync(stateFile, 'utf8'),
    )
    expect(readJson<StateFile>(stateFile).assets?.map((asset) => asset.id)).toEqual([ASSET_1, ASSET_2])

    // Step 6: the undo restores the first asset in the use.
    expect(await send(hubInputs.rewind(seq - 1))).toMatchObject({ ok: true })
    await until(
      () => useOf(readJson<StateFile>(stateFile)) === ASSET_1,
      () => readFileSync(stateFile, 'utf8'),
    )
    expect(readJson<StateFile>(stateFile).assets?.map((asset) => asset.id)).toEqual([ASSET_1, ASSET_2])
    expect(useOf(readJson<StateFile>(stateFile))).not.toBe(ASSET_2)
    expect(assetIds(productModel())).toEqual([ASSET_1, ASSET_2])

    // Step 7: play runs, and has a live count of 25.
    expect(await send(constructInputs.start('play', { running: false }))).toMatchObject({ ok: true })
    const entryOf = (): ConstructEntry | undefined => (command.port.read().constructs as ConstructList).constructs.play
    await until(
      () => entryOf()?.status === 'running' && entryOf()?.link !== undefined,
      () => run.output(),
    )
    const pid = Number(/construct play runs in the process (\d+)/.exec(run.output())?.[1])
    expect(pid).toBeGreaterThan(1)
    expect(pid).not.toBe(commandPid)
    const playAddress = entryOf()?.link ?? ''
    expect(run.output()).toContain(`wishem: construct play runs, link at ${playAddress}`)
    const play = await connect(playAddress, 'guide-play')
    const playModel = () => play.port.read().store as Model
    expect(assetIds(playModel())).toEqual([ASSET_1, ASSET_2])
    const setCount = constructInputs.send(
      'play',
      storeInputs().setField({ component: COUNT_COMPONENT, field: COUNT_FIELD, value: 25 }),
    )
    expect(await send(setCount)).toMatchObject({ ok: true })
    await until(
      () => countOf(playModel()) === 25,
      () => JSON.stringify(playModel().entities),
    )

    // Step 8: a new hash reaches play, and the count stays.
    expect(hashOf(playModel(), ASSET_1)).toContain(H1)
    const changed = await send(
      storeInputs('product').setField({ component: ASSET_1_COMPONENT, field: IMAGE_BYTES, value: H2 }),
    )
    expect(changed).toMatchObject({ ok: true })
    await until(
      () => hashOf(playModel(), ASSET_1).includes(H2),
      () => JSON.stringify(playModel().assets),
    )
    expect(hashOf(playModel(), ASSET_2)).toContain(H2)
    expect(countOf(playModel())).toBe(25)
    await until(
      () => readJson<StateFile>(stateFile).assets?.[0].components[0].fields[IMAGE_BYTES] === H2,
      () => readFileSync(stateFile, 'utf8'),
    )

    // Step 9: a hash in uppercase is a problem, and the last correct model stays.
    const upper = readJson<StateFile>(stateFile)
    const first = upper.assets?.[0].components[0]
    if (first) {
      first.fields[IMAGE_BYTES] = H2_UPPER
    }
    writeJson(stateFile, upper)
    await until(
      () => run.output().includes('wishem: product: the last correct model stays'),
      () => run.output(),
    )
    const outputLines = run.output().trimEnd().split('\n')
    const problemIndex = outputLines.findIndex((line) => line.startsWith('wishem: problem in '))
    expect(outputLines[problemIndex]).toBe(`wishem: problem in ${stateFile}: ${BYTES_PROBLEM}`)
    expect(outputLines[problemIndex + 1]).toBe('wishem: product: the last correct model stays')
    expect(hashOf(productModel(), ASSET_1)).toContain(H2)
    const linesBefore = outputLines.length

    if (first) {
      first.fields[IMAGE_BYTES] = H2
    }
    writeJson(stateFile, upper)
    const recovered = 'wishem: product: the model is correct: 4 component types, 1 entity, 2 assets'
    await until(
      () => run.output().includes(recovered),
      () => run.output(),
    )
    const after = run.output().trimEnd().split('\n').slice(linesBefore)
    expect(after.at(-1)).toBe(recovered)
    expect(after.filter((line) => line === recovered)).toHaveLength(1)
    expect(hashOf(productModel(), ASSET_1)).toContain(H2)
    expect(hashOf(productModel(), ASSET_1)).not.toMatch(/[A-F]/)

    // Step 10: a new title reaches the model folder, and a stop ends play and the command.
    const modelFile = path.join(model, 'state.json')
    expect(
      await send(storeInputs().setField({ component: TITLE_COMPONENT, field: TITLE_FIELD, value: 'Assets' })),
    ).toMatchObject({ ok: true })
    await until(
      () => readFileSync(modelFile, 'utf8').includes('"Assets"'),
      () => readFileSync(modelFile, 'utf8'),
    )
    process.kill(-commandPid, 'SIGINT')
    expect(await withinLimit(run.exit, EXIT_WAIT_MS, () => `no exit: ${run.output()}`)).toBe(0)
    expect(run.output()).toContain('wishem: construct play stopped')
    await until(
      () => !alive(pid),
      () => `process ${String(pid)} runs`,
    )
    expect(Object.keys(readJson<StateFile>(stateFile))).toEqual(['entities', 'assets'])

    // Step 11: a model folder with no asset has no key assets.
    const baseState = readJson<StateFile>(modelFile)
    expect(Object.keys(baseState)).toEqual(['entities'])
    expect(Object.values(baseState.entities[0].components[0].fields)[0]).toBe('Assets')
  })
})
