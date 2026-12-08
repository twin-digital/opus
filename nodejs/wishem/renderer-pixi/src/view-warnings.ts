import type { ComponentTypeDefinition, Id } from '@thrashplay/wishem-core'
import { mappedProps } from './sidecar.js'
import type { ViewTable } from './types.js'

export interface ViewWarning {
  kind: 'component-type-not-defined' | 'field-not-defined'
  sidecar: string
  componentType: Id
  /**
   * One field, for `field-not-defined`.
   */
  fields?: [Id]
  /**
   * Set for `field-not-defined`.
   */
  name?: string
}

const compare = (a: string, b: string): number =>
  a < b ? -1
  : a > b ? 1
  : 0

const compareWarnings = (a: ViewWarning, b: ViewWarning): number =>
  compare(a.sidecar, b.sidecar) ||
  compare(a.componentType, b.componentType) ||
  compare(a.name ?? '', b.name ?? '') ||
  compare(a.kind, b.kind)

/**
 * Sorted by sidecar, component type, name, and kind.
 */
export const viewWarnings = (views: ViewTable, definitions: readonly ComponentTypeDefinition[]): ViewWarning[] => {
  const definitionsById = new Map(definitions.map((definition) => [definition.id, definition]))
  const warnings: ViewWarning[] = []

  for (const { sidecar, componentType, props } of views.values()) {
    const definition = definitionsById.get(componentType)
    if (!definition) {
      warnings.push({ kind: 'component-type-not-defined', sidecar, componentType })
      continue
    }
    for (const problem of mappedProps(props, definition).problems) {
      warnings.push({ kind: 'field-not-defined', sidecar, componentType, name: problem.name, fields: [problem.field] })
    }
  }

  return warnings.sort(compareWarnings)
}

/**
 * One line for the browser console.
 */
export const describeWarning = ({ kind, sidecar, componentType, fields, name }: ViewWarning): string => {
  switch (kind) {
    case 'component-type-not-defined':
      return `wishem: the sidecar ${sidecar} names the component type ${componentType}, which no definition has. No view is drawn for it.`
    case 'field-not-defined':
      return `wishem: the sidecar ${sidecar}: the prop "${name ?? ''}" names the field ${fields?.[0] ?? ''}, which the component type ${componentType} does not have. The prop has no value.`
  }
}
