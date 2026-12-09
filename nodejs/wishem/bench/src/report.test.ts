// @vitest-environment node
import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { format } from 'prettier'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { heldWorkLines, limitLines, limits, reportText, writeReport } from './report.ts'
import { resultFileName, type ResultFile } from './results.ts'

vi.mock(import('node:os'), async (importOriginal) => {
  const os = await importOriginal()
  return { ...os, hostname: () => 'devbox-7', homedir: () => '/home/person' }
})

type Step = 50 | 33 | 16
type PerStep = Record<Step, number>

const STEPS: readonly Step[] = [50, 33, 16]
const each = (value: number): PerStep => ({ 50: value, 33: value, 16: value })

/**
 * 20 samples with the 95th percentile `p95`.
 */
const samples = (p95: number, median = p95, max = p95) => [...Array<number>(18).fill(median), p95, max]

const result = (
  kind: ResultFile['kind'],
  mode: ResultFile['mode'],
  stepMs: number,
  main: readonly number[],
  more: Partial<ResultFile> = {},
): ResultFile => ({
  kind,
  mode,
  stepMs,
  counts: { entities: 95, tiles: 6570, moved: 9 },
  samples: { main, second: kind === 'tick' ? samples(1.5) : samples(1) },
  motion: kind === 'tick' ? [] : samples(1.2),
  notValid: 0,
  environment: {
    cpu: 'Test CPU 9000',
    cores: 12,
    node: 'v26.1.0',
    ...(kind === 'frame' ? { browser: 'Chromium 150.0' } : {}),
  },
  loadAverage: [1.25, 2.5, 3],
  commit: 'abc1234',
  date: '2026-12-08',
  ...more,
})

interface Page {
  readonly tick: PerStep
  readonly frame: PerStep
  readonly motion: PerStep
}

const PRODUCTION: Page = { tick: each(3), frame: each(1), motion: each(1.2) }
const DEVELOPMENT: Page = { tick: each(3.5), frame: each(1.5), motion: each(1) }

const page = (mode: 'production' | 'development', values: Page, step: Step, more: Partial<ResultFile> = {}) =>
  result('frame', mode, step, samples(values.tick[step]), {
    samples: { main: samples(values.tick[step]), second: samples(values.frame[step]) },
    motion: samples(values.motion[step]),
    ...more,
  })

const nine = ({
  tick = each(2),
  production = {},
  development = {},
}: { tick?: PerStep; production?: Partial<Page>; development?: Partial<Page> } = {}): ResultFile[] =>
  STEPS.flatMap((step) => [
    result('tick', 'node', step, samples(tick[step])),
    page('production', { ...PRODUCTION, ...production }, step),
    page('development', { ...DEVELOPMENT, ...development }, step),
  ])

const replaced = (results: readonly ResultFile[], other: ResultFile): ResultFile[] =>
  results.map((one) => (resultFileName(one) === resultFileName(other) ? other : one))

const lines = (results: readonly ResultFile[]) => limitLines(limits(results))
const held = (results: readonly ResultFile[]) => heldWorkLines(limits(results))

/**
 * The cells of each row of the first table after a heading.
 */
const table = (text: string, heading: string): string[][] =>
  text
    .split(`## ${heading}\n`)[1]
    .split('\n## ')[0]
    .split('\n')
    .filter((line) => line.startsWith('|'))
    .slice(2)
    .map((line) =>
      line
        .slice(1, -1)
        .split('|')
        .map((cell) => cell.trim()),
    )

const LIMIT_3 = 'limit 3 (motion of 2 logical pixels or less)'

