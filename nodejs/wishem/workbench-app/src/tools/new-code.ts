import type { CodePart, ComponentTypeDefinition, FieldDefinition } from '@thrashplay/wishem-core'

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

const SIDECAR_OF = [
  { code: /^(scripts\/[A-Za-z][A-Za-z0-9]*)(?:\.ts|\.script\.json)$/, sidecar: '.script.json' },
  { code: /^(views\/[A-Za-z][A-Za-z0-9]*)(?:\.tsx|\.view\.json)$/, sidecar: '.view.json' },
] as const

const propMap = (text: string, componentType: string): Record<string, string> | undefined => {
  try {
    const value: unknown = JSON.parse(text)
    if (typeof value !== 'object' || value === null || Array.isArray(value)) {
      return undefined
    }
    const { componentType: type, props = {} } = value as Record<string, unknown>
    if (type !== componentType || typeof props !== 'object' || props === null || Array.isArray(props)) {
      return undefined
    }
    return Object.values(props).every((id) => typeof id === 'string') ? (props as Record<string, string>) : undefined
  } catch {
    return undefined
  }
}

/**
 * The sidecar of the shown code file or sidecar, and the fields of the type with no prop in its prop map, in the order
 * of the fields. A missing sidecar, a sidecar that is not correct, and no missing field give `undefined`.
 */
export const missingProps = (
  code: CodePart,
  shown: string | undefined,
  definition: ComponentTypeDefinition | undefined,
): { sidecar: string; fields: readonly FieldDefinition[] } | undefined => {
  if (shown === undefined || definition === undefined) {
    return undefined
  }
  for (const { code: rule, sidecar: suffix } of SIDECAR_OF) {
    const base = rule.exec(shown)?.[1]
    if (base === undefined) {
      continue
    }
    const sidecar = `${base}${suffix}`
    const map = Object.hasOwn(code, sidecar) ? propMap(code[sidecar], definition.id) : undefined
    if (map === undefined) {
      return undefined
    }
    const named = new Set(Object.values(map))
    const fields = definition.fields.filter((field) => !named.has(field.id))
    return fields.length === 0 ? undefined : { sidecar, fields }
  }
  return undefined
}

/**
 * The names of the props of the fields in the prop map of a sidecar, in the order of the fields. A sidecar that is
 * missing, not correct, or with no prop for a field gives `undefined`.
 */
export const propNames = (text: string | undefined, fields: readonly string[]): string[] | undefined => {
  let map: Record<string, unknown> | undefined
  try {
    const value: unknown = text === undefined ? undefined : JSON.parse(text)
    const props = typeof value === 'object' && value !== null ? (value as { props?: unknown }).props : undefined
    map =
      typeof props === 'object' && props !== null && !Array.isArray(props) ?
        (props as Record<string, unknown>)
      : undefined
  } catch {
    map = undefined
  }
  if (map === undefined) {
    return undefined
  }
  const names = fields.map((id) => Object.keys(map).find((name) => map[name] === id))
  return names.every((name) => name !== undefined) ? names : undefined
}
