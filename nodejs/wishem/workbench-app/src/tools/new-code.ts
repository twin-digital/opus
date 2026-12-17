import type { CodePart } from '@thrashplay/wishem-core'

const NAME_RULE = /^[A-Za-z][A-Za-z0-9]*$/

/**
 * True when the text is a name that the server accepts: a letter, then letters and digits.
 */
export const validName = (name: string): boolean => NAME_RULE.test(name)

/**
 * The file name of a label: the parts that the letters and digits make, each with a capital first letter, joined.
 * An empty name, or a name that starts with a digit, gives `undefined`.
 */
export const codeName = (label: string): string | undefined => {
  const name = label
    .split(/[^A-Za-z0-9]+/)
    .filter((part) => part !== '')
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join('')
  return validName(name) ? name : undefined
}

/**
 * True when a file directly in the folder has the name before its first dot, in any case.
 */
export const nameInUse = (code: CodePart, folder: 'scripts' | 'views', name: string): boolean =>
  Object.keys(code).some((path) => {
    const parts = path.split('/')
    return parts.length === 2 && parts[0] === folder && parts[1].split('.')[0].toLowerCase() === name.toLowerCase()
  })
