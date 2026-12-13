import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { byteIndexInputs, createByteIndex, createStore, storeInputs, validateModel } from '@thrashplay/wishem-core'
import type { Component, Model } from '@thrashplay/wishem-core'
import { createHub, hubInputs } from '@thrashplay/wishem-hub'
import type { Hub, Port } from '@thrashplay/wishem-hub'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { createByteStore } from './byte-store.js'
import { contentHash } from './content-hash.js'
import { describeBytes } from './describe-bytes.js'
import type { ModelBytes } from './model-bytes.js'
import { attachModelFolderStorage } from './model-folder-storage.js'
import type { AssetScan, AssetWrite, ModelFolderStorage } from './model-folder-storage.js'
import { gif, RING, RING2, RING2_HASH, RING_HASH } from './test/bytes.js'
import { cid, comp } from './test/components.js'

const CT_IMG = 'ct_8a1c2d3e-4b5f-4a6b-8c7d-9e0f1a2b3c4d'
const FLD_BYTES = 'fld_1a2b3c4d-5e6f-4a7b-8c9d-0e1f2a3b4c5d'
const A1 = 'a_5f0e1d2c-3b4a-4c5d-9e8f-7a6b5c4d3e2f'
const A2 = 'a_6a1b2c3d-4e5f-4a6b-8c7d-9e0f1a2b3c4d'
const PATH1 = 'assets/image-5f0e1d2c.png'
const PERSON = gif(2, 3)
const PERSON_HASH = contentHash(PERSON)

const imageType = {
  id: CT_IMG,
  label: 'Image',
  fields: [{ id: FLD_BYTES, label: 'bytes', type: 'bytes', accept: ['image/*'] }],
}
const image = (owner: string, hash: string): Component => comp(owner, CT_IMG, { [FLD_BYTES]: hash })
const asset = (id: string, hash: string) => ({ id, enabled: true, components: [image(id, hash)] })
const mapEntry = (id: string, assetPath = PATH1) => ({
  path: assetPath,
  asset: id,
  component: cid(id, CT_IMG),
  field: FLD_BYTES,
})
const mapText = (...entries: ReturnType<typeof mapEntry>[]) => `${JSON.stringify({ files: entries }, null, 2)}\n`

