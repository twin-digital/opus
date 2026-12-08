const RULE = 'Use 1 to 64 characters: a to z, 0 to 9, and "-", with no "-" first.'

/**
 * The form of a secret name: 1 to 64 characters, each `a-z`, `0-9`, or `-`, with no `-` first.
 */
export const SECRET_NAME_PATTERN = /^[a-z0-9][a-z0-9-]{0,63}$/

/**
 * Gives the problem of a secret name, or `undefined` for a correct name.
 * The text of a name that is not a string does not hold the entry.
 */
export const secretNameProblem = (name: unknown): string | undefined => {
  if (typeof name !== 'string') {
    return `A secret name is text. ${RULE}`
  }
  return SECRET_NAME_PATTERN.test(name) ? undefined : `The secret name "${name}" is not correct. ${RULE}`
}
