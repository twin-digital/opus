// The role of a dispatch, and the models that each role can use. The hook, `control.mjs`, and `dispatch-check.mjs` use it.

/** The models that each role can use. */
export const ROLE_MODELS = {
  planner: ['opus'],
  'plan-review': ['opus'],
  'plan-fix': ['opus', 'sonnet'],
  'final-review': ['opus'],
  'flow-review': ['opus'],
  'ci-fix-review': ['opus'],
  ruling: ['opus'],
  escalation: ['opus'],
  audit: ['opus'],
  sublead: ['sonnet'],
  implementer: ['sonnet'],
  fixer: ['sonnet'],
  'task-review': ['sonnet'],
  're-review': ['sonnet'],
  'test-review': ['sonnet'],
  'gate-runner': ['sonnet'],
  finisher: ['sonnet'],
  'break-test': ['sonnet'],
  diagnosis: ['sonnet'],
  tester: ['sonnet'],
  'scout-runner': ['sonnet'],
  scout: ['haiku', 'sonnet'],
  'ab-judge': ['fable'],
  'fable-slot': ['fable'],
  other: ['sonnet', 'haiku'],
}
/** The owner rules that permit a model outside ROLE_MODELS, each for its roles and its models only. */
export const OWNER_MODEL_RULES = [{ date: '2026-12-07', roles: ['diagnosis', 'audit', 'other'], models: ['fable'] }]
/** The roles that have a custom agent in `flow/agents/`. The name of the agent is the name of the role. */
export const AGENT_ROLES = [
  'ruling',
  'plan-review',
  'final-review',
  'flow-review',
  'ci-fix-review',
  'task-review',
  're-review',
  'test-review',
  'gate-runner',
  'implementer',
  'fixer',
  'sublead',
]
const FAMILIES = ['opus', 'sonnet', 'haiku', 'fable']
const line = (name, brief) => new RegExp(`^${name}:[ \\t]*(\\S+)[ \\t]*$`, 'm').exec(brief ?? '')?.[1]
const firstLine = (brief) => (brief ?? '').trimStart().split(/\r?\n/)[0]

/** Returns the name of the line `Role: <name>` when it is the first line of a brief, or `undefined`. */
export const briefRole = (brief) => line('Role', firstLine(brief))
/** Returns the date of the first line `Owner-rule: <YYYY-MM-DD>` of a brief, or `undefined`. */
export const briefOwnerRule = (brief) => line('Owner-rule', brief)

/**
 * Returns the role of a dispatch. `agent` is the name of the agent (`subagent_type`), and `brief` is the prompt.
 * The role is the name of the agent when that name is a role. If not, it is the first line of the brief, when
 * that line is `Role: <name>`.
 * If not, it is `other`.
 */
export const dispatchRole = ({ agent, brief } = {}) =>
  Object.hasOwn(ROLE_MODELS, agent ?? '') ? agent : (briefRole(brief) ?? 'other')

/** Returns the reason that the agent and the `Role:` line of a dispatch are not permitted together, or `null`. */
export const roleFault = ({ agent, brief } = {}) => {
  const named = briefRole(brief)
  if (named === undefined) {
    return /^Role:/.test(firstLine(brief)) ?
        `the first line "${firstLine(brief).trimEnd()}" is not "Role: <name>" with one name and no other text`
      : null
  }
  if (!Object.hasOwn(ROLE_MODELS, named))
    return `the line "Role: ${named}" names no role (roles: ${Object.keys(ROLE_MODELS).join(', ')})`
  if (Object.hasOwn(ROLE_MODELS, agent ?? '')) {
    return agent === named ? null : `the agent ${agent} and the line "Role: ${named}" disagree`
  }
  return AGENT_ROLES.includes(named) ?
      `the role ${named} has a custom agent: start the agent ${named} (subagent_type), not ${agent ?? 'a general-purpose agent'}`
    : null
}

/**
 * Returns the reason that the model is not permitted for the role, or `null`. `ownerRule` is the date of an entry
 * of OWNER_MODEL_RULES. The model can be a short name or a full name.
 */
export const modelFault = (role, model, ownerRule) => {
  const family = FAMILIES.find((name) => model.includes(name))
  if (ROLE_MODELS[role].includes(family)) return null
  const rule = OWNER_MODEL_RULES.find((entry) => entry.date === ownerRule)
  if (rule === undefined)
    return `model ${model} is not permitted for the role ${role} (permitted: ${ROLE_MODELS[role].join(', ')})`
  return rule.roles.includes(role) && rule.models.includes(family) ?
      null
    : `the owner rule ${rule.date} does not permit the model ${model} for the role ${role} (roles: ${rule.roles.join(', ')}; models: ${rule.models.join(', ')})`
}

/**
 * Returns the slot kind of a dispatch: `implementation`, `fable`, `milestone`, or `none`. This is the only
 * definition of the slot kind. `parent` is the agent id of the sublead that starts the agent, or null for the
 * lead agent. A child of a sublead and a delegation (`--delegation`) take no slot. `forTokenUse` (`--for-token-use`)
 * takes the milestone slot. The role `fable-slot` takes a Fable slot. Each other dispatch takes an implementation slot.
 */
export const slotKind = ({ role, parent = null, forTokenUse = false, delegation = false } = {}) => {
  if (parent !== null || delegation) return 'none'
  if (forTokenUse) return 'milestone'
  return role === 'fable-slot' ? 'fable' : 'implementation'
}
