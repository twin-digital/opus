import { ESLint, RuleTester, type Rule } from 'eslint'
import tsLint from 'typescript-eslint'
import { describe, expect, it } from 'vitest'
import config, { plugin } from './index.js'

RuleTester.describe = describe
RuleTester.it = it
RuleTester.itOnly = it.only

const tester = new RuleTester({ languageOptions: { parser: tsLint.parser } })

const rule = (name: string): Rule.RuleModule => {
  const found = plugin.rules?.[name]
  if (!found || typeof found === 'function') {
    throw new Error(`The plugin has no rule ${name}`)
  }
  return found
}

const oneLine = [{ messageId: 'oneLine' }]
const manyLines = [{ messageId: 'manyLines' }]
const fixedWait = [{ messageId: 'fixedWait' }]

tester.run('multiline-doc-comment', rule('multiline-doc-comment'), {
  valid: [
    '/**\n * Gives the count.\n */\nconst count = 1',
    '/** @type {number} */\nconst count = 1',
    '/* A block comment. */\nconst count = 1',
    '// A line comment.\nconst count = 1',
    '/***/\nconst count = 1',
    '/** @internal */\nconst count = 1',
  ],
  invalid: [
    {
      code: '/** Gives the count. */\nconst count = 1',
      output: '/**\n * Gives the count.\n */\nconst count = 1',
      errors: oneLine,
    },
    {
      code: 'interface Size {\n  /** The width in pixels. */\n  width: number\n}',
      output: 'interface Size {\n  /**\n   * The width in pixels.\n   */\n  width: number\n}',
      errors: oneLine,
    },
    {
      code: 'const size = { /** The width. */ width: 1 }',
      output: null,
      errors: oneLine,
    },
    {
      code: '/** The width. */ const width = 1',
      output: null,
      errors: oneLine,
    },
    {
      code: '/** @deprecated Use the size. */\nconst count = 1',
      output: '/**\n * @deprecated Use the size.\n */\nconst count = 1',
      errors: oneLine,
    },
    {
      code: '/*** Gives the count. */\nconst count = 1',
      output: null,
      errors: oneLine,
    },
    {
      code: '/** One. */\nconst one = 1\n/** Two. */\nconst two = 2',
      output: '/**\n * One.\n */\nconst one = 1\n/**\n * Two.\n */\nconst two = 2',
      errors: [...oneLine, ...oneLine],
    },
  ],
})

tester.run('one-line-comment', rule('one-line-comment'), {
  valid: [
    '// One line.\nconst count = 1',
    '// One line.\nconst count = 1\n// The next comment.\nconst size = 2',
    '// One line.\n\n// A comment after an empty line.\nconst count = 1',
    'const count = 1 // at the end of a line\n// One line.\nconst size = 2',
    '// One line.\nconst count = 1 // at the end of a line',
    '// @vitest-environment node\n// One line.\nconst count = 1',
    '// One line.\n// eslint-disable-next-line no-console\nconsole.log(1)',
    '// The reason.\n// @ts-expect-error the type is wrong\nconst count: number = "x"',
    '/// <reference types="node" />\n/// <reference types="vite" />\nconst count = 1',
    '/**\n * A doc comment\n * of two lines.\n */\nconst count = 1',
    '/* A block comment on one line. */\nconst count = 1',
  ],
  invalid: [
    { code: '// The first line.\n// The second line.\nconst count = 1', errors: [{ messageId: 'manyLines', line: 2 }] },
    { code: '// One.\n// Two.\n// Three.\n// Four.\nconst count = 1', errors: manyLines },
    {
      code: '// One.\n// Two.\nconst count = 1\n// Three.\n// Four.\nconst size = 2',
      errors: [
        { messageId: 'manyLines', line: 2 },
        { messageId: 'manyLines', line: 5 },
      ],
    },
    { code: '/* The first line.\n   The second line. */\nconst count = 1', errors: manyLines },
    { code: '/*\n * The first line.\n */\nconst count = 1', errors: manyLines },
  ],
})

