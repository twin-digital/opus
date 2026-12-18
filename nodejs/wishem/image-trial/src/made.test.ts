import { createHash } from 'node:crypto'
import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, describe, expect, it } from 'vitest'
import {
  A,
  at,
  GEN,
  hash,
  imageCall,
  importOf,
  ident,
  stateOf,
  typeOf,
  writeCopy,
  type Slot,
  type Spec,
  B,
  DRAW_TYPE,
  item,
  RECOLOUR_TYPE,
  verdict,
  writeModel,
} from './made-fixture.js'
import type { Id } from '@thrashplay/wishem-core'
import type { SessionLine } from '@thrashplay/wishem-host-nodejs/session-log'
import { ASSET_TYPE, FILE_TYPE, JUDGE_TYPE } from '@thrashplay/wishem-image-pipeline'
import { madeInWishem, madeOfSlot } from './made.js'

describe('madeOfSlot', () => {
  it('passes a Generate result', () => {
    expect(verdict([{ asset: A, specs: [GEN([hash('1')])] }])).toBe('ok')
  })

  it('fails a placeholder of a File stage with "from a file"', () => {
    expect(
      verdict([{ asset: A, specs: [{ type: FILE_TYPE, output: [hash('1')], values: { file: hash('1') } }] }]),
    ).toBe('from a file')
  })

  it('fails a wished stage that draws with an empty input with "drawn by code"', () => {
    expect(verdict([{ asset: A, specs: [{ type: DRAW_TYPE, output: [hash('1')] }] }])).toBe('drawn by code')
  })

  it('passes Generate, a wished stage that changes the pixels, and a Judge', () => {
    const specs: Spec[] = [
      GEN([hash('1')]),
      { type: RECOLOUR_TYPE, output: [hash('2')] },
      { type: JUDGE_TYPE, output: [hash('2')] },
    ]
    expect(verdict([{ asset: A, specs }])).toBe('ok')
  })

  it('passes Generate then a File stage (a hand edit)', () => {
    const specs: Spec[] = [GEN([hash('1')]), { type: FILE_TYPE, output: [hash('2')], values: { file: hash('2') } }]
    expect(verdict([{ asset: A, specs }])).toBe('ok')
  })

  it('passes Generate then a stage whose output is an image-call hash', () => {
    const specs: Spec[] = [GEN([hash('1')]), { type: RECOLOUR_TYPE, output: [hash('2')] }]
    expect(verdict([{ asset: A, specs }], [imageCall(hash('2'))])).toBe('ok')
  })

  it('refuses an image-call hash of the Generate output', () => {
    expect(verdict([{ asset: A, specs: [GEN([hash('1')])] }], [imageCall(hash('1'))])).toBe('from outside the pipeline')
  })

  it('passes a File placeholder then Generate', () => {
    const specs: Spec[] = [{ type: FILE_TYPE, output: [hash('1')], values: { file: hash('1') } }, GEN([hash('2')])]
    expect(verdict([{ asset: A, specs }])).toBe('ok')
  })

  it('passes a drawing stage with an empty input then Generate', () => {
    const specs: Spec[] = [{ type: DRAW_TYPE, output: [hash('1')] }, GEN([hash('2')])]
    expect(verdict([{ asset: A, specs }])).toBe('ok')
  })

  it('refuses an image-call hash of the Generate output after a File placeholder', () => {
    const specs: Spec[] = [{ type: FILE_TYPE, output: [hash('1')], values: { file: hash('1') } }, GEN([hash('2')])]
    expect(verdict([{ asset: A, specs }], [imageCall(hash('2'))])).toBe('from outside the pipeline')
  })

  it('passes Generate then a Draw stage that writes its own picture', () => {
    const specs: Spec[] = [GEN([hash('1')]), { type: DRAW_TYPE, output: [hash('2')] }]
    expect(verdict([{ asset: A, specs }])).toBe('ok')
  })

  it('ignores a disabled stage that draws', () => {
    const specs: Spec[] = [GEN([hash('1')]), { type: DRAW_TYPE, output: [hash('9')], enabled: false }]
    expect(verdict([{ asset: A, specs }])).toBe('ok')
  })

  it('passes a floor tile that a written step cuts from the sheet of a Generate stage', () => {
    const specs: Spec[] = [GEN([hash('1')]), { type: RECOLOUR_TYPE, output: [hash('2')] }]
    expect(verdict([{ asset: A, specs }])).toBe('ok')
  })

  it('fails a floor tile whose first stage with an output draws with an empty input', () => {
    const specs: Spec[] = [
      { type: DRAW_TYPE, output: [hash('1')] },
      { type: RECOLOUR_TYPE, output: [hash('2')] },
    ]
    expect(verdict([{ asset: A, specs }])).toBe('drawn by code')
  })

  it('fails with "not the result of a pipeline" for an asset with no pipeline', () => {
    expect(verdict([{ asset: A, specs: [GEN([hash('1')])] }], [], {}, B)).toBe('not the result of a pipeline')
  })

  it('fails when the frozen picture is not the result of the pipeline', () => {
    expect(verdict([{ asset: A, specs: [GEN([hash('1')])], bytes: hash('7') }])).toBe('not the result of a pipeline')
  })

  it('fails a pipeline that is not settled', () => {
    const tasks = { [ident('c', `${A}-result`)]: { status: 'working' } }
    expect(verdict([{ asset: A, specs: [GEN([hash('1')])] }], [], tasks)).toBe('not the result of a pipeline')
  })

  it('fails when no stage gives a picture', () => {
    expect(verdict([{ asset: A, specs: [GEN([])] }])).toBe('not the result of a pipeline')
  })

  describe('an Asset stage', () => {
    const follow = (asset: Id): Spec => ({
      type: ASSET_TYPE,
      output: [hash('1')],
      values: { asset: [{ image: hash('1'), notes: { follows: ident('c', `${asset}-result`) } }] },
    })

    it('passes when the followed pipeline passes', () => {
      const slots = [
        { asset: A, specs: [GEN([hash('1')])] },
        { asset: B, specs: [follow(A)] },
      ]
      expect(verdict(slots, [], {}, B)).toBe('ok')
    })

    it('gives the outcome of the followed pipeline', () => {
      const slots = [
        { asset: A, specs: [{ type: FILE_TYPE, output: [hash('1')] }] },
        { asset: B, specs: [follow(A)] },
      ]
      expect(verdict(slots, [], {}, B)).toBe('from a file')
    })

    it('fails a loop', () => {
      const slots = [
        { asset: A, specs: [follow(B)] },
        { asset: B, specs: [follow(A)] },
      ]
      expect(verdict(slots, [], {}, A)).toBe('not the result of a pipeline')
    })

    it('passes a frame that follows the pipeline of the first frame, with four output pictures', () => {
      const slots = [
        { asset: A, specs: [GEN([hash('1'), hash('2'), hash('3'), hash('4')])] },
        {
          asset: B,
          specs: [
            {
              type: ASSET_TYPE,
              output: [hash('3')],
              values: { asset: [{ image: hash('3'), notes: { follows: ident('c', `${A}-result`) } }] },
            },
          ],
        },
      ]
      expect(verdict(slots, [], {}, B)).toBe('ok')
    })

    it('fails an item that follows nothing', () => {
      const specs: Spec[] = [{ type: ASSET_TYPE, output: [hash('1')] }]
      expect(verdict([{ asset: A, specs }])).toBe('not the result of a pipeline')
    })
  })

  describe('the session logs', () => {
    const specs: Spec[] = [GEN([hash('1')], [item(hash('5'))]), { type: RECOLOUR_TYPE, output: [hash('2')] }]
    const slots = [{ asset: A, specs }]

    it.each([
      ['an image-call of a picture of the path', [imageCall(hash('1'))]],
      ['an image-call of a reference of Generate', [imageCall(hash('5'))]],
      ['an import of a picture of the path', importOf(3, hash('1'))],
      ['an import of a reference of Generate', importOf(3, hash('5'))],
    ])('give "from outside the pipeline" for %s', (_name, lines) => {
      expect(verdict(slots, lines)).toBe('from outside the pipeline')
    })

    it.each([
      ['an image-call of the frozen picture', [imageCall(hash('2'))]],
      ['an import of the frozen picture', importOf(3, hash('2'))],
    ])('give no fail for %s of a later stage', (_name, lines) => {
      expect(verdict(slots, lines)).toBe('ok')
    })

    it('give no fail for the hash of an unrelated picture', () => {
      expect(verdict(slots, [imageCall(hash('8')), ...importOf(4, hash('9'))])).toBe('ok')
    })

    it('give no fail for a picture line that no import line holds', () => {
      const lines: SessionLine[] = [{ ...importOf(5, hash('2'))[1] }]
      expect(verdict(slots, lines)).toBe('ok')
    })

    it('give the file outcome before the outside outcome', () => {
      const file: Slot[] = [{ asset: A, specs: [{ type: FILE_TYPE, output: [hash('1')] }] }]
      expect(verdict(file, [imageCall(hash('1'))])).toBe('from a file')
    })
  })
})

