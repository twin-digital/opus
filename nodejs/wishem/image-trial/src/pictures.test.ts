// @vitest-environment node
import { createHash } from 'node:crypto'
import { mkdir, mkdtemp, readdir, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { GENERATE_TYPE } from '@thrashplay/wishem-image-pipeline'
import { afterEach, describe, expect, it } from 'vitest'
import { runCli } from './cli.js'
import { hash, ident, RECOLOUR_TYPE, stateOfHubSlots, WISHED_FILES, writeModel, type Spec } from './made-fixture.js'
import { copyPictures } from './pictures.js'
import type { RunFacts } from './run.js'

const folders: string[] = []

afterEach(async () => {
  await Promise.all(folders.splice(0).map((folder) => rm(folder, { recursive: true, force: true })))
})

const SIGNATURE = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])
const png = (tag: string): Buffer => Buffer.concat([SIGNATURE, Buffer.from(tag)])
const hashOf = (bytes: Uint8Array): string => `sha256-${createHash('sha256').update(bytes).digest('hex')}`

const FACTS = {
  trial: 't',
  run: 1,
  pin: 'p',
  gatewayPort: 40999,
  limits: { runUsd: 10, slotUsd: 5, minutes: 180, modelCalls: 50 },
  slots: 'all',
  thresholds: { picture: null, animation: null, screenshot: null, set: null },
  gates: {},
  judge: { samples: 3, model: 'm', checkModel: 'c' },
  designerModel: 'd',
  agentModel: 'a',
  briefSha256: 'b',
  criteriaSha256: 'c',
  criteriaMark: 'mark',
  pinCommit: 'p',
  pinSha256: 's',
  createdAt: '2026-12-16T00:00:00.000Z',
} satisfies Omit<RunFacts, 'project'>

interface Pipeline {
  /**
   * The slot file. No value: the slot has no file.
   */
  file?: Buffer
  /**
   * The hashes of the output of the stage `Generate`, which is stage 2.
   */
  output?: readonly string[]
}

interface World {
  run: string
  copy: string
  work: string
}

const writeCopy = async (copy: string, slots: Readonly<Record<string, Pipeline>>): Promise<void> => {
  const entries = Object.entries(slots).map(([name, pipeline]) => ({ name, pipeline, asset: ident('a', name) }))
  const real = await stateOfHubSlots(
    entries.map(({ asset, pipeline }) => ({
      asset,
      specs: [
        { type: RECOLOUR_TYPE, output: [], values: { name: 'Start' } },
        {
          type: GENERATE_TYPE,
          output: [...(pipeline.output ?? [])],
          values: { name: 'Generate' },
        } satisfies Spec,
      ],
    })),
  )
  await writeModel(join(copy, 'product', 'model'), real.product, real.product.definitions)
  await writeModel(join(copy, 'workbench', 'model'), real.workbench, real.workbench.definitions)
  await mkdir(join(copy, 'product', 'model', 'assets'), { recursive: true })
  await Promise.all(
    entries.flatMap(({ name, pipeline }) =>
      pipeline.file === undefined ?
        []
      : [writeFile(join(copy, 'product', 'model', 'assets', `${name}.png`), pipeline.file)],
    ),
  )
  await writeFile(
    join(copy, 'product', 'model', 'asset-files.json'),
    JSON.stringify({
      files: entries.map(({ name, asset }) => ({
        path: `assets/${name}.png`,
        asset,
        component: ident('c', asset),
        field: ident('fld', 'bytes'),
      })),
    }),
  )
  await writeFile(
    join(copy, 'asset-slots.json'),
    JSON.stringify({ slots: entries.map(({ name }) => ({ name, width: 8, height: 8, description: '' })) }),
  )
  await mkdir(join(copy, 'workbench', 'scripts'), { recursive: true })
  for (const [name, text] of Object.entries(WISHED_FILES)) {
    await writeFile(join(copy, 'workbench', 'scripts', name), text)
  }
}

/**
 * Puts bytes in the hidden byte store of the workbench model folder and gives the hash.
 */
const store = async (copy: string, bytes: Buffer, hashName = hashOf(bytes)): Promise<string> => {
  const blobs = join(copy, 'workbench', 'model', '.wishem', 'blobs')
  await mkdir(blobs, { recursive: true })
  await writeFile(join(blobs, hashName), bytes)
  return hashName
}

const makeWorld = async (facts: Partial<RunFacts> = {}): Promise<World> => {
  const base = await mkdtemp(join(tmpdir(), 'image-trial-pictures-'))
  folders.push(base)
  const run = join(base, 'run')
  const copy = join(base, 'copy')
  const work = join(run, 'work')
  await mkdir(join(run, 'private'), { recursive: true })
  await mkdir(work)
  await writeFile(join(run, 'private', 'run.json'), JSON.stringify({ ...FACTS, project: copy, work, ...facts }))
  return { run, copy, work }
}

