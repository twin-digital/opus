import { codeInputs, createCode } from '@thrashplay/wishem-core'
import type { CodePart } from '@thrashplay/wishem-core'
import { createHub, hubInputs } from '@thrashplay/wishem-hub'
import type { HubRecord, Port } from '@thrashplay/wishem-hub'
import { describe, expect, it } from 'vitest'
import { codeVersions } from './recorded-library.js'

const A = 'scripts/A.ts'
const B = 'scripts/B.ts'

const canonical = (part: CodePart): string =>
  JSON.stringify(Object.entries(part).sort(([x], [y]) => x.localeCompare(y)))

interface Played {
  record: HubRecord
  /**
   * The part `code` after each sequence number that the record holds, from the real hub.
   */
  positions: Map<number, CodePart>
  client: Port
  seq: () => number
}

/**
 * A real hub with the parts `code` and `other`, and the part of each position that it saw.
 */
const play = (
  options: { checkpointInterval?: number; recordLimit?: number } = {},
  first: CodePart = { [A]: 'a0' },
): Played & { finish: () => Played } => {
  const hub = createHub({
    subsystems: [createCode({ id: 'code', files: first }), createCode({ id: 'other', files: { [B]: 'other0' } })],
    ...options,
  })
  const client = hub.attach({ id: 'client', kind: 'input' })
  const positions = new Map<number, CodePart>()
  client.subscribe((event) => {
    if (event.type === 'applied') {
      positions.set(event.input.seq, client.read().code as CodePart)
    }
  })
  hub.start()
  const finish = (): Played => ({
    record: { start: hub.recordStart(), inputs: hub.record() },
    positions,
    client,
    seq: () => hub.seq,
  })
  return { ...finish(), finish }
}

/**
 * The parts of the positions of the record in the order of the sequence numbers, each different part one time.
 */
const expectedParts = ({ record, positions }: Played): CodePart[] => {
  const all = [record.start.state.code as CodePart]
  for (const input of record.inputs) {
    all.push(positions.get(input.seq) as CodePart)
  }
  const seen = new Set<string>()
  return all.filter((part) => {
    const key = canonical(part)
    if (seen.has(key)) {
      return false
    }
    seen.add(key)
    return true
  })
}

const inputs = codeInputs('code')

describe('codeVersions', () => {
  it('gives the first part of a record with no input', () => {
    const played = play()
    const { record } = played.finish()
    expect(codeVersions(record, 'code')).toEqual([{ [A]: 'a0' }])
  })

  it('walks set-files with a text and with null', async () => {
    const played = play()
    await played.client.submit(inputs.setFiles({ [A]: 'a1', [B]: 'b1' }))
    await played.client.submit(inputs.setFiles({ [A]: null }))
    await played.client.submit(inputs.setFiles({ 'scripts/C.ts': 'c1' }))
    const result = played.finish()
    const versions = codeVersions(result.record, 'code')
    expect(versions).toEqual(expectedParts(result))
    expect(versions).toEqual([
      { [A]: 'a0' },
      { [A]: 'a1', [B]: 'b1' },
      { [B]: 'b1' },
      { [B]: 'b1', 'scripts/C.ts': 'c1' },
    ])
  })

  it('follows a rewind back to an earlier part', async () => {
    const played = play()
    await played.client.submit(inputs.setFiles({ [A]: 'a1' }))
    await played.client.submit(inputs.setFiles({ [A]: 'a2' }))
    await played.client.submit(hubInputs.rewind(1))
    await played.client.submit(inputs.setFiles({ [B]: 'b3' }))
    const result = played.finish()
    expect(codeVersions(result.record, 'code')).toEqual(expectedParts(result))
    expect(codeVersions(result.record, 'code')).toEqual([
      { [A]: 'a0' },
      { [A]: 'a1' },
      { [A]: 'a2' },
      { [A]: 'a1', [B]: 'b3' },
    ])
  })

  it('follows a rewind forward over a rewind', async () => {
    const played = play()
    await played.client.submit(inputs.setFiles({ [A]: 'a1' }))
    await played.client.submit(inputs.setFiles({ [A]: 'a2' }))
    await played.client.submit(inputs.setFiles({ [A]: 'a3' }))
    await played.client.submit(hubInputs.rewind(1))
    await played.client.submit(hubInputs.rewind(3))
    await played.client.submit(inputs.setFiles({ [B]: 'b9' }))
    const result = played.finish()
    expect(result.positions.get(4)).toEqual({ [A]: 'a1' })
    expect(result.positions.get(5)).toEqual({ [A]: 'a3' })
    expect(codeVersions(result.record, 'code')).toEqual(expectedParts(result))
    expect(codeVersions(result.record, 'code')).toEqual([
      { [A]: 'a0' },
      { [A]: 'a1' },
      { [A]: 'a2' },
      { [A]: 'a3' },
      { [A]: 'a3', [B]: 'b9' },
    ])
  })

  it('gives a part with an entry of tests/ as a version, and the scripts of each version stay', async () => {
    const played = play()
    await played.client.submit(inputs.setFiles({ 'tests/count-adds-one.playtest.json': '{}' }))
    const result = played.finish()
    const versions = codeVersions(result.record, 'code')
    expect(versions).toEqual(expectedParts(result))
    expect(versions).toEqual([{ [A]: 'a0' }, { [A]: 'a0', 'tests/count-adds-one.playtest.json': '{}' }])
  })

  it('ignores an input of the other part', async () => {
    const played = play()
    await played.client.submit({ type: 'other/set-files', payload: { files: { [B]: 'other1' } } })
    await played.client.submit(inputs.setFiles({ [A]: 'a1' }))
    const result = played.finish()
    const versions = codeVersions(result.record, 'code')
    expect(versions).toEqual(expectedParts(result))
    expect(versions).toEqual([{ [A]: 'a0' }, { [A]: 'a1' }])
    expect(codeVersions(result.record, 'other')).toEqual([{ [B]: 'other0' }, { [B]: 'other1' }])
  })

  it('gives each equal part one time', async () => {
    const played = play()
    await played.client.submit(inputs.setFiles({ [A]: 'a1' }))
    await played.client.submit(inputs.setFiles({ [A]: 'a1' }))
    await played.client.submit(inputs.setFiles({ [A]: 'a0' }))
    await played.client.submit(hubInputs.rewind(1))
    const result = played.finish()
    expect(codeVersions(result.record, 'code')).toEqual([{ [A]: 'a0' }, { [A]: 'a1' }])
  })

  it('starts at a later checkpoint of a trimmed record', async () => {
    const played = play({ checkpointInterval: 2, recordLimit: 4 })
    for (let index = 1; index <= 9; index += 1) {
      await played.client.submit(inputs.setFiles({ [A]: `a${String(index)}` }))
    }
    await played.client.submit(hubInputs.rewind(8))
    const result = played.finish()
    expect(result.record.start.seq).toBeGreaterThan(0)
    const versions = codeVersions(result.record, 'code')
    expect(versions).toEqual(expectedParts(result))
    expect(versions[0]).toEqual(result.record.start.state.code)
    expect(versions[0]).not.toEqual({ [A]: 'a0' })
  })

  it('gives no part for a record whose start has no such part', () => {
    const played = play()
    const { record } = played.finish()
    expect(codeVersions(record, 'missing')).toEqual([])
  })
})
