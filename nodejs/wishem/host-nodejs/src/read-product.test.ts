import { mkdir, rm, writeFile } from 'node:fs/promises'
import path from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { readModelState } from './read-product.js'
import { breakComma, copyProblemModel } from './test/problem-model.js'

describe('readModelState', () => {
  let folder: string

  beforeEach(async () => {
    folder = await copyProblemModel('wishem-read-product-')
  })

  afterEach(async () => {
    await rm(folder, { recursive: true, force: true })
  })

  it('gives the model, the bytes, and no problem for a correct folder', async () => {
    const state = await readModelState(folder)
    expect(state.problems).toEqual([])
    expect(state.warnings).toEqual([])
    expect(state.model?.definitions).toHaveLength(2)
    expect(state.model?.entities).toHaveLength(2)
    expect(state.bytes?.entries).toEqual({})
    expect(state.data).toMatchObject({ entities: expect.any(Array) as unknown })
  })

  it('gives a problem with the file and the position for text that is not JSON', async () => {
    await breakComma(folder)
    const state = await readModelState(folder)
    expect(state.model).toBeUndefined()
    expect(state.bytes).toBeUndefined()
    expect(state.problems).toEqual([
      { severity: 'error', message: 'the text is not valid JSON', path: [], source: 'state.json', line: 18, column: 5 },
    ])
    expect(state.data).toBeUndefined()
  })

  it('gives a relative problem and the raw data for a definition fault', async () => {
    const file = path.join(folder, 'definitions', 'coin.json')
    await writeFile(
      file,
      JSON.stringify({
        id: 'ct_2a2b3c4d-5e6f-4a7b-8c9d-0e1f2a3b4c5d',
        label: 'Coin',
        fields: [{ id: 'fld_3a2b3c4d-5e6f-4a7b-8c9d-0e1f2a3b4c5d', label: 'Value', type: 'nope' }],
      }),
    )
    const state = await readModelState(folder)
    expect(state.model).toBeUndefined()
    expect(state.problems.length).toBeGreaterThan(0)
    expect(state.problems[0]).toMatchObject({ source: 'definitions/coin.json', line: 1 })
    expect(state.problems.map((problem) => problem.source)).toEqual(['definitions/coin.json', 'state.json'])
    expect(state.data).toMatchObject({ definitions: expect.any(Array) as unknown })
  })

  it('gives the problem of a hash with no bytes with a model', async () => {
    const type = 'ct_8a1c2d3e-4b5f-4a6b-8c7d-9e0f1a2b3c4d'
    const field = 'fld_1a2b3c4d-5e6f-4a7b-8c9d-0e1f2a3b4c5d'
    const hash = `sha256-${'ab'.repeat(32)}`
    await mkdir(path.join(folder, 'definitions'), { recursive: true })
    await writeFile(
      path.join(folder, 'definitions', `${type}.json`),
      JSON.stringify({
        id: type,
        label: 'Image',
        fields: [{ id: field, label: 'bytes', type: 'bytes', accept: ['image/*'] }],
      }),
    )
    const state = await readModelState(folder)
    expect(state.problems).toEqual([])
    await writeFile(
      path.join(folder, 'state.json'),
      JSON.stringify({
        entities: [],
        assets: [
          {
            id: 'a_5f0e1d2c-3b4a-4c5d-9e8f-7a6b5c4d3e2f',
            enabled: true,
            components: [
              {
                id: 'c_00000000-0000-4000-8000-000000000001',
                type,
                enabled: true,
                fields: { [field]: hash },
              },
            ],
          },
        ],
      }),
    )
    const missing = await readModelState(folder)
    expect(missing.model).toBeDefined()
    expect(missing.problems.length).toBeGreaterThan(0)
    expect(missing.problems[0].severity).toBe('error')
    expect(missing.problems[0].message).toContain(hash)
  })

  it('gives the problem of the folder for a missing folder', async () => {
    const missing = path.join(folder, 'nothing')
    const state = await readModelState(missing)
    expect(state.model).toBeUndefined()
    expect(state.problems).toHaveLength(1)
    expect(state.problems[0].message).toBe(`the model folder ${missing} does not exist`)
  })
})
