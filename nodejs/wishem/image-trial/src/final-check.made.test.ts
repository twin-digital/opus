import { mkdtemp, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { finalCheck } from './final-check.js'
import { writeCopy } from './made-fixture.js'
import type { RunFacts } from './run.js'

const RESULT = Buffer.from('pretend-png')
const OTHER = Buffer.from('other-bytes')

const GATES = {
  palette: {},
  body: {},
  setPalette: {},
  frames: {},
  growth: {},
  sizeSteady: {},
  series: {},
  seams: {},
  contrast: {},
  'artifacts.lines': {},
}

const facts = {
  slots: ['ship'],
  thresholds: { picture: 60, animation: 60, screenshot: 60, set: 50 },
  gates: GATES,
  judge: {},
} as unknown as RunFacts

describe('finalCheck with the real made check', () => {
  let copy: string

  beforeEach(async () => {
    copy = await mkdtemp(join(tmpdir(), 'final-made-'))
    await writeCopy(copy, RESULT)
    await writeFile(
      join(copy, 'asset-slots.json'),
      JSON.stringify({
        slots: [{ name: 'ship', width: 8, height: 8, description: '' }],
        animations: [],
        floor: { tile: 8, columns: 0, rows: 0, patch: { column: 0, row: 0, size: 0 }, tiles: {}, layout: [] },
      }),
    )
  })

  afterEach(async () => {
    await rm(copy, { recursive: true, force: true })
  })

  const madeOf = async (frozen: Buffer): Promise<{ made: string; pass: boolean }> => {
    const { slots } = await finalCheck({
      run: facts,
      folder: copy,
      files: new Map([['ship', new Uint8Array(frozen)]]),
      call: (request) =>
        request.text.startsWith('Screenshot: ') ?
          Promise.resolve({ text: '{"score": 50, "notes": []}', tokens: 1 })
        : Promise.reject(new Error('no model call in this test')),
      criteriaMark: 'm',
    }).catch(() => ({ slots: [] }))
    return slots[0] ?? { made: 'threw', pass: false }
  }

  it('passes the made check when the frozen bytes are the result and the live file differs', async () => {
    await writeFile(join(copy, 'product', 'model', 'assets', 'ship.png'), OTHER)
    expect((await madeOf(RESULT)).made).toBe('ok')
  })

  it('passes a generated picture with a written pixel-edit step', async () => {
    await writeCopy(copy, RESULT, true)
    const edited = await madeOf(RESULT)
    await writeCopy(copy, RESULT)
    expect(edited.made).toBe('ok')
    expect(edited.pass).toBe((await madeOf(RESULT)).pass)
  })

  it('fails the slot when the frozen bytes are not the result', async () => {
    expect(await madeOf(OTHER)).toMatchObject({ made: 'not the result of a pipeline', pass: false })
  })
})
