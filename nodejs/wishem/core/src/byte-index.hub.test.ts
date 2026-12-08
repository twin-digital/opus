import { readFileSync } from 'node:fs'
import { createHub, hubInputs } from '@thrashplay/wishem-hub'
import type { HubRecord } from '@thrashplay/wishem-hub'
import { describe, expect, it } from 'vitest'
import { byteIndexInputs, createByteIndex } from './byte-index.js'
import type { ByteEntry, ByteIndexPart } from './byte-index.js'

const H1 = 'sha256-e10544b438d900eec0fafef3aac64a68857cd189e4ba24d0a84985931bcdd228'
const H2 = 'sha256-41ac191451363711c1db22216e91eed834d33e80357885581766ab2ffc2007d0'
const RING: ByteEntry = { mediaType: 'image/png', size: 75, width: 2, height: 2 }
const RING2: ByteEntry = { mediaType: 'image/png', size: 70, width: 3, height: 1 }

/**
 * The checkpoint interval is larger than the number of inputs, so no rewind target is a checkpoint.
 */
const start = (record?: HubRecord) => {
  const hub = createHub({
    subsystems: [createByteIndex({ id: 'bytes', entries: { [H1]: RING } })],
    checkpointInterval: 50,
    recordLimit: 100,
    ...(record === undefined ? {} : { record }),
  })
  const form = hub.attach({ id: 'form', kind: 'input' })
  hub.start()
  return { hub, form }
}
const partOf = (hub: ReturnType<typeof start>['hub']) => hub.read().bytes as ByteIndexPart

describe('the byte index in a hub', () => {
  it('returns to the part before an add with a rewind', async () => {
    const { hub, form } = start()
    const inputs = byteIndexInputs('bytes')
    await form.submit(inputs.add({ hash: H1, ...RING }))
    await form.submit(inputs.add({ hash: H2, ...RING2 }))
    expect(Object.keys(partOf(hub))).toEqual([H1, H2])
    expect(await form.submit(hubInputs.rewind(1))).toMatchObject({ ok: true })
    expect(Object.keys(partOf(hub))).toEqual([H1])
    expect(partOf(hub)[H2]).toBeUndefined()
  })

  it('gives the same part in a second hub that replays the record', async () => {
    const first = start()
    const inputs = byteIndexInputs('bytes')
    await first.form.submit(inputs.add({ hash: H2, ...RING2 }))
    await first.form.submit(inputs.add({ hash: H2, ...RING2 }))
    const record = { start: first.hub.recordStart(), inputs: first.hub.record() }
    expect(record.inputs.length).toBeGreaterThan(0)
    const second = start(record)
    expect(partOf(second.hub)).toEqual(partOf(first.hub))
    expect(Object.keys(partOf(second.hub))).toEqual([H1, H2])
  })
})

describe('the byte index with no Node.js API', () => {
  it('has no import of a node: module and no Node.js global in its source', () => {
    const source = readFileSync(new URL('./byte-index.ts', import.meta.url), 'utf8')
    expect(source).not.toMatch(/from 'node:|import 'node:|require\(|\bBuffer\b|\bprocess\./)
  })

  it('makes a hub and applies an add when the Node.js globals are absent', async () => {
    const globals = globalThis as Record<string, unknown>
    const saved = { process: globals.process, Buffer: globals.Buffer }
    delete globals.Buffer
    globals.process = undefined
    try {
      const { hub, form } = start()
      expect(await form.submit(byteIndexInputs('bytes').add({ hash: H2, ...RING2 }))).toMatchObject({ ok: true })
      expect(Object.keys(partOf(hub))).toEqual([H1, H2])
    } finally {
      globals.process = saved.process
      globals.Buffer = saved.Buffer
    }
  })
})
