import { secretNameProblem } from '@thrashplay/wishem-core'

/**
 * The most secrets that one script sidecar declares.
 */
export const MAX_SECRETS = 16

const lowerFirst = (text: string): string => text.charAt(0).toLowerCase() + text.slice(1)

/**
 * Reads the key `secrets` of a sidecar. `file` is the name of the sidecar file, for the problem text.
 * A sidecar with no key gives no name and no problem. A problem gives no name.
 */
export const parseSecretNames = (file: string, sidecar: unknown): { names: readonly string[]; problem?: string } => {
  const secrets =
    typeof sidecar === 'object' && sidecar !== null && !Array.isArray(sidecar) ?
      (sidecar as Record<string, unknown>).secrets
    : undefined
  if (secrets === undefined) {
    return { names: [] }
  }
  if (!Array.isArray(secrets) || secrets.length < 1 || secrets.length > MAX_SECRETS) {
    return { names: [], problem: `${file}: the entry "secrets" is not a list of 1 to ${MAX_SECRETS} secret names` }
  }
  const list = secrets as unknown[]
  for (const name of list) {
    const problem = secretNameProblem(name)
    if (problem !== undefined) {
      return { names: [], problem: `${file}: ${lowerFirst(problem)}` }
    }
  }
  const names = list as string[]
  const twice = names.find((name, index) => names.indexOf(name) !== index)
  if (twice !== undefined) {
    return { names: [], problem: `${file}: the secret "${twice}" is in the list two times` }
  }
  return { names: [...names] }
}
