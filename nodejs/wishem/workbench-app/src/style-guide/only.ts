import type { Theme } from '@thrashplay/wishem-ui'

/**
 * One entry of the query parameter `only`: a section or a group of specimens, in one theme or in each theme.
 */
export interface OnlyEntry {
  /**
   * The ID of a section (`tokens`) or of a group of specimens (`components-forms`).
   */
  name: string
  theme?: Theme
}

/**
 * Reads the query parameter `only`: IDs separated by commas, each with or without the suffix `-light` or `-dark`.
 *
 * @example
 * parseOnly('?only=tokens,components-forms-dark')
 * // [{ name: 'tokens' }, { name: 'components-forms', theme: 'dark' }]
 */
export const parseOnly = (search: string): readonly OnlyEntry[] =>
  (new URLSearchParams(search).get('only') ?? '')
    .split(',')
    .map((id) => id.trim())
    .filter((id) => id !== '')
    .map((id) => {
      const match = /^(.+)-(light|dark)$/.exec(id)
      return match?.[1] === undefined ? { name: id } : { name: match[1], theme: match[2] as Theme }
    })

/**
 * Tells if the page draws the scope `<id>-<theme>`. An empty list draws each scope.
 * An entry of a group also draws the section of the group. An entry of a section draws each group of the section.
 * A section ID has no hyphen. A group ID is the section ID, a hyphen, and the name of the group, which can have hyphens.
 * An entry of a group draws no other group.
 */
export const shows = (only: readonly OnlyEntry[], id: string, theme: Theme) =>
  only.length === 0 ||
  only.some(
    (entry) =>
      (entry.theme === undefined || entry.theme === theme) &&
      (entry.name === id ||
        (!id.includes('-') && entry.name.startsWith(`${id}-`)) ||
        (!entry.name.includes('-') && id.startsWith(`${entry.name}-`))),
  )

/**
 * The entries of the address of the page.
 */
export const pageOnly = parseOnly(typeof location === 'undefined' ? '' : location.search)
