// @vitest-environment node
import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, describe, expect, it } from 'vitest'
import { runCli } from './cli.js'
import { compareRuns } from './compare.js'
import { compareBaseline } from './compare-baseline.js'
import type { Measure } from './measures.js'
import type { RunFacts } from './run.js'

const folders: string[] = []

afterEach(async () => {
  await Promise.all(folders.splice(0).map((folder) => rm(folder, { recursive: true, force: true })))
})

const FACTS: Omit<RunFacts, 'project'> = {
  trial: 't',
  run: 1,
  pin: 'p',
  gatewayPort: 40999,
  limits: { runUsd: 10, slotUsd: 5, minutes: 180, modelCalls: 50 },
  slots: ['enemy-a', 'enemy-b'],
  thresholds: { picture: 50, animation: 50, screenshot: 50, set: 55 },
  gates: { palette: { colours: 24 } },
  judge: { samples: 3, model: 'judge-m', checkModel: 'check-m' },
  designerModel: 'designer-m',
  agentModel: 'agent-m',
  briefSha256: 'brief-1',
  criteriaSha256: 'criteria-1',
  criteriaMark: 'mark-1',
  pinCommit: 'commit-1',
  pinSha256: 'pin-1',
  createdAt: '2026-12-16T00:00:00.000Z',
}

const measuresOf = (cost: number, picture: number, set: number): Measure[] => [
  { name: 'image cost of the run', value: cost, source: 'private/gateway.jsonl' },
  { name: 'picture scores', value: { 'submit 1 enemy-a': picture }, source: 'private/submits.jsonl' },
  { name: 'set scores', value: { 'submit 1': set }, source: 'private/submits.jsonl' },
  { name: 'clicks', value: 'not recorded (.wishem/driver/commands.jsonl)', source: '.wishem/driver/commands.jsonl' },
]

interface Options {
  facts?: Partial<RunFacts>
  measures?: readonly Measure[] | null
  judge?: string
}

const SYNTHETIC = 'j1/judge-m/check-m/3/mark-1'

const makeRun = async (name: string, options: Options = {}): Promise<string> => {
  const base = await mkdtemp(join(tmpdir(), `image-trial-compare-${name}-`))
  folders.push(base)
  const privateFolder = join(base, 'private')
  await mkdir(privateFolder, { recursive: true })
  await writeFile(
    join(privateFolder, 'run.json'),
    JSON.stringify({ ...FACTS, project: join(base, 'copy'), ...options.facts }),
  )
  if (options.measures !== null) {
    await writeFile(join(privateFolder, 'measures.json'), JSON.stringify(options.measures ?? measuresOf(1.5, 61, 66)))
  }
  const row = { n: 1, at: 'a', result: 'fail', judge: options.judge ?? SYNTHETIC, line: 'submit 1: fail' }
  await writeFile(join(privateFolder, 'submits.jsonl'), `${JSON.stringify(row)}\n`)
  return base
}

const diffLine = (text: string): string => text.split('\n').find((line) => line.startsWith('differs:')) ?? ''

describe('compareRuns', () => {
  it('prints none for a record with no key', async () => {
    const empty = (cost: number): Measure[] => [
      { name: 'image cost of a result', value: {}, source: 'private/gateway.jsonl' },
      ...measuresOf(cost, 61, 66),
    ]
    const one = await makeRun('one', { measures: empty(1) })
    const two = await makeRun('two', { measures: empty(2) })

    const text = await compareRuns([one, two])

    const row = text.split('\n').find((line) => line.startsWith('image cost of a result')) ?? ''
    expect(row.split(/\s{2,}/)).toEqual(['image cost of a result', 'none', 'none'])
  })

  it('prints one column for each run and one row for each measure', async () => {
    const one = await makeRun('one', { measures: measuresOf(1.5, 61, 66) })
    const two = await makeRun('two', { measures: measuresOf(2.25, 72, 77) })

    const text = await compareRuns([one, two])

    const lines = text.split('\n')
    const head = lines[0] ?? ''
    expect(head).toContain(one.split('/').at(-1))
    expect(head).toContain(two.split('/').at(-1))
    const cost = lines.find((line) => line.startsWith('image cost of the run')) ?? ''
    expect(cost.split(/\s{2,}/)).toEqual(['image cost of the run', '1.5', '2.25'])
    const scores = lines.find((line) => line.startsWith('picture scores')) ?? ''
    expect(scores).toContain('submit 1 enemy-a 61')
    expect(scores).toContain('submit 1 enemy-a 72')
    expect(lines.find((line) => line.startsWith('set scores'))).toContain('submit 1 77')
    expect(lines.find((line) => line.startsWith('clicks'))).toContain('not recorded')
  })

  it('names only the pin commit when two runs differ in the pin', async () => {
    const one = await makeRun('one')
    const two = await makeRun('two', { facts: { pinCommit: 'commit-2', run: 2 } })

    const text = await compareRuns([one, two])

    expect(diffLine(text)).toBe('differs: pin commit')
    expect(text).toContain('picture scores')
    expect(text).not.toContain('scores are not compared')
  })

  it('names each part that differs', async () => {
    const one = await makeRun('one')
    const two = await makeRun('two', {
      facts: {
        pinCommit: 'c2',
        briefSha256: 'b2',
        gates: { palette: { colours: 12 } },
        thresholds: { picture: 60, animation: 60, screenshot: 60, set: 60 },
        limits: { runUsd: 11, slotUsd: 5, minutes: 180, modelCalls: 50 },
        designerModel: 'other-d',
        agentModel: 'other-a',
      },
    })

    expect(diffLine(await compareRuns([one, two]))).toBe(
      'differs: pin commit, brief, gate set, thresholds, limits, designer model, agent model',
    )
  })

  it('names only the vision for an open and a hidden vision', async () => {
    const one = await makeRun('one')
    const two = await makeRun('two', { facts: { visionSha256: 'vision-1', run: 2 } })

    expect(diffLine(await compareRuns([one, two]))).toBe('differs: vision')
  })

  it('prints no score row and the line about the scores when the criteria differ', async () => {
    const one = await makeRun('one')
    const two = await makeRun('two', {
      facts: { criteriaMark: 'mark-2', criteriaSha256: 'criteria-2' },
      judge: 'j1/judge-m/check-m/3/mark-2',
    })

    const text = await compareRuns([one, two])

    expect(text).not.toContain('picture scores')
    expect(text).not.toContain('set scores')
    expect(text).toContain('image cost of the run')
    expect(diffLine(text)).toContain('criteria')
    expect(text.split('\n')).toContain('scores are not compared: the judge version or the criteria differ')
  })

  it('prints no score row when the judge version of the submits differs', async () => {
    const one = await makeRun('one')
    const two = await makeRun('two', { judge: 'j2/judge-m/check-m/3/mark-1' })

    const text = await compareRuns([one, two])

    expect(text).not.toContain('picture scores')
    expect(diffLine(text)).toBe('differs: judge version')
    expect(text).toContain('scores are not compared: the judge version or the criteria differ')
  })

  it('prints no score row when the judge settings differ', async () => {
    const one = await makeRun('one')
    const two = await makeRun('two', { facts: { judge: { samples: 5, model: 'judge-m', checkModel: 'check-m' } } })

    const text = await compareRuns([one, two])

    expect(diffLine(text)).toBe('differs: judge version')
    expect(text).not.toContain('set scores')
  })

  it('says that nothing differs for equal runs, and compares three runs', async () => {
    const runs = [await makeRun('a'), await makeRun('b'), await makeRun('c')]

    const text = await compareRuns(runs)

    expect(diffLine(text)).toBe('differs: none')
    expect(text.split('\n')[0]?.split(/\s{2,}/)).toHaveLength(4)
  })

  it('rejects a run with no measures', async () => {
    const one = await makeRun('one')
    const two = await makeRun('two', { measures: null })

    await expect(compareRuns([one, two])).rejects.toThrow(`${two} has no measures; run measures first`)
  })
})

