import {
  checkExpectations,
  describeFailure,
  formatKeptPlayTest,
  KEPT_PLAY_TEST_NAME,
  keptPlayTestPath,
  parseKeptPlayTest,
} from '@thrashplay/wishem-construct-manager/kept-play-test'
import { RUN_HELD_MESSAGE } from '@thrashplay/wishem-construct-manager'
import type { KeptPlayTestProblem } from '@thrashplay/wishem-construct-manager/kept-play-test'
import { codeInputs } from '@thrashplay/wishem-core'
import type { CodePart, Model } from '@thrashplay/wishem-core'
import { SESSION_CLOSED, submit } from './change.js'
import { codeTexts } from './code-state.js'
import type { KeepPlayTestArgs, PlayTestArgs, PlayTestNameArgs, RunPlayTestsArgs } from './schemas.js'
import { BUSY, CANNOT_RUN, isProductHeld, startRun } from './play-test.js'
import { NO_PRODUCT, resolveTarget } from './target.js'
import type { Tool, ToolContext, ToolResult } from './types.js'

const NO_FOLDER = 'This workbench has no folder of kept play-tests.'
const SUFFIX = '.playtest.json'

const refusal = (text: string): ToolResult => ({ ok: false, text })

const problemLines = (problems: readonly KeptPlayTestProblem[]): string[] =>
  problems.map(({ path, text }) => `- ${path === '' ? '' : `${path}: `}${text}`)

const notKept = (name: string): ToolResult => refusal(`No kept play-test has the name ${name}.`)

/**
 * The model of the product and the code part of the product, or the refusal.
 */
const productOf = (context: ToolContext): { model: Model; part: CodePart } | ToolResult => {
  const resolved = resolveTarget(context, 'product')
  if (!resolved.ok) {
    return refusal(resolved.text === NO_PRODUCT ? NO_PRODUCT : resolved.text)
  }
  const part = context.port.read()[context.codeParts.product] as CodePart | undefined
  return part === undefined ? refusal('The product has no code part.') : { model: resolved.model, part }
}

const hasFolder = (context: ToolContext): boolean => context.folders.product?.tests !== undefined

/**
 * Runs the steps as a kept play-test. When the run passes, sends one input of the wish that sets the file.
 */
export const keepPlayTest: Tool<KeepPlayTestArgs> = async (context, args) => {
  const product = productOf(context)
  if ('ok' in product) {
    return product
  }
  if (!hasFolder(context)) {
    return refusal(NO_FOLDER)
  }
  if (isProductHeld(context)) {
    return refusal(RUN_HELD_MESSAGE)
  }
  const { name, rule, steps, expect } = args
  const text = formatKeptPlayTest({ name, rule, steps, expect })
  const parsed = parseKeptPlayTest(name, text, product.model)
  if (!parsed.ok) {
    return refusal(
      [`The play-test ${name} is not correct, so it was not kept.`, ...problemLines(parsed.problems)].join('\n'),
    )
  }
  const runner = context.playTest
  if (runner === undefined) {
    return refusal(CANNOT_RUN)
  }
  const read = [...new Set(parsed.test.expect.map((item) => item.component))]
  const run = await startRun(context, runner, product.model, { steps, read })
  if (!run.ok) {
    return run
  }
  const failures = checkExpectations(parsed.test, run.result, product.model)
  if (failures.length > 0) {
    const lines = failures.map((failure) => `- ${describeFailure(failure)}`)
    return {
      ok: false,
      text: [`The play-test ${name} failed, so it was not kept.`, ...lines].join('\n'),
      value: { ok: false, name, failures: failures.map(describeFailure) },
    }
  }
  const path = keptPlayTestPath(name)
  const replaced = Object.hasOwn(product.part, path)
  return submit(
    context,
    'keepPlayTest',
    'product',
    () => codeInputs(context.codeParts.product).setFiles({ [path]: text }),
    {
      name,
      path,
      replaced,
    },
  )
}

/**
 * Sends one input of the wish that removes the file of a kept play-test.
 */
export const removePlayTest: Tool<PlayTestNameArgs> = async (context, { name }) => {
  const product = productOf(context)
  if ('ok' in product) {
    return product
  }
  if (!hasFolder(context)) {
    return refusal(NO_FOLDER)
  }
  const path = keptPlayTestPath(name)
  if (!KEPT_PLAY_TEST_NAME.test(name) || !Object.hasOwn(product.part, path)) {
    return notKept(name)
  }
  if (!context.isOpen()) {
    return refusal(SESSION_CLOSED)
  }
  return submit(
    context,
    'removePlayTest',
    'product',
    () => codeInputs(context.codeParts.product).setFiles({ [path]: null }),
    {
      name,
      removed: true,
    },
  )
}

