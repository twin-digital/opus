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
 * The inferred return type of each function of the object literal that initializes the variable `target`.
 */
const inferredResults = (checker: ts.TypeChecker, target: ts.Symbol): [string, ts.Type][] => {
  const variable = target.valueDeclaration
  let value = variable && ts.isVariableDeclaration(variable) ? variable.initializer : undefined
  while (
    value &&
    (ts.isParenthesizedExpression(value) || ts.isSatisfiesExpression(value) || ts.isAsExpression(value))
  ) {
    value = value.expression
  }
  if (!value || !ts.isObjectLiteralExpression(value)) {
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

/**
 * Checks the default export of the code of a script with the checker, and then with the probe.
 */
export const checkScriptDefaultExport = (input: DefaultExportInput): CodeProblem[] => {
  const { program, name, codePath, probePath, propNames } = input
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

  const moduleSymbol = checker.getSymbolAtLocation(file)
  const exported =
    moduleSymbol ? checker.getExportsOfModule(moduleSymbol).find((symbol) => symbol.name === 'default') : undefined
  const declaration = exported?.declarations?.[0]
  const notObject = at(declaration, `${label}: the default export is not an object of handlers`)
  if (!exported || !declaration) {
    return [{ file: label, message: notObject.message }]
  }
  const target = exported.flags & ts.SymbolFlags.Alias ? checker.getAliasedSymbol(exported) : exported
  const type = checker.getTypeOfSymbolAtLocation(target, declaration)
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
  const members = constituents(type)
  if (
    !members.every((member) => isObjectLike(member) && member.getCallSignatures().length === 0) ||
    members.some((member) => checker.isArrayType(member) || checker.isTupleType(member))
  ) {
    return [notObject]
  }

  const problems: CodeProblem[] = []
  const properties = members.flatMap((member) => checker.getPropertiesOfType(member))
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
