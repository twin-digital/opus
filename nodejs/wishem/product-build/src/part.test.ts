import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { createHub, type Hub, type Port, type SubmitResult } from '@thrashplay/wishem-hub'
import { describe, expect, it } from 'vitest'
import { BUILD_ID, BUILD_RUNNER_ID, buildInputs, createBuildState, type BuildPart } from './part.js'

interface Rig {
  hub: Hub
  runner: Port
  page: Port
  part: () => BuildPart
}

const makeRig = (): Rig => {
  const hub = createHub({ subsystems: [createBuildState({ project: 'my-game' })] })
  const runner = hub.attach({ id: BUILD_RUNNER_ID, kind: 'input' })
  const page = hub.attach({ id: 'page', kind: 'input' })
  hub.start()
  return { hub, runner, page, part: () => hub.read()[BUILD_ID] as BuildPart }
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
    .filter((input) => input.type === 'build/start')
    .at(-1)?.seq ?? -1

describe('the first part', () => {
  it('holds the project and the state idle', () => {
    expect(makeRig().part()).toEqual({ project: 'my-game', state: { status: 'idle' } })
  })

  it('has the ID build', () => {
    expect(createBuildState({ project: 'x' }).id).toBe('build')
  })
})

describe('build/start', () => {
  it('runs from idle with the seq of the input', async () => {
    const rig = makeRig()
    expect((await rig.page.submit(buildInputs.start())).ok).toBe(true)
    expect(rig.part().state).toEqual({ status: 'running', startSeq: startSeqOf(rig) })
  })

  it('runs again from done, with the new seq', async () => {
    const rig = makeRig()
    await rig.page.submit(buildInputs.start())
    const first = startSeqOf(rig)
    await rig.runner.submit(buildInputs.report({ startSeq: first, status: 'done', folder: '/b/my-game' }))
    await rig.page.submit(buildInputs.start())
    expect(rig.part().state).toEqual({ status: 'running', startSeq: startSeqOf(rig) })
    expect(startSeqOf(rig)).not.toBe(first)
  })

  it('runs again from failed, with the new seq', async () => {
    const rig = makeRig()
    await rig.page.submit(buildInputs.start())
    await rig.runner.submit(buildInputs.report({ startSeq: startSeqOf(rig), status: 'failed', lines: ['x'] }))
    await rig.page.submit(buildInputs.start())
    expect(rig.part().state).toEqual({ status: 'running', startSeq: startSeqOf(rig) })
  })

  it('is refused while a build runs, and the part does not change', async () => {
    const rig = makeRig()
    await rig.page.submit(buildInputs.start())
    const before = rig.part()
    const result = refusal(await rig.page.submit(buildInputs.start()))
    expect(result.problems.map((problem) => problem.message)).toEqual(['A build runs. One build runs at a time.'])
    expect(rig.part()).toBe(before)
  })

  it.each([null, [], 5])('is refused with the payload %j', async (payload) => {
    const rig = makeRig()
    const result = refusal(await rig.page.submit({ type: 'build/start', payload }))
    expect(result.reason).toBe('invalid')
    expect(result.problems.map((problem) => problem.path?.join('.'))).toEqual(['payload'])
  })
})

describe('build/report', () => {
  const started = async () => {
    const rig = makeRig()
    await rig.page.submit(buildInputs.start())
    return { rig, seq: startSeqOf(rig) }
  }

  it('gives done with the folder', async () => {
    const { rig, seq } = await started()
    expect(
      (await rig.runner.submit(buildInputs.report({ startSeq: seq, status: 'done', folder: '/b/my-game' }))).ok,
    ).toBe(true)
    expect(rig.part()).toEqual({ project: 'my-game', state: { status: 'done', folder: '/b/my-game' } })
  })

  it('gives failed with the lines', async () => {
    const { rig, seq } = await started()
    await rig.runner.submit(buildInputs.report({ startSeq: seq, status: 'failed', lines: ['a', 'b'] }))
    expect(rig.part().state).toEqual({ status: 'failed', lines: ['a', 'b'] })
  })

  it('is refused from a source that is not the build runner', async () => {
    const { rig, seq } = await started()
    const before = rig.part()
    const result = refusal(await rig.page.submit(buildInputs.report({ startSeq: seq, status: 'done', folder: '/x' })))
    expect(result.problems[0]?.path?.join('.')).toBe('source')
    expect(rig.part()).toBe(before)
  })

  it('changes nothing for a different startSeq', async () => {
    const { rig, seq } = await started()
    const before = rig.part()
    const result = await rig.runner.submit(buildInputs.report({ startSeq: seq + 1, status: 'done', folder: '/x' }))
    expect(result.ok).toBe(true)
    expect(rig.part()).toBe(before)
  })

  it('changes nothing while the state is not running', async () => {
    const rig = makeRig()
    const before = rig.part()
    await rig.runner.submit(buildInputs.report({ startSeq: 1, status: 'done', folder: '/x' }))
    expect(rig.part()).toBe(before)
    const { rig: other, seq } = await started()
    await other.runner.submit(buildInputs.report({ startSeq: seq, status: 'done', folder: '/x' }))
    const done = other.part()
    await other.runner.submit(buildInputs.report({ startSeq: seq, status: 'failed', lines: ['late'] }))
    expect(other.part()).toBe(done)
  })

  const bad: [string, unknown, string][] = [
    ['a payload that is not an object', null, 'payload'],
    ['an array payload', [], 'payload'],
    ['a startSeq that is not a number', { startSeq: '1', status: 'done', folder: '/x' }, 'payload.startSeq'],
    ['a startSeq that is not an integer', { startSeq: 1.5, status: 'done', folder: '/x' }, 'payload.startSeq'],
    ['a status that is unknown', { startSeq: 1, status: 'idle' }, 'payload.status'],
    ['a done with no folder', { startSeq: 1, status: 'done' }, 'payload.folder'],
    ['a folder that is not a string', { startSeq: 1, status: 'done', folder: 5 }, 'payload.folder'],
    ['a failed with no lines', { startSeq: 1, status: 'failed' }, 'payload.lines'],
    ['lines that are not an array', { startSeq: 1, status: 'failed', lines: 'a' }, 'payload.lines'],
    ['a line that is not a string', { startSeq: 1, status: 'failed', lines: ['a', 2] }, 'payload.lines.1'],
  ]

  it.each(bad)('is refused with %s', async (_name, payload, path) => {
    const { rig } = await started()
    const result = refusal(await rig.runner.submit({ type: 'build/report', payload }))
    expect(result.reason).toBe('invalid')
    expect(result.problems[0]?.path?.join('.')).toBe(path)
  })
})

describe('an unknown input', () => {
  it('is refused by the part', () => {
    const part = createBuildState({ project: 'x' })
    const input = { seq: 1, source: 'page', type: 'build/other', payload: {} }
    expect(() => part.apply(part.initial, input, { read: () => ({}) })).toThrow(/does not apply "build\/other"/)
  })
})

describe('the file of the part', () => {
  it('imports no node: module, vite, or tar', () => {
    const text = readFileSync(join(import.meta.dirname, 'part.ts'), 'utf8')
    const specifiers = [...text.matchAll(/(?:from|import)\s+['"]([^'"]+)['"]/g)].map((match) => match[1])
    expect(specifiers.length).toBeGreaterThan(0)
    expect(specifiers.filter((name) => name.startsWith('node:') || /^(vite|tar)(\/|$)/.test(name))).toEqual([])
    expect(specifiers.filter((name) => name.includes('index'))).toEqual([])
  })
})