tester.run('no-fixed-wait', rule('no-fixed-wait'), {
  valid: [
    'await new Promise((resolve) => setTimeout(resolve, 0))',
    'await new Promise((resolve) => setTimeout(resolve))',
    'await Promise.race([ended, new Promise((resolve) => setTimeout(resolve, 5000, "late"))])',
    'await new Promise((resolve, reject) => setTimeout(() => reject(new Error("late")), 5000))',
    'await new Promise((resolve) => { const timer = setTimeout(resolve, 5000); child.once("exit", () => { clearTimeout(timer); resolve() }) })',
    'await new Promise((resolve) => child.once("exit", resolve))',
    'const timer = setTimeout(() => child.kill("SIGKILL"), 5000)',
    'import { setTimeout as pause } from "node:timers/promises"\nawait pause(0)',
    'import { setInterval } from "node:timers/promises"\nsetTimeout(() => stop(), 100)',
    'await scheduler.wait(100)',
    'import * as timers from "node:timers/promises"\nawait timers.setTimeout(0)',
    'import * as timers from "node:timers/promises"\nawait other.setTimeout(100)',
    'await page.waitForSelector("#start", { timeout: 5000 })',
    'test.setTimeout(90_000)',
  ],
  invalid: [
    { code: 'await new Promise((resolve) => setTimeout(resolve, 50))', errors: fixedWait },
    { code: 'await new Promise<void>((done) => setTimeout(done, WAIT_MS))', errors: fixedWait },
    { code: 'await new Promise((resolve) => { setTimeout(resolve, 50) })', errors: fixedWait },
    { code: 'await new Promise((resolve) => setTimeout(() => resolve(), 50))', errors: fixedWait },
    { code: 'await new Promise((resolve) => setTimeout(() => { resolve(1) }, 50))', errors: fixedWait },
    { code: 'await new Promise(function (resolve) { return setTimeout(resolve, 50) })', errors: fixedWait },
    { code: 'await new Promise((resolve) => globalThis.setTimeout(resolve, 50))', errors: fixedWait },
    { code: 'const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms))', errors: fixedWait },
    { code: 'await page.waitForTimeout(100)', errors: fixedWait },
    { code: 'import { setTimeout as pause } from "node:timers/promises"\nawait pause(100)', errors: fixedWait },
    { code: 'import { setTimeout } from "timers/promises"\nawait setTimeout(100)', errors: fixedWait },
    { code: 'import { scheduler } from "node:timers/promises"\nawait scheduler.wait(100)', errors: fixedWait },
    { code: 'import * as timers from "node:timers/promises"\nawait timers.setTimeout(100)', errors: fixedWait },
    { code: 'import timers from "timers/promises"\nawait timers.setTimeout(100)', errors: fixedWait },
    { code: 'import * as timers from "node:timers/promises"\nawait timers.scheduler.wait(100)', errors: fixedWait },
  ],
})

const CONSTANTS = 'const START_MS = 30_000\nconst WAIT_MS = 5 * 1000\nconst COUNT = 9\n'

