import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { createHub, type Hub, type Port, type SubmitResult } from '@thrashplay/wishem-hub'
import { describe, expect, it } from 'vitest'
import { createExportState, EXPORT_ID, EXPORT_RUNNER_ID, exportInputs, type ExportPart } from './part.js'

interface Rig {
  hub: Hub
  runner: Port
  page: Port
  part: () => ExportPart
}

const makeRig = (): Rig => {
  const hub = createHub({ subsystems: [createExportState()] })
  const runner = hub.attach({ id: EXPORT_RUNNER_ID, kind: 'input' })
  const page = hub.attach({ id: 'page', kind: 'input' })
  hub.start()
  return { hub, runner, page, part: () => hub.read()[EXPORT_ID] as ExportPart }
}

const refusal = (result: SubmitResult) => {
  if (result.ok) {
    throw new Error('The input was accepted.')
  }
  return result
}

const startSeqOf = (rig: Rig): number =>
  rig.hub
    .record()
    .filter((input) => input.type === 'export/start')
    .at(-1)?.seq ?? -1

const started = async () => {
  const rig = makeRig()
  await rig.page.submit(exportInputs.start())
  return { rig, seq: startSeqOf(rig) }
}

describe('the first part', () => {
  it('has the state idle', () => {
    expect(makeRig().part()).toEqual({ state: { status: 'idle' } })
  })

  it('has the ID export, and the runner has the ID export-runner', () => {
    expect(createExportState().id).toBe('export')
    expect(EXPORT_RUNNER_ID).toBe('export-runner')
  })
})

describe('export/start', () => {
  it('runs from idle at the step build with the seq of the input', async () => {
    const { rig, seq } = await started()
    expect(seq).toBeGreaterThan(-1)
    expect(rig.part().state).toEqual({ status: 'running', startSeq: seq, step: 'build' })
  })

  it('runs again from done, with the new seq and the step build', async () => {
    const { rig, seq } = await started()
    await rig.runner.submit(exportInputs.step({ startSeq: seq, step: 'zip' }))
    await rig.runner.submit(exportInputs.report({ startSeq: seq, status: 'done', file: 'build/a.zip' }))
    await rig.page.submit(exportInputs.start())
    expect(startSeqOf(rig)).not.toBe(seq)
    expect(rig.part().state).toEqual({ status: 'running', startSeq: startSeqOf(rig), step: 'build' })
  })

  it('runs again from failed, with the new seq', async () => {
    const { rig, seq } = await started()
    await rig.runner.submit(exportInputs.report({ startSeq: seq, status: 'failed', lines: ['x'] }))
    await rig.page.submit(exportInputs.start())
    expect(startSeqOf(rig)).not.toBe(seq)
    expect(rig.part().state).toEqual({ status: 'running', startSeq: startSeqOf(rig), step: 'build' })
  })

  it('is refused while an export runs, and the part does not change', async () => {
    const { rig } = await started()
    const before = rig.part()
    const result = refusal(await rig.page.submit(exportInputs.start()))
    expect(result.problems.map((problem) => problem.message)).toEqual(['An export runs. One export runs at a time.'])
    expect(rig.part()).toBe(before)
  })

  it.each([null, [], 5])('is refused with the payload %j', async (payload) => {
    const rig = makeRig()
    const result = refusal(await rig.page.submit({ type: 'export/start', payload }))
    expect(result.reason).toBe('invalid')
    expect(result.problems.map((problem) => problem.path?.join('.'))).toEqual(['payload'])
  })
})

describe('export/step', () => {
  it('gives the step electron, then zip', async () => {
    const { rig, seq } = await started()
    await rig.runner.submit(exportInputs.step({ startSeq: seq, step: 'electron' }))
    expect(rig.part().state).toEqual({ status: 'running', startSeq: seq, step: 'electron' })
    await rig.runner.submit(exportInputs.step({ startSeq: seq, step: 'zip' }))
    expect(rig.part().state).toEqual({ status: 'running', startSeq: seq, step: 'zip' })
  })

  it('is refused from a source that is not the export runner', async () => {
    const { rig, seq } = await started()
    const before = rig.part()
    const result = refusal(await rig.page.submit(exportInputs.step({ startSeq: seq, step: 'zip' })))
    expect(result.problems[0]?.path?.join('.')).toBe('source')
    expect(rig.part()).toBe(before)
  })

  it('returns the same part for a different startSeq', async () => {
    const { rig, seq } = await started()
    const before = rig.part()
    const result = await rig.runner.submit(exportInputs.step({ startSeq: seq + 1, step: 'zip' }))
    expect(result.ok).toBe(true)
    expect(rig.part()).toBe(before)
  })

  it('returns the same part while the state is not running', async () => {
    const { rig, seq } = await started()
    await rig.runner.submit(exportInputs.report({ startSeq: seq, status: 'done', file: 'build/a.zip' }))
    const done = rig.part()
    await rig.runner.submit(exportInputs.step({ startSeq: seq, step: 'zip' }))
    expect(rig.part()).toBe(done)
  })
})

