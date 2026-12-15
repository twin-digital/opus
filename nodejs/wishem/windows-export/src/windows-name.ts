const MAX_LENGTH = 100
const FORBIDDEN = /[<>:"/\\|?*\p{Cc}]/u
const RESERVED = /^(?:con|prn|aux|nul|com[1-9]|lpt[1-9])(?:\.|$)/i

const shown = (character: string): string =>
  /\p{Cc}/u.test(character) ? `\\u{${character.charCodeAt(0).toString(16)}}` : character

/**
 * Gives the reason why Windows cannot use `name` as a file name, or `undefined` for a name that it can use.
 */
export const windowsNameProblem = (name: string): string | undefined => {
  if (name === '') {
    return 'it is empty'
  }
  if (name.length > MAX_LENGTH) {
    return `it has more than ${String(MAX_LENGTH)} characters`
  }
  const character = FORBIDDEN.exec(name)?.[0]
  if (character !== undefined) {
    return `it holds "${shown(character)}"`
  }
  if (name.endsWith('.') || name.endsWith(' ')) {
    return 'it ends with a dot or a space'
  }
  if (RESERVED.test(name)) {
    return 'it is a reserved name of Windows'
  }
  return undefined
}