/**
 * Gives the name and the rule of each kept play-test, in the order of the names.
 */
export const listPlayTests: Tool<Record<string, never>> = (context) => {
  const product = productOf(context)
  if ('ok' in product) {
    return Promise.resolve(product)
  }
  const tests = Object.entries(codeTexts(product.part, 'tests'))
    .filter(([file]) => file.endsWith(SUFFIX))
    .map(([file, text]) => ({ name: file.slice(0, -SUFFIX.length), text }))
    .sort((a, b) =>
      a.name < b.name ? -1
      : a.name > b.name ? 1
      : 0,
    )
    .map(({ name, text }) => {
      const parsed = parseKeptPlayTest(name, text, product.model)
      return parsed.ok ? { name, rule: parsed.test.rule } : { name, problem: problemLines(parsed.problems).join('\n') }
    })
  return Promise.resolve({ ok: true, value: { tests } })
}

/**
 * Gives the rule, the steps, and the expected values of a kept play-test, or the problems of its file.
 */
export const readPlayTest: Tool<PlayTestNameArgs> = (context, { name }) => {
  const product = productOf(context)
  if ('ok' in product) {
    return Promise.resolve(product)
  }
  const text = KEPT_PLAY_TEST_NAME.test(name) ? product.part[keptPlayTestPath(name)] : undefined
  if (text === undefined) {
    return Promise.resolve(notKept(name))
  }
  const parsed = parseKeptPlayTest(name, text, product.model)
  if (!parsed.ok) {
    return Promise.resolve({
      ok: false,
      text: [`The file of the play-test ${name} is not correct.`, ...problemLines(parsed.problems)].join('\n'),
      value: { ok: false, name, problems: parsed.problems },
    })
  }
  const { rule, steps, expect } = parsed.test
  return Promise.resolve({ ok: true, value: { name, rule, steps, expect } })
}

/**
 * The total time limit of one call of `runPlayTests`, in ms from its start.
 */
export const RUN_PLAY_TESTS_LIMIT_MS = 240_000

const NOT_KEPT_FAILURE = 'No kept play-test has this name.'

interface PlayTestItem {
  name: string
  pass: boolean
  failures: string[]
}

/**
 * Runs each kept play-test, or each named one, one after the other in the order of the names. A name that is not kept
 * and a file that is not correct give an item with `pass` `false`. The call handles the first name always. Before each
 * next name, when the total limit is reached, the call stops and gives the names that it did not handle as `notRun`.
 */
export const runPlayTests: Tool<RunPlayTestsArgs> = async (context, { names }) => {
  const start = performance.now()
  const product = productOf(context)
  if ('ok' in product) {
    return product
  }
  const runner = context.playTest
  if (runner === undefined) {
    return refusal(CANNOT_RUN)
  }
  if (isProductHeld(context)) {
    return refusal(RUN_HELD_MESSAGE)
  }
  const kept = new Map(
    Object.entries(codeTexts(product.part, 'tests'))
      .filter(([file]) => file.endsWith(SUFFIX))
      .map(([file, text]) => [file.slice(0, -SUFFIX.length), text]),
  )
  const wanted = [...new Set(names ?? kept.keys())].sort((a, b) =>
    a < b ? -1
    : a > b ? 1
    : 0,
  )
  const limitMs = runner.options.runAllLimitMs ?? RUN_PLAY_TESTS_LIMIT_MS
  const results: PlayTestItem[] = []
  for (const [index, name] of wanted.entries()) {
    if (index > 0 && performance.now() - start >= limitMs) {
      return { ok: true, value: { results, notRun: wanted.slice(index) } }
    }
    const text = kept.get(name)
    if (text === undefined) {
      results.push({ name, pass: false, failures: [NOT_KEPT_FAILURE] })
      continue
    }
    const parsed = parseKeptPlayTest(name, text, product.model)
    if (!parsed.ok) {
      results.push({ name, pass: false, failures: problemLines(parsed.problems) })
      continue
    }
    const read = [...new Set(parsed.test.expect.map((item) => item.component))]
    const run = await startRun(context, runner, product.model, {
      steps: parsed.test.steps as PlayTestArgs['steps'],
      read,
    })
    if (!run.ok) {
      if (run.text === BUSY || run.text === SESSION_CLOSED) {
        return run
      }
      results.push({ name, pass: false, failures: [run.text] })
      continue
    }
    const failures = checkExpectations(parsed.test, run.result, product.model).map(describeFailure)
    results.push({ name, pass: failures.length === 0, failures })
  }
  return { ok: true, value: { results, notRun: [] } }
}
