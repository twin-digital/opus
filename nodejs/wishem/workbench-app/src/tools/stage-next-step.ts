import type { ComponentTypeDefinition, Id, Model } from '@thrashplay/wishem-core'

const compare = (a: string, b: string) => a.localeCompare(b, 'en', { sensitivity: 'base' })

/**
 * The type of the button `Go to New view of <label>`: the type of the first component of the entity that is a type of
 * the product, else the first type in the order of the list `Component types`. `undefined` when the product has no type.
 */
export const viewTypeOf = (product: Model, entity: Id | undefined): ComponentTypeDefinition | undefined => {
  const known = (id: Id) => product.definitions.find((definition) => definition.id === id)
  const components = product.entities.find((each) => each.id === entity)?.components ?? []
  for (const component of components) {
    const found = known(component.type)
    if (found) {
      return found
    }
  }
  return [...product.definitions].sort(
    (a, b) =>
      compare(a.label, b.label) ||
      (a.id < b.id ? -1
      : a.id > b.id ? 1
      : 0),
  )[0]
}
