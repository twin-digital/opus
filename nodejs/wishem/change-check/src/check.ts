import { CheckFault } from './pixels.js'
import { Context } from './context.js'
import type { Rule } from './rule.js'
import { Spec } from './spec.js'
import { clearArea, hasColorAt, recolorArea } from './rules/areas.js'
import { derivedFrom } from './rules/derived-from.js'
import { equals } from './rules/equals.js'
import { general } from './rules/general.js'
import { mirror } from './rules/mirror.js'
import { movedParts } from './rules/moved-parts.js'
import { recolor } from './rules/recolor.js'
import { wearStage } from './rules/wear-stage.js'
import type { CheckFailure, CheckInput, CheckResult, RuleSpec } from './types.js'

const RULES: Record<string, Rule> = {
  mirror,
  recolor,
  'clear-area': clearArea,
  'derived-from': derivedFrom,
  'recolor-area': recolorArea,
  'has-color-at': hasColorAt,
  'wear-stage': wearStage,
  'moved-parts': movedParts,
  equals,
  general,
}

const isRuleSpec = (value: unknown): value is RuleSpec =>
  typeof value === 'object' && value !== null && typeof (value as { rule?: unknown }).rule === 'string'

const namedPieces = (rules: readonly RuleSpec[]): string[] => [
  ...new Set(rules.flatMap((spec) => (spec.rule !== 'general' && typeof spec.piece === 'string' ? [spec.piece] : []))),
]

/**
 * Checks one request against the pieces. It compares pixels, not file bytes, for a named piece.
 * A missing file, a file that is not a PNG, or a wrong value in the request is a failure, not a throw.
 */
export const checkRequest = (input: CheckInput): CheckResult => {
  const failures: CheckFailure[] = []
  let damage = false
  const rules: unknown = (input.request as { rules?: unknown } | undefined)?.rules
  if (!Array.isArray(rules) || rules.length === 0 || !rules.every(isRuleSpec)) {
    return { pass: false, damage, failures: [{ rule: 'request', message: 'the request has no list of rules' }] }
  }
  const context = new Context(input, namedPieces(rules))
  for (const spec of rules) {
    const rule = Object.hasOwn(RULES, spec.rule) ? RULES[spec.rule] : undefined
    if (rule === undefined) {
      failures.push({ rule: spec.rule, message: `the rule ${spec.rule} is not known` })
      continue
    }
    try {
      for (const problem of rule(context, new Spec(spec))) {
        failures.push({
          rule: spec.rule,
          ...(problem.key === undefined ? {} : { key: problem.key }),
          message: problem.message,
        })
        damage ||= problem.damage === true
      }
    } catch (error) {
      failures.push({
        rule: spec.rule,
        message: error instanceof CheckFault ? error.message : `the rule stopped: ${String(error)}`,
      })
    }
  }
  return { pass: failures.length === 0, damage, failures }
}
