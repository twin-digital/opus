import { isEqual } from '@thrashplay/wishem-core'
import type { FieldValue, Model } from '@thrashplay/wishem-core'
import { z } from 'zod'
import type { PlayTestStep } from './play-test-step.js'
import type { PlayTestResult } from './play-test-run.js'

const MAX_STEPS = 200
const MAX_TICKS = 10_000
const MAX_STEP_TICKS = 1000
const MAX_EXPECT = 50
const MAX_RULE = 500

/**
 * The name of a kept play-test: 1 to 64 characters of lower-case letters, digits, and single hyphens.
 */
export const KEPT_PLAY_TEST_NAME = /^(?=.{1,64}$)[a-z0-9]+(-[a-z0-9]+)*$/

const NAME_RULE =
  'The name must be 1 to 64 characters of a-z, 0-9, and single hyphens, with no hyphen at the start or at the end.'

/**
 * A kept play-test: the steps of a play-test and the values that the run must give.
 */
export interface KeptPlayTest {
  name: string
  rule: string
  steps: PlayTestStep[]
  expect: { step: number; component: string; field: string; value: FieldValue }[]
}

/**
 * One problem of a file. `path` is the place in the file, such as `expect[0].component`. It is empty for the file.
 */
export interface KeptPlayTestProblem {
  path: string
  text: string
}

export type KeptPlayTestFailure =
  | {
      kind: 'value'
      step: number
      component: string
      typeLabel: string
      field: string
      fieldLabel: string
      expected: FieldValue
      actual: FieldValue | undefined
    }
  | { kind: 'fault'; step: number; script: string; event: string; message: string }
  | { kind: 'stopped'; step: number; reason: 'refused' | 'faults' | 'limit' | 'ended'; text: string }

const valueSchema = z.union([
  z.string(),
  z.number(),
  z.boolean(),
  z.array(z.string()),
  z.array(
    z.strictObject({
      image: z.string(),
      candidate: z.string().optional(),
      notes: z.record(z.string(), z.union([z.string(), z.number(), z.boolean()])),
    }),
  ),
])

const STEP_FORMS =
  'A step is exactly one of { "set": { component, field, value } }, { "send": { component, name, values? } }, or { "advance": { ticks } } with an integer ticks from 1 to 1000.'

const stepSchema = z.union(
  [
    z.strictObject({ set: z.strictObject({ component: z.string(), field: z.string(), value: valueSchema }) }),
    z.strictObject({
      send: z.strictObject({ component: z.string(), name: z.string(), values: z.unknown().optional() }),
    }),
    z.strictObject({ advance: z.strictObject({ ticks: z.number().int().min(1).max(MAX_STEP_TICKS) }) }),
  ],
  { error: STEP_FORMS },
)

const fileSchema = z.strictObject({
  rule: z.string().min(1).max(MAX_RULE),
  steps: z.array(stepSchema).min(1).max(MAX_STEPS),
  expect: z
    .array(z.strictObject({ step: z.number().int(), component: z.string(), field: z.string(), value: valueSchema }))
    .min(1)
    .max(MAX_EXPECT),
})

const pathText = (path: readonly PropertyKey[]): string =>
  path.reduce<string>(
    (text, part) => (typeof part === 'number' ? `${text}[${part}]` : `${text}${text === '' ? '' : '.'}${String(part)}`),
    '',
  )

/**
 * The path of a kept play-test in the code part of a product.
 */
export const keptPlayTestPath = (name: string): string => `tests/${name}.playtest.json`

/**
 * Checks the text of a file against the form of a kept play-test and against the components and fields of `model`.
 */
