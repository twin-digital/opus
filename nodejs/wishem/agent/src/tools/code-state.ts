import type { CodePart, CodeRole } from '@thrashplay/wishem-core'
import type { RecordedInput } from '@thrashplay/wishem-hub'
import { parseScriptSidecar } from '@thrashplay/wishem-scripts'
import { isCodeName, parseViewSidecar } from './folders.js'
import type { FolderContents } from './folders.js'

interface SidecarArgument {
  readonly componentType: string
  readonly props?: Readonly<Record<string, string>>
  readonly secrets?: readonly string[]
  readonly stage?: Readonly<Record<string, unknown>>
}

/**
 * The texts of the files of a role in a code part. The file name is the key.
 */
export const codeTexts = (part: CodePart, role: CodeRole): Record<string, string> => {
  const prefix = `${role}/`
  return Object.fromEntries(
    Object.entries(part)
      .filter(([path]) => path.startsWith(prefix))
      .map(([path, text]) => [path.slice(prefix.length), text]),
  )
}

const isObject = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value)

/**
 * The object of a sidecar text. `{}` when there is no text, or it does not parse to an object.
 */
export const parseSidecarObject = (text: string | undefined): Record<string, unknown> => {
  if (text === undefined) {
    return {}
  }
  try {
    const value = JSON.parse(text) as unknown
    return isObject(value) ? value : {}
  } catch {
    return {}
  }
}

/**
 * The object that the check gets for a sidecar argument. The `props` of the state never go to it. The `secrets` of the
 * argument replace those of the state, and `[]` removes them.
 */
export const argumentSidecar = (
  kind: 'script' | 'view',
  partSidecar: string | undefined,
  argument: SidecarArgument,
): Record<string, unknown> => {
  const { props: _props, ...state } = parseSidecarObject(partSidecar)
  const { secrets: _secrets, ...withoutSecrets } = state
  const others = argument.secrets === undefined ? state : withoutSecrets
  return {
    ...others,
    ...(kind === 'view' ? { kind: 'react' } : {}),
    componentType: argument.componentType,
    ...(argument.props === undefined ? {} : { props: argument.props }),
    ...(argument.secrets === undefined || argument.secrets.length === 0 ? {} : { secrets: [...argument.secrets] }),
    ...(argument.stage === undefined ? {} : { stage: argument.stage }),
  }
}

/**
 * The sidecar text of a check. With an argument, the text has the keys of the sidecar of the state, the kind of a
 * view, the component type of the argument, and its props. With no argument, the text is the sidecar of the state.
 * No value when there is no argument and no sidecar of the state.
 */
export const checkSidecar = (
  kind: 'script' | 'view',
  partSidecar: string | undefined,
  argument: SidecarArgument | undefined,
): string | undefined =>
  argument === undefined ? partSidecar : JSON.stringify(argumentSidecar(kind, partSidecar, argument))

const message = (error: unknown): string => (error instanceof Error ? error.message : String(error))

const sidecarEntries = <T>(
  part: CodePart,
  role: CodeRole,
  suffix: string,
  parse: (file: string, value: unknown) => T,
  warnings: string[],
): (T & { name: string })[] => {
  const files = Object.keys(codeTexts(part, role))
    .filter((file) => file.endsWith(suffix))
    .sort()
  const found: (T & { name: string })[] = []
  for (const file of files) {
    const name = file.slice(0, -suffix.length)
    if (!isCodeName(name)) {
      continue
    }
    try {
      found.push({ name, ...parse(file, JSON.parse(part[`${role}/${file}`]) as unknown) })
    } catch (error) {
      warnings.push(`The sidecar ${file} is skipped: ${message(error)}`)
    }
  }
  return found
}

/**
 * The scripts and the views of a code part, from their sidecars.
 */
export const readCodeSidecars = (part: CodePart): FolderContents => {
  const warnings: string[] = []
  const scripts = sidecarEntries(part, 'scripts', '.script.json', parseScriptSidecar, warnings)
  const views = sidecarEntries(part, 'views', '.view.json', parseViewSidecar, warnings)
  return { scripts, views, warnings }
}

const REWIND = 'hub/rewind'

/**
 * Who made the last change of one of `paths` in the part `part`, at the position of the hub. The walk starts at the
 * end of `inputs` and follows each rewind to its target. `start` means that no input in the record changed the paths.
 */
export const lastCodeChange = (
  inputs: readonly RecordedInput[],
  part: string,
  paths: readonly string[],
): { changedBy: 'wish' | 'person' | 'start'; seq?: number } => {
  const type = `${part}/set-files`
  let index = inputs.length - 1
  while (index >= 0) {
    const input = inputs[index]
    if (input.type === REWIND) {
      const target = (input.payload as { seq?: unknown } | null)?.seq
      index = inputs.findIndex((entry) => entry.seq === target)
      continue
    }
    if (input.type === type) {
      const files = (input.payload as { files?: Record<string, unknown> } | null)?.files ?? {}
      if (paths.some((path) => Object.hasOwn(files, path))) {
        return { changedBy: input.source.startsWith('wish-') ? 'wish' : 'person', seq: input.seq }
      }
    }
    index -= 1
  }
  return { changedBy: 'start' }
}