const listing = async (folder: string): Promise<string[]> =>
  (await readdir(folder, { recursive: true })).map(String).sort()

const cli = async (...argv: string[]) => {
  let out = ''
  let err = ''
  const code = await runCli(argv, { io: { out: (text) => (out += text), err: (text) => (err += text) } })
  return { code, out, err }
}

describe('pictures', () => {
  it('writes the slot file and the pictures of the stages with the names of the spec', async () => {
    const world = await makeWorld()
    const first = await store(world.copy, png('one'))
    const second = await store(world.copy, png('two'))
    await writeCopy(world.copy, { 'player-ship': { file: png('slot'), output: [first, second] } })

    const result = await copyPictures(world.run)

    const folder = join(world.work, 'pictures')
    expect(await listing(folder)).toEqual([
      'player-ship',
      'player-ship.png',
      'player-ship/2-generate-1.png',
      'player-ship/2-generate-2.png',
    ])
    expect(await readFile(join(folder, 'player-ship.png'))).toEqual(png('slot'))
    expect(await readFile(join(folder, 'player-ship', '2-generate-1.png'))).toEqual(png('one'))
    expect(await readFile(join(folder, 'player-ship', '2-generate-2.png'))).toEqual(png('two'))
    expect(result.files).toHaveLength(3)
    expect(result.lines).toEqual([])
  })

  it('removes the files of an earlier run', async () => {
    const world = await makeWorld()
    const pictures = await Promise.all(['a', 'b', 'c'].map((tag) => store(world.copy, png(tag))))
    await writeCopy(world.copy, { 'player-ship': { file: png('slot'), output: pictures } })
    await copyPictures(world.run)
    expect(await listing(join(world.work, 'pictures', 'player-ship'))).toHaveLength(3)

    await writeCopy(world.copy, { 'player-ship': { file: png('slot'), output: [pictures[2]] } })
    await mkdir(join(world.work, 'pictures', 'old-slot'), { recursive: true })
    await writeFile(join(world.work, 'pictures', 'old-slot.png'), 'stale')
    const result = await copyPictures(world.run)

    expect(await listing(join(world.work, 'pictures'))).toEqual([
      'player-ship',
      'player-ship.png',
      'player-ship/2-generate-1.png',
    ])
    expect(await readFile(join(world.work, 'pictures', 'player-ship', '2-generate-1.png'))).toEqual(png('c'))
    expect(result.files).toHaveLength(2)
  })

  it('names the slot with no file, the picture with no bytes, and the file that is not a PNG file', async () => {
    const world = await makeWorld()
    const good = await store(world.copy, png('good'))
    const text = await store(world.copy, Buffer.from('not a picture'))
    await writeCopy(world.copy, {
      'shield-block': { output: [] },
      rock: { file: png('rock'), output: [good, hash('9'), text] },
    })

    const result = await cli('pictures', world.run)

    expect(result.code).toBe(0)
    expect(result.err).toBe('')
    expect(result.out.split('\n')).toEqual([
      'pictures: shield-block has no picture',
      'pictures: rock stage 2 picture 2 has no bytes',
      'pictures: rock stage 2 picture 3 is not a PNG file',
      `pictures: 2 files in ${join(world.work, 'pictures')}`,
      '',
    ])
    expect(await listing(join(world.work, 'pictures'))).toEqual(['rock', 'rock.png', 'rock/2-generate-1.png'])
  })

  it('refuses a run with no work key and changes no file', async () => {
    const world = await makeWorld()
    const facts = JSON.parse(await readFile(join(world.run, 'private', 'run.json'), 'utf8')) as Record<string, unknown>
    delete facts.work
    await writeFile(join(world.run, 'private', 'run.json'), JSON.stringify(facts))
    await writeCopy(world.copy, { rock: { file: png('rock') } })

    const result = await cli('pictures', world.run)

    expect(result.code).toBe(1)
    expect(result.err).toBe('pictures: the run has no work folder; make the run again with init.\n')
    expect(result.out).toBe('')
    expect(await listing(world.work)).toEqual([])
    expect(await listing(world.run)).toEqual(['private', 'private/run.json', 'work'])
  })

  it('gives exit code 1 for a folder that is not a run', async () => {
    const world = await makeWorld()
    const result = await cli('pictures', join(world.run, 'work'))
    expect(result.code).toBe(1)
    expect(result.err).toContain('pictures: ')
    expect(result.err).toContain('is not a run folder')
  })
})
