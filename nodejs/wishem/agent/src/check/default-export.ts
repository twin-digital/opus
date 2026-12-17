import { SCRIPT_EVENTS, isCustomEventName } from '@thrashplay/wishem-scripts'
import ts from 'typescript'
import type { CodeProblem } from './problems.js'

/**
 * The text of the probe of a script: it checks the default export against the handlers of the script.
 */
export const scriptProbe = (name: string): string => {
  const known = SCRIPT_EVENTS.map((event) => `'${event}'`).join(' | ')
  return [
    `import code from './${name}.ts'`,
    `import type { Handlers, Props } from './${name}.script.gen.ts'`,
    "import type { Script } from '@thrashplay/wishem-scripts'",
    `type Known = ${known}`,
    'type Custom = Exclude<keyof typeof code & string, Known>',
    'type Accepted = typeof code extends Script<Props, Custom> ? Script<Props, Custom> : Handlers<Custom>',
    'export const check = code satisfies Accepted',
    '',
  ].join('\n')
}

export interface DefaultExportInput {
  program: ts.Program
  name: string
  codePath: string
  probePath: string
  /**
   * The names of the prop map.
   */
  propNames: ReadonlySet<string>
  /**
   * The sidecar has the key `stage`.
   */
  isStage: boolean
}

const isObjectLike = (type: ts.Type): boolean =>
  (type.flags & ts.TypeFlags.Object) !== 0 ||
  ((type.flags & ts.TypeFlags.Intersection) !== 0 &&
    (type as ts.IntersectionType).types.every((member) => isObjectLike(member)))

const constituents = (type: ts.Type): ts.Type[] => (type.isUnion() ? type.types : [type])

const isAny = (type: ts.Type): boolean => (type.flags & (ts.TypeFlags.Any | ts.TypeFlags.Unknown)) !== 0

const nameOf = (checker: ts.TypeChecker, name: ts.PropertyName): string | undefined => {
  if (!ts.isComputedPropertyName(name)) {
    return name.text
  }
  const key = checker.getTypeAtLocation(name.expression)
  return key.isStringLiteral() ? key.value : undefined
}

/**
 * An expression without its parentheses, `satisfies`, `as`, `<T>`, and `!`.
 */
const unwrap = (expression: ts.Expression): ts.Expression => {
  let value = expression
  while (
    ts.isParenthesizedExpression(value) ||
    ts.isSatisfiesExpression(value) ||
    ts.isAsExpression(value) ||
    ts.isTypeAssertionExpression(value) ||
    ts.isNonNullExpression(value)
  ) {
    value = value.expression
  }
  return value
}

const objectLiteral = (expression: ts.Expression | undefined): ts.ObjectLiteralExpression | undefined => {
  const value = expression && unwrap(expression)
  return value && ts.isObjectLiteralExpression(value) ? value : undefined
}

const initializerOf = (target: ts.Symbol): ts.Expression | undefined => {
  const variable = target.valueDeclaration
  return variable && ts.isVariableDeclaration(variable) ? variable.initializer : undefined
}

const aliased = (checker: ts.TypeChecker, symbol: ts.Symbol): ts.Symbol =>
  symbol.flags & ts.SymbolFlags.Alias ? checker.getAliasedSymbol(symbol) : symbol

/**
 * The expression that gives the value of a variable or of a default export.
 */
const valueOf = (symbol: ts.Symbol): ts.Expression | undefined => {
  const declaration = symbol.valueDeclaration
  return declaration && ts.isExportAssignment(declaration) ? declaration.expression : initializerOf(symbol)
}

const defaultExportOf = (checker: ts.TypeChecker, file: ts.SourceFile) => {
  const moduleSymbol = checker.getSymbolAtLocation(file)
  const exported =
    moduleSymbol ? checker.getExportsOfModule(moduleSymbol).find((symbol) => symbol.name === 'default') : undefined
  const declaration = exported?.declarations?.[0]
  if (!exported || !declaration) {
    return undefined
  }
  const target = aliased(checker, exported)
  return { declaration, target, type: checker.getTypeOfSymbolAtLocation(target, declaration) }
}

const isHandlerMember = (checker: ts.TypeChecker, member: ts.Type): boolean =>
  isObjectLike(member) &&
  member.getCallSignatures().length === 0 &&
  !checker.isArrayType(member) &&
  !checker.isTupleType(member)

