import { storeInputs, type FieldValue, type Id } from '@thrashplay/wishem-core'
import type { Input } from '@thrashplay/wishem-hub'
import { describe, expect, it } from 'vitest'
import { FILE_TYPE, PIPELINE_TYPE } from './ids.js'
import { recordable, snapshotOf } from './snapshot.js'
import { BYTES_FIELD, createTestHub, fieldOf, fileAndResult, item, picture, shipIds, uid } from './test/hub.js'

const { first, result, target, entity, asset } = shipIds

const set = (component: Id, type: Id, name: string, value: FieldValue): Input =>
  storeInputs().setField({ component, field: fieldOf(type, name), value })

const started = () => {
  const test = createTestHub({ ship: { stages: fileAndResult('h1'), bytes: picture('h1') } })
  test.hub.start()
  return test
}

const snapshot = (test: ReturnType<typeof started>) => snapshotOf(test.state(), asset)

describe('what a state holds', () => {
  it('holds the entity, the active picture, the size, the pipeline component, and each stage in order', () => {
    const test = started()

    const held = snapshot(test)

    expect(held?.entity).toBe(entity)
    expect(held?.active).toBe(picture('h1'))
    expect(held?.size).toEqual({})
    expect(held?.pipeline.component).toBe(result)
    expect(held?.stages.map(({ component, type, enabled }) => ({ component, type, enabled }))).toEqual([
      { component: first, type: FILE_TYPE, enabled: true },
    ])
    expect(held?.stages[0].fields[fieldOf(FILE_TYPE, 'file')]).toBe(picture('h1'))
    expect(held?.pipeline.fields[fieldOf(PIPELINE_TYPE, 'stages')]).toEqual([first])
    expect(held?.key).toMatch(/^fnv1a64-[0-9a-f]{16}$/)
  })

  it('leaves out input, runs, run, and spent of the stages and of the pipeline component', () => {
    const held = snapshot(started())

    for (const name of ['input', 'runs', 'run', 'spent']) {
      expect(held?.stages[0].fields).not.toHaveProperty(fieldOf(FILE_TYPE, name))
      expect(held?.pipeline.fields).not.toHaveProperty(fieldOf(PIPELINE_TYPE, name))
    }
    expect(held?.stages[0].fields).toHaveProperty(fieldOf(FILE_TYPE, 'output'))
  })

  it('gives no state for an asset with no pipeline', () => {
    expect(snapshotOf(started().state(), uid('a', 77))).toBeUndefined()
  })

  it('keeps the key when a run adds a picture to runs and changes no output', async () => {
    const test = started()
    const before = snapshot(test)?.key

    await test.submit(set(first, FILE_TYPE, 'runs', [item(picture('h1')), item(picture('extra'))]))
    await test.submit(set(first, FILE_TYPE, 'run', 2))
    await test.submit(set(first, FILE_TYPE, 'spent', 0.5))
    await test.submit(set(result, PIPELINE_TYPE, 'run', 4))

    expect(snapshot(test)?.key).toBe(before)
  })

  it('gives a new key and the new size when the size changes', async () => {
    const test = started()
    const before = snapshot(test)?.key

    await test.submit(set(result, PIPELINE_TYPE, 'width', 8))
    await test.submit(set(result, PIPELINE_TYPE, 'height', 6))

    const held = snapshot(test)
    expect(held?.key).not.toBe(before)
    expect(held?.size).toEqual({ width: 8, height: 6 })
  })

  it('gives a new key for a new active picture', async () => {
    const test = started()
    const before = snapshot(test)?.key

    await test.submit(storeInputs('product').setField({ component: target, field: BYTES_FIELD, value: picture('h2') }))

    expect(snapshot(test)?.key).not.toBe(before)
    expect(snapshot(test)?.active).toBe(picture('h2'))
  })

  it('gives a new key for a stage setting', async () => {
    const test = started()
    const before = snapshot(test)?.key

    await test.submit(set(first, FILE_TYPE, 'file', picture('h2')))

    expect(snapshot(test)?.key).not.toBe(before)
  })

  it('gives the same key for the same content', () => {
    expect(snapshot(started())?.key).toBe(snapshot(started())?.key)
  })
})

describe('when the history can record a state', () => {
  it('is true when the pushed picture is not set or is the active picture', async () => {
    const test = started()
    expect(recordable(test.state(), asset)).toBe(true)

    await test.submit(set(result, PIPELINE_TYPE, 'pushed', picture('h1')))

    expect(recordable(test.state(), asset)).toBe(true)
  })

  it('is false when the pushed picture is not the active picture', async () => {
    const test = started()

    await test.submit(set(result, PIPELINE_TYPE, 'pushed', picture('h2')))

    expect(recordable(test.state(), asset)).toBe(false)
  })
})