describe('madeInWishem', () => {
  const folders: string[] = []

  afterEach(async () => {
    await Promise.all(folders.splice(0).map((folder) => rm(folder, { recursive: true, force: true })))
  })

  it('reads the copy and gives the outcome of each slot', async () => {
    const copy = await mkdtemp(join(tmpdir(), 'made-'))
    folders.push(copy)
    const frozen = await writeCopy(copy, Buffer.from('pretend-png'))

    expect((await madeInWishem(copy, ['ship'])).get('ship')).toBe('ok')

    await mkdir(join(copy, '.wishem', 'sessions'), { recursive: true })
    await writeFile(
      join(copy, '.wishem', 'sessions', 's.jsonl'),
      `${JSON.stringify({ kind: 'session-start', session: 's', at, version: 1 })}\n${JSON.stringify(imageCall(frozen))}\n`,
    )
    expect((await madeInWishem(copy, ['ship'])).get('ship')).toBe('from outside the pipeline')
  })

  describe('with the frozen bytes', () => {
    const result = Buffer.from('pretend-png')
    const other = new Uint8Array(Buffer.from('other-bytes'))

    const copyOf = async (live: Uint8Array): Promise<string> => {
      const copy = await mkdtemp(join(tmpdir(), 'made-'))
      folders.push(copy)
      await writeCopy(copy, result)
      await writeFile(join(copy, 'product', 'model', 'assets', 'ship.png'), live)
      return copy
    }

    it('judges the frozen bytes when the live file holds other bytes', async () => {
      const copy = await copyOf(other)
      const frozen = new Map([['ship', new Uint8Array(result)]])
      expect((await madeInWishem(copy, ['ship'], frozen)).get('ship')).toBe('ok')
    })

    it('gives "not the result of a pipeline" when the frozen bytes are not the result', async () => {
      const copy = await copyOf(new Uint8Array(result))
      expect((await madeInWishem(copy, ['ship'], new Map([['ship', other]]))).get('ship')).toBe(
        'not the result of a pipeline',
      )
    })

    it('gives "not the result of a pipeline" for a slot with no frozen entry', async () => {
      const copy = await copyOf(new Uint8Array(result))
      expect((await madeInWishem(copy, ['ship'], new Map())).get('ship')).toBe('not the result of a pipeline')
    })
  })

  it('gives "not the result of a pipeline" for a slot with no asset', async () => {
    const copy = await mkdtemp(join(tmpdir(), 'made-'))
    folders.push(copy)
    const { state } = stateOf([{ asset: A, specs: [GEN([hash('1')])] }])
    await writeModel(join(copy, 'product', 'model'), state.product, state.product.definitions)
    await writeModel(join(copy, 'workbench', 'model'), state.workbench, state.workbench.definitions)
    await mkdir(join(copy, 'product', 'model', 'assets'), { recursive: true })
    await writeFile(join(copy, 'product', 'model', 'assets', 'ship.png'), 'x')
    expect((await madeInWishem(copy, ['ship'])).get('ship')).toBe('not the result of a pipeline')
  })
})
