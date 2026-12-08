import type { ReactNode } from 'react'
import { pageOnly, shows } from './only.js'
import { useSectionTheme } from './Section.js'

export interface SpecimenGroupProps {
  /**
   * Names the group, for example "forms". The element gets the test id `components-<group>-<theme>`.
   */
  group: string
  children: ReactNode
}

/**
 * A group of specimens with its own test id, so that a screenshot and an axe check cover the group only.
 * With the query parameter `only`, the page draws only the named groups.
 */
export const SpecimenGroup = ({ group, children }: SpecimenGroupProps) => {
  const theme = useSectionTheme() ?? 'light'
  return shows(pageOnly, `components-${group}`, theme) ?
      <div data-testid={`components-${group}-${theme}`} className='grid gap-5'>
        {children}
      </div>
    : null
}