tester.run('limits-fit-timeout', rule('limits-fit-timeout'), {
  valid: [
    `${CONSTANTS}it('starts', async () => { await within(start(), START_MS) }, 60_000)`,
    `${CONSTANTS}it('starts', async () => { await within(start(), START_MS); await within(stop(), WAIT_MS) }, 35_001)`,
    `${CONSTANTS}it('starts', { timeout: 60_000 }, async () => { await within(start(), START_MS) })`,
    `${CONSTANTS}it('has no timeout of its own', async () => { await within(start(), START_MS) })`,
    `${CONSTANTS}it('counts', async () => { await repeat(COUNT); await within(start(), WAIT_MS) }, 5001)`,
    `${CONSTANTS}it('uses a limit that is not a constant', async () => { await within(start(), limit) }, 10)`,
    `let LATE_MS = 9000\nit('uses a variable', async () => { await within(start(), LATE_MS) }, 10)`,
    `const WAIT_MS = 10\nfunction other() { const WAIT_MS = 9000 }\nit('has a name with two values', async () => { await within(start(), WAIT_MS) }, 100)`,
    `${CONSTANTS}test('opens', async ({ page }) => { test.setTimeout(90_000); await page.goto(url, { timeout: 30_000 }); await expect(page.locator('#start')).toBeVisible({ timeout: WAIT_MS }) })`,
    `${CONSTANTS}describe('the start', { timeout: 60_000 }, () => { it('starts', async () => { await within(start(), START_MS) }) })`,
    `${CONSTANTS}afterEach(async () => { await within(stop(), WAIT_MS) }, 10_000)`,
    `${CONSTANTS}afterEach(async () => { await within(stop(), START_MS) })`,
    `${CONSTANTS}vi.setConfig({ testTimeout: 60_000 })\nit('starts', async () => { await within(start(), START_MS) })`,
    `${CONSTANTS}it('starts', async () => { await fetch(url, { signal: AbortSignal.timeout(2000) }) }, 5000)`,
    `${CONSTANTS}it('gives a limit to the product', async () => { run({ LIMIT: String(START_MS) }); expect(limit).toBe(START_MS) }, 5000)`,
    `${CONSTANTS}it('gives an option to the product', async () => { start({ timeoutMs: 60_000 }) }, 5000)`,
    `${CONSTANTS}it('sets an option of the product', async () => { product.configure({ timeout: 10 }); await within(start(), WAIT_MS) })`,
    `${CONSTANTS}it.each([1, 2])('starts %i', async () => { await within(start(), START_MS) }, 60_000)`,
  ],
  invalid: [
    {
      code: `${CONSTANTS}it('waits in expect', async () => { expect(await within(start(), START_MS)).toBe(1) }, 5000)`,
      errors: [{ messageId: 'limit' }],
    },
    {
      code: `${CONSTANTS}it('waits in a matcher', async () => { await expect(button).toBeVisible({ timeout: 9000 }) }, 5000)`,
      errors: [{ messageId: 'limit' }],
    },
    {
      code: `${CONSTANTS}it('starts', async () => { await within(start(), START_MS) }, 30_000)`,
      errors: [{ messageId: 'limit', data: { name: 'START_MS', value: '30000', timeout: '30000' } }],
    },
    {
      code: `${CONSTANTS}it('starts', async () => { await within(start(), START_MS); await within(stop(), WAIT_MS) }, 35_000)`,
      errors: [{ messageId: 'sum', data: { value: '35000', timeout: '35000' } }],
    },
    {
      code: `${CONSTANTS}it.only('waits five times', async () => { await within(a, WAIT_MS); await within(b, WAIT_MS); await within(c, WAIT_MS) }, 15_000)`,
      errors: [{ messageId: 'sum', data: { value: '15000', timeout: '15000' } }],
    },
    {
      code: `${CONSTANTS}it('starts', { timeout: 20_000 }, async () => { await within(start(), START_MS) })`,
      errors: [{ messageId: 'limit' }],
    },
    {
      code: `${CONSTANTS}it('reads', async () => { await fetch(url, { signal: AbortSignal.timeout(15_000) }) }, 5000)`,
      errors: [{ messageId: 'limit', data: { name: '15_000', value: '15000', timeout: '5000' } }],
    },
    {
      code: `${CONSTANTS}test('opens', async ({ page }) => { test.setTimeout(30_000); await page.goto(url, { timeout: 20_000 }); await expect(page.locator('#start')).toBeVisible({ timeout: 2 * WAIT_MS }) })`,
      errors: [{ messageId: 'sum', data: { value: '30000', timeout: '30000' } }],
    },
    {
      code: `${CONSTANTS}test.setTimeout(20_000)\ntest('opens', async ({ page }) => { await page.goto(url, { timeout: START_MS }) })`,
      errors: [{ messageId: 'limit' }],
    },
    {
      code: `${CONSTANTS}describe('the start', { timeout: 20_000 }, () => { it('starts', async () => { await within(start(), START_MS) }) })`,
      errors: [{ messageId: 'limit' }],
    },
    {
      code: `${CONSTANTS}vi.setConfig({ testTimeout: 20_000 })\nit('starts', async () => { await within(start(), START_MS) })`,
      errors: [{ messageId: 'limit' }],
    },
    {
      code: `${CONSTANTS}afterEach(async () => { await within(stop(), START_MS) }, 10_000)`,
      errors: [{ messageId: 'limit' }],
    },
    {
      code: `const LIMIT_MS = 6000 as const\nconst LATE_MS = 7000 satisfies number\nit('starts', async () => { await within(start(), LIMIT_MS) }, 6000)\nit('stops', async () => { await within(stop(), LATE_MS) }, 6000)`,
      errors: [{ messageId: 'limit' }, { messageId: 'limit' }],
    },
    {
      code: `${CONSTANTS}const PART_MS = START_MS - WAIT_MS\nit('takes a part of the time', async () => { await within(start(), PART_MS) }, 25_000)`,
      errors: [{ messageId: 'limit', data: { name: 'PART_MS', value: '25000', timeout: '25000' } }],
    },
    {
      code: `${CONSTANTS}it.each([1, 2])('starts %i', async () => { await within(start(), START_MS) }, 20_000)`,
      errors: [{ messageId: 'limit' }],
    },
    {
      code: `${CONSTANTS}test.describe.configure({ timeout: 20_000 })\ntest('opens', async ({ page }) => { await page.goto(url, { timeout: START_MS }) })`,
      errors: [{ messageId: 'limit' }],
    },
    {
      code: `${CONSTANTS}it('waits in a callback', async () => { await step(async () => { await within(start(), START_MS) }) }, 10_000)`,
      errors: [{ messageId: 'limit' }],
    },
  ],
})

