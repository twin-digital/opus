import { createHash } from 'node:crypto'
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { readModelBytes } from '@thrashplay/wishem-host-nodejs/model-bytes'
import { encode } from 'fast-png'
import { afterEach, describe, expect, it } from 'vitest'
import { freshCopy } from './index.js'
import { hashOf, modelFolderOf, readProductModel, readSlotAssets } from './test-support.js'

const folders: string[] = []

const copy = async (): Promise<string> => {
  const parent = await mkdtemp(join(tmpdir(), 'trial-game-swap-'))
  folders.push(parent)
  return freshCopy(join(parent, 'game'))
}

const hashOfBytes = (data: Uint8Array) => `sha256-${createHash('sha256').update(data).digest('hex')}`

afterEach(async () => {
  await Promise.all(folders.splice(0).map((folder) => rm(folder, { recursive: true, force: true })))
})

describe('The asset files of the project', () => {
  it('each PNG file holds the bytes of the hash of its asset, so a start of the workbench changes no value', async () => {
    const project = await copy()
    const model = await readProductModel(project)
    const bytes = await readModelBytes(modelFolderOf(project), model)
    const slots = await readSlotAssets(project)

    expect(bytes.problems).toEqual([])
    expect(bytes.edits).toEqual([])
    expect(bytes.restores).toEqual([])
    expect(Object.fromEntries(bytes.files)).toEqual(
      Object.fromEntries(slots.map((slot) => [`assets/${slot.name}.png`, hashOf(model, slot.asset)])),
    )
    for (const slot of slots) {
      expect(hashOfBytes(await readFile(join(project, slot.file))), slot.name).toBe(hashOf(model, slot.asset))
      expect(bytes.entries[hashOf(model, slot.asset)], slot.name).toMatchObject({
        mediaType: 'image/png',
        width: slot.width,
        height: slot.height,
      })
    }
  })

  it('a new PNG file of one slot is a new version of the image of that asset only', async () => {
    const project = await copy()
    const model = await readProductModel(project)
    const slots = await readSlotAssets(project)
    const slot = slots.find((candidate) => candidate.name === 'enemy-b')
    if (slot === undefined) {
      throw new Error('The manifest has no slot enemy-b.')
    }
    const art = encode({
      width: slot.width,
      height: slot.height,
      channels: 4,
      data: new Uint8Array(slot.width * slot.height * 4).map((_, at) => (at % 4 === 3 ? 255 : (at * 7) % 256)),
    })
    await writeFile(join(project, slot.file), art)

    const bytes = await readModelBytes(modelFolderOf(project), model)

    expect(bytes.problems).toEqual([])
    expect(bytes.edits).toEqual([{ path: 'assets/enemy-b.png', hash: hashOfBytes(art) }])
    // No script and no model file changes: the model of the copy is the model of the project.
    expect(await readProductModel(project)).toEqual(await readProductModel())
  })
})
