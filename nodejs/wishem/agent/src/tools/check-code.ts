import type { CodePart } from '@thrashplay/wishem-core'
import { checkSizes, CodeCheckError } from '../check/checker.js'
import type { CodeKind } from '../check/checker.js'
import { SESSION_CLOSED } from './change.js'
import { checkSidecar, codeTexts } from './code-state.js'
import { FolderError, isCodeName } from './folders.js'
import { noCodeText } from './read-code.js'
import type { CheckScriptArgs, CheckViewArgs } from './schemas.js'
import { NO_PRODUCT, resolveTarget } from './target.js'
import type { Target, Tool, ToolContext, ToolResult } from './types.js'

interface Kind {
  readonly kind: CodeKind
  readonly folder: 'scripts' | 'views'
  readonly sidecarSuffix: string
}

const SCRIPT: Kind = { kind: 'script', folder: 'scripts', sidecarSuffix: '.script.json' }
const VIEW: Kind = { kind: 'view', folder: 'views', sidecarSuffix: '.view.json' }

const SIDECAR_LIMIT = 65536

interface Args {
  readonly target: Target
  readonly name: string
  readonly code: string
  readonly sidecar?: {
    readonly componentType: string
    readonly props?: Readonly<Record<string, string>>
    readonly secrets?: readonly string[]
    readonly stage?: Readonly<Record<string, unknown>>
  }
}

const check = async (context: ToolContext, args: Args, kind: Kind): Promise<ToolResult> => {
  const { target, name, code } = args
  if (!isCodeName(name)) {
    return { ok: false, text: `The name "${name}" is not correct. A name matches ^[A-Za-z][A-Za-z0-9]*$.` }
  }
  const resolved = resolveTarget(context, target)
  if (!resolved.ok) {
    return { ok: false, text: target === 'product' ? NO_PRODUCT : resolved.text }
  }
  const folder = resolved.folders?.[kind.folder]
  if (folder === undefined) {
    return { ok: false, text: `The ${target} has no ${kind.folder} folder.` }
  }
  const part = context.port.read()[context.codeParts[target]] as CodePart | undefined
  if (part === undefined) {
    return { ok: false, text: noCodeText(target) }
  }
  try {
    checkSizes(code)
    const partSidecar = part[`${kind.folder}/${name}${kind.sidecarSuffix}`] as string | undefined
    if (args.sidecar === undefined && partSidecar !== undefined && Buffer.byteLength(partSidecar) > SIDECAR_LIMIT) {
      return { ok: false, text: `The file ${name}${kind.sidecarSuffix} has more than ${String(SIDECAR_LIMIT)} bytes.` }
    }
    const sidecar = checkSidecar(kind.kind, partSidecar, args.sidecar)
    if (sidecar === undefined) {
      return {
        ok: false,
        text: `The ${kind.kind} ${name} has no sidecar. Give the argument sidecar with the ID of its component type.`,
      }
    }
    const importRoot = kind.kind === 'view' ? resolved.folders?.viewsImportRoot : undefined
    const packages = kind.kind === 'view' && target === 'workbench' ? resolved.folders?.viewPackages : undefined
    const result = await context.checker.checkCode(
      kind.kind,
      name,
      code,
      sidecar,
      resolved.model.definitions,
      {
        folder,
        ...(importRoot === undefined ? {} : { importRoot }),
        ...(packages === undefined ? {} : { packages }),
        texts: codeTexts(part, kind.folder),
      },
      { isWanted: context.isOpen },
    )
    if (!context.isOpen()) {
      return { ok: false, text: SESSION_CLOSED }
    }
    return {
      ok: true,
      value: {
        passes: result.problems.length === 0,
        problems: result.problems,
        more: result.more,
        warnings: result.warnings,
        ...(result.props === undefined ? {} : { props: result.props }),
        ...(result.types === undefined ? {} : { types: result.types }),
      },
    }
  } catch (error) {
    if (error instanceof CodeCheckError || error instanceof FolderError) {
      return { ok: false, text: error.message }
    }
    throw error
  }
}

/**
 * Checks the code of the script `<name>.ts`. It writes nothing.
 */
export const checkScript: Tool<CheckScriptArgs> = (context, args) => check(context, args, SCRIPT)

/**
 * Checks the code of the view `<name>.tsx`. It writes nothing.
 */
export const checkView: Tool<CheckViewArgs> = (context, args) => check(context, args, VIEW)