describe('the three limits', () => {
  it('passes each limit when each step passes', () => {
    expect(lines(nine())).toEqual([
      'limit 1 (tick below 4 ms): pass (2.00 ms at 16 ms)',
      'limit 2 (frame below 8 ms): pass (4.00 ms at 16 ms: tick commit 3.00 ms, frame commit 1.00 ms)',
      `${LIMIT_3}: pass (1.20 logical pixels at 16 ms)`,
    ])
  })

  it('gives the largest sum of the two 95th percentiles and its step', () => {
    const results = nine({
      tick: { 50: 3, 33: 2, 16: 1 },
      production: { tick: { 50: 3, 33: 5, 16: 4 }, frame: { 50: 1, 33: 2, 16: 2 } },
    })

    expect(lines(results).slice(0, 2)).toEqual([
      'limit 1 (tick below 4 ms): pass (3.00 ms at 50 ms)',
      'limit 2 (frame below 8 ms): pass (7.00 ms at 33 ms: tick commit 5.00 ms, frame commit 2.00 ms)',
    ])
  })

  it('fails the frame limit with the two parts of the worst step, and decides the motion alone', () => {
    const results = nine({
      production: { tick: { 50: 3, 33: 3, 16: 6 }, frame: { 50: 1, 33: 1, 16: 3 } },
    })

    expect(lines(results).slice(1)).toEqual([
      'limit 2 (frame below 8 ms): fail (9.00 ms at 16 ms: tick commit 6.00 ms, frame commit 3.00 ms)',
      `${LIMIT_3}: pass (1.20 logical pixels at 16 ms)`,
    ])
  })

  it('does not depend on the limit 1 for the motion', () => {
    const [limit1, , limit3] = lines(nine({ tick: each(12) }))

    expect(limit1).toBe('limit 1 (tick below 4 ms): fail (12.00 ms at 16 ms)')
    expect(limit3).toBe(`${LIMIT_3}: pass (1.20 logical pixels at 16 ms)`)
  })

  it('fails a value at the limit', () => {
    expect(lines(nine({ tick: { 50: 2, 33: 4, 16: 2 } }))[0]).toBe('limit 1 (tick below 4 ms): fail (4.00 ms at 33 ms)')
    expect(lines(nine({ production: { tick: { 50: 6, 33: 3, 16: 3 }, frame: { 50: 2, 33: 1, 16: 1 } } }))[1]).toBe(
      'limit 2 (frame below 8 ms): fail (8.00 ms at 50 ms: tick commit 6.00 ms, frame commit 2.00 ms)',
    )
  })

  it('does not use the development page for the limit 2', () => {
    expect(lines(nine({ development: { tick: each(20), frame: each(20) } }))[1]).toContain('pass (4.00 ms at 16 ms')
  })

  it('passes a motion of exactly 2 logical pixels', () => {
    const results = nine({ production: { motion: { 50: 2, 33: 1, 16: 1 } } })

    expect(lines(results)[2]).toBe(`${LIMIT_3}: pass (2.00 logical pixels at 50 ms)`)
  })

  it('fails a motion above the limit with its step', () => {
    const results = nine({ production: { motion: { 50: 2.4, 33: 1, 16: 1 } } })

    expect(lines(results)[2]).toBe(`${LIMIT_3}: fail (2.40 logical pixels at 50 ms)`)
  })

  it('takes the motion of the worse page', () => {
    const results = nine({ development: { motion: { 50: 2.4, 33: 1, 16: 1 } } })

    expect(lines(results)[2]).toBe(`${LIMIT_3}: fail (2.40 logical pixels at 50 ms)`)
  })

  it('does not decide the motion when a case of either page has no motion sample', () => {
    const production = replaced(nine(), page('production', PRODUCTION, 16, { motion: [] }))
    const development = replaced(nine(), page('development', DEVELOPMENT, 16, { motion: [] }))

    expect(lines(production)[2]).toBe(`${LIMIT_3}: not decided (no motion at 16 ms)`)
    expect(lines(development)[2]).toBe(`${LIMIT_3}: not decided (no motion at 16 ms)`)
  })

  it('keeps fail for the motion when another step has no motion sample', () => {
    const results = replaced(
      nine({ production: { motion: { 50: 2.4, 33: 1, 16: 1 } } }),
      page('production', PRODUCTION, 16, { motion: [] }),
    )

    expect(lines(results)[2]).toBe(`${LIMIT_3}: fail (2.40 logical pixels at 50 ms)`)
  })

  it('gives not valid in place of pass for a production case with a tick that is not valid', () => {
    const results = replaced(nine(), page('production', PRODUCTION, 33, { notValid: 1 }))

    expect(lines(results)).toEqual([
      'limit 1 (tick below 4 ms): pass (2.00 ms at 16 ms)',
      'limit 2 (frame below 8 ms): not valid (4.00 ms at 16 ms: tick commit 3.00 ms, frame commit 1.00 ms)',
      `${LIMIT_3}: pass (1.20 logical pixels at 16 ms)`,
    ])
  })

  it('keeps fail for the limit 2 when a tick is not valid and a step is not below the limit', () => {
    const results = replaced(
      nine({ production: { tick: { 50: 7, 33: 3, 16: 3 }, frame: { 50: 2, 33: 1, 16: 1 } } }),
      page('production', PRODUCTION, 33, { notValid: 2 }),
    )

    expect(lines(results)[1]).toContain('limit 2 (frame below 8 ms): fail (9.00 ms at 50 ms')
  })

  it('gives not valid for a production case with no tick commit or no frame commit', () => {
    const none = replaced(nine(), result('frame', 'production', 16, [], { notValid: 1000 }))
    const noFrame = replaced(nine(), page('production', PRODUCTION, 16, { samples: { main: samples(3), second: [] } }))

    expect(lines(none)[1]).toContain('not valid')
    expect(lines(noFrame)[1]).toContain('not valid')
    expect(table(reportText(none), 'Frame time')[4].slice(2, 5)).toEqual(['-', '-', '-'])
  })

  it('does not apply the limit 2 to a tick of the development page that is not valid', () => {
    const results = replaced(nine(), page('development', DEVELOPMENT, 16, { notValid: 3 }))

    expect(lines(results)[1]).toContain('limit 2 (frame below 8 ms): pass (4.00 ms at 16 ms')
  })
})