const isHandlerObject = (checker: ts.TypeChecker, type: ts.Type): boolean =>
  constituents(type).every((member) => isHandlerMember(checker, member))

const requiredOfMember = (checker: ts.TypeChecker, member: ts.Type): string[] =>
  isHandlerMember(checker, member) ?
    checker
      .getPropertiesOfType(member)
      .filter((property) => (property.flags & ts.SymbolFlags.Optional) === 0)
      .map((property) => property.name)
  : []

/**
 * The properties that each value of an object type has.
 */
const requiredKeys = (checker: ts.TypeChecker, type: ts.Type): string[] => {
  const [first, ...others] = constituents(type).map((member) => requiredOfMember(checker, member))
  return first.filter((name) => others.every((names) => names.includes(name)))
}

/**
 * The keys of an object literal that the expression reaches. A value with no literal gives its required properties.
 */
const keysOf = (checker: ts.TypeChecker, expression: ts.Expression, seen: ReadonlySet<ts.Node>): string[] => {
  const value = unwrap(expression)
  if (ts.isObjectLiteralExpression(value)) {
    return value.properties.flatMap((property) => {
      if (ts.isSpreadAssignment(property)) {
        return keysOf(checker, property.expression, seen)
      }
      const key = nameOf(checker, property.name)
      return key === undefined ? [] : [key]
    })
  }
  const symbol = ts.isIdentifier(value) ? checker.getSymbolAtLocation(value) : undefined
  const next = symbol && valueOf(aliased(checker, symbol))
  if (next && !seen.has(next)) {
    return keysOf(checker, next, new Set([...seen, next]))
  }
  return requiredKeys(checker, checker.getTypeAtLocation(value))
}

/**
 * The keys of the default export of a script, in the order of the code. A script with problems also gives them.
 */
export const scriptHandlerNames = (program: ts.Program, codePath: string): string[] => {
  const checker = program.getTypeChecker()
  const file = program.getSourceFile(codePath)
  const found = file && defaultExportOf(checker, file)
  if (!found) {
    return []
  }
  const { declaration, target, type } = found
  const expression = ts.isExportAssignment(declaration) ? declaration.expression : valueOf(target)
  return [...new Set(expression ? keysOf(checker, expression, new Set()) : requiredKeys(checker, type))]
}

/**
 * The inferred return type of each function of the object literal that initializes the variable `target`.
 */
const inferredResults = (checker: ts.TypeChecker, target: ts.Symbol): [string, ts.Type][] => {
  const value = objectLiteral(initializerOf(target))
  if (!value) {
    return []
  }
  return value.properties.flatMap((property): [string, ts.Type][] => {
    const handler = ts.isPropertyAssignment(property) ? property.initializer : property
    if (!ts.isArrowFunction(handler) && !ts.isFunctionExpression(handler) && !ts.isMethodDeclaration(handler)) {
      return []
    }
    const key = property.name && nameOf(checker, property.name)
    const signature = checker.getSignatureFromDeclaration(handler)
    return key === undefined || !signature ? [] : [[key, signature.getReturnType()]]
  })
}

const hasMark = (checker: ts.TypeChecker, type: ts.Type, mark: string): boolean =>
  checker.getPropertiesOfType(type).some((property) => property.name.startsWith(`__@${mark}@`))

/**
 * True when the handler `run` can be the task of `stage()`: it has the task mark and the stage mark.
 */
const isStageRunType = (checker: ts.TypeChecker, type: ts.Type): boolean =>
  hasMark(checker, type, 'TASK_MARK') && hasMark(checker, type, 'STAGE_MARK')

/**
 * True when the handler `run` can be the task of `stage()`. The handler of an object literal counts, not its declared type.
 */
const hasStageRun = (checker: ts.TypeChecker, found: NonNullable<ReturnType<typeof defaultExportOf>>): boolean => {
  const { declaration, target, type } = found
  const written = objectLiteral(valueOf(target))?.properties.find(
    (property) => property.name !== undefined && nameOf(checker, property.name) === 'run',
  )
  const declared = checker.getPropertyOfType(type, 'run')
  const run =
    written ? checker.getTypeAtLocation(written)
    : declared ? checker.getTypeOfSymbolAtLocation(declared, declaration)
    : undefined
  return (
    run !== undefined && constituents(checker.getNonNullableType(run)).some((member) => isStageRunType(checker, member))
  )
}

