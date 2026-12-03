import type { CodePart, CodeRole } from '@thrashplay/wishem-core'

interface SidecarArgument {
  readonly componentType: string
  readonly props?: Readonly<Record<string, string>>
}

/** The texts of the files of a role in a code part. The file name is the key. */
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

/** The object of a sidecar text. `{}` when there is no text, or it does not parse to an object. */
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

/** The object that the check gets for a sidecar argument. The `props` of the state never go to it. */
export const argumentSidecar = (
  kind: 'script' | 'view',
  partSidecar: string | undefined,
  argument: SidecarArgument,
): Record<string, unknown> => {
  const { props: _props, ...others } = parseSidecarObject(partSidecar)
  return {
    ...others,
    ...(kind === 'view' ? { kind: 'react' } : {}),
    componentType: argument.componentType,
    ...(argument.props === undefined ? {} : { props: argument.props }),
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