describe('the held work', () => {
  it('needs the batch write when the tick limit fails, and holds two lines', () => {
    expect(held(nine({ tick: each(12) }))).toEqual([
      'The batch write of a tick (#676): needed (the limit 1 fails).',
      'The milestone for a PixiJS stage (#832, #945): not needed (the limit 2 passes).',
    ])
  })

  it('needs no held work when each limit passes', () => {
    expect(held(nine())).toEqual([
      'The batch write of a tick (#676): not needed (the limit 1 passes).',
      'The milestone for a PixiJS stage (#832, #945): not needed (the limit 2 passes).',
    ])
  })

  it('needs the PixiJS stage when the frame limit fails', () => {
    expect(held(nine({ production: { frame: each(6) } }))[1]).toBe(
      'The milestone for a PixiJS stage (#832, #945): needed (the limit 2 fails).',
    )
  })

  it('names the limit 1 when a tick case is not valid', () => {
    const results = replaced(nine(), result('tick', 'node', 50, []))

    expect(held(results)[0]).toBe('The batch write of a tick (#676): not decided (limit 1 not valid).')
  })

  it('does not decide the PixiJS stage when the limit 2 is not valid', () => {
    const results = replaced(nine(), page('production', PRODUCTION, 50, { notValid: 1 }))

    expect(held(results)).toEqual([
      'The batch write of a tick (#676): not needed (the limit 1 passes).',
      'The milestone for a PixiJS stage (#832, #945): not decided (limit 2 not valid).',
    ])
  })
})

