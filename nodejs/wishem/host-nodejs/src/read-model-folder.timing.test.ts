import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { performance } from 'node:perf_hooks'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { validateModel } from '@thrashplay/wishem-core'
import type { Problem } from '@thrashplay/wishem-core'
import { locateProblems, readModelFolder, withSource } from './read-model-folder.js'

const CT = 'ct_3f2a9c1e-8b47-4d0a-9e51-6c2f7a1b0d34'
const FLD = 'fld_b81d04e7-2c6f-4a39-8d15-0e9a7f3c5b62'
const MIN_BYTES = 2_000_000
const WARM_UPS = 3
const RUNS = 15
const HARD_LIMIT = process.env.WISHEM_TIMING === '1'
const LIMIT = HARD_LIMIT ? 1.6 : 2.0

const uuid = (prefix: string, n: number) => `${prefix}_00000000-0000-4000-8000-${String(n).padStart(12, '0')}`

const entity = (n: number, value: unknown) => ({
  id: uuid('e', n),
  enabled: true,
  components: [{ id: uuid('c', n), type: CT, enabled: true, fields: { [FLD]: value } }],
})

/**
 * A state text of at least `MIN_BYTES` with `"ten"` in the number field of the last entity.
 */
const bigState = (): string => {
  const entities: unknown[] = []
  let text: string
  do {
    for (let i = 0; i < 500; i += 1) {
      entities.push(entity(entities.length + 1, 1))
    }
    text = JSON.stringify({ entities: [...entities, entity(entities.length + 1, 'ten')] }, null, 2)
  } while (text.length < MIN_BYTES)
  return text
}

describe('the location of a problem in a large state file', () => {
  let folder: string
  let tenLine: number
  let tenColumn: number

  beforeAll(async () => {
    folder = await mkdtemp(path.join(tmpdir(), 'wishem-timing-'))
    await mkdir(path.join(folder, 'definitions'))
    const definition = { id: CT, label: 'Item', fields: [{ id: FLD, label: 'count', type: 'number' }] }
    await writeFile(path.join(folder, 'definitions', `${CT}.json`), JSON.stringify(definition, null, 2))
    const text = bigState()
    await writeFile(path.join(folder, 'state.json'), text)
    const lines = text.split('\n')
    tenLine = lines.findIndex((line) => line.includes('"ten"')) + 1
    tenColumn = (lines[tenLine - 1] ?? '').indexOf('"ten"') + 1
  })

  afterAll(async () => {
    await rm(folder, { recursive: true, force: true })
  })

  const read = async (): Promise<{ result: Awaited<ReturnType<typeof readModelFolder>>; problems: Problem[] }> => {
    const result = await readModelFolder(folder)
    const validation = validateModel(result.data)
    const problems = validation.ok ? [] : withSource(validation.problems, result)
    return { result, problems }
  }

  it(`locates the problem in no more than ${LIMIT} times the time of the read`, { timeout: 20_000 }, async () => {
    // Time the read and the location apart: the read is not measured twice, so its noise does not enter the ratio.
    const first = await read()
    let located: Problem[] = []
    const timeRead = async () => {
      const start = performance.now()
      await read()
      return performance.now() - start
    }
    const timeLocation = () => {
      const start = performance.now()
      located = locateProblems(first.problems, first.result)
      return performance.now() - start
    }

    for (let i = 0; i < WARM_UPS; i += 1) {
      await timeRead()
      timeLocation()
    }
    let shortestRead = Infinity
    let shortestLocation = Infinity
    for (let i = 0; i < RUNS; i += 1) {
      shortestRead = Math.min(shortestRead, await timeRead())
      shortestLocation = Math.min(shortestLocation, timeLocation())
    }

    const ratio = (shortestRead + shortestLocation) / shortestRead
    console.info(
      `timing: read ${shortestRead.toFixed(1)} ms, location ${shortestLocation.toFixed(1)} ms, ratio ${ratio.toFixed(2)}`,
    )
    expect(located).toHaveLength(1)
    expect(located[0]).toMatchObject({ source: 'state.json', line: tenLine, column: tenColumn })
    expect(ratio).toBeLessThanOrEqual(LIMIT)
  })
})
