import { readdir, readFile } from 'node:fs/promises'
import { join } from 'node:path'
import {
  checkExpectations,
  describeFailure,
  parseKeptPlayTest,
} from '@thrashplay/wishem-construct-manager/kept-play-test'
import { inProcessLauncher, runPlayTest } from '@thrashplay/wishem-construct-manager/node'
import { validateModel } from '@thrashplay/wishem-core'
import type { Model } from '@thrashplay/wishem-core'
import { readModelFolder } from '@thrashplay/wishem-host-nodejs'
import { beforeAll, describe, expect, it } from 'vitest'
import { projectFolder } from './index.js'

const SUFFIX = '.playtest.json'
const tests = join(projectFolder, 'product', 'tests')
const scripts = join(projectFolder, 'product', 'scripts')

/**
 * The rules of the issue that a kept play-test covers.
 */
const RULES = [
  'move',
  'fire',
  'enemy-removed',
  'shield-block-hit',
  'shield-block-removed',
  'shield-block-enemy-touch',
  'life-lost',
  'game-ends-with-no-lives',
  'game-ends-when-the-formation-lands',
  'next-wave',
  'formation-steps',
  'enemy-frames-loop',
  'explosion-frames',
]

let model: Model

/**
 * Runs one kept play-test in a new product construct, as `wishem test` does. Gives one line for each failure.
 */
const run = async (name: string): Promise<string[]> => {
  const parsed = parseKeptPlayTest(name, await readFile(join(tests, `${name}${SUFFIX}`), 'utf8'), model)
  if (!parsed.ok) {
    return parsed.problems.map((problem) => `${problem.path}: ${problem.text}`)
  }
  const { test } = parsed
  const result = await runPlayTest({
    launch: inProcessLauncher({ productScripts: scripts }),
    start: { id: `trial-${name}`, model, input: 'trial-game-test' },
    steps: test.steps,
    read: [...new Set(test.expect.map((item) => item.component))],
  })
  return result.ok ? checkExpectations(test, result.result, model).map(describeFailure) : [result.text]
}

beforeAll(async () => {
  const read = await readModelFolder(join(projectFolder, 'product', 'model'))
  const checked = read.data === undefined ? undefined : validateModel(read.data)
  if (checked?.ok !== true) {
    throw new Error('The product model of the trial game is not correct.')
  }
  model = checked.model
})

describe('The kept play-tests of the trial game', () => {
  it('The folder holds one play-test for each rule', async () => {
    const names = (await readdir(tests))
      .filter((name) => name.endsWith(SUFFIX))
      .map((name) => name.slice(0, -SUFFIX.length))
    expect(names.sort()).toEqual([...RULES].sort())
  })

  it.each(RULES)('%s passes', async (name) => {
    expect(await run(name)).toEqual([])
  })
})
