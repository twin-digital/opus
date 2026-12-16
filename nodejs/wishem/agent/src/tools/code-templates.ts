import { fieldName } from '@thrashplay/wishem-core'
import type { FieldDefinition, FieldType, Id } from '@thrashplay/wishem-core'

/**
 * The code of a new script: a handler `start` that does nothing.
 */
export const scriptTemplate = (name: string): string =>
  [
    `import type { Handlers } from './${name}.script.gen.js'`,
    '',
    'export default {',
    '  start: () => undefined,',
    '} satisfies Handlers',
    '',
  ].join('\n')

const valueOf = (name: string, type: FieldType): string => {
  switch (type) {
    case 'reference':
    case 'reference-list':
      return `{props.${name}}`
    case 'asset-list':
    case 'component-list':
      return `{props.${name}?.join(', ')}`
    case 'image-list':
      return `{props.${name}?.map((item) => item.image).join(', ')}`
    default:
      return `{String(props.${name} ?? '')}`
  }
}

const text = (value: string): string => `{${JSON.stringify(value)}}`

/**
 * The code of a new view `name`: the label, and the label and the value of each prop.
 */
export const viewTemplate = (
  label: string,
  props: readonly { name: string; label: string; type: FieldType }[],
  name: string,
): string => {
  if (props.length === 0) {
    return [
      'const View = () => (',
      '  <div>',
      `    <p>${text(label)}</p>`,
      '  </div>',
      ')',
      '',
      'export default View',
      '',
    ].join('\n')
  }
  return [
    `import type { Props } from './${name}.view.gen.js'`,
    '',
    'const View = (props: Props) => (',
    '  <div>',
    `    <p>${text(label)}</p>`,
    ...props.map(({ name: prop, label: propLabel, type }) => `    <p>${text(propLabel)}: ${valueOf(prop, type)}</p>`),
    '  </div>',
    ')',
    '',
    'export default View',
    '',
  ].join('\n')
}

/**
 * The names of the props of `fields`, in order, added to `map`. A reserved name or a name of the map gets the smallest
 * number from 2 that is free.
 */
export const addPropNames = (
  map: Readonly<Record<string, Id>>,
  fields: readonly FieldDefinition[],
  reserved: readonly string[],
): { ok: true; map: Record<string, Id>; names: string[] } | { ok: false; text: string } => {
  const result: Record<string, Id> = { ...map }
  const names: string[] = []
  for (const field of fields) {
    const base = fieldName(field.label)
    if (base === '' || /^[0-9]/.test(base)) {
      return { ok: false, text: `The field "${field.label}" gives no prop name. Rename the field.` }
    }
    let name = base
    for (let number = 2; reserved.includes(name) || Object.hasOwn(result, name); number += 1) {
      name = `${base}${String(number)}`
    }
    result[name] = field.id
    names.push(name)
  }
  return { ok: true, map: result, names }
}
