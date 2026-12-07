import type { CodePart, Id } from '@thrashplay/wishem-core'
import { parseSecretNames, parseStoredWish, wishCodeMark, type StoredWish } from '@thrashplay/wishem-scripts'
import type { ScriptFault } from '@thrashplay/wishem-update'

export type ScriptStatus = 'none' | 'from-wish' | 'hand-written' | 'error'

export interface ScriptInfo {
  status: ScriptStatus
  /**
   * The path of the code file of the script, for example `scripts/Color.ts`.
   */
  codePath?: string
  code?: string
  views: readonly { name: string; kind: string }[]
  /**
   * The secrets that the sidecar declares, in its order. A `secrets` entry that is not correct gives none.
   */
  secrets: readonly string[]
  /**
   * The problem text of a `secrets` entry that is not correct.
   */
  secretsProblem?: string
  stored?: StoredWish
  /**
   * The problem text of a stored wish that is not correct.
   */
  storedProblem?: string
}

const SCRIPT_SIDECAR = /^scripts\/([^/]+)\.script\.json$/
const VIEW_SIDECAR = /^views\/([^/]+)\.view\.json$/

const parseObject = (text: string): Record<string, unknown> | undefined => {
  try {
    const value: unknown = JSON.parse(text)
    return typeof value === 'object' && value !== null && !Array.isArray(value) ?
        (value as Record<string, unknown>)
      : undefined
  } catch {
    return undefined
  }
}

/**
 * The sidecars of a folder of a code part that match a pattern, sorted by path, with the parsed JSON.
 */
const sidecars = (part: CodePart, pattern: RegExp) =>
  Object.keys(part)
    .sort()
    .flatMap((path) => {
      const name = pattern.exec(path)?.[1]
      const object = name === undefined ? undefined : parseObject(part[path])
      return name === undefined || object === undefined ? [] : [{ path, name, object }]
    })

/**
 * The status of the script of a component type, with its views and its stored wish.
 *
 * The status is `none` with no script sidecar for the type, else `error` when the fault names the script, else
 * `from-wish` when the `wishCode` of the sidecar is the mark of the stored wish and the code, else `hand-written`.
 */
export const scriptStatus = ({
  part,
  componentType,
  fault,
}: {
  part: CodePart
  componentType: Id
  fault: ScriptFault | undefined
}): ScriptInfo => {
  const views = sidecars(part, VIEW_SIDECAR)
    .filter(({ object }) => object.componentType === componentType)
    .map(({ name, object }) => ({ name, kind: typeof object.kind === 'string' ? object.kind : 'react' }))
  const script = sidecars(part, SCRIPT_SIDECAR).find(({ object }) => object.componentType === componentType)
  if (script === undefined) {
    return { status: 'none', views, secrets: [] }
  }
  const codePath = `scripts/${script.name}.ts`
  const code = part[codePath] as string | undefined
  const { wish, problem } = parseStoredWish(script.path, script.object)
  const { names: secrets, problem: secretsProblem } = parseSecretNames(script.path, script.object)
  let status: ScriptStatus = 'hand-written'
  if (fault?.script === script.name) {
    status = 'error'
  } else if (script.object.wishCode === wishCodeMark(wish?.text, code ?? '')) {
    status = 'from-wish'
  }
  return {
    status,
    codePath,
    ...(code === undefined ? {} : { code }),
    views,
    secrets,
    ...(secretsProblem === undefined ? {} : { secretsProblem }),
    ...(wish === undefined ? {} : { stored: wish }),
    ...(problem === undefined ? {} : { storedProblem: problem }),
  }
}
