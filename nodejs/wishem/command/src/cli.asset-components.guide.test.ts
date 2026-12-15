// Runs the steps 1 to 9 of the test guide of the change 906-asset-component-inputs with the command as a child process.
import { existsSync, readFileSync, readdirSync, rmSync } from 'node:fs'
import path from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { hubInputs } from '@thrashplay/wishem-hub'
import { IMAGE_BYTES_FIELD, IMAGE_TYPE, SAMPLE_ENTITY } from '@thrashplay/wishem-sample-product'
import {
  ASSET,
  ASSET_COMPONENT,
  H1,
  HOOK_TIMEOUT_MS,
  RING,
  bytesOf,
  connect,
  endRuns,
  line,
  makeFolders,
  readJson,
  save,
  started,
  stopped,
  within,
  writeProduct,
  type Folders,
  type Run,
} from './test/bytes-guide.js'

const NEW_COMPONENT = 'c_5a6b7c8d-9e0f-4a1b-8c2d-3e4f5a6b7c8d'

interface StateFile {
  assets: { id: string; components: { id: string; fields: Record<string, unknown> }[] }[]
}

describe('the test guide: the inputs for a component of an asset in the command', () => {
  let folders: Folders
  const runs: Run[] = []

  beforeEach(() => {
    folders = makeFolders()
  })

  afterEach(async () => {
    let problems: Awaited<ReturnType<typeof endRuns>>
    try {
      problems = await endRuns(runs)
    } finally {
      rmSync(folders.folder, { recursive: true, force: true })
    }
    expect(problems).toEqual([])
  }, HOOK_TIMEOUT_MS)

  // Waits of `line`, `until`, `exited`: 2 starts, 7 write lines, 2 stops (11).
  // Waits of `within`: 1 connect, 6 submits, 2 rewinds (9).
  // 20 waits of WAIT_MS (5000 ms) are 100000 ms. The timeout is above that sum and below 150 s.
  it('does the steps 1 to 9', { timeout: 130000 }, async () => {
    const { model, product } = folders
    const assetFile = path.join(product, 'assets', 'ring.png')
    const stateFile = path.join(product, 'state.json')
    const mapFile = path.join(product, 'asset-files.json')
    const definitionFile = path.join(product, 'definitions', `${IMAGE_TYPE}.json`)
    const blob = path.join(product, '.wishem', 'blobs', H1)
    const assets = () => readdirSync(path.join(product, 'assets'))
    const state = () => (readJson(stateFile) as StateFile).assets
    const componentIds = () => state()[0].components.map((component) => component.id)
    const hashCount = () => readFileSync(stateFile, 'utf8').split(H1).length - 1
    const mapHas = (component: string) =>
      (readJson(mapFile) as { files: { component: string }[] }).files.some((entry) => entry.component === component)
    const definitionFields = () => (readJson(definitionFile) as { fields: { label: string }[] }).fields
    const problemsOf = (result: unknown) =>
      (result as { problems: { message: string }[] }).problems.map((problem) => problem.message)
    const writeLine = (wrote: number, removed: number) =>
      `wishem: test: asset write of product: wrote ${String(wrote)}, removed ${String(removed)}\n`

    // Step 1: the product with the asset, a use of it, and the bytes of RING.
    writeProduct(product, H1)
    save(assetFile, bytesOf(RING))
    const { run, address } = await started(runs, folders)
    expect(run.output().split('\n').slice(0, 5)).toEqual([
      `wishem: model ${model}`,
      `wishem: product ${product}`,
      // 6 types of the model and the 8 check stages of builtInDefinitions (image-pipeline)
      'wishem: 14 component types, 1 entity',
      'wishem: product: 4 component types, 1 entity, 1 asset',
      `wishem: link at ${address}`,
    ])
    expect(run.output()).not.toContain('problem')
    await line(run, writeLine(0, 0))
    expect(assets()).toEqual(['ring.png'])
    const client = await within(connect(address, 'guide-command'), 'the link of the command')
    const send = (type: string, payload: unknown) => within(client.port.submit({ type, payload }), `the input ${type}`)
    const rewind = (seq: number, what: string) => within(client.port.submit(hubInputs.rewind(seq)), what)

    // Step 2: a use requires the component.
    const refusedUse = await send('product/remove-component', { component: ASSET_COMPONENT })
    expect(refusedUse).toMatchObject({ ok: false, reason: 'invalid' })
    expect(problemsOf(refusedUse)).toEqual([
      `Entity ${SAMPLE_ENTITY} has the field "image" of "Sprite", which refers to the asset "${ASSET}", which has no component of the type "Image"`,
    ])
    expect(assets()).toEqual(['ring.png'])

    // Step 3: a second component of the asset, after the first.
    let mark = run.output().length
    const added = await send('product/add-component', {
      asset: ASSET,
      component: { id: NEW_COMPONENT, type: IMAGE_TYPE, fields: {} },
    })
    expect(added).toMatchObject({ ok: true })
    await line(run, writeLine(0, 0), mark)
    expect(componentIds()).toEqual([ASSET_COMPONENT, NEW_COMPONENT])

    // Step 4: two owners.
    const refusedOwners = await send('product/add-component', {
      entity: SAMPLE_ENTITY,
      asset: ASSET,
      component: { id: NEW_COMPONENT, type: IMAGE_TYPE, fields: {} },
    })
    expect(refusedOwners).toMatchObject({ ok: false, reason: 'invalid' })
    expect(problemsOf(refusedOwners)).toEqual([
      'The payload has the keys "entity" and "asset", and only one of them is allowed',
    ])

    // Step 5: the removal of the first component removes its asset file and its hash.
    mark = run.output().length
    const removed = await send('product/remove-component', { component: ASSET_COMPONENT })
    expect(removed).toMatchObject({ ok: true })
    const seq = (removed as { seq: number }).seq
    await line(run, writeLine(0, 1), mark)
    expect(assets()).toEqual([])
    expect(hashCount()).toBe(0)
    expect(componentIds()).toEqual([NEW_COMPONENT])
    expect(mapHas(ASSET_COMPONENT)).toBe(false)

    // Step 6: the undo restores the component before the other one, and its file.
    mark = run.output().length
    expect(await rewind(seq - 1, 'the rewind of step 6')).toMatchObject({ ok: true })
    await line(run, writeLine(1, 0), mark)
    expect(readFileSync(assetFile).equals(readFileSync(blob))).toBe(true)
    expect(hashCount()).toBe(1)
    expect(componentIds()).toEqual([ASSET_COMPONENT, NEW_COMPONENT])
    expect(mapHas(ASSET_COMPONENT)).toBe(true)

    // Step 7: the removal of the field removes the hash and the file, and the undo restores them.
    mark = run.output().length
    const fieldRemoved = await send('product/remove-field', { componentType: IMAGE_TYPE, field: IMAGE_BYTES_FIELD })
    expect(fieldRemoved).toMatchObject({ ok: true })
    const fieldSeq = (fieldRemoved as { seq: number }).seq
    await line(run, writeLine(0, 1), mark)
    expect(definitionFields()).toEqual([])
    expect(hashCount()).toBe(0)
    expect(assets()).toEqual([])
    mark = run.output().length
    expect(await rewind(fieldSeq - 1, 'the rewind of step 7')).toMatchObject({ ok: true })
    await line(run, writeLine(1, 0), mark)
    expect(definitionFields().map((field) => field.label)).toEqual(['bytes'])
    expect(hashCount()).toBe(1)
    expect(state()[0].components[0].fields[IMAGE_BYTES_FIELD]).toBe(H1)
    expect(assets()).toEqual(['ring.png'])

    // Step 8: the removal of a component type with the components of an asset gives one problem for each component.
    const refusedType = await send('product/remove-component-type', { componentType: IMAGE_TYPE })
    expect(refusedType).toMatchObject({ ok: false, reason: 'invalid' })
    expect(problemsOf(refusedType)).toEqual([
      `The component type "Image" cannot be removed, because the component "${ASSET_COMPONENT}" has that type`,
      `The component type "Image" cannot be removed, because the component "${NEW_COMPONENT}" has that type`,
    ])
    expect((refusedType as { problems: { path?: string[] }[] }).problems.map((problem) => problem.path)).toEqual([
      ['payload', 'componentType'],
      ['payload', 'componentType'],
    ])

    // Step 9: the command stops with the code 0, and a new start has both components and the file.
    client.close()
    expect(await stopped(run)).toBe(0)
    const second = await started(runs, folders)
    expect(second.run.output()).not.toContain('problem')
    await line(second.run, 'wishem: test: asset write of product: ')
    expect(componentIds()).toEqual([ASSET_COMPONENT, NEW_COMPONENT])
    expect(existsSync(assetFile)).toBe(true)
    expect(await stopped(second.run)).toBe(0)
  })
})
