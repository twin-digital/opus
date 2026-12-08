/**
 * The text of an error that has no readable text.
 */
export const NO_TEXT = 'The error has no text.'

/**
 * `<code>: <message>` when the error has a string `code`; else the message, or `String(error)`.
 * Always gives a string and never throws, also for a hostile value. Call it in the scope of the script that threw.
 */
export const errorText = (error: unknown): string => {
  try {
    if (error instanceof Error) {
      const { code, message: raw } = error as { code?: unknown; message?: unknown }
      const message = String(raw)
      return typeof code === 'string' ? `${code}: ${message}` : message
    }
    return String(error)
  } catch {
    return NO_TEXT
  }
}