describe('the text of the report', () => {
  it('holds a table of the tick time with 3 rows', () => {
    const results = replaced(nine(), {
      ...result('tick', 'node', 33, samples(12.5, 10.25, 30)),
      samples: { main: samples(12.5, 10.25, 30), second: samples(11, 9.5, 28) },
    })

    const tick = table(reportText(results), 'Tick time')
    expect(tick.map((row) => row[0])).toEqual(['50 ms', '33 ms', '16 ms'])
    expect(tick[1]).toEqual([
      '33 ms',
      '10.25',
      '12.50',
      '30.00',
      '9.50',
      '11.00',
      '28.00',
      '1.50',
      '20',
      '1.25, 2.50, 3.00',
      '1',
    ])
  })

  it('holds a table of the frame time with 6 rows and the three numbers of each measure', () => {
    const results = replaced(
      nine(),
      result('frame', 'production', 16, samples(1.5, 0.7, 3.1), {
        samples: { main: samples(1.5, 0.7, 3.1), second: samples(0.9, 0.4, 2.2) },
        motion: samples(1.66, 1.1, 1.9),
      }),
    )
    const text = reportText(results)

    const head = text
      .split('## Frame time\n')[1]
      .split('\n')
      .find((line) => line.startsWith('| Step'))
    expect(
      head
        ?.slice(1, -1)
        .split('|')
        .map((cell) => cell.trim()),
    ).toEqual([
      'Step',
      'Page',
      'Tick commit: median',
      'p95',
      'Max',
      'Frame commit: median',
      'p95',
      'Max',
      'Motion: median',
      'p95',
      'Max',
      'Samples',
      'Not valid',
      'Load average',
      'Runs',
    ])
    const frame = table(text, 'Frame time')
    expect(frame.map((row) => `${row[0]} ${row[1]}`)).toEqual([
      '50 ms production',
      '50 ms development',
      '33 ms production',
      '33 ms development',
      '16 ms production',
      '16 ms development',
    ])
    expect(frame[4]).toEqual([
      '16 ms',
      'production',
      '0.70',
      '1.50',
      '3.10',
      '0.40',
      '0.90',
      '2.20',
      '1.10',
      '1.66',
      '1.90',
      '20',
      '0',
      '1.25, 2.50, 3.00',
      '1',
    ])
  })

  it('holds the limit lines and the lines of the held work', () => {
    const text = reportText(nine())

    for (const line of lines(nine())) {
      expect(text).toContain(`- ${line.replace('limit', 'Limit')}\n`)
    }
    for (const line of held(nine())) {
      expect(text).toContain(`- ${line}\n`)
    }
    expect(text).not.toContain('draws between two ticks')
  })

  it('gives a sub-line of the development page under the limit 2 that decides no limit', () => {
    const text = reportText(nine({ development: { tick: { 50: 6, 33: 3, 16: 5 }, frame: { 50: 4, 33: 1, 16: 4.5 } } }))

    expect(text).toContain(
      '- Limit 2 (frame below 8 ms): pass (4.00 ms at 16 ms: tick commit 3.00 ms, frame commit 1.00 ms)\n' +
        '  - The development page (the stage): 10.00 ms at 50 ms (tick commit 6.00 ms, frame commit 4.00 ms). It decides no limit.\n',
    )
  })

  it('defines the tick commit, the frame commit, and the motion', () => {
    const text = reportText(nine())

    for (const sentence of [
      'The tick commit is the time from the arrival of a tick to the end of the React commit that draws it.',
      'The frame commit is the time from the start of a frame callback of the renderer to the end of the React commit that it causes.',
      'The motion is the distance in logical pixels that the first mover moves between two frames.',
      'The limit 2 is the sum of the 95th percentile of the tick commit and of the frame commit of the production page.',
      'The limit 3 is the larger 95th percentile of the motion of the production page and of the development page.',
      'The rule of 75 % to 125 % also applies to the motion.',
    ]) {
      expect(text).toContain(sentence)
    }
  })

  it('says what the numbers do not hold', () => {
    const text = reportText(nine())

    for (const sentence of [
      'The browser runs in a Docker container.',
      'The Docker host can be a different computer.',
      'The processor, the number of cores, and the load average describe the computer of the bench process.',
      'The report does not name the processor or the load of the computer that drew the frames when that is a different computer.',
      'The browser has no window and no GPU.',
      'A frame time in the browser of a player can be lower.',
      'The arrival of a tick is the dispatch of the `message` event.',
      'The time that the main thread is busy before the dispatch is not in the sample.',
      'It does not hold the style, the layout, and the paint of the browser after the commit.',
      'It is the difference of two separate constructs, measured one after the other, so it is not a stable number.',
    ]) {
      expect(text).toContain(sentence)
    }
  })

  it('names each value of the computer that the results hold', () => {
    const other = result('tick', 'node', 50, samples(2), { commit: 'def5678', date: '2026-12-09' })
    const text = reportText(replaced(nine(), other))

    expect(text).toContain('- Processor: Test CPU 9000\n')
    expect(text).toContain('- Cores that the bench process can use: 12\n')
    expect(text).toContain('- Node.js: v26.1.0\n')
    expect(text).toContain('- Browser: Chromium 150.0\n')
    expect(text).toContain('- Date: 2026-12-08, 2026-12-09\n')
    expect(text).toContain('- Commit: abc1234, def5678\n')
  })

  it('is as Prettier formats it', async () => {
    const text = reportText(nine({ development: { tick: each(9) } }))

    await expect(format(text, { parser: 'markdown', printWidth: 120 })).resolves.toBe(text)
  })

  it('keeps the run with the median 95th percentile, and gives the number of runs', () => {
    const run = (p95: number, load: number) =>
      result('tick', 'node', 16, samples(p95), { loadAverage: [load, load, load] })
    const results = [...replaced(nine(), run(4.5, 1)), run(3.2, 2), run(3.9, 3)]

    expect(lines(results)[0]).toBe('limit 1 (tick below 4 ms): pass (3.90 ms at 16 ms)')
    const row = table(reportText(results), 'Tick time')[2]
    expect(row[2]).toBe('3.90')
    expect(row.slice(9)).toEqual(['3.00, 3.00, 3.00', '3'])
  })

  it('keeps the frame run with the median sum of the two 95th percentiles', () => {
    const run = (tick: number, frame: number, motion: number) =>
      page('production', { tick: each(tick), frame: each(frame), motion: each(motion) }, 16)
    const results = [...replaced(nine(), run(5, 1, 1.1)), run(1, 1, 1.3), run(2, 3, 1.5)]

    expect(lines(results)[1]).toBe(
      'limit 2 (frame below 8 ms): pass (5.00 ms at 16 ms: tick commit 2.00 ms, frame commit 3.00 ms)',
    )
    expect(lines(results)[2]).toBe(`${LIMIT_3}: pass (1.50 logical pixels at 16 ms)`)
    expect(table(reportText(results), 'Frame time')[4][14]).toBe('3')
  })

  it('adds the ticks that are not valid of each run of a case', () => {
    const results = [...nine(), page('production', PRODUCTION, 16, { notValid: 2 })]

    expect(table(reportText(results), 'Frame time')[4][12]).toBe('2')
    expect(lines(results)[1]).toContain('not valid')
  })
})