/**
 * Checks the default export of the code of a script with the checker, and then with the probe.
 */
export const checkScriptDefaultExport = (input: DefaultExportInput): CodeProblem[] => {
  const { program, name, codePath, probePath, propNames, isStage } = input
  const checker = program.getTypeChecker()
  const file = program.getSourceFile(codePath)
  if (!file) {
    return []
  }
  const label = `${name}.ts`
  const at = (node: ts.Node | undefined, message: string, code?: string): CodeProblem => {
    const position = node ? file.getLineAndCharacterOfPosition(node.getStart(file)) : { line: 0, character: 0 }
    return { file: label, message, line: position.line + 1, column: position.character + 1, ...(code ? { code } : {}) }
  }

  const found = defaultExportOf(checker, file)
  const message = `${label}: the default export is not an object of handlers`
  if (!found) {
    return [{ file: label, message }]
  }
  const { declaration, target, type } = found
  const notObject = at(declaration, message)
  const resultProblems: CodeProblem[] = []
  const adders = new Set<string>()
  // A task returns a `Promise`, which has no `newAssets`.
  const checkNewAssets = (key: string, result: ts.Type): void => {
    if (!adders.has(key) && isObjectLike(result) && checker.getPropertyOfType(result, 'newAssets') !== undefined) {
      adders.add(key)
      resultProblems.push(at(declaration, `The handler "${key}" returns "newAssets", but only a task can add assets.`))
    }
  }
  const checkInferred = (): void => {
    for (const [key, returned] of inferredResults(checker, target)) {
      for (const result of constituents(returned)) {
        checkNewAssets(key, result)
      }
    }
  }
  if (isAny(type)) {
    checkInferred()
    return resultProblems
  }
  if (!isHandlerObject(checker, type)) {
    return [notObject]
  }
  if (isStage && !hasStageRun(checker, found)) {
    return [at(declaration, `${label}: the script of a stage type is made with stage()`)]
  }

  const problems: CodeProblem[] = []
  const properties = constituents(type).flatMap((member) => checker.getPropertiesOfType(member))
  for (const property of properties) {
    const key = property.name
    const handler = checker.getNonNullableType(checker.getTypeOfSymbolAtLocation(property, declaration))
    const handlerMembers = constituents(handler)
    if (!isAny(handler) && !handlerMembers.every((member) => isAny(member) || member.getCallSignatures().length > 0)) {
      problems.push(at(declaration, `${label}: the handler "${key}" is not a function`))
      continue
    }
    if (!(SCRIPT_EVENTS as readonly string[]).includes(key) && !isCustomEventName(key)) {
      problems.push(
        at(
          declaration,
          `${label}: the handler name "${key}" is not correct. A custom name has lowercase letters, digits, and hyphens.`,
        ),
      )
      continue
    }
    const seen = new Set<string>()
    for (const member of handlerMembers) {
      for (const signature of member.getCallSignatures()) {
        for (const result of constituents(signature.getReturnType())) {
          if (!isObjectLike(result)) {
            continue
          }
          checkNewAssets(key, result)
          if (checker.getIndexInfosOfType(result).length > 0) {
            continue
          }
          for (const prop of checker.getPropertiesOfType(result)) {
            const own = prop.name
            if (
              (prop.flags & ts.SymbolFlags.Property) === 0 ||
              own.startsWith('__@') ||
              own === 'through' ||
              own === 'newAssets' ||
              propNames.has(own) ||
              seen.has(own)
            ) {
              continue
            }
            seen.add(own)
            resultProblems.push(
              at(
                declaration,
                `The handler "${key}" returns the prop "${own}", which the prop map of ${name}.script.json does not hold.`,
              ),
            )
          }
        }
      }
    }
  }
  checkInferred()
  problems.push(...resultProblems)
  if (problems.length > 0) {
    return problems
  }

  const probe = program.getSourceFile(probePath)
  if (!probe) {
    return []
  }
  const diagnostics = program.getSemanticDiagnostics(probe)
  if (diagnostics.length === 0) {
    return []
  }
  const first = diagnostics[0]
  return [at(declaration, ts.flattenDiagnosticMessageText(first.messageText, '\n'), `TS${String(first.code)}`)]
}
