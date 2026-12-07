import ts from 'typescript'
import type { CodeProblem } from './problems.js'

/**
 * The text of the probe of a view: it checks the default export as a React component of the generated props.
 * A view declares its prop `wishem` as `ViewTools`, `ViewTools<Record<string, never>>`, or `ViewTools<Values>`, or not at
 * all. A class component counts as the function of its props, so a class and a function follow the same rules.
 */
export const viewProbe = (name: string): string =>
  [
    `import View from './${name}.tsx'`,
    "import type { ComponentType } from 'react'",
    `import type { Props } from './${name}.view.gen.ts'`,
    "import type { ViewTools } from '@thrashplay/wishem-renderer-react'",
    'type Same<A, B> = (<T>() => T extends A ? 1 : 2) extends <T>() => T extends B ? 1 : 2 ? true : false',
    'type Declared =',
    '  typeof View extends ComponentType<infer P> ?',
    '    P extends { readonly wishem: infer W } ?',
    '      W',
    '    : never',
    '  : never',
    'type Wishem =',
    '  Same<Declared, ViewTools> extends true ? ViewTools',
    '  : Same<Declared, ViewTools<Record<string, never>>> extends true ? Declared',
    "  : Props['wishem']",
    'type Adapted =',
    '  typeof View extends abstract new (props: infer P) => { render(): infer N } ? (props: P) => N',
    '  : typeof View',
    'declare const adapted: Adapted',
    "export const check: ComponentType<Omit<Props, 'wishem'> & { readonly wishem: Wishem }> = adapted",
    '',
  ].join('\n')

export interface ViewDefaultExportInput {
  program: ts.Program
  name: string
  codePath: string
  probePath: string
}

/**
 * Checks the default export of the code of a view with the checker, and then with the probe.
 */
export const checkViewDefaultExport = (input: ViewDefaultExportInput): CodeProblem[] => {
  const { program, name, codePath, probePath } = input
  const checker = program.getTypeChecker()
  const file = program.getSourceFile(codePath)
  if (!file) {
    return []
  }
  const label = `${name}.tsx`
  const message = `${label}: the default export is not a function. memo and forwardRef give an object.`
  const moduleSymbol = checker.getSymbolAtLocation(file)
  const exported =
    moduleSymbol ? checker.getExportsOfModule(moduleSymbol).find((symbol) => symbol.name === 'default') : undefined
  const declaration = exported?.declarations?.[0]
  if (!exported || !declaration) {
    return [{ file: label, message }]
  }
  const at = (text: string, code?: string): CodeProblem => {
    const position = file.getLineAndCharacterOfPosition(declaration.getStart(file))
    return {
      file: label,
      message: text,
      line: position.line + 1,
      column: position.character + 1,
      ...(code ? { code } : {}),
    }
  }
  const target = exported.flags & ts.SymbolFlags.Alias ? checker.getAliasedSymbol(exported) : exported
  const type = checker.getTypeOfSymbolAtLocation(target, declaration)
  if (checker.getPropertyOfType(type, '$$typeof')) {
    return [at(message)]
  }
  const probe = program.getSourceFile(probePath)
  const first = probe ? program.getSemanticDiagnostics(probe)[0] : undefined
  return first ? [at(ts.flattenDiagnosticMessageText(first.messageText, '\n'), `TS${String(first.code)}`)] : []
}
