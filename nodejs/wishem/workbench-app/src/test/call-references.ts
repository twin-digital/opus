/**
 * A reference `$n.path` does not resolve. The message names the reference and the call.
 */
export class UnresolvedReference extends Error {}

const REFERENCE = /^\$(\d+)\.([^.]+(?:\.[^.]+)*)$/
const PART = /\{\{(\$\d+(?:\.[^.{}\s]+)+)\}\}/g

/**
 * The results of the calls that are done, by the number of the call (the first call is 1).
 */
export type Results = Map<number, unknown>

const resolveReference = (reference: string, current: number, results: Results): unknown => {
  const match = REFERENCE.exec(reference)
  if (match === null) {
    return reference
  }
  const m = Number(match[1])
  const fail = (why: string) =>
    new UnresolvedReference(`The reference "${reference}" does not resolve: call ${String(m)} ${why}.`)
  if (m >= current || !results.has(m)) {
    throw fail('has no result')
  }
  let value: unknown = results.get(m)
  for (const name of match[2].split('.')) {
    if (Array.isArray(value) && /^\d+$/.test(name) && Number(name) < value.length) {
      value = value[Number(name)]
    } else if (typeof value === 'object' && value !== null && !Array.isArray(value) && Object.hasOwn(value, name)) {
      value = (value as Record<string, unknown>)[name]
    } else {
      throw fail(`has no field "${name}"`)
    }
  }
  return value
}

const textOf = (value: unknown): string => (typeof value === 'string' ? value : JSON.stringify(value))

const resolveString = (text: string, current: number, results: Results): unknown => {
  if (text.startsWith('$$')) {
    return text.slice(1)
  }
  if (REFERENCE.test(text)) {
    return resolveReference(text, current, results)
  }
  return text.replace(PART, (_part, reference: string) => textOf(resolveReference(reference, current, results)))
}

const resolveValue = (value: unknown, current: number, results: Results): unknown => {
  if (typeof value === 'string') {
    return resolveString(value, current, results)
  }
  if (Array.isArray(value)) {
    return value.map((item) => resolveValue(item, current, results))
  }
  if (typeof value === 'object' && value !== null) {
    return Object.fromEntries(
      Object.entries(value).map(([key, item]) => {
        const resolved = resolveString(key, current, results)
        return [textOf(resolved), resolveValue(item, current, results)]
      }),
    )
  }
  return value
}

/**
 * Resolves the references in the arguments of call `current`. A text `$n.path` gives the value at `path` in the
 * result of the earlier call `n`. A part `{{$n.path}}` of a longer text gives that value as text (JSON for a value
 * that is not a string). A text that starts with `$$` gives the same text with one `$`. Throws `UnresolvedReference`.
 */
export const resolveArguments = (
  args: Record<string, unknown>,
  current: number,
  results: Results,
): Record<string, unknown> => resolveValue(args, current, results) as Record<string, unknown>
