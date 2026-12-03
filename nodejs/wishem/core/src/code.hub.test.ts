import { createHub, hubInputs } from '@thrashplay/wishem-hub'
import type { HubRecord } from '@thrashplay/wishem-hub'
import { describe, expect, it } from 'vitest'
import { codeInputs, createCode } from './code.js'
import type { CodePart } from './code.js'

const FIRST = 'scripts/Color.ts'
const SECOND = 'scripts/Count.ts'

/**
 * The checkpoint interval is larger than the number of inputs, so no rewind target is a checkpoint.
 */
const start = (record?: HubRecord) => {
  const hub = createHub({
    subsystems: [createCode({ id: 'code', files: { [FIRST]: 'zero', [SECOND]: 'kept' } })],
    checkpointInterval: 50,
    recordLimit: 100,
    ...(record === undefined ? {} : { record }),
  })
  const form = hub.attach({ id: 'form', kind: 'input' })
  hub.start()
  return { hub, form, part: () => hub.read().code as CodePart }
}

const applyThree = async (form: ReturnType<typeof start>['form']) => {
  const inputs = codeInputs('code')
  await form.submit(inputs.setFiles({ [FIRST]: 'one' }))
  await form.submit(inputs.setFiles({ [FIRST]: 'two' }))
  await form.submit(inputs.setFiles({ [FIRST]: null, [SECOND]: null }))
}

const recordOf = (hub: ReturnType<typeof start>['hub']) =>
  JSON.parse(JSON.stringify({ start: hub.recordStart(), inputs: hub.record() })) as HubRecord

describe('the code part in a hub', () => {
  it.each([
    [0, 'zero'],
    [1, 'one'],
    [2, 'two'],
  ])('returns to the position %i with a rewind', async (position, text) => {
    const { form, part } = start()
    await applyThree(form)
    expect(part()).toEqual({})
    expect(await form.submit(hubInputs.rewind(position))).toMatchObject({ ok: true })
    expect(part()).toEqual({ [FIRST]: text, [SECOND]: 'kept' })
  })

  it('holds the part of each earlier position after the rewinds', async () => {
    const { form, part } = start()
    await applyThree(form)
    await form.submit(hubInputs.rewind(2))
    expect(part()).toEqual({ [FIRST]: 'two', [SECOND]: 'kept' })
    await form.submit(hubInputs.rewind(1))
    expect(part()).toEqual({ [FIRST]: 'one', [SECOND]: 'kept' })
    await form.submit(hubInputs.rewind(0))
    expect(part()).toEqual({ [FIRST]: 'zero', [SECOND]: 'kept' })
  })

  it('gives the same part in a second hub that replays the record as JSON', async () => {
    const first = start()
    await applyThree(first.form)
    await first.form.submit(codeInputs('code').setFiles({ [FIRST]: 'one', 'views/a.css': 'b' }))
    const record = recordOf(first.hub)
    expect(record.inputs).toHaveLength(4)
    const second = start(record)
    expect(second.part()).toEqual(first.part())
    expect(second.part()).toEqual({ [FIRST]: 'one', 'views/a.css': 'b' })
  })

  it('rewinds a hub that replayed the record', async () => {
    const first = start()
    await applyThree(first.form)
    const second = start(recordOf(first.hub))
    expect(await second.form.submit(hubInputs.rewind(1))).toMatchObject({ ok: true })
    expect(second.part()).toEqual({ [FIRST]: 'one', [SECOND]: 'kept' })
  })
})

describe('the example of the README', () => {
  it('sets two files, removes one, and refuses a path with a folder', async () => {
    const hub = createHub({ subsystems: [createCode({ id: 'code', files: { 'scripts/Color.ts': 'export {}' } })] })
    const form = hub.attach({ id: 'form', kind: 'input' })
    hub.start()

    await form.submit(codeInputs('code').setFiles({ 'scripts/Count.ts': 'export {}', 'views/Count.css': '.a {}' }))
    await form.submit(codeInputs('code').setFiles({ 'scripts/Color.ts': null }))
    const refused = await form.submit(codeInputs('code').setFiles({ 'scripts/lib/x.ts': 'x' }))
    // { ok: false, reason: 'invalid', problems: [{ message: '...', path: ['payload', 'files', 'scripts/lib/x.ts'] }] }

    expect(hub.read().code).toEqual({ 'scripts/Count.ts': 'export {}', 'views/Count.css': '.a {}' })
    expect(refused).toMatchObject({ ok: false, reason: 'invalid' })
  })
})