describe('export/report', () => {
  it('gives done with the file', async () => {
    const { rig, seq } = await started()
    await rig.runner.submit(exportInputs.report({ startSeq: seq, status: 'done', file: 'build/a.zip' }))
    expect(rig.part()).toEqual({ state: { status: 'done', file: 'build/a.zip' } })
  })

  it('gives failed with the lines', async () => {
    const { rig, seq } = await started()
    await rig.runner.submit(exportInputs.report({ startSeq: seq, status: 'failed', lines: ['a', 'b'] }))
    expect(rig.part().state).toEqual({ status: 'failed', lines: ['a', 'b'] })
  })

  it('is refused from a source that is not the export runner', async () => {
    const { rig, seq } = await started()
    const before = rig.part()
    const result = refusal(
      await rig.page.submit(exportInputs.report({ startSeq: seq, status: 'done', file: 'build/a.zip' })),
    )
    expect(result.problems[0]?.path?.join('.')).toBe('source')
    expect(rig.part()).toBe(before)
  })

  it('returns the same part for a different startSeq', async () => {
    const { rig, seq } = await started()
    const before = rig.part()
    const result = await rig.runner.submit(exportInputs.report({ startSeq: seq + 1, status: 'done', file: 'x.zip' }))
    expect(result.ok).toBe(true)
    expect(rig.part()).toBe(before)
  })

  it('returns the same part while the state is not running', async () => {
    const idle = makeRig()
    const first = idle.part()
    await idle.runner.submit(exportInputs.report({ startSeq: 1, status: 'done', file: 'x.zip' }))
    expect(idle.part()).toBe(first)
    const { rig, seq } = await started()
    await rig.runner.submit(exportInputs.report({ startSeq: seq, status: 'done', file: 'x.zip' }))
    const done = rig.part()
    await rig.runner.submit(exportInputs.report({ startSeq: seq, status: 'failed', lines: ['late'] }))
    expect(rig.part()).toBe(done)
  })
})

describe('a wrong shape', () => {
  const bad: [string, string, unknown, string][] = [
    ['step', 'a payload that is not an object', null, 'payload'],
    ['step', 'an array payload', [], 'payload'],
    ['step', 'a startSeq that is not a number', { startSeq: '1', step: 'zip' }, 'payload.startSeq'],
    ['step', 'a startSeq that is not an integer', { startSeq: 1.5, step: 'zip' }, 'payload.startSeq'],
    ['step', 'no step', { startSeq: 1 }, 'payload.step'],
    ['step', 'the step build', { startSeq: 1, step: 'build' }, 'payload.step'],
    ['report', 'a payload that is not an object', null, 'payload'],
    ['report', 'a startSeq that is not a number', { startSeq: '1', status: 'done', file: 'x' }, 'payload.startSeq'],
    ['report', 'a startSeq that is not an integer', { startSeq: 1.5, status: 'done', file: 'x' }, 'payload.startSeq'],
    ['report', 'a status that is unknown', { startSeq: 1, status: 'running' }, 'payload.status'],
    ['report', 'a done with no file', { startSeq: 1, status: 'done' }, 'payload.file'],
    ['report', 'a file that is not a string', { startSeq: 1, status: 'done', file: 5 }, 'payload.file'],
    ['report', 'a failed with no lines', { startSeq: 1, status: 'failed' }, 'payload.lines'],
    ['report', 'lines that are not an array', { startSeq: 1, status: 'failed', lines: 'a' }, 'payload.lines'],
    ['report', 'a line that is not a string', { startSeq: 1, status: 'failed', lines: ['a', 2] }, 'payload.lines.1'],
  ]

  it.each(bad)('refuses export/%s with %s', async (type, _name, payload, path) => {
    const { rig } = await started()
    const before = rig.part()
    const result = refusal(await rig.runner.submit({ type: `export/${type}`, payload }))
    expect(result.reason).toBe('invalid')
    expect(result.problems[0]?.path?.join('.')).toBe(path)
    expect(rig.part()).toBe(before)
  })
})

describe('an unknown input', () => {
  it('is refused by the part', () => {
    const part = createExportState()
    const input = { seq: 1, source: 'page', type: 'export/other', payload: {} }
    expect(() => part.apply(part.initial, input, { read: () => ({}) })).toThrow(/does not apply "export\/other"/)
  })
})

describe('the file of the part', () => {
  it('imports no node: module, yauzl, yazl, or resedit', () => {
    const text = readFileSync(join(import.meta.dirname, 'part.ts'), 'utf8')
    const specifiers = [...text.matchAll(/(?:from|import)\s*\(?\s*['"]([^'"]+)['"]/g)].map((match) => match[1])
    expect(specifiers.length).toBeGreaterThan(0)
    expect(specifiers.filter((name) => name.startsWith('node:') || /^(yauzl|yazl|resedit)(\/|$)/.test(name))).toEqual(
      [],
    )
    // A relative import would bring the Node.js code of the package into the page.
    expect(specifiers.filter((name) => name.startsWith('.'))).toEqual([])
  })
})
