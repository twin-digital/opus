/** `<code>: <message>` when the error has a string `code`; else the message, or `String(error)`. */
export const errorText = (error: unknown): string => {
  if (error instanceof Error) {
    const { code } = error as { code?: unknown }
    return typeof code === 'string' ? `${code}: ${error.message}` : error.message
  }
  return String(error)
}
