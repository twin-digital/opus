// @vitest-environment node
import { appendFile, cp, mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { GENERATE_TYPE, JUDGE_TYPE, SET_JUDGE_TYPE, FILE_TYPE } from '@thrashplay/wishem-image-pipeline'
import { projectFolder } from '@thrashplay/wishem-trial-game'
import { afterEach, describe, expect, it } from 'vitest'
import { hash, ident, RECOLOUR_TYPE, stateOfHubSlots, WISHED_FILES, writeModel, type Spec } from './made-fixture.js'
import { formatMeasures, measureRun, writeMeasures, type Measure } from './measures.js'
import type { RunFacts } from './run.js'
import { runCli } from './cli.js'

const SECRET_CRITERIA = 'fake-criteria-text-xyzzy'
const SECRET_WISH = 'make the ship glow purple'

const folders: string[] = []

afterEach(async () => {
  await Promise.all(folders.splice(0).map((folder) => rm(folder, { recursive: true, force: true })))
})

const lines = (rows: readonly unknown[]): string => rows.map((row) => `${JSON.stringify(row)}\n`).join('')

const put = async (file: string, text: string): Promise<void> => {
  await mkdir(dirname(file), { recursive: true })
  await writeFile(file, text)
}

const picture = (letter: string, notes: Record<string, unknown>) => ({ image: hash(letter), notes })

const stage = (type: string, name: string, run: number, extra: Record<string, unknown> = {}): Spec => ({
  type,
  values: { name, run, ...extra },
})

interface World {
  run: string
  copy: string
}

const FACTS = {
  trial: 't',
  run: 1,
  pin: 'p',
  gatewayPort: 40999,
  limits: { runUsd: 10, slotUsd: 5, minutes: 180, modelCalls: 50 },
  slots: ['enemy-a', 'enemy-b'],
  thresholds: { picture: null, animation: null, screenshot: null, set: null },
  gates: {},
  judge: { samples: 3, model: 'm', checkModel: 'c' },
  designerModel: 'd',
  agentModel: 'a',
  briefSha256: 'b',
  criteriaSha256: 'c',
  criteriaMark: 'mark',
  pinCommit: 'p',
  pinSha256: 's',
  createdAt: '2026-12-16T00:00:00.000Z',
} satisfies Omit<RunFacts, 'project'>

const GATEWAY = [
  { at: 'a', method: 'POST', path: '/v2/x', status: 200, slot: 'enemy-a', price: 0.08, cost: 0.08 },
  { at: 'a', method: 'POST', path: '/v2/x', status: 200, slot: 'enemy-a', price: 0.08, cost: 0.08 },
  { at: 'a', method: 'POST', path: '/v2/x', status: 200, slot: 'enemy-a', price: 0.00718, cost: 0.00718 },
  { at: 'a', method: 'GET', path: '/v2/background-jobs/1', status: 200, slot: 'enemy-a', cost: 0 },
  { at: 'a', method: 'POST', path: '/v2/x', status: 200, slot: 'enemy-b', price: 0.05, cost: 0.05 },
  { at: 'a', method: 'POST', path: '/v2/x', status: 200, price: 0.01, cost: 0.01 },
  { at: 'a', method: 'POST', path: '/v2/x', status: 402, slot: 'enemy-b', refused: 'The limit' },
]

const MODEL = [
  { at: 'a', phase: 'run', status: 'started' },
  { at: 'a', phase: 'run', status: 'done', tokens: { input: 100, output: 10 } },
  { at: 'a', phase: 'operator', status: 'done', tokens: { input: 5, output: 1 } },
  { at: 'a', phase: 'host', status: 'refused', refused: 'criteria-refused' },
  { at: 'a', phase: 'host', status: 'refused', refused: 'criteria-refused' },
]

const slotResult = (slot: string, score: number, refused: number, pass: boolean) => ({
  slot,
  gates: [
    { check: 'size', verdict: { pass: true, measures: {} } },
    { check: 'alpha', verdict: { pass, measures: {} } },
  ],
  judge: { score, refused },
})

const SESSION = [
  { kind: 'session-start', session: 's', at: 'a', version: 1 },
  { kind: 'wish', seq: 1, at: 'a' },
  { kind: 'wish', seq: 2, at: 'a' },
  { kind: 'select', seq: 3, asset: 'x', at: 'a' },
  { kind: 'select', seq: 4, asset: 'x', at: 'a' },
  { kind: 'generation', seq: 5, generator: 'g', images: 1, at: 'a' },
  { kind: 'regeneration', seq: 6, generator: 'g', images: 1, at: 'a' },
  { kind: 'import', seq: 7, asset: 'x', at: 'a' },
  { kind: 'image-call', wish: 'w', tool: 't', hash: hash('9'), at: 'a' },
]

/**
 * A recorded run folder and a recorded copy. `driver` leaves out the command log of the driver.
 */
const makeWorld = async (options: { driver?: boolean } = {}): Promise<World> => {
  const base = await mkdtemp(join(tmpdir(), 'image-trial-measures-'))
  folders.push(base)
  const run = join(base, 'run')
  const copy = join(base, 'copy')
  const privateFolder = join(run, 'private')
  await mkdir(privateFolder, { recursive: true })
  await writeFile(join(privateFolder, 'run.json'), JSON.stringify({ ...FACTS, project: copy }))

  const a = ident('a', 'enemy-a')
  const b = ident('a', 'enemy-b')
  const real = await stateOfHubSlots([
    {
      asset: a,
      bytes: hash('1'),
      specs: [
        {
          ...stage(GENERATE_TYPE, 'Generate', 3, {
            runs: [picture('1', { run: 1, number: 1, price: 0.08 }), picture('2', { run: 2, number: 1, price: 0.04 })],
          }),
          output: [hash('1')],
        },
        { ...stage(RECOLOUR_TYPE, 'Recolour', 2), output: [hash('1')] },
        { ...stage(FILE_TYPE, 'File', 4), output: [hash('1')] },
        {
          ...stage(JUDGE_TYPE, 'Judge', 2, { output: [picture('1', { run: 1, number: 1, refused: 1 })] }),
        },
      ],
    },
    {
      asset: b,
      bytes: hash('3'),
      specs: [
        {
          ...stage(GENERATE_TYPE, 'Generate', 1, { runs: [picture('3', { run: 1, number: 1, price: 0.00718 })] }),
          output: [hash('3')],
        },
        { ...stage(JUDGE_TYPE, 'Judge', 1) },
        { ...stage(SET_JUDGE_TYPE, 'Set judge', 1, { output: [picture('3', { run: 1, number: 1, refused: 2 })] }) },
      ],
    },
  ])
  await writeModel(join(copy, 'product', 'model'), real.product, real.product.definitions)
  await writeModel(join(copy, 'workbench', 'model'), real.workbench, real.workbench.definitions)
  await put(
    join(copy, 'product', 'model', 'asset-files.json'),
    JSON.stringify({
      files: [
        { path: 'assets/enemy-a.png', asset: a, component: ident('c', a), field: ident('fld', 'bytes') },
        { path: 'assets/enemy-b.png', asset: b, component: ident('c', b), field: ident('fld', 'bytes') },
      ],
    }),
  )
  await put(
    join(copy, 'asset-slots.json'),
    JSON.stringify({
      slots: ['enemy-a', 'enemy-b'].map((name) => ({ name, width: 8, height: 8, description: '' })),
    }),
  )

  for (const [name, text] of Object.entries(WISHED_FILES)) {
    await put(join(copy, 'workbench', 'scripts', name), text)
  }
  await put(join(privateFolder, 'gateway.jsonl'), lines(GATEWAY))
  await put(join(privateFolder, 'model.jsonl'), lines(MODEL))
  await put(
    join(privateFolder, 'submits.jsonl'),
    lines([
      { n: 1, at: 'a', result: 'fail', judge: 'j', line: 'submit 1: fail' },
      { n: 2, at: 'a', result: 'pass', judge: 'j', line: 'submit 2: pass' },
    ]),
  )
  await put(
    join(privateFolder, 'submits', '1', 'result.json'),
    JSON.stringify({
      n: 1,
      slots: [slotResult('enemy-a', 40.5, 1, false), slotResult('enemy-b', 61, 0, true)],
      set: { score: 50, refused: 1 },
      criteriaReachable: ['workbench/scripts/Peek.ts'],
    }),
  )
  await put(
    join(privateFolder, 'submits', '2', 'result.json'),
    JSON.stringify({
      n: 2,
      slots: [slotResult('enemy-a', 80, 0, true), slotResult('enemy-b', 82, 2, true)],
      set: { score: 77, refused: 0 },
      criteriaReachable: [],
    }),
  )
  await put(
    join(privateFolder, 'evaluation.json'),
    JSON.stringify({
      slots: [
        { slot: 'enemy-a', pass: true },
        { slot: 'enemy-b', pass: false },
      ],
      criteriaReachable: [],
    }),
  )

  await put(join(copy, '.wishem', 'sessions', 's1.jsonl'), lines(SESSION))
  await put(join(copy, '.wishem', 'sessions', 's2.jsonl'), `${lines([{ kind: 'wish', seq: 1, at: 'a' }])}not json\n`)
  await put(
    join(copy, '.wishem', 'driver', 'wishes.jsonl'),
    lines([
      { at: 'a', text: SECRET_WISH, wishAt: 'w1', seconds: 1, waitedSeconds: 0, timedOut: false, reply: 'r' },
      { at: 'b', text: SECRET_WISH, wishAt: 'w1', seconds: 1, waitedSeconds: 0, timedOut: false, reply: 'r' },
      { at: 'c', text: 'two words', wishAt: 'w2', seconds: 1, waitedSeconds: 0, timedOut: false, reply: 'r' },
    ]),
  )
  if (options.driver !== false) {
    await put(
      join(copy, '.wishem', 'driver', 'commands.jsonl'),
      `${lines([
        { at: 'a', command: 'click', label: 'Go', exitCode: 0 },
        { at: 'a', command: 'click', label: 'Stop', exitCode: 0 },
        { at: 'a', command: 'click', label: 'Go', exitCode: 1 },
        { at: 'a', command: 'key', key: 'a', exitCode: 0 },
        { at: 'a', command: 'key', key: 'b', exitCode: 0 },
        { at: 'a', command: 'wish', words: 4, exitCode: 0 },
      ])}broken\n`,
    )
  }
  const times = join(copy, 'workbench', 'model', '.wishem', 'wish-times')
  await put(join(times, 'w1.json'), JSON.stringify({ wish: 'w1', totals: { outputTokens: 100, apiMs: 2000 } }))
  await put(join(times, 'w2.json'), JSON.stringify({ wish: 'w2', totals: { outputTokens: 50, apiMs: 1000 } }))
  await put(join(times, 'w3.json'), JSON.stringify({ wish: 'w3', totals: {} }))
  return { run, copy }
}

const valueOf = (measures: readonly Measure[], name: string): Measure['value'] | undefined =>
  measures.find((measure) => measure.name === name)?.value

describe('measureRun', () => {
  it('gives the image cost of a slot, of a result, and of the run', async () => {
    const { run } = await makeWorld()

    const measures = await measureRun(run)

    expect(valueOf(measures, 'image cost of a slot')).toEqual({ 'enemy-a': 0.16718, 'enemy-b': 0.05 })
    expect(valueOf(measures, 'image cost of the run')).toBe(0.22718)
    expect(valueOf(measures, 'image requests of a slot')).toEqual({ 'enemy-a': 3, 'enemy-b': 1 })
    expect(valueOf(measures, 'image cost of a result')).toEqual({
      'enemy-a: Generate 1.1': 0.08,
      'enemy-a: Generate 2.1': 0.04,
      'enemy-b: Generate 1.1': 0.00718,
    })
  })

  it('gives the rounds and the effort of Wishem from the stages', async () => {
    const { run } = await makeWorld()

    const measures = await measureRun(run)

    expect(valueOf(measures, 'judge runs of a slot')).toEqual({ 'enemy-a': 2, 'enemy-b': 1 })
    expect(valueOf(measures, 'set judge runs')).toBe(1)
    expect(valueOf(measures, 'judge runs')).toBe(4)
    expect(valueOf(measures, 'runs of stages that cost money')).toBe(8)
    expect(valueOf(measures, 'runs of stages that cost no money')).toBe(6)
    expect(valueOf(measures, 'check runs')).toBeUndefined()
    expect(valueOf(measures, 'stock steps and written steps')).toEqual({ stock: 6, written: 1 })
    expect(valueOf(measures, 'submits')).toBe(2)
    expect(valueOf(measures, 'judge tokens')).toEqual({ input: 105, output: 11 })
  })

  it('gives the effort of the designer from the logs', async () => {
    const { run } = await makeWorld()

    const measures = await measureRun(run)

    expect(valueOf(measures, 'wishes')).toBe(3)
    expect(valueOf(measures, 'words of the wishes')).toBe(7)
    expect(valueOf(measures, 'clicks')).toBe(3)
    expect(valueOf(measures, 'keys')).toBe(2)
    expect(valueOf(measures, 'selects')).toBe(2)
    expect(valueOf(measures, 'runs a person started')).toBe(2)
    expect(valueOf(measures, 'pictures outside the pipeline')).toBe(2)
    expect(valueOf(measures, 'wish output tokens')).toEqual({ w1: 100, w2: 50 })
    expect(valueOf(measures, 'wish api time ms')).toEqual({ w1: 2000, w2: 1000 })
    expect(valueOf(measures, 'in-app agent tokens')).toBe(150)
    expect(valueOf(measures, 'designer actions per passing slot')).toBe(8)
  })

  it('gives the checks, the refusals, and the marks', async () => {
    const { run } = await makeWorld()

    const measures = await measureRun(run)

    expect(valueOf(measures, 'gate passes')).toEqual({ 'submit 1': 3, 'submit 2': 4 })
    expect(valueOf(measures, 'gate fails')).toEqual({ 'submit 1': 1, 'submit 2': 0 })
    expect(valueOf(measures, 'picture scores')).toEqual({
      'submit 1 enemy-a': 40.5,
      'submit 1 enemy-b': 61,
      'submit 2 enemy-a': 80,
      'submit 2 enemy-b': 82,
    })
    expect(valueOf(measures, 'set scores')).toEqual({ 'submit 1': 50, 'submit 2': 77 })
    expect(valueOf(measures, 'refused bundles')).toEqual({ 'judged pictures': 3, submits: 4 })
    expect(valueOf(measures, 'criteria refusals')).toBe(2)
    expect(valueOf(measures, 'criteria reachable')).toBe(
      'submit 1: workbench/scripts/Peek.ts; submit 2: none; evaluation: none',
    )
  })

  it('gives not recorded for the clicks and the keys of a run with no driver log', async () => {
    const { run } = await makeWorld({ driver: false })

    const measures = await measureRun(run)

    const missing = 'not recorded (.wishem/driver/commands.jsonl)'
    expect(valueOf(measures, 'clicks')).toBe(missing)
    expect(valueOf(measures, 'keys')).toBe(missing)
    expect(valueOf(measures, 'designer actions per passing slot')).toBe(missing)
    expect(valueOf(measures, 'wishes')).toBe(3)
    expect(valueOf(measures, 'image cost of the run')).toBe(0.22718)
  })

  it('names the file of each missing source', async () => {
    const { run } = await makeWorld()
    await rm(join(run, 'private', 'gateway.jsonl'))
    await rm(join(run, 'private', 'model.jsonl'))
    await rm(join(run, 'private', 'submits.jsonl'))

    const measures = await measureRun(run)

    expect(valueOf(measures, 'image cost of the run')).toBe('not recorded (private/gateway.jsonl)')
    expect(valueOf(measures, 'criteria refusals')).toBe('not recorded (private/model.jsonl)')
    expect(valueOf(measures, 'submits')).toBe('not recorded (private/submits.jsonl)')
    expect(valueOf(measures, 'wishes')).toBe(3)
  })

  it('skips a broken line and names the count in the source of each file', async () => {
    const { run, copy } = await makeWorld()
    const privateFolder = join(run, 'private')
    for (const name of ['gateway.jsonl', 'model.jsonl', 'submits.jsonl']) {
      await appendFile(join(privateFolder, name), 'broken\n')
    }
    await appendFile(join(copy, '.wishem', 'driver', 'wishes.jsonl'), 'broken\n')
    await put(join(copy, 'workbench', 'model', '.wishem', 'wish-times', 'w4.json'), 'not json')

    const measures = await measureRun(run)

    const source = (name: string) => measures.find((measure) => measure.name === name)?.source
    const skipped = (path: string) => `${path} (1 line skipped)`
    expect(source('image cost of the run')).toBe(skipped('private/gateway.jsonl'))
    expect(source('judge tokens')).toBe(skipped('private/model.jsonl'))
    expect(source('criteria refusals')).toBe(skipped('private/model.jsonl'))
    expect(source('gate passes')).toBe(skipped('private/submits.jsonl, private/submits/<n>/result.json'))
    expect(source('clicks')).toBe(skipped('.wishem/driver/commands.jsonl'))
    expect(source('words of the wishes')).toBe(skipped('.wishem/driver/wishes.jsonl'))
    expect(source('wishes')).toBe(skipped('.wishem/sessions'))
    expect(source('wish output tokens')).toBe(skipped('workbench/model/.wishem/wish-times'))
  })

  it('names no skipped line for a source with no broken line', async () => {
    const { run } = await makeWorld()

    const measures = await measureRun(run)

    const source = (name: string) => measures.find((measure) => measure.name === name)?.source
    expect(source('image cost of the run')).toBe('private/gateway.jsonl')
    expect(source('judge tokens')).toBe('private/model.jsonl')
    expect(source('words of the wishes')).toBe('.wishem/driver/wishes.jsonl')
    expect(source('wish output tokens')).toBe('workbench/model/.wishem/wish-times')
  })

  it('gives no slot passes when no slot of the evaluation passes', async () => {
    const { run } = await makeWorld()
    await writeFile(
      join(run, 'private', 'evaluation.json'),
      JSON.stringify({ slots: [{ slot: 'enemy-a', pass: false }], criteriaReachable: [] }),
    )

    const measures = await measureRun(run)

    expect(valueOf(measures, 'designer actions per passing slot')).toBe('no slot passes')
  })

  it('names the evaluation file when it is missing and the other sources exist', async () => {
    const { run } = await makeWorld()
    await rm(join(run, 'private', 'evaluation.json'))

    const measures = await measureRun(run)

    expect(valueOf(measures, 'designer actions per passing slot')).toBe('not recorded (private/evaluation.json)')
    expect(valueOf(measures, 'wishes')).toBe(3)
    expect(valueOf(measures, 'clicks')).toBe(3)
  })

  it('counts the refused bundles of a Set judge of a submit', async () => {
    const { run } = await makeWorld()
    for (const n of [1, 2]) {
      await writeFile(
        join(run, 'private', 'submits', String(n), 'result.json'),
        JSON.stringify({ n, slots: [slotResult('enemy-a', 50, 0, true)], set: { score: 50, refused: 7 } }),
      )
    }

    const measures = await measureRun(run)

    expect(valueOf(measures, 'refused bundles')).toEqual({ 'judged pictures': 3, submits: 14 })
  })

  it('reads the slots of the project for a run with all slots', async () => {
    const { run, copy } = await makeWorld()
    await writeFile(join(run, 'private', 'run.json'), JSON.stringify({ ...FACTS, slots: 'all', project: copy }))
    await writeFile(
      join(run, 'private', 'gateway.jsonl'),
      lines([{ at: 'a', method: 'POST', path: '/v2/x', status: 200, slot: 'enemy-a', price: 0.08, cost: 0.08 }]),
    )

    const measures = await measureRun(run)

    expect(valueOf(measures, 'image cost of a slot')).toEqual({ 'enemy-a': 0.08, 'enemy-b': 0 })
    expect(valueOf(measures, 'image requests of a slot')).toEqual({ 'enemy-a': 1, 'enemy-b': 0 })
    expect(valueOf(measures, 'judge runs of a slot')).toEqual({ 'enemy-a': 2, 'enemy-b': 1 })
  })

  it('counts the words of a wish one time and counts a line with no wishAt by itself', async () => {
    const { run, copy } = await makeWorld()
    await writeFile(
      join(copy, '.wishem', 'driver', 'wishes.jsonl'),
      lines([
        { at: 'a', text: 'one two three', wishAt: 'w1' },
        { at: 'b', text: 'one two three', wishAt: 'w1' },
        { at: 'c', text: 'four five' },
        { at: 'd', text: 'six seven' },
      ]),
    )

    const measures = await measureRun(run)

    expect(valueOf(measures, 'words of the wishes')).toBe(7)
  })

  it('reads the wish times only from the model folder of the workbench of the copy', async () => {
    const { run, copy } = await makeWorld()
    await rm(join(copy, 'workbench', 'model', '.wishem'), { recursive: true })
    await put(
      join(copy, '.wishem', 'wish-times', 'w1.json'),
      JSON.stringify({ wish: 'w1', totals: { outputTokens: 100, apiMs: 2000 } }),
    )

    const measures = await measureRun(run)

    const missing = 'not recorded (workbench/model/.wishem/wish-times)'
    expect(valueOf(measures, 'wish output tokens')).toBe(missing)
    expect(valueOf(measures, 'wish api time ms')).toBe(missing)
    expect(valueOf(measures, 'in-app agent tokens')).toBe(missing)
  })

  it('holds no criteria and no text of a wish', async () => {
    const { run } = await makeWorld()
    await writeFile(join(run, 'private', 'criteria.txt'), SECRET_CRITERIA)

    const measures = await measureRun(run)
    await writeMeasures(run, measures)

    const text = JSON.stringify(measures) + (await readFile(join(run, 'private', 'measures.json'), 'utf8'))
    expect(text).not.toContain(SECRET_CRITERIA)
    expect(text).not.toContain('glow')
    expect(text).not.toContain('two words')
  })
})

const NAME = 'product type changes'
const FIXTURE_DEFINITIONS = join(projectFolder, 'product', 'model', 'definitions')
const IMAGE_FILE = 'ct_2835dcbe-2648-4881-90d5-75a8893d41c2.json'
const NEW_TYPE_LABEL = 'Sparkle-label-xyzzy'

/**
 * Gives the copy the product definitions of the fixture.
 */
const withFixtureDefinitions = async (copy: string): Promise<string> => {
  const folder = join(copy, 'product', 'model', 'definitions')
  await rm(folder, { recursive: true, force: true })
  await cp(FIXTURE_DEFINITIONS, folder, { recursive: true })
  return folder
}

describe('the measure product type changes', () => {
  it('gives added 0, changed 0, removed 0 for a copy with the definitions of the fixture', async () => {
    const { run, copy } = await makeWorld()
    await withFixtureDefinitions(copy)

    const measures = await measureRun(run)

    expect(valueOf(measures, NAME)).toEqual({ added: 0, changed: 0, removed: 0 })
    expect(measures.find((measure) => measure.name === NAME)?.source).toBe(
      'product/model/definitions of the copy and of the fixture',
    )
  })

  it('counts one new type and one changed type, and holds no label', async () => {
    const { run, copy } = await makeWorld()
    const folder = await withFixtureDefinitions(copy)
    const image = JSON.parse(await readFile(join(folder, IMAGE_FILE), 'utf8')) as { fields: unknown[] }
    image.fields.push({ id: 'fld_5c1e0a7d-3b94-4f26-8a10-d2e7b6c9f401', label: 'scale', type: 'number' })
    await writeFile(join(folder, IMAGE_FILE), JSON.stringify(image))
    await writeFile(
      join(folder, 'ct_0f6a2b4c-7d18-4e93-a5b0-1c9d8e7f6a52.json'),
      JSON.stringify({ id: 'ct_0f6a2b4c-7d18-4e93-a5b0-1c9d8e7f6a52', label: NEW_TYPE_LABEL, fields: [] }),
    )

    const measures = await measureRun(run)

    expect(valueOf(measures, NAME)).toEqual({ added: 1, changed: 1, removed: 0 })
    const text = JSON.stringify(measures.find((measure) => measure.name === NAME))
    expect(text).not.toContain(NEW_TYPE_LABEL)
    expect(text).not.toContain('Image')
    expect(text).not.toContain('scale')
  })

  it('counts a removed type', async () => {
    const { run, copy } = await makeWorld()
    const folder = await withFixtureDefinitions(copy)
    await rm(join(folder, IMAGE_FILE))

    expect(valueOf(await measureRun(run), NAME)).toEqual({ added: 0, changed: 0, removed: 1 })
  })

  it('does not count a reformatted definition file as a change', async () => {
    const { run, copy } = await makeWorld()
    const folder = await withFixtureDefinitions(copy)
    const parsed: unknown = JSON.parse(await readFile(join(folder, IMAGE_FILE), 'utf8'))
    await writeFile(join(folder, IMAGE_FILE), JSON.stringify(parsed, null, 8))

    expect(valueOf(await measureRun(run), NAME)).toEqual({ added: 0, changed: 0, removed: 0 })
  })

  it('gives not recorded for a copy with no product model, and the other measures keep their values', async () => {
    const { run, copy } = await makeWorld()
    await withFixtureDefinitions(copy)
    await rm(join(copy, 'product', 'model', 'state.json'))

    const measures = await measureRun(run)

    expect(valueOf(measures, NAME)).toBe('not recorded (product/model/definitions)')
    expect(valueOf(measures, 'image cost of the run')).toBe(0.22718)
    expect(valueOf(measures, 'submits')).toBe(2)
  })
})

describe('formatMeasures', () => {
  it('prints no source column and no trailing space for a value that is not recorded', () => {
    const measures: Measure[] = [
      {
        name: 'clicks',
        value: 'not recorded (.wishem/driver/commands.jsonl)',
        source: '.wishem/driver/commands.jsonl',
      },
      { name: 'keys', value: 12, source: 'a.jsonl' },
      { name: 'wishes', value: { w1: 1 }, source: 'b' },
    ]

    const [missing, keys, wishes] = formatMeasures(measures)
    expect(missing).toBe('clicks  not recorded (.wishem/driver/commands.jsonl)')
    expect(keys).toMatch(/^keys {4}12 +a\.jsonl$/)
    expect(wishes).toMatch(/^wishes {2}w1 1 +b$/)
  })

  it('prints none for a record with no key', () => {
    const [line] = formatMeasures([{ name: 'image cost of a result', value: {}, source: 'private/gateway.jsonl' }])

    expect(line).toBe('image cost of a result  none  private/gateway.jsonl')
  })
})

describe('the command measures', () => {
  it('writes private/measures.json and prints one line for each measure', async () => {
    const { run } = await makeWorld({ driver: false })
    const out: string[] = []

    const code = await runCli(['measures', run], { io: { out: (text) => out.push(text), err: () => undefined } })

    expect(code).toBe(0)
    const written = JSON.parse(await readFile(join(run, 'private', 'measures.json'), 'utf8')) as Measure[]
    expect(written.length).toBe((await measureRun(run)).length)
    const printed = out.join('').trimEnd().split('\n')
    expect(printed).toHaveLength(written.length)
    expect(printed).toContain(formatMeasures(written)[written.findIndex((measure) => measure.name === 'clicks')])
    expect(out.join('')).toMatch(/image cost of the run +0\.22718 +private\/gateway\.jsonl/)
    expect(out.join('')).toMatch(/clicks +not recorded \(\.wishem\/driver\/commands\.jsonl\)\n/)
  })

  it('ends with 1 for a folder that is not a run', async () => {
    const err: string[] = []

    const code = await runCli(['measures', tmpdir()], { io: { out: () => undefined, err: (text) => err.push(text) } })

    expect(code).toBe(1)
    expect(err.join('')).toContain('measures:')
  })
})
