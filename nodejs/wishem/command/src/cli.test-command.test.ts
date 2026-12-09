import { mkdir, rename, writeFile } from 'node:fs/promises'
import path from 'node:path'
import { afterEach, describe, expect, it } from 'vitest'
import {
  baseArgs,
  cleanup,
  copyProject,
  COUNTER,
  COUNT_FIELD,
  countTest,
  CREATURE_BODY,
  DEFEATED_FIELD,
  HERO_BODY,
  HERO_SWORD,
  keep,
  MOOD_FIELD,
  run,
  USAGE,
  X_FIELD,
} from '../test-support/kept-play-test.ts'

/**
 * Measured (plain run): a command with one play-test takes 0.35 s, with two or three 0.5 s, and a refusal 0.16 s.
 * Each limit is at least 3 times the measured time. The test timeout is more than the sum of the limits of a test.
 */
const ONE_MS = 15_000
const MANY_MS = 15_000
const REFUSE_MS = 10_000
const TEST_MS = 60_000

const COUNT_BY_TWO = "export default { 'time/advance': ({ count }) => ({ count: count + 2 }) }\n"
const COUNT_BOOM = "export default { 'time/advance': () => { throw new Error('boom') } }\n"

afterEach(cleanup, 30_000)

describe('wishem test (the real command)', { timeout: TEST_MS }, () => {
  it('passes a kept play-test that the scripts meet', async () => {
    const project = await copyProject('sample-product')
    await keep(project, 'count-adds-three', countTest(3))

    const result = await run(baseArgs(project), ONE_MS)

    expect(result.stderr).toEqual([])
    expect(result.stdout).toEqual([
      `wishem: 1 kept play-test in ${project.tests}`,
      'pass count-adds-three',
      'wishem: 1 passed, 0 failed',
    ])
    expect(result.code).toBe(0)
  })

  it('fails when the script Count adds 2, and names the step, the component, the field, and both values', async () => {
    const project = await copyProject('sample-product')
    await writeFile(path.join(project.scripts, 'Count.ts'), COUNT_BY_TWO)
    await keep(project, 'count-adds-three', countTest(3))

    const result = await run(baseArgs(project), ONE_MS)

    expect(result.stdout).toEqual([
      `wishem: 1 kept play-test in ${project.tests}`,
      `FAIL count-adds-three: step 1: Counter (${COUNTER}) field count (${COUNT_FIELD}): expected 3, got 6`,
      'wishem: 0 passed, 1 failed',
    ])
    expect(result.code).toBe(1)
  })

  it('passes the fight with set, send with values, and advance', async () => {
    const project = await copyProject('agent/fixtures/play-test')
    await keep(project, 'hero-defeats-slime', {
      rule: 'a hero at x 4 that swings defeats the creature at x 5',
      steps: [
        { set: { component: HERO_BODY, field: X_FIELD, value: 4 } },
        { send: { component: HERO_SWORD, name: 'swing', values: { strength: 2 } } },
        { advance: { ticks: 1 } },
      ],
      expect: [{ step: 3, component: CREATURE_BODY, field: DEFEATED_FIELD, value: true }],
    })

    const result = await run(baseArgs(project), ONE_MS)

    expect(result.stdout.slice(1)).toEqual(['pass hero-defeats-slime', 'wishem: 1 passed, 0 failed'])
    expect(result.code).toBe(0)
  })

  it('passes a script that uses random() in two runs', async () => {
    const project = await copyProject('agent/fixtures/play-test')
    const mood = (value: number) => ({
      rule: 'the mood after one tick',
      steps: [{ advance: { ticks: 1 } }],
      expect: [{ step: 1, component: CREATURE_BODY, field: MOOD_FIELD, value }],
    })
    await keep(project, 'mood', mood(-1))
    const probe = await run(baseArgs(project), ONE_MS)
    const got = /got (\d+)\b/.exec(probe.stdout.join('\n'))?.[1]
    expect(got).toBeDefined()
    await keep(project, 'mood', mood(Number(got)))
    await keep(project, 'mood-again', mood(Number(got)))

    const first = await run(baseArgs(project), MANY_MS)
    const second = await run(baseArgs(project), MANY_MS)

    for (const result of [first, second]) {
      expect(result.stdout.slice(1)).toEqual(['pass mood', 'pass mood-again', 'wishem: 2 passed, 0 failed'])
      expect(result.code).toBe(0)
    }
  })

  it('prints a pass line and a FAIL line for one pass and one failure, in the order of the names', async () => {
    const project = await copyProject('sample-product')
    await keep(project, 'b-wrong', countTest(4))
    await keep(project, 'a-right', countTest(3))

    const result = await run(baseArgs(project), MANY_MS)

    expect(result.stdout).toEqual([
      `wishem: 2 kept play-tests in ${project.tests}`,
      'pass a-right',
      `FAIL b-wrong: step 1: Counter (${COUNTER}) field count (${COUNT_FIELD}): expected 4, got 3`,
      'wishem: 1 passed, 1 failed',
    ])
    expect(result.code).toBe(1)
  })

  it('names the message of a script that failed', async () => {
    const project = await copyProject('sample-product')
    await writeFile(path.join(project.scripts, 'Count.ts'), COUNT_BOOM)
    await keep(project, 'broken', countTest(1, 1))

    const result = await run(baseArgs(project), ONE_MS)

    expect(result.stdout).toContain('FAIL broken: step 1: the script Count failed at time/advance: boom')
    expect(result.code).toBe(1)
  })

  it('names the problem of a refused step', async () => {
    const project = await copyProject('sample-product')
    await keep(project, 'flies', {
      rule: 'a component with no handler fly',
      steps: [{ send: { component: COUNTER, name: 'fly' } }, { advance: { ticks: 1 } }],
      expect: [{ step: 2, component: COUNTER, field: COUNT_FIELD, value: 0 }],
    })

    const result = await run(baseArgs(project), ONE_MS)

    expect(result.stdout).toContain('FAIL flies: step 1: the step was refused: The script Count has no handler "fly".')
    expect(result.code).toBe(1)
  })

  it('names the file and the problem of a file that is not correct, and runs the other play-tests', async () => {
    const project = await copyProject('sample-product')
    await keep(project, 'a-not-json', 'not json\n')
    await keep(project, 'b-unknown', {
      rule: 'a component that the product does not have',
      steps: [{ advance: { ticks: 1 } }],
      expect: [{ step: 1, component: 'c_00000000-0000-4000-8000-000000000000', field: COUNT_FIELD, value: 1 }],
    })
    await keep(project, 'c-right', countTest(3))

    const result = await run(baseArgs(project), MANY_MS)

    const fails = result.stdout.filter((line) => line.startsWith('FAIL '))
    expect(fails).toHaveLength(2)
    expect(result.stdout.some((line) => line.includes('is not valid JSON') && !line.startsWith('FAIL'))).toBe(false)
    expect(fails[0]).toMatch(/^FAIL a-not-json\.playtest\.json: .*not JSON/)
    expect(fails[1]).toMatch(
      /^FAIL b-unknown\.playtest\.json: expect\[0\]\.component: .*c_00000000-0000-4000-8000-000000000000/,
    )
    expect(result.stdout).toContain('pass c-right')
    expect(result.stdout.at(-1)).toBe('wishem: 1 passed, 2 failed')
    expect(result.code).toBe(1)
  })

  it('prints the line of no play-test, with exit 0, for no folder and for an empty folder', async () => {
    const project = await copyProject('sample-product')

    const none = await run(baseArgs(project), ONE_MS)
    await mkdir(project.tests)
    await writeFile(path.join(project.tests, 'notes.txt'), 'not a play-test\n')
    const empty = await run(baseArgs(project), ONE_MS)

    for (const result of [none, empty]) {
      expect(result.stdout).toEqual([`wishem: no kept play-test in ${project.tests}`])
      expect(result.code).toBe(0)
    }
  })

  it('reads the tests folder of --tests', async () => {
    const project = await copyProject('sample-product')
    await keep(project, 'count-adds-three', countTest(3))
    const elsewhere = path.join(project.root, 'other')
    await rename(project.tests, elsewhere)

    const result = await run(baseArgs(project, ['--tests', elsewhere]), ONE_MS)

    expect(result.stdout[0]).toBe(`wishem: 1 kept play-test in ${elsewhere}`)
    expect(result.code).toBe(0)
  })

  describe('a usage that is not correct', () => {
    it.each([
      ['no option', ['test'], 'a test needs --product'],
      ['--tests only', ['test', '--tests', 't'], 'a test needs --product'],
      ['an empty --product', ['test', '--product', ''], undefined],
      ['an option of start', ['test', '--product', 'p', '--port', '0'], '--port is not an option of wishem test'],
      ['an option of build', ['test', '--product', 'p', '--out', 'o'], '--out is not an option of wishem test'],
      ['a folder', ['test', 'folder', '--product', 'p'], undefined],
      ['an empty --tests', ['test', '--product', 'p', '--tests', ''], undefined],
    ])('prints the usage lines and ends with exit code 2 for %s', async (_name, args, problem) => {
      const result = await run(args, REFUSE_MS)

      expect(result.code).toBe(2)
      expect(result.stdout).toEqual([])
      expect(result.stderr).toEqual([...(problem === undefined ? [] : [`wishem: ${problem}`]), ...USAGE])
    })

    it('ends with exit code 2 for a product folder that does not exist', async () => {
      const project = await copyProject('sample-product')
      const missing = path.join(project.root, 'nothing')

      const result = await run(['test', '--product', missing], REFUSE_MS)

      expect(result.code).toBe(2)
      expect(result.stderr).toEqual([`wishem: the product folder ${missing} does not exist`, ...USAGE])
    })

    it('prints the usage lines for no subcommand', async () => {
      const result = await run([], REFUSE_MS)

      expect(result.code).toBe(2)
      expect(result.stderr).toEqual(USAGE)
    })
  })

  it('prints the problems of a product model that is not correct and ends with exit code 1', async () => {
    const project = await copyProject('sample-product')
    await keep(project, 'count-adds-three', countTest(3))
    await writeFile(path.join(project.model, 'state.json'), '{ not json')

    const result = await run(baseArgs(project), ONE_MS)

    expect(result.code).toBe(1)
    expect(result.stdout).toEqual([])
    expect(result.stderr[0]).toContain('state.json')
    expect(result.stderr.at(-1)).toBe('wishem: the model is not correct, so no play-test ran')
  })
})
