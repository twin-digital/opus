// Runs the steps 1 to 5 of the test guide of the change 1904-asset-name-input with the command as a child process.
import { readFileSync, readdirSync, rmSync } from 'node:fs'
import path from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { SAMPLE_ENTITY } from '@thrashplay/wishem-sample-product'
import {
  ASSET,
  H1,
  RING,
  HOOK_TIMEOUT_MS,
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

const HOLDER = 'ct_0a55e750-0000-4000-8000-0000000000b1'
const PICK = 'fld_0a55e750-0000-4000-8000-0000000000b2'
const BAG = 'fld_0a55e750-0000-4000-8000-0000000000b3'
const HOLDER_COMPONENT = 'c_0a55e750-0000-4000-8000-0000000000b4'
const NAME_TYPE = 'ct_0a55e750-0000-4000-8000-0000000000c1'
const NAME_FIELD = 'fld_0a55e750-0000-4000-8000-0000000000c2'
const NAME_COMPONENT = 'c_0a55e750-0000-4000-8000-0000000000c3'
const WRITE = 'wishem: test: asset write of product: '

interface StateFile {
  assets?: { id: string; components: { id: string; enabled: boolean; fields: Record<string, unknown> }[] }[]
  entities: { components: { id: string; fields: Record<string, unknown> }[] }[]
}

describe('the test guide: the name of an asset and the removal with clear in the command', () => {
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

  /**
   * Waits of `line`, `until`, `exited`: 2 starts, 8 write lines, 2 stops (12).
   * Waits of `within`: 2 connects, 7 submits (9).
   * 21 waits of WAIT_MS (5000 ms) are 105000 ms. The timeout is above that sum and below 150 s.
   */
  it('does the steps 1 to 5', { timeout: 130000 }, async () => {
    const { product } = folders
    const stateFile = path.join(product, 'state.json')
    const definitions = path.join(product, 'definitions')
    const state = () => readJson(stateFile) as StateFile
    const holderFields = () => state().entities[0].components.find((c) => c.id === HOLDER_COMPONENT)?.fields
    const problemsOf = (result: unknown) =>
      (result as { problems: { message: string }[] }).problems.map((problem) => problem.message)
    const ids = { componentType: NAME_TYPE, field: NAME_FIELD, component: NAME_COMPONENT }

    // Step 1: a product with a used asset and the type Holder.
    writeProduct(product, H1)
    save(path.join(product, 'assets', 'ring.png'), bytesOf(RING))
    const first = await started(runs, folders)
    expect(first.run.output()).toContain('wishem: product: 4 component types, 1 entity, 1 asset')
    let mark = await line(first.run, WRITE)
    const client = await within(connect(first.address, 'guide-name-1'), 'the link of the command')
    const send = (type: string, payload: unknown) => within(client.port.submit({ type, payload }), `the input ${type}`)
    const sendAndWait = async (type: string, payload: unknown) => {
      const result = await send(type, payload)
      mark = await line(first.run, WRITE, mark)
      return result
    }
    expect(
      await sendAndWait('product/add-component-type', {
        componentType: {
          id: HOLDER,
          label: 'Holder',
          fields: [
            { id: PICK, label: 'pick', type: 'asset' },
            { id: BAG, label: 'bag', type: 'asset-list' },
          ],
        },
      }),
    ).toMatchObject({ ok: true })
    expect(
      await sendAndWait('product/add-component', {
        entity: SAMPLE_ENTITY,
        component: { id: HOLDER_COMPONENT, type: HOLDER, fields: { [PICK]: ASSET, [BAG]: [ASSET] } },
      }),
    ).toMatchObject({ ok: true })

    // Step 2: a name for an asset with no Name field adds the type and the component.
    expect(await sendAndWait('product/set-asset-name', { asset: ASSET, name: ' Gold ring ', ids })).toMatchObject({
      ok: true,
    })
    expect(readdirSync(definitions)).toHaveLength(6)
    expect(readJson(path.join(definitions, `${NAME_TYPE}.json`))).toMatchObject({
      label: 'Name',
      fields: [{ id: NAME_FIELD, label: 'Name', type: 'string' }],
    })
    const components = state().assets?.[0].components ?? []
    expect(components.at(-1)).toMatchObject({
      id: NAME_COMPONENT,
      enabled: true,
      fields: { [NAME_FIELD]: 'Gold ring' },
    })

    // Step 3: a rename adds no type, and the name stays after a stop and a start.
    expect(await sendAndWait('product/set-asset-name', { asset: ASSET, name: 'Silver ring' })).toMatchObject({
      ok: true,
    })
    expect(readdirSync(definitions)).toHaveLength(6)
    client.close()
    expect(await stopped(first.run)).toBe(0)
    const second = await started(runs, folders)
    expect(second.run.output()).toContain('wishem: product: 6 component types, 1 entity, 1 asset')
    mark = await line(second.run, WRITE)
    expect(readFileSync(stateFile, 'utf8').split('Silver ring')).toHaveLength(2)
    const again = await within(connect(second.address, 'guide-name-2'), 'the second link of the command')
    const sendAgain = (type: string, payload: unknown) =>
      within(again.port.submit({ type, payload }), `the input ${type}`)

    // Step 4: an empty name clears the Name field and keeps the component.
    expect(await sendAgain('product/set-asset-name', { asset: ASSET, name: '  ' })).toMatchObject({ ok: true })
    mark = await line(second.run, WRITE, mark)
    expect(state().assets?.[0].components.at(-1)).toMatchObject({ id: NAME_COMPONENT, fields: {} })

    // Step 5: a removal with a use is refused, and the removal with clear clears each use.
    const refused = await sendAgain('product/remove-asset', { asset: ASSET })
    expect(refused).toMatchObject({ ok: false, reason: 'invalid' })
    expect(problemsOf(refused)).toContain(
      `Entity ${SAMPLE_ENTITY} has the field "pick" of "Holder", which refers to the asset "${ASSET}", and no asset has that ID`,
    )
    expect(state().assets).toHaveLength(1)
    expect(await sendAgain('product/remove-asset', { asset: ASSET, clear: true })).toMatchObject({ ok: true })
    mark = await line(second.run, WRITE, mark)
    const after = state()
    expect(Object.keys(after)).not.toContain('assets')
    expect(holderFields()).toEqual({ [BAG]: [] })
    again.close()
    expect(await stopped(second.run)).toBe(0)
  })
})