export const parseKeptPlayTest = (
  name: string,
  text: string,
  model: Model,
): { ok: true; test: KeptPlayTest } | { ok: false; problems: KeptPlayTestProblem[] } => {
  const problems: KeptPlayTestProblem[] = []
  if (!KEPT_PLAY_TEST_NAME.test(name)) {
    problems.push({ path: 'name', text: NAME_RULE })
  }
  let json: unknown
  try {
    json = JSON.parse(text)
  } catch (error) {
    problems.push({
      path: '',
      text: `The file is not JSON: ${(error instanceof Error ? error.message : String(error)).replace(/\s+/g, ' ')}`,
    })
    return { ok: false, problems }
  }
  const parsed = fileSchema.safeParse(json)
  if (!parsed.success) {
    problems.push(...parsed.error.issues.map((issue) => ({ path: pathText(issue.path), text: issue.message })))
    return { ok: false, problems }
  }
  const { rule, steps, expect } = parsed.data
  const typeOf = new Map<string, string>()
  for (const entity of model.entities) {
    for (const component of entity.components) {
      typeOf.set(component.id, component.type)
    }
  }
  const fieldsOf = (component: string): Set<string> | undefined => {
    const type = typeOf.get(component)
    const definition = model.definitions.find((candidate) => candidate.id === type)
    return definition && new Set(definition.fields.map((field) => field.id))
  }
  const refer = (path: string, component: string, field?: string): void => {
    const fields = fieldsOf(component)
    if (!fields) {
      problems.push({ path: `${path}.component`, text: `The product has no component ${component}.` })
    } else if (field !== undefined && !fields.has(field)) {
      problems.push({
        path: `${path}.field`,
        text: `The component ${component} has no field ${field}.`,
      })
    }
  }
  steps.forEach((step, index) => {
    if ('set' in step) {
      refer(`steps[${index}].set`, step.set.component, step.set.field)
    } else if ('send' in step) {
      refer(`steps[${index}].send`, step.send.component)
    }
  })
  const count = `${steps.length} step${steps.length === 1 ? '' : 's'}`
  expect.forEach((item, index) => {
    const path = `expect[${index}]`
    const target = item.step >= 1 && item.step <= steps.length ? steps[item.step - 1] : undefined
    if (!target) {
      problems.push({
        path: `${path}.step`,
        text: `The step number must be from 1 to the count of steps (${count}).`,
      })
    } else if (!('advance' in target)) {
      problems.push({ path: `${path}.step`, text: `The step ${item.step} must be an advance step.` })
    }
    refer(path, item.component, item.field)
  })
  const ticks = steps.reduce((sum, step) => sum + ('advance' in step ? step.advance.ticks : 0), 0)
  if (ticks > MAX_TICKS) {
    problems.push({ path: 'steps', text: `The steps advance ${ticks} ticks. The limit is ${MAX_TICKS} ticks.` })
  }
  if (problems.length > 0) {
    return { ok: false, problems }
  }
  return { ok: true, test: { name, rule, steps, expect } }
}

/**
 * The text of the file of a kept play-test: the keys `rule`, `steps`, and `expect`, and a line end.
 */
export const formatKeptPlayTest = (test: KeptPlayTest): string =>
  `${JSON.stringify({ rule: test.rule, steps: test.steps, expect: test.expect }, null, 2)}\n`

/**
 * The failures of the result of a run, in the order of the steps.
 */
export const checkExpectations = (test: KeptPlayTest, result: PlayTestResult, model: Model): KeptPlayTestFailure[] => {
  const failures: KeptPlayTestFailure[] = result.faults.map((fault) => ({
    kind: 'fault',
    step: fault.step,
    script: fault.script,
    event: fault.event,
    message: fault.message,
  }))
  if (result.stopped) {
    const { step, reason, text } = result.stopped
    failures.push({ kind: 'stopped', step, reason, text })
  }
  for (const item of test.expect) {
    const ran = result.steps.find((candidate) => candidate.step === item.step)
    if (!ran && result.stopped) {
      continue
    }
    const values = ran?.kind === 'advance' ? ran.values : []
    const actual = values.find((value) => value.id === item.component)?.fields.find((field) => field.id === item.field)
    if (actual && isEqual(actual.value, item.value)) {
      continue
    }
    const type = model.entities
      .flatMap((entity) => entity.components)
      .find((component) => component.id === item.component)?.type
    const definition = model.definitions.find((candidate) => candidate.id === type)
    failures.push({
      kind: 'value',
      step: item.step,
      component: item.component,
      typeLabel: definition?.label ?? type ?? item.component,
      field: item.field,
      fieldLabel: definition?.fields.find((field) => field.id === item.field)?.label ?? item.field,
      expected: item.value,
      actual: actual?.value,
    })
  }
  return failures
    .map((failure, index) => ({ failure, index }))
    .sort((a, b) => a.failure.step - b.failure.step || a.index - b.index)
    .map(({ failure }) => failure)
}

/**
 * One line for a person.
 */
export const describeFailure = (failure: KeptPlayTestFailure): string => {
  const head = `step ${failure.step}:`
  switch (failure.kind) {
    case 'value':
      return `${head} ${failure.typeLabel} (${failure.component}) field ${failure.fieldLabel} (${failure.field}): expected ${JSON.stringify(failure.expected)}, got ${failure.actual === undefined ? 'no value' : JSON.stringify(failure.actual)}`
    case 'fault':
      return `${head} the script ${failure.script} failed at ${failure.event}: ${failure.message}`
    case 'stopped':
      return failure.reason === 'refused' ?
          `${head} the step was refused: ${failure.text}`
        : `${head} the run stopped (${failure.reason}): ${failure.text}`
  }
}