describe('compare command', () => {
  const capture = () => {
    const out: string[] = []
    const err: string[] = []
    return { out, err, io: { out: (t: string) => out.push(t), err: (t: string) => err.push(t) } }
  }

  it('prints the table and exits with 0', async () => {
    const one = await makeRun('one')
    const two = await makeRun('two', { facts: { pinCommit: 'c2' } })
    const { out, io } = capture()

    expect(await runCli(['compare', one, two], { io })).toBe(0)

    expect(out.join('')).toContain('differs: pin commit')
  })

  it('gives the line about the missing measures and exit code 1', async () => {
    const one = await makeRun('one')
    const two = await makeRun('two', { measures: null })
    const { err, io } = capture()

    expect(await runCli(['compare', one, two], { io })).toBe(1)

    expect(err.join('')).toBe(`compare: ${two} has no measures; run measures first\n`)
  })

  it('needs two runs', async () => {
    const one = await makeRun('one')
    const { err, io } = capture()

    expect(await runCli(['compare', one], { io })).toBe(2)

    expect(err.join('')).toContain('usage:')
  })
})

describe('compareBaseline with the judges of trial 2', () => {
  const judge = (score: number) => ({ score, notes: [], held: false })
  const arm = (animation: number, screenshot: number, extra: object = {}) => ({
    judge: 'j3/m',
    slots: [{ slot: 'enemy-a', judge: judge(60), gates: [], pass: true }],
    animations: [
      { name: 'enemy-a', judge: judge(animation), pass: true },
      { name: 'explosion', judge: judge(animation + 1), pass: true },
    ],
    screenshot: { judge: judge(screenshot), pass: true, ...extra },
    set: judge(70),
    setGates: [],
    cost: { usd: 1.5, requests: 8, failed: 0 },
  })

  const makeArms = async (evaluation: object, baseline: object): Promise<string> => {
    const base = await mkdtemp(join(tmpdir(), 'image-trial-compare-baseline-'))
    folders.push(base)
    await mkdir(join(base, 'private', 'baseline'), { recursive: true })
    await writeFile(join(base, 'private', 'evaluation.json'), JSON.stringify(evaluation))
    await writeFile(join(base, 'private', 'baseline', 'result.json'), JSON.stringify(baseline))
    return base
  }

  it('has a row for each animation and for the screenshot after the slots and before the set', async () => {
    const run = await makeArms(arm(81.5, 55, { advisory: true }), arm(62.5, 48.5))

    const rows = (await compareBaseline(run)).split('\n')

    const at = (start: string) => rows.findIndex((row) => row.startsWith(start))
    expect([at('enemy-a'), at('animation enemy-a'), at('animation explosion'), at('screenshot'), at('set')]).toEqual([
      1, 2, 3, 4, 5,
    ])
    expect(rows[2]).toMatch(/^animation enemy-a\s+81\.5\s+62\.5$/)
    expect(rows[3]).toMatch(/^animation explosion\s+82\.5\s+63\.5$/)
    expect(rows[4]).toMatch(/^screenshot\s+55\.0 \(advisory\)\s+48\.5$/)
  })

  it('shows no animation score and no screenshot score when the judge versions differ', async () => {
    const run = await makeArms(arm(81.5, 55), { ...arm(62.5, 48.5), judge: 'other' })

    const text = await compareBaseline(run)

    expect(text).toContain('scores are not compared')
    expect(text).toMatch(/^screenshot\s+-\s+-$/m)
    expect(text).not.toContain('81.5')
  })
})