describe('the config', () => {
  const lint = async (filePath: string, code: string) => {
    const eslint = new ESLint({
      overrideConfigFile: true,
      overrideConfig: [{ files: ['**/*.{js,ts,tsx}'], languageOptions: { parser: tsLint.parser } }, ...config],
    })
    const results = await eslint.lintText(code, { filePath })
    return results.flatMap((result) => result.messages).map((message) => message.ruleId)
  }

  const WAIT = 'await new Promise((resolve) => setTimeout(resolve, 50))\n'
  const LIMIT = "const WAIT_MS = 9000\nit('waits', async () => { await within(ended, WAIT_MS) }, 5000)\n"
  const HEADER = '// The first line.\n// The second line.\nexport default {}\n'

  it('reports a doc comment on one line in a source file', async () => {
    expect(await lint('src/count.ts', '/** Gives the count. */\nexport const count = 1\n')).toEqual([
      'wishem/multiline-doc-comment',
    ])
  })

  it('reports no comment in a generated file', async () => {
    expect(await lint('scripts/Count.script.gen.ts', '/** Gives the count. */\n' + HEADER)).toEqual([])
  })

  it('reports a fixed wait only in a test file', async () => {
    expect(await lint('src/count.test.ts', WAIT)).toEqual(['wishem/no-fixed-wait'])
    expect(await lint('src/count.spec.tsx', WAIT)).toEqual(['wishem/no-fixed-wait'])
    expect(await lint('tests/support.ts', WAIT)).toEqual(['wishem/no-fixed-wait'])
    expect(await lint('src/count.ts', WAIT)).toEqual([])
    expect(await lint('src/fixtures/count.ts', WAIT)).toEqual([])
    expect(await lint('src/latest.ts', WAIT)).toEqual([])
  })

  it('reports a fixed wait and a time limit in a test helper', async () => {
    const helpers = [
      'src/test/guide.ts',
      'src/test/deep/guide.tsx',
      'test-support/guide.ts',
      'src/test-support.ts',
      'src/check/host-test-support.ts',
    ]
    for (const file of helpers) {
      expect(await lint(file, WAIT), file).toEqual(['wishem/no-fixed-wait'])
      expect(await lint(file, LIMIT), file).toEqual(['wishem/limits-fit-timeout'])
    }
  })

  it('reports a time limit that is not less than the test timeout only in a test file', async () => {
    expect(await lint('src/count.test.ts', LIMIT)).toEqual(['wishem/limits-fit-timeout'])
    expect(await lint('src/count.ts', LIMIT)).toEqual([])
  })

  it('reports an inline comment of two lines, but not in a config file that pnpm sync writes', async () => {
    expect(await lint('src/count.ts', HEADER)).toEqual(['wishem/one-line-comment'])
    expect(await lint('eslint.config.d/50-react.js', HEADER)).toEqual(['wishem/one-line-comment'])
    for (const file of ['eslint.config.js', 'tsdown.config.ts', 'vite.config.ts', 'vitest.config.ts']) {
      expect(await lint(file, HEADER), file).toEqual([])
    }
  })
})
