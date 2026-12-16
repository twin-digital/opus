// Runs the steps 1 and 2 of the test guide of the change 1665-entity-name-rename with the command as a child process.
import { readFileSync, readdirSync, rmSync } from 'node:fs'
import path from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { entityNames, type ComponentTypeDefinition, type Entity } from '@thrashplay/wishem-core'
import { COUNT_FIELD, COUNTER_TYPE, SAMPLE_ENTITY } from '@thrashplay/wishem-sample-product'
import {
  HOOK_TIMEOUT_MS,
  connect,
  endRuns,
  line,
  makeFolders,
  readJson,
  save,
  started,
  stopped,
  within,
  type Folders,
  type Run,
} from './test/bytes-guide.js'

const FIRST = 'e_1665e000-0000-4000-8000-000000000001'
const SECOND = 'e_1665e000-0000-4000-8000-000000000002'
const NAME_TYPE = 'ct_1665e000-0000-4000-8000-0000000000c1'
const NAME_FIELD = 'fld_1665e000-0000-4000-8000-0000000000c2'
const NAME_COMPONENT = 'c_1665e000-0000-4000-8000-0000000000c3'
const WRITE = 'wishem: test: asset write of product: '

interface StateFile {
  entities: Entity[]
}

describe('the test guide: the name of an entity in the command', () => {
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
   * Waits of `line`, `until`, `exited`: 2 starts, 4 write lines, 2 stops (8).
   * Waits of `within`: 2 connects, 2 submits (4).
   * 12 waits of WAIT_MS (5000 ms) are 60000 ms. The timeout is above that sum and below 150 s.
   */
  it('does the steps 1 and 2 with a name that adds the type, and an empty name', { timeout: 80000 }, async () => {
    const { product } = folders
    const stateFile = path.join(product, 'state.json')
    const definitionsFolder = path.join(product, 'definitions')
    const state = () => readJson(stateFile) as StateFile
    const definitions = () =>
      readdirSync(definitionsFolder).map(
        (file) => readJson(path.join(definitionsFolder, file)) as ComponentTypeDefinition,
      )
    const texts = () => [...entityNames({ definitions: definitions(), entities: state().entities }).values()]
    const ids = { componentType: NAME_TYPE, field: NAME_FIELD, component: NAME_COMPONENT }

    // Step 1: a product with two Counter entities and no type Name.
    const model = state()
    for (const [index, id] of [FIRST, SECOND].entries()) {
      model.entities.push({
        id,
        enabled: true,
        components: [
          {
            id: `c_1665e000-0000-4000-8000-00000000000${String(index + 1)}`,
            type: COUNTER_TYPE,
            enabled: true,
            fields: { [COUNT_FIELD]: index + 1 },
          },
        ],
      })
    }
    save(stateFile, JSON.stringify(model, null, 2))
    const before = readdirSync(definitionsFolder).length
    expect(definitions().some((type) => type.label === 'Name')).toBe(false)
    const first = await started(runs, folders)
    expect(first.run.output()).toContain('wishem: product: 4 component types, 3 entities')
    const mark = await line(first.run, WRITE)
    expect(texts()).toEqual(['Counter, Color', 'Counter', 'Counter 2'])
    expect(model.entities[0].id).toBe(SAMPLE_ENTITY)

    // Step 2: a name adds the type and the component. The stop leaves the name in both files.
    const client = await within(connect(first.address, 'guide-entity-name-1'), 'the link of the command')
    const send = (type: string, payload: unknown) => within(client.port.submit({ type, payload }), `the input ${type}`)
    expect(await send('product/set-entity-name', { entity: FIRST, name: ' Gold coin ', ids })).toMatchObject({
      ok: true,
    })
    await line(first.run, WRITE, mark)
    expect(readdirSync(definitionsFolder)).toHaveLength(before + 1)
    expect(readJson(path.join(definitionsFolder, `${NAME_TYPE}.json`))).toMatchObject({
      label: 'Name',
      fields: [{ id: NAME_FIELD, label: 'Name', type: 'string' }],
    })
    expect(state().entities[1].components.at(-1)).toMatchObject({
      id: NAME_COMPONENT,
      type: NAME_TYPE,
      enabled: true,
      fields: { [NAME_FIELD]: 'Gold coin' },
    })
    expect(texts()).toEqual(['Counter, Color', 'Gold coin', 'Counter'])
    client.close()
    expect(await stopped(first.run)).toBe(0)
    const second = await started(runs, folders)
    expect(second.run.output()).toContain('wishem: product: 5 component types, 3 entities')
    const markAgain = await line(second.run, WRITE)
    expect(readFileSync(stateFile, 'utf8').split('Gold coin')).toHaveLength(2)
    expect(texts()).toEqual(['Counter, Color', 'Gold coin', 'Counter'])

    // An empty name clears the Name field and keeps the component.
    const again = await within(connect(second.address, 'guide-entity-name-2'), 'the second link of the command')
    const result = await within(
      again.port.submit({ type: 'product/set-entity-name', payload: { entity: FIRST, name: '  ' } }),
      'the input product/set-entity-name',
    )
    expect(result).toMatchObject({ ok: true })
    await line(second.run, WRITE, markAgain)
    expect(state().entities[1].components.at(-1)).toMatchObject({ id: NAME_COMPONENT, fields: {} })
    expect(texts()).toEqual(['Counter, Color', 'Counter, Name', 'Counter'])
    again.close()
    expect(await stopped(second.run)).toBe(0)
  })
})
