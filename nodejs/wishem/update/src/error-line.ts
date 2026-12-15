const escape = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')

/**
 * The line of the first frame of `stack` in the code file `file` of a load of a scripts folder.
 * Gives no value when the stack names no such frame. The stack text does not leave this function.
 */
export const errorLine = (error: unknown, file: string): number | undefined => {
  let stack: unknown
  try {
    if (typeof error !== 'object' || error === null) {
      return undefined
    }
    stack = (error as { stack?: unknown }).stack
  } catch {
    return undefined
  }
  if (typeof stack !== 'string') {
    return undefined
  }
  const at = stack.search(/^\s*at /mu)
  if (at < 0) {
    return undefined
  }
  const match = new RegExp(`/${escape(file)}\\?load=\\d+:(\\d+):\\d+`).exec(stack.slice(at))
  const line = match === null ? 0 : Number(match[1])
  return Number.isSafeInteger(line) && line >= 1 ? line : undefined
}
