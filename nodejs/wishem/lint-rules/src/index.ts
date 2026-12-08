import type { ESLint, Linter, Rule } from 'eslint'

type Comment = ReturnType<Rule.RuleContext['sourceCode']['getAllComments']>[number]

interface Located {
  loc: { start: { line: number; column: number }; end: { line: number; column: number } }
  range: [number, number]
}

const located = (comment: Comment): Located | undefined =>
  comment.loc && comment.range ? { loc: comment.loc, range: comment.range } : undefined

const ONLY_TAG = /^@\w+(\s+\{.*\})?$/

const DIRECTIVE =
  /^\s*(eslint-|@ts-|prettier-|@vitest-|@jest-|v8 ignore|c8 ignore|istanbul ignore|#region|#endregion|cspell:)/

/**
 * Reports a doc comment that starts and ends on one line.
 *
 * A doc comment that holds only a tag and its type, for example `@type {number}`, is permitted. The fix writes the
 * comment on three lines when no code is on the line of the comment and the comment starts with `/**`, not `/***`.
 */
const multilineDocComment: Rule.RuleModule = {
  meta: {
    type: 'layout',
    fixable: 'whitespace',
    schema: [],
    docs: { description: 'A doc comment has more than one line.' },
    messages: { oneLine: 'A doc comment has more than one line. Put `/**` and `*/` on their own lines.' },
  },
  create: (context) => ({
    Program: () => {
      const source = context.sourceCode
      for (const comment of source.getAllComments()) {
        const place = located(comment)
        if (comment.type !== 'Block' || !comment.value.startsWith('*') || !place) {
          continue
        }
        const text = comment.value.slice(1).trim()
        if (place.loc.start.line !== place.loc.end.line || ONLY_TAG.test(text) || text === '') {
          continue
        }
        const line = source.lines[place.loc.start.line - 1] ?? ''
        const before = line.slice(0, place.loc.start.column)
        const alone = before.trim() === '' && line.slice(place.loc.end.column).trim() === ''
        const fixable = alone && !comment.value.startsWith('**')
        context.report({
          loc: place.loc,
          messageId: 'oneLine',
          fix:
            fixable ? (fixer) => fixer.replaceTextRange(place.range, `/**\n${before} * ${text}\n${before} */`) : null,
        })
      }
    },
  }),
}

/**
 * Reports an inline comment of more than one line.
 *
 * An inline comment is a `//` comment or a block comment that is not a doc comment. Line comments on adjacent lines,
 * with no code on those lines, are one comment. A directive comment, for example `// eslint-disable-next-line`, and a
 * `///` comment do not count.
 */
const oneLineComment: Rule.RuleModule = {
  meta: {
    type: 'suggestion',
    schema: [],
    docs: { description: 'An inline comment has one line.' },
    messages: {
      manyLines: 'An inline comment has one line. Make the comment shorter, or put the text in a doc comment.',
    },
  },
  create: (context) => ({
    Program: () => {
      const source = context.sourceCode
      let last = -1
      let reported = false
      for (const comment of source.getAllComments()) {
        const place = located(comment)
        if (!place || DIRECTIVE.test(comment.value)) {
          continue
        }
        if (comment.type === 'Block') {
          if (!comment.value.startsWith('*') && place.loc.start.line !== place.loc.end.line) {
            context.report({ loc: place.loc, messageId: 'manyLines' })
          }
          continue
        }
        const line = source.lines[place.loc.start.line - 1] ?? ''
        if (
          (comment.type as string) !== 'Line' ||
          comment.value.startsWith('/') ||
          line.slice(0, place.loc.start.column).trim()
        ) {
          continue
        }
        const adjacent = place.loc.start.line === last + 1
        if (adjacent && !reported) {
          context.report({ loc: place.loc, messageId: 'manyLines' })
        }
        reported = adjacent
        last = place.loc.start.line
      }
    },
  }),
}

type Node = Rule.Node
type Call = Extract<Node, { type: 'CallExpression' }>
type Fn = Extract<Node, { type: 'ArrowFunctionExpression' | 'FunctionExpression' }>

const TIMER_MODULES = new Set(['node:timers/promises', 'timers/promises'])

const isFunction = (node: { type: string } | undefined): node is Fn =>
  node?.type === 'ArrowFunctionExpression' || node?.type === 'FunctionExpression'

const isSetTimeout = (call: Call): boolean => {
  const callee = call.callee
  if (callee.type === 'Identifier') {
    return callee.name === 'setTimeout'
  }
  return callee.type === 'MemberExpression' && callee.property.type === 'Identifier' && !callee.computed ?
      callee.property.name === 'setTimeout'
    : false
}

/**
 * Gives the one expression of the body of a function, or nothing when the body does more.
 */
const onlyExpression = (fn: Fn): { type: string } | undefined => {
  if (fn.body.type !== 'BlockStatement') {
    return fn.body
  }
  const statement = fn.body.body.length === 1 ? fn.body.body.at(0) : undefined
  if (!statement) {
    return undefined
  }
  if (statement.type === 'ExpressionStatement') {
    return statement.expression
  }
  return statement.type === 'ReturnStatement' ? (statement.argument ?? undefined) : undefined
}

const isCallOf = (node: { type: string } | undefined, name: string): boolean => {
  const call = node as Call | undefined
  return call?.type === 'CallExpression' && call.callee.type === 'Identifier' && call.callee.name === name
}

const isZero = (node: { type: string } | undefined): boolean =>
  node === undefined || (node.type === 'Literal' && (node as { value?: unknown }).value === 0)

/**
 * True when the timer call only resolves the promise of the executor after its delay.
 */
const resolvesAfterDelay = (timer: Call, resolveName: string): boolean => {
  const callback = timer.arguments.at(0)
  if (isZero(timer.arguments.at(1))) {
    return false
  }
  if (callback?.type === 'Identifier') {
    return callback.name === resolveName
  }
  return isFunction(callback) && isCallOf(onlyExpression(callback), resolveName)
}

const isPromiseRace = (node: Node): boolean =>
  node.type === 'CallExpression' &&
  node.callee.type === 'MemberExpression' &&
  node.callee.object.type === 'Identifier' &&
  node.callee.object.name === 'Promise' &&
  node.callee.property.type === 'Identifier' &&
  node.callee.property.name === 'race'

/**
 * Reports a wait of a fixed time in a test.
 *
 * The rule finds three forms: a call of `waitForTimeout`, a promise that only a `setTimeout` resolves, and a call of
 * `setTimeout` or `scheduler.wait` of `node:timers/promises`, also through a default import or a namespace import. A
 * delay of `0` is permitted, because it gives one turn to the event loop. A promise in the list of `Promise.race` is
 * permitted, because it is a time limit.
 */
const noFixedWait: Rule.RuleModule = {
  meta: {
    type: 'problem',
    schema: [],
    docs: { description: 'A test does not wait a fixed time.' },
    messages: {
      fixedWait: 'A test does not wait a fixed time. Wait for the event, and give the wait a time limit.',
    },
  },
  create: (context) => {
    const timers = new Set<string>()
    const schedulers = new Set<string>()
    const namespaces = new Set<string>()
    return {
      ImportDeclaration: (node) => {
        if (typeof node.source.value !== 'string' || !TIMER_MODULES.has(node.source.value)) {
          return
        }
        for (const specifier of node.specifiers) {
          if (specifier.type !== 'ImportSpecifier') {
            namespaces.add(specifier.local.name)
            continue
          }
          if (specifier.imported.type !== 'Identifier') {
            continue
          }
          if (specifier.imported.name === 'setTimeout') {
            timers.add(specifier.local.name)
          }
          if (specifier.imported.name === 'scheduler') {
            schedulers.add(specifier.local.name)
          }
        }
      },
      CallExpression: (node) => {
        const callee = node.callee
        if (callee.type === 'Identifier') {
          if (timers.has(callee.name) && !isZero(node.arguments.at(0))) {
            context.report({ node, messageId: 'fixedWait' })
          }
          return
        }
        if (callee.type !== 'MemberExpression' || callee.computed || callee.property.type !== 'Identifier') {
          return
        }
        const name = callee.property.name
        const object = callee.object
        const inNamespace = (entry: typeof object): boolean => entry.type === 'Identifier' && namespaces.has(entry.name)
        const ofNamespace =
          object.type === 'MemberExpression' &&
          !object.computed &&
          object.property.type === 'Identifier' &&
          object.property.name === 'scheduler' &&
          inNamespace(object.object)
        const ofImport = object.type === 'Identifier' && schedulers.has(object.name)
        const scheduler = name === 'wait' && (ofImport || ofNamespace)
        const timer = name === 'setTimeout' && inNamespace(object)
        if (name === 'waitForTimeout' || ((scheduler || timer) && !isZero(node.arguments.at(0)))) {
          context.report({ node, messageId: 'fixedWait' })
        }
      },
      NewExpression: (node) => {
        const executor = node.arguments.at(0)
        if (node.callee.type !== 'Identifier' || node.callee.name !== 'Promise' || !isFunction(executor)) {
          return
        }
        const resolve = executor.params.at(0)
        const timer = onlyExpression(executor) as Call | undefined
        if (resolve?.type !== 'Identifier' || timer?.type !== 'CallExpression' || !isSetTimeout(timer)) {
          return
        }
        const inRace = node.parent.type === 'ArrayExpression' && isPromiseRace(node.parent.parent)
        if (!inRace && resolvesAfterDelay(timer, resolve.name)) {
          context.report({ node, messageId: 'fixedWait' })
        }
      },
    }
  },
}

/**
 * A node of the syntax tree, with only the fields that the rule `limits-fit-timeout` reads.
 */
interface Loose {
  type: string
  parent?: Loose
  name?: string
  value?: unknown
  operator?: string
  kind?: string
  computed?: boolean
  left?: Loose
  right?: Loose
  callee?: Loose
  arguments?: Loose[]
  object?: Loose
  property?: Loose
  properties?: Loose[]
  key?: Loose
  id?: Loose | null
  init?: Loose | null
  expression?: Loose
  body?: Loose | Loose[]
}

interface Limit {
  node: Loose
  name: string
  value: number
}

const loose = (node: unknown): Loose => node as Loose
const strict = (node: Loose): Rule.Node => node as unknown as Rule.Node

const LIMIT_NAME = /(MS|Ms|TIMEOUT|Timeout|LIMIT|Limit|WAIT|Wait)$/
const TEST_NAMES = new Set(['it', 'test'])
const TEST_MODIFIERS = new Set(['concurrent', 'fails', 'only', 'sequential', 'skip'])
const TABLE_NAMES = new Set(['each', 'for'])
const CASTS = new Set(['TSAsExpression', 'TSSatisfiesExpression'])
const HOOK_NAMES = new Set(['afterAll', 'afterEach', 'beforeAll', 'beforeEach'])
const CONVERSIONS = new Set(['Number', 'String'])
const MATCHER = /^to[A-Z]/
const OPERATIONS: Record<string, ((left: number, right: number) => number) | undefined> = {
  '+': (left, right) => left + right,
  '-': (left, right) => left - right,
  '*': (left, right) => left * right,
  '/': (left, right) => left / right,
}

const isMember = (node: Loose | undefined, object: string, property: string): boolean =>
  node?.type === 'MemberExpression' &&
  node.computed !== true &&
  node.object?.type === 'Identifier' &&
  node.object.name === object &&
  node.property?.name === property

/**
 * Gives the value of the first property of an object expression that has one of the names.
 */
const propertyOf = (node: Loose | undefined, names: string[]): Loose | undefined => {
  const entries = node?.type === 'ObjectExpression' ? (node.properties ?? []) : []
  const found = entries.find((entry) => entry.type === 'Property' && names.includes(entry.key?.name ?? ''))
  return found?.value as Loose | undefined
}

const isDescribe = (node: Loose | undefined): boolean =>
  node?.type === 'Identifier' ? node.name === 'describe' : isMember(node, 'test', 'describe')

/**
 * Gives the name of the function of a call, without a modifier such as `only` and without a table such as `each`.
 */
const testName = (call: Loose): string | undefined => {
  const table = call.callee?.type === 'CallExpression' ? call.callee.callee : undefined
  if (table) {
    const named = table.type === 'MemberExpression' && TABLE_NAMES.has(table.property?.name ?? '')
    return named && table.object ? testName({ type: 'CallExpression', callee: table.object }) : undefined
  }
  const callee = call.callee
  if (callee?.type === 'Identifier') {
    return callee.name
  }
  const modifier = callee?.type === 'MemberExpression' && TEST_MODIFIERS.has(callee.property?.name ?? '')
  return modifier && callee.object?.type === 'Identifier' ? callee.object.name : undefined
}

/**
 * Reports a test whose waits can take longer than the timeout of the test.
 *
 * The rule reads the timeout of a test from its arguments, from `test.setTimeout`, from
 * `vi.setConfig({ testTimeout })`, from `test.describe.configure({ timeout })`, or from the options of a `describe`
 * around it. It reads the timeout of a hook only
 * from its arguments. A test or a hook with no such timeout has no check.
 *
 * A time limit of a wait is an argument of a call in the test: a constant whose name ends with `MS`, `TIMEOUT`,
 * `LIMIT`, or `WAIT`, a property `timeout`, or the argument of `AbortSignal.timeout`. The rule reports a limit that is
 * not less than the timeout. It also reports a test whose limits add up to the timeout or more. A constant that is an
 * argument of `String`, of `Number`, or of a matcher such as `toBe` is not a limit of a wait.
 */
const limitsFitTimeout: Rule.RuleModule = {
  meta: {
    type: 'problem',
    schema: [],
    docs: { description: 'The time limits of the waits of a test are less than the test timeout.' },
    messages: {
      limit: 'The time limit {{name}} ({{value}} ms) is not less than the test timeout ({{timeout}} ms).',
      sum: 'The time limits of the waits of this test add up to {{value}} ms. Make the sum less than the test timeout ({{timeout}} ms).',
    },
  },
  create: (context) => {
    const keys = context.sourceCode.visitorKeys
    const constants = new Map<string, Loose | null>()
    const tests: Loose[] = []

    const evaluate = (node: Loose | null | undefined, depth = 0): number | undefined => {
      if (!node || depth > 8) {
        return undefined
      }
      if (node.type === 'Literal') {
        return typeof node.value === 'number' ? node.value : undefined
      }
      if (node.type === 'Identifier') {
        return evaluate(constants.get(node.name ?? ''), depth + 1)
      }
      if (CASTS.has(node.type)) {
        return evaluate(node.expression, depth + 1)
      }
      const operation = node.type === 'BinaryExpression' ? OPERATIONS[node.operator ?? ''] : undefined
      const left = operation ? evaluate(node.left, depth + 1) : undefined
      const right = operation ? evaluate(node.right, depth + 1) : undefined
      return operation && left !== undefined && right !== undefined ? operation(left, right) : undefined
    }

    const setTimeoutOf = (call: Loose | undefined): number | undefined => {
      if (call?.type !== 'CallExpression') {
        return undefined
      }
      const first = call.arguments?.at(0)
      if (isMember(call.callee, 'test', 'setTimeout')) {
        return evaluate(first)
      }
      if (isMember(call.callee, 'vi', 'setConfig')) {
        return evaluate(propertyOf(first, ['testTimeout']))
      }
      const configure = call.callee?.property?.name === 'configure' && isDescribe(call.callee.object)
      return configure ? evaluate(propertyOf(first, ['timeout'])) : undefined
    }

    const timeoutIn = (statements: Loose | Loose[] | undefined): number | undefined => {
      for (const statement of Array.isArray(statements) ? statements : []) {
        const found = statement.type === 'ExpressionStatement' ? setTimeoutOf(statement.expression) : undefined
        if (found !== undefined) {
          return found
        }
      }
      return undefined
    }

    const timeoutOf = (call: Loose, run: Loose, hook: boolean): number | undefined => {
      for (const argument of (call.arguments ?? []).slice(hook ? 0 : 1)) {
        const own = argument === run ? undefined : (evaluate(propertyOf(argument, ['timeout'])) ?? evaluate(argument))
        if (own !== undefined) {
          return own
        }
      }
      const inside = hook || Array.isArray(run.body) ? undefined : timeoutIn(run.body?.body)
      if (hook || inside !== undefined) {
        return inside
      }
      for (let node = call.parent; node; node = node.parent) {
        const options =
          node.type === 'CallExpression' ? node.arguments?.find((entry) => propertyOf(entry, ['timeout'])) : undefined
        const block = node.type === 'BlockStatement' || node.type === 'Program'
        const found = evaluate(propertyOf(options, ['timeout'])) ?? (block ? timeoutIn(node.body) : undefined)
        if (found !== undefined) {
          return found
        }
      }
      return undefined
    }

    const limitsOf = (node: Loose, found: Limit[]): Limit[] => {
      const call = node.type === 'CallExpression' || node.type === 'NewExpression'
      if (call && setTimeoutOf(node) !== undefined) {
        return found
      }
      const reads = CONVERSIONS.has(node.callee?.name ?? '') || MATCHER.test(node.callee?.property?.name ?? '')
      for (const argument of call ? (node.arguments ?? []) : []) {
        const entry = propertyOf(argument, ['timeout'])
        const named = !reads && argument.type === 'Identifier' && LIMIT_NAME.test(argument.name ?? '')
        const signal = isMember(node.callee, 'AbortSignal', 'timeout')
        const value =
          entry ? evaluate(entry)
          : named || signal ? evaluate(argument)
          : undefined
        if (value !== undefined) {
          const place = entry ?? argument
          found.push({ node: place, name: context.sourceCode.getText(strict(place)), value })
        }
      }
      for (const key of keys[node.type] ?? []) {
        const child = (node as unknown as Record<string, Loose | Loose[] | null | undefined>)[key]
        for (const entry of Array.isArray(child) ? child : [child]) {
          if (entry) {
            limitsOf(entry, found)
          }
        }
      }
      return found
    }

    const check = (call: Loose) => {
      const hook = HOOK_NAMES.has(testName(call) ?? '')
      const run = call.arguments?.find((entry) => isFunction(entry))
      const timeout = run ? timeoutOf(call, run, hook) : undefined
      if (!run || timeout === undefined) {
        return
      }
      const limits = limitsOf(run, [])
      const long = limits.filter((limit) => limit.value >= timeout)
      for (const limit of long) {
        const data = { name: limit.name, value: String(limit.value), timeout: String(timeout) }
        context.report({ node: strict(limit.node), messageId: 'limit', data })
      }
      const sum = limits.reduce((total, limit) => total + limit.value, 0)
      if (long.length === 0 && sum >= timeout && call.callee) {
        const data = { value: String(sum), timeout: String(timeout) }
        context.report({ node: strict(call.callee), messageId: 'sum', data })
      }
    }

    return {
      VariableDeclarator: (node) => {
        const declarator = loose(node)
        const name = declarator.id?.type === 'Identifier' ? declarator.id.name : undefined
        if (name !== undefined && declarator.parent?.kind === 'const') {
          constants.set(name, constants.has(name) ? null : (declarator.init ?? null))
        }
      },
      CallExpression: (node) => {
        const name = testName(loose(node)) ?? ''
        if (TEST_NAMES.has(name) || HOOK_NAMES.has(name)) {
          tests.push(loose(node))
        }
      },
      'Program:exit': () => {
        tests.forEach(check)
      },
    }
  },
}

/**
 * The ESLint plugin with the rules of Wishem.
 */
export const plugin: ESLint.Plugin = {
  meta: { name: '@thrashplay/wishem-lint-rules' },
  rules: {
    'limits-fit-timeout': limitsFitTimeout,
    'multiline-doc-comment': multilineDocComment,
    'no-fixed-wait': noFixedWait,
    'one-line-comment': oneLineComment,
  },
}

const SOURCES = ['**/*.{js,mjs,cjs,ts,mts,jsx,tsx}']
const TESTS = [
  '**/*.{test,spec}.{js,mjs,cjs,ts,mts,jsx,tsx}',
  '**/{test,tests,test-support}/**/*.{js,mjs,cjs,ts,mts,jsx,tsx}',
  '**/*test-support.{js,mjs,cjs,ts,mts,jsx,tsx}',
]
const GENERATED = ['**/*.gen.{ts,tsx}']
const SYNCED = ['eslint.config.js', 'tsdown.config.ts', 'vite.config.ts', 'vitest.config.ts']

/**
 * The flat-config fragment that turns the rules on for a Wishem package.
 *
 * The comment rules do not run on a generated file (`*.gen.ts`). The rule `one-line-comment` does not run on the
 * config files that `pnpm sync` writes. The rules `no-fixed-wait` and `limits-fit-timeout` run only on test files and
 * test helpers.
 */
const config: Linter.Config[] = [
  {
    plugins: { wishem: plugin },
  },
  {
    files: SOURCES,
    ignores: GENERATED,
    rules: { 'wishem/multiline-doc-comment': 'error' },
  },
  {
    files: SOURCES,
    ignores: [...GENERATED, ...SYNCED],
    rules: { 'wishem/one-line-comment': 'error' },
  },
  {
    files: TESTS,
    rules: { 'wishem/limits-fit-timeout': 'error', 'wishem/no-fixed-wait': 'error' },
  },
]

export default config
