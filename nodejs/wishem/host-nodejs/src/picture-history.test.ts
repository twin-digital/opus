import { readFileSync } from 'node:fs'
import { mkdir, mkdtemp, readdir, readFile, rename, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { createByteIndex, createStore, storeInputs, validateModel } from '@thrashplay/wishem-core'
import type { ByteEntry, Model } from '@thrashplay/wishem-core'
import { createHub, hubInputs } from '@thrashplay/wishem-hub'
import type { Hub, Input, Port } from '@thrashplay/wishem-hub'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { attachPictureHistory } from './picture-history.js'
import type { PictureHistory, PictureHistoryFile } from './picture-history.js'
import { cid, comp } from './test/components.js'

vi.mock('node:fs/promises', async (importOriginal) => {
  const actual = await importOriginal<typeof import('node:fs/promises')>()
  return { ...actual, mkdir: vi.fn(actual.mkdir), rename: vi.fn(actual.rename), writeFile: vi.fn(actual.writeFile) }
})

const actualFs = await vi.importActual<typeof import('node:fs/promises')>('node:fs/promises')

const CT_IMG = 'ct_8a1c2d3e-4b5f-4a6b-8c7d-9e0f1a2b3c4d'
const FLD_BYTES = 'fld_1a2b3c4d-5e6f-4a7b-8c9d-0e1f2a3b4c5d'
const FLD_TITLE = 'fld_b81d04e7-2c6f-4a39-8d15-0e9a7f3c5b62'
const A1 = 'a_5f0e1d2c-3b4a-4c5d-9e8f-7a6b5c4d3e2f'
const E1 = 'e_c0d5e6f1-7a82-4b93-a104-5d6e7f8091a2'
const FILE = '.wishem/picture-history.json'
const KEY = `${A1}/${cid(A1, CT_IMG)}/${FLD_BYTES}`

const hashOf = (number: number) => `sha256-${number.toString(16).padStart(64, '0')}`
const H1 = hashOf(1)
const H2 = hashOf(2)
const H3 = hashOf(3)

/**
 * The time of the second `second` of the test clock.
 */
const at = (second: number) => new Date(Date.UTC(2026, 0, 1, 0, 0, second)).toISOString()

const imageType = {
  id: CT_IMG,
  label: 'Image',
  fields: [
    { id: FLD_BYTES, label: 'bytes', type: 'bytes', accept: ['image/*'] },
    { id: FLD_TITLE, label: 'title', type: 'string' },
  ],
}

const image = (owner: string, hash: string) => comp(owner, CT_IMG, { [FLD_BYTES]: hash, [FLD_TITLE]: 'Hero' })
const asset = (id: string, hash: string) => ({ id, enabled: true, components: [image(id, hash)] })

describe('attachPictureHistory', () => {
  let folder: string
  let lines: string[]
  let hub: Hub
  let client: Port
  let history: PictureHistory | undefined
  let second: number
  const inputs = storeInputs()

  const inFolder = (name: string) => path.join(folder, name)
  const fileText = () => readFile(inFolder(FILE), 'utf8')
  const fileValues = async () => (JSON.parse(await fileText()) as PictureHistoryFile).values
  const hidden = () => readdir(inFolder('.wishem')).catch(() => [] as string[])
  const list = () => history?.list(A1, cid(A1, CT_IMG), FLD_BYTES)
  const seed = async (content: unknown) => {
    await mkdir(inFolder('.wishem'), { recursive: true })
    await writeFile(inFolder(FILE), typeof content === 'string' ? content : JSON.stringify(content))
  }
  const seedList = (entries: { hash: string; at: string }[]) => seed({ version: 1, values: { [KEY]: entries } })

  const attach = () => {
    history = attachPictureHistory({
      hub,
      storeId: 'store',
      folder,
      now: () => new Date(at(second)),
      log: (line) => lines.push(line),
    })
    return history
  }

  /**
   * Makes the hub with the asset `A1` when `hash` is given. The byte index has `H1` to `H60`.
   */
  const startHub = (hash?: string) => {
    const model = { definitions: [imageType], entities: [], assets: hash === undefined ? [] : [asset(A1, hash)] }
    const checked = validateModel(model)
    if (!checked.ok) {
      throw new Error('the fixture is not correct')
    }
    const entries = Object.fromEntries(
      Array.from({ length: 60 }, (_, index): [string, ByteEntry] => [
        hashOf(index + 1),
        { mediaType: 'image/png', size: 1 },
      ]),
    )
    hub = createHub({
      subsystems: [
        createByteIndex({ id: 'bytes', entries }),
        createStore({ model: checked.model, byteIndex: 'bytes' }),
      ],
    })
    client = hub.attach({ id: 'client', kind: 'input' })
  }

  /**
   * Starts a hub with the asset and attaches the writer.
   */
  const start = async (hash?: string) => {
    startHub(hash)
    const attached = attach()
    hub.start()
    await attached.idle()
    return attached
  }

  /**
   * Submits an input at the second `time`, and waits for the write.
   */
  const send = async (input: Input, time: number) => {
    second = time
    expect(await client.submit(input)).toMatchObject({ ok: true })
    await history?.idle()
  }
  const set = (hash: string, time: number) =>
    send(inputs.setField({ component: cid(A1, CT_IMG), field: FLD_BYTES, value: hash }), time)

  beforeEach(async () => {
    vi.mocked(mkdir).mockImplementation(actualFs.mkdir)
    vi.mocked(writeFile).mockImplementation(actualFs.writeFile)
    vi.mocked(rename).mockReset()
    vi.mocked(rename).mockImplementation(actualFs.rename)
    lines = []
    second = 0
    history = undefined
    folder = await mkdtemp(path.join(tmpdir(), 'wishem-history-'))
  })

  afterEach(async () => {
    await history?.close()
    if (hub.status === 'running') {
      hub.stop()
    }
    await rm(folder, { recursive: true, force: true })
  })

  describe('The content of the picture history', () => {
    it('writes the form of the file', async () => {
      await start(H1)

      expect(JSON.parse(await fileText())).toEqual({ version: 1, values: { [KEY]: [{ hash: H1, at: at(0) }] } })
    })

    it('holds one hash one time, with the last time', async () => {
      await start(H1)
      await set(H2, 1)
      await set(H1, 2)

      expect(await fileValues()).toEqual({
        [KEY]: [
          { hash: H1, at: at(2) },
          { hash: H2, at: at(1) },
        ],
      })
      expect(list()).toEqual((await fileValues())[KEY])
    })

    it('holds 50 entries at the 51st hash, and not the oldest hash', async () => {
      await start(H1)
      for (let number = 2; number <= 51; number += 1) {
        await set(hashOf(number), number)
      }

      const hashes = (await fileValues())[KEY].map((entry) => entry.hash)
      expect(hashes).toEqual(Array.from({ length: 50 }, (_, index) => hashOf(51 - index)))
      expect(list()).toHaveLength(50)
    })

    it('removes the entries above 50 of a list that the file holds', async () => {
      await seedList(Array.from({ length: 60 }, (_, index) => ({ hash: hashOf(index + 1), at: at(60 - index) })))

      await start(H1)

      expect(list()?.map((entry) => entry.hash)).toEqual(Array.from({ length: 50 }, (_, index) => hashOf(index + 1)))
    })
  })

  describe('Each change of a value records the new hash', () => {
    it('records the hash of a set-field', async () => {
      await start(H1)
      await set(H2, 1)

      expect((await fileValues())[KEY]).toEqual([
        { hash: H2, at: at(1) },
        { hash: H1, at: at(0) },
      ])
    })

    it('records the hash of an added asset', async () => {
      await start()
      await send(inputs.addAsset(asset(A1, H3)), 1)

      expect(await fileValues()).toEqual({ [KEY]: [{ hash: H3, at: at(1) }] })
    })

    it('records the old hash of a rewind', async () => {
      await start(H1)
      await set(H2, 1)
      await send(hubInputs.rewind(0), 2)

      expect((await fileValues())[KEY]).toEqual([
        { hash: H1, at: at(2) },
        { hash: H2, at: at(1) },
      ])
    })

    it('records no entry for a change of a different field', async () => {
      await start(H1)
      await set(H2, 1)
      await send(inputs.setField({ component: cid(A1, CT_IMG), field: FLD_TITLE, value: 'Villain' }), 2)

      expect(list()).toEqual([
        { hash: H2, at: at(1) },
        { hash: H1, at: at(0) },
      ])
    })

    it('records nothing for a clear, and keeps the list', async () => {
      await start(H1)
      await set(H2, 1)
      await send(inputs.clearField({ component: cid(A1, CT_IMG), field: FLD_BYTES }), 2)

      expect((await fileValues())[KEY]).toEqual([
        { hash: H2, at: at(1) },
        { hash: H1, at: at(0) },
      ])
    })

    it('keeps the list of a removed asset, also after a change of a different value', async () => {
      await start(H1)
      await set(H2, 1)
      await send(inputs.removeAsset(A1), 2)
      await send(inputs.addEntity({ id: E1, enabled: true, components: [image(E1, H3)] }), 3)

      expect(await fileValues()).toEqual({
        [KEY]: [
          { hash: H2, at: at(1) },
          { hash: H1, at: at(0) },
        ],
      })
    })

    it('records no more after close', async () => {
      const attached = await start(H1)
      await attached.close()

      await send(inputs.setField({ component: cid(A1, CT_IMG), field: FLD_BYTES, value: H2 }), 1)

      expect(list()).toEqual([{ hash: H1, at: at(0) }])
    })
  })

  describe('The start records each value that the history does not have', () => {
    it('records the hash at a first start', async () => {
      second = 5
      await start(H1)

      expect(await fileValues()).toEqual({ [KEY]: [{ hash: H1, at: at(5) }] })
    })

    it('records a hash that the list does not hold as the newest', async () => {
      await seedList([{ hash: H1, at: at(1) }])
      second = 9
      await start(H2)

      expect((await fileValues())[KEY]).toEqual([
        { hash: H2, at: at(9) },
        { hash: H1, at: at(1) },
      ])
    })

    it('keeps a list that holds the hash of the value', async () => {
      const entries = [
        { hash: H2, at: at(2) },
        { hash: H1, at: at(1) },
      ]
      await seedList(entries)
      const before = await fileText()
      second = 9

      await start(H1)

      expect(list()).toEqual(entries)
      expect(await fileText()).toBe(before)
      expect(lines).toEqual([])
    })

    it('writes no file for a model with no bytes value', async () => {
      await start()

      expect(await hidden()).toEqual([])
    })
  })

  describe('A picture history file that is not correct', () => {
    it.each([
      ['text that is not JSON', '{ not json'],
      ['a different version', { version: 2, values: {} }],
      ['no values', { version: 1 }],
      ['values that are a list', { version: 1, values: [] }],
      ['a list that is not a list', { version: 1, values: { [KEY]: 'x' } }],
      ['an entry that is not an object', { version: 1, values: { [KEY]: ['x'] } }],
      ['an entry with no time', { version: 1, values: { [KEY]: [{ hash: H3 }] } }],
      ['the text null', 'null'],
    ])('logs one warning for %s, and replaces the file at the next write', async (_, content) => {
      await seed(content)

      await start(H1)

      expect(lines).toEqual([`wishem: ${FILE} is not a picture history, so a new history starts`])
      expect(await fileValues()).toEqual({ [KEY]: [{ hash: H1, at: at(0) }] })
    })

    it('logs one warning for a file that cannot be read, and the start ends', async () => {
      await mkdir(inFolder(FILE), { recursive: true })

      await start()

      expect(lines).toHaveLength(1)
      expect(lines[0]).toMatch(/^wishem: cannot read \.wishem\/picture-history\.json: .*EISDIR/)
      expect(list()).toEqual([])
    })

    it('leaves out an entry with a hash that is not a valid hash, with no line', async () => {
      await seedList([
        { hash: 'sha256-xyz', at: at(3) },
        { hash: H2, at: at(2) },
      ])

      await start(H1)

      expect(lines).toEqual([])
      expect((await fileValues())[KEY]).toEqual([
        { hash: H1, at: at(0) },
        { hash: H2, at: at(2) },
      ])
    })
  })

  describe('A write of the picture history', () => {
    it('renames a complete temporary file over the file', async () => {
      await start(H1)
      const seen: { before: string; next: string; target: string }[] = []
      vi.mocked(rename).mockImplementation(async (from, to) => {
        seen.push({ before: await fileText(), next: await readFile(String(from), 'utf8'), target: String(to) })
        await actualFs.rename(from, to)
      })

      await set(H2, 1)

      expect(seen).toHaveLength(1)
      expect(seen[0].target).toBe(inFolder(FILE))
      expect(seen[0].before).toContain(H1)
      expect(seen[0].before).not.toContain(H2)
      expect((JSON.parse(seen[0].next) as PictureHistoryFile).values[KEY]).toHaveLength(2)
      expect(await hidden()).toEqual(['picture-history.json'])
    })

    it('holds both changes after two changes in a short time', async () => {
      const attached = await start(H1)
      const pending = new Set<Promise<unknown>>()
      const tracked = <T>(call: Promise<T>) => {
        pending.add(call)
        const done = () => pending.delete(call)
        void call.then(done, done)
        return call
      }
      // Each write that can run now ends.
      const settle = async () => {
        do {
          await Promise.allSettled(pending)
          await new Promise((resolve) => setImmediate(resolve))
        } while (pending.size > 0)
      }
      vi.mocked(mkdir).mockImplementation((...args) => tracked(actualFs.mkdir(...args)))
      vi.mocked(writeFile).mockImplementation((...args) => tracked(actualFs.writeFile(...args)))
      vi.mocked(rename).mockImplementation((...args) => tracked(actualFs.rename(...args)))
      const held = Promise.withResolvers<undefined>()
      const release = Promise.withResolvers<undefined>()
      vi.mocked(rename).mockImplementationOnce(async (from, to) => {
        held.resolve(undefined)
        await release.promise
        await actualFs.rename(from, to)
      })
      const change = (hash: string) =>
        client.submit(inputs.setField({ component: cid(A1, CT_IMG), field: FLD_BYTES, value: hash }))
      second = 1
      let textAtIdle: Promise<string>
      try {
        await change(H2)
        await held.promise
        textAtIdle = attached.idle().then(() => readFileSync(inFolder(FILE), 'utf8'))
        await change(H3)
        await settle()
      } finally {
        release.resolve(undefined)
      }
      const text = await textAtIdle
      await settle()

      expect((await fileValues())[KEY].map((entry) => entry.hash)).toEqual([H3, H2, H1])
      expect(text).toBe(await fileText())
      expect(await hidden()).toEqual(['picture-history.json'])
    })

    it('logs one warning for a failed write, applies the next input, and writes the whole file later', async () => {
      await start(H1)
      vi.mocked(rename).mockRejectedValueOnce(new Error('disk full'))

      await set(H2, 1)

      expect(lines).toEqual([`wishem: cannot write ${FILE}: disk full`])
      expect(list()?.map((entry) => entry.hash)).toEqual([H2, H1])
      expect(await hidden()).toEqual(['picture-history.json'])

      await set(H3, 2)

      expect((await fileValues())[KEY].map((entry) => entry.hash)).toEqual([H3, H2, H1])
      expect(lines).toHaveLength(1)
    })
  })
})