describe('the report file', () => {
  let folder = ''
  let inDir = ''
  let outFile = ''

  const save = async (results: readonly ResultFile[], into = inDir) => {
    await mkdir(into, { recursive: true })
    for (const one of results) {
      await writeFile(path.join(into, resultFileName(one)), JSON.stringify(one))
    }
  }

  beforeEach(async () => {
    folder = await mkdtemp(path.join(tmpdir(), 'wishem-bench-report-'))
    inDir = path.join(folder, 'results')
    outFile = path.join(folder, 'report.md')
  })

  afterEach(async () => {
    await rm(folder, { recursive: true, force: true })
  })

  it('writes the report of the 9 result files with the exit code 0', async () => {
    await save(nine())

    await expect(writeReport({ inDir, outFile })).resolves.toEqual({
      lines: lines(nine()),
      exitCode: 0,
      written: true,
    })
    await expect(readFile(outFile, 'utf8')).resolves.toBe(reportText(nine()))
  })

  it('writes no report and names the missing case', async () => {
    await save(nine().filter((one) => resultFileName(one) !== 'frame-production-33.json'))
    await save([page('production', PRODUCTION, 33)], path.join(inDir, 'run-2'))
    await writeFile(outFile, 'the report before')

    await expect(writeReport({ inDir, outFile })).resolves.toEqual({
      lines: ['no result for the case frame production 33'],
      exitCode: 1,
      written: false,
    })
    await expect(readFile(outFile, 'utf8')).resolves.toBe('the report before')
  })

  it('writes the report with the exit code 1 when the limit 2 is not valid', async () => {
    const results = replaced(nine(), page('production', PRODUCTION, 33, { notValid: 1 }))
    await save(results)

    const outcome = await writeReport({ inDir, outFile })

    expect(outcome).toEqual({ lines: lines(results), exitCode: 1, written: true })
    const text = await readFile(outFile, 'utf8')
    expect(text).toContain('- The milestone for a PixiJS stage (#832, #945): not decided (limit 2 not valid).\n')
  })

  const slow = { tick: { 50: 7, 33: 3, 16: 3 }, frame: { 50: 2, 33: 1, 16: 1 } }
  const noMotion = (mode: 'production' | 'development', step: Step, more: Partial<Page> = {}) =>
    page(mode, { ...(mode === 'production' ? PRODUCTION : DEVELOPMENT), ...more }, step, { motion: [] })
  const BY_LIMIT_2 = 'not decided (limit 2 not valid)'
  const STAGE = { pass: 'not needed (the limit 2 passes)', fail: 'needed (the limit 2 fails)', 'not valid': BY_LIMIT_2 }

  it.each<[string, ResultFile[], keyof typeof STAGE, string, 0 | 1]>([
    ['each limit passes', nine(), 'pass', 'pass', 0],
    [
      'limit 2 not valid',
      replaced(nine(), page('production', PRODUCTION, 33, { notValid: 1 })),
      'not valid',
      'pass',
      1,
    ],
    ['limit 2 fails', nine({ production: slow }), 'fail', 'pass', 0],
    ['limit 3 fails', nine({ production: { motion: { 50: 2.4, 33: 1, 16: 1 } } }), 'pass', 'fail', 0],
    ['limit 3 not decided', replaced(nine(), noMotion('development', 16)), 'pass', 'not decided', 1],
    [
      'limit 2 fails, limit 3 not decided',
      replaced(nine({ production: slow }), noMotion('production', 50, slow)),
      'fail',
      'not decided',
      1,
    ],
    [
      'limit 2 not valid, limit 3 fails',
      replaced(
        nine({ production: { motion: { 50: 3, 33: 1, 16: 1 } } }),
        page('production', PRODUCTION, 16, { notValid: 2 }),
      ),
      'not valid',
      'fail',
      1,
    ],
  ])('gives lines that agree: %s', async (_name, results, limit2, limit3, exitCode) => {
    await save(results)

    const outcome = await writeReport({ inDir, outFile })

    expect(outcome.lines[1]).toContain(`limit 2 (frame below 8 ms): ${limit2} (`)
    expect(outcome.lines[2]).toContain(`or less): ${limit3}`)
    expect(held(results)).toEqual([
      expect.stringContaining('#676'),
      `The milestone for a PixiJS stage (#832, #945): ${STAGE[limit2]}.`,
    ])
    expect(outcome.exitCode).toBe(exitCode)
    const text = await readFile(outFile, 'utf8')
    expect(text.includes(BY_LIMIT_2)).toBe(limit2 === 'not valid')
  })

  it('reads the repeat runs of the folders run-<n>', async () => {
    await save(nine({ tick: each(3.5) }))
    await save([result('tick', 'node', 16, samples(5))], path.join(inDir, 'run-2'))
    await save([result('tick', 'node', 16, samples(4.5))], path.join(inDir, 'run-3'))
    await save([result('tick', 'node', 50, samples(100))], path.join(inDir, 'old'))

    const outcome = await writeReport({ inDir, outFile })

    expect(outcome.lines[0]).toBe('limit 1 (tick below 4 ms): fail (4.50 ms at 16 ms)')
    const rows = table(await readFile(outFile, 'utf8'), 'Tick time')
    expect(rows.map((row) => row[10])).toEqual(['1', '1', '3'])
  })

  it('holds no host name and no path of the computer', async () => {
    await save(nine())

    await writeReport({ inDir, outFile })

    const text = await readFile(outFile, 'utf8')
    expect(text).toContain('Test CPU 9000')
    expect(text).toContain('v26.1.0')
    expect(text).toContain('Chromium 150.0')
    for (const secret of ['devbox-7', '/home/person', folder, tmpdir(), process.cwd()]) {
      expect(text).not.toContain(secret)
    }
  })
})