describe('the writes of the asset files with real files', () => {
  let folder: string
  let lines: string[]
  let hub: Hub
  let storage: ModelFolderStorage
  let client: Port
  let ends: AssetWrite[]
  let scans: AssetScan[]
  let checks: (() => boolean)[]
  const inputs = storeInputs()
  const bytesInputs = byteIndexInputs('bytes')
  const file = (name: string) => path.join(folder, name)
  const read = (name: string) => new Uint8Array(fs.readFileSync(file(name)))
  const replaced = () => path.join(folder, '.wishem', 'replaced')
  const leftovers = () =>
    [folder, path.join(folder, 'assets')].flatMap((directory) =>
      fs.readdirSync(directory).filter((name) => name.endsWith('.wishem-old') || name.endsWith('.tmp')),
    )

  // Resolves when `check` holds. Each end of a write, each end of a scan and each line run the checks again.
  const until = (check: () => boolean) =>
    new Promise<void>((resolve) => {
      const run = () => {
        if (check()) {
          resolve()
          return true
        }
        return false
      }
      if (!run()) {
        checks.push(run)
      }
    })
  const notify = () => {
    checks = checks.filter((run) => !run())
  }

  const start = async (extra: {
    holdWrite?: (paths: readonly string[]) => Promise<void>
    onCommitStep?: (step: string, target: string) => void
    watch?: boolean
  }) => {
    const definitions = [imageType]
    fs.mkdirSync(file('definitions'))
    fs.writeFileSync(file(`definitions/${CT_IMG}.json`), JSON.stringify(imageType))
    const model = { definitions, entities: [], assets: [asset(A1, RING_HASH)] } as unknown as Model
    fs.writeFileSync(file('state.json'), JSON.stringify({ entities: [], assets: model.assets }))
    const hidden = createByteStore({ folder })
    for (const data of [RING, RING2, PERSON]) {
      await hidden.write(data)
    }
    fs.mkdirSync(file('assets'))
    fs.writeFileSync(file(PATH1), RING)
    fs.writeFileSync(file('asset-files.json'), mapText(mapEntry(A1)))
    const firstBytes: ModelBytes = {
      entries: { [RING_HASH]: describeBytes(RING) },
      files: new Map([[PATH1, RING_HASH]]),
      existing: new Set(),
      byteFiles: new Map(),
      map: [mapEntry(A1)],
      edits: [],
      held: [mapEntry(A1)],
      restores: [],
      problems: [],
      warnings: [],
    }
    const checked = validateModel(model)
    if (!checked.ok) {
      throw new Error('the fixture is not correct')
    }
    hub = createHub({
      subsystems: [
        createByteIndex({ id: 'bytes', entries: firstBytes.entries }),
        createStore({ model: checked.model, byteIndex: 'bytes' }),
      ],
    })
    storage = attachModelFolderStorage({
      folder,
      hub,
      first: checked.model,
      log: (line) => {
        lines.push(line)
        notify()
      },
      byteIndex: 'bytes',
      firstBytes,
      ...(extra.holdWrite === undefined ? {} : { holdWrite: extra.holdWrite }),
      ...(extra.onCommitStep === undefined ? {} : { onCommitStep: extra.onCommitStep }),
      onAssetWrite: (write) => {
        ends.push(write)
        notify()
      },
      onAssetScan: (scan) => {
        scans.push(scan)
        notify()
      },
    })
    hub.start()
    client = hub.attach({ id: 'client', kind: 'input' })
    if (extra.watch === true) {
      storage.watch()
    }
  }

  const submit = async (input: Parameters<Port['submit']>[0]) => {
    const before = ends.length
    expect((await client.submit(input)).ok).toBe(true)
    await until(() => ends.length > before)
  }
  const addBytes = (data: Uint8Array) => submit(bytesInputs.add({ hash: contentHash(data), ...describeBytes(data) }))
  const setImage = (hash: string) =>
    submit(inputs.setField({ component: cid(A1, CT_IMG), field: FLD_BYTES, value: hash }))

  beforeEach(() => {
    lines = []
    ends = []
    scans = []
    checks = []
    folder = fs.mkdtempSync(path.join(os.tmpdir(), 'wishem-asset-races-'))
  })

  afterEach(async () => {
    await storage.close()
    hub.stop()
    fs.rmSync(folder, { recursive: true, force: true })
  })

  it('does not overwrite an asset file that a person saves between the last read and the write', async () => {
    await start({
      holdWrite: (paths) => {
        if (paths.includes(PATH1)) {
          fs.writeFileSync(file(PATH1), PERSON)
        }
        return Promise.resolve()
      },
    })
    await addBytes(RING2)
    await setImage(RING2_HASH)
    expect(read(PATH1)).toEqual(PERSON)
    expect(leftovers()).toEqual([])
  })

  it('keeps a copy of asset-files.json that a person saves between the last read and the write', async () => {
    const PERSON_MAP = `${JSON.stringify({ files: [mapEntry(A1)], note: 'person' }, null, 2)}\n`
    let saved = false
    await start({
      holdWrite: (paths) => {
        if (paths.includes('asset-files.json') && !saved) {
          saved = true
          fs.writeFileSync(file('asset-files.json'), PERSON_MAP)
        }
        return Promise.resolve()
      },
    })
    await submit(inputs.addAsset(asset(A2, RING_HASH)))
    expect(fs.readFileSync(file('asset-files.json'), 'utf8')).toBe(
      mapText(mapEntry(A1), mapEntry(A2, 'assets/image-6a1b2c3d.png')),
    )
    const [name] = fs.readdirSync(replaced())
    expect(fs.readFileSync(path.join(replaced(), name, 'model', 'asset-files.json'), 'utf8')).toBe(PERSON_MAP)
    expect(leftovers()).toEqual([])
  })

  it('leaves no moved file and no replaced folder after a write that no person changed', async () => {
    await start({})
    await addBytes(RING2)
    await setImage(RING2_HASH)
    expect(read(PATH1)).toEqual(RING2)
    expect(leftovers()).toEqual([])
    expect(fs.existsSync(replaced())).toBe(false)
  })

  it('keeps a copy of the hand edit of an asset file that a rewind replaces, and names it in a line', async () => {
    await start({ watch: true })
    const before = hub.seq
    fs.writeFileSync(file(PATH1), PERSON)
    await until(() => JSON.stringify(hub.read().store).includes(PERSON_HASH))
    const rewind = ends.length
    const after = hub.seq
    expect((await client.submit(hubInputs.rewind(before))).ok).toBe(true)
    await until(() => ends.length > rewind)
    await until(() => lines.some((line) => line.startsWith('wishem: the rewind replaced')))
    expect(read(PATH1)).toEqual(RING)
    const [name] = fs.readdirSync(replaced())
    const kept = path.join(replaced(), name, 'assets', path.basename(PATH1))
    expect(new Uint8Array(fs.readFileSync(kept))).toEqual(PERSON)
    expect(lines.filter((line) => line.startsWith('wishem: the rewind replaced'))).toEqual([
      `wishem: the rewind replaced hand edits of ${PATH1}. They are in ${path.dirname(path.dirname(kept))}. A rewind to ${String(after)} restores them.`,
    ])
  })

  it('writes a later change after a save of a person stopped an asset write', async () => {
    let saved = false
    await start({
      holdWrite: (paths) => {
        if (paths.includes(PATH1) && !saved) {
          saved = true
          fs.writeFileSync(file(PATH1), PERSON)
        }
        return Promise.resolve()
      },
      watch: true,
    })
    await addBytes(RING2)
    await setImage(RING2_HASH)
    await until(() => JSON.stringify(hub.read().store).includes(PERSON_HASH))
    await submit(inputs.addAsset(asset(A2, RING2_HASH)))
    // The extension follows the gif of the person.
    expect(read('assets/image-5f0e1d2c.gif')).toEqual(PERSON)
    expect(fs.readFileSync(file('state.json'), 'utf8')).toContain(A2)
    expect(JSON.stringify(hub.read().store)).toContain(PERSON_HASH)
    expect(lines.filter((line) => line.includes('edited by hand at the same time, so the edit stays'))).toHaveLength(1)
  })

  it('reads the saved asset file after an edit at the write, with no watch', async () => {
    let saved = false
    await start({
      holdWrite: (paths) => {
        if (paths.includes(PATH1) && !saved) {
          saved = true
          fs.writeFileSync(file(PATH1), PERSON)
        }
        return Promise.resolve()
      },
    })
    await addBytes(RING2)
    await setImage(RING2_HASH)
    await until(() => scans.some((scan) => scan.read.includes(PATH1)))
    expect(JSON.stringify(hub.read().store)).toContain(PERSON_HASH)
    expect(read(PATH1)).toEqual(PERSON)
  })

  it('keeps a copy of an asset file that a person saves before its removal', async () => {
    await start({
      holdWrite: (paths) => {
        if (paths.includes(PATH1)) {
          fs.writeFileSync(file(PATH1), PERSON)
        }
        return Promise.resolve()
      },
    })
    await submit(inputs.removeAsset(A1))
    expect(fs.existsSync(file(PATH1))).toBe(false)
    const [name] = fs.readdirSync(replaced())
    const kept = path.join(replaced(), name, 'assets', path.basename(PATH1))
    expect(new Uint8Array(fs.readFileSync(kept))).toEqual(PERSON)
    expect(lines).toContain(`wishem: removed ${PATH1} (the file before it: ${kept})`)
    expect(ends.at(-1)?.removed).toEqual([PATH1])
    expect(leftovers()).toEqual([])
  })

  it('keeps a copy of a hand edit that the store holds, when the asset file is removed', async () => {
    await start({ watch: true })
    fs.writeFileSync(file(PATH1), PERSON)
    await until(() => JSON.stringify(hub.read().store).includes(PERSON_HASH))
    await submit(inputs.removeAsset(A1))
    expect(fs.existsSync(file(PATH1))).toBe(false)
    const [name] = fs.readdirSync(replaced())
    expect(new Uint8Array(fs.readFileSync(path.join(replaced(), name, 'assets', path.basename(PATH1))))).toEqual(PERSON)
  })

  it('removes an asset file that no person changed, with no copy', async () => {
    await start({})
    await submit(inputs.removeAsset(A1))
    expect(fs.existsSync(file(PATH1))).toBe(false)
    expect(leftovers()).toEqual([])
    expect(fs.existsSync(replaced())).toBe(false)
  })

  it('counts an asset file that a person removed first as removed', async () => {
    await start({
      holdWrite: (paths) => {
        if (paths.includes(PATH1)) {
          fs.rmSync(file(PATH1))
        }
        return Promise.resolve()
      },
    })
    await submit(inputs.removeAsset(A1))
    expect(ends.at(-1)?.removed).toEqual([PATH1])
    expect(lines).toEqual([])
    expect(fs.existsSync(replaced())).toBe(false)
  })

  it('leaves an asset file that a person saves before each try of its removal', async () => {
    let saves = 0
    await start({
      holdWrite: (paths) => {
        if (paths.includes(PATH1)) {
          saves += 1
          fs.writeFileSync(file(PATH1), gif(saves, 7))
        }
        return Promise.resolve()
      },
    })
    await submit(inputs.removeAsset(A1))
    expect(saves).toBe(3)
    expect(read(PATH1)).toEqual(gif(3, 7))
    expect(ends.at(-1)?.removed).toEqual([])
    expect(lines).toContain(`wishem: ${PATH1} was edited by hand at the same time, so it is not removed`)
    expect(leftovers()).toEqual([])
  })

  it.each([
    ['a link', RING],
    ['a dangling link', undefined],
  ])('removes %s in the place of an asset file, and leaves the target', async (_name, data) => {
    await start({})
    const target = file('elsewhere.png')
    if (data !== undefined) {
      fs.writeFileSync(target, data)
    }
    fs.rmSync(file(PATH1))
    fs.symlinkSync(target, file(PATH1))
    await submit(inputs.removeAsset(A1))
    expect(fs.lstatSync(file(PATH1), { throwIfNoEntry: false })).toBeUndefined()
    expect(fs.existsSync(target)).toBe(data !== undefined)
    expect(ends.at(-1)?.removed).toEqual([PATH1])
    expect(lines).toEqual([])
    expect(leftovers()).toEqual([])
  })

  it('names a removal in the line for a copy, when a person saves the file again during the removal', async () => {
    let saves = 0
    await start({
      holdWrite: (paths) => {
        if (paths.includes(PATH1) && saves === 0) {
          fs.writeFileSync(file(PATH1), PERSON)
        }
        return Promise.resolve()
      },
      onCommitStep: (step, target) => {
        if (step === 'moved' && target === file(PATH1) && saves === 0) {
          saves += 1
          fs.writeFileSync(target, RING2)
        }
      },
    })
    await submit(inputs.removeAsset(A1))
    expect(lines.filter((line) => line.includes('has a newer file'))).toEqual([
      expect.stringContaining(`wishem: ${PATH1} has a newer file, so the file of a removal that did not end is in `),
    ])
  })
})
