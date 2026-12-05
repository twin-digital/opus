import type { ReactNode } from 'react'
import { useThemeScopeTheme } from '../components/ThemeScope.js'

export interface SpecimenGroupProps {
  /** Names the group, for example "forms". The element gets the test id `components-<group>-<theme>`. */
  group: string
  children: ReactNode
}

/** A group of specimens with its own test id, so that a screenshot and an axe check cover the group only. */
export const SpecimenGroup = ({ group, children }: SpecimenGroupProps) => {
  const theme = useThemeScopeTheme()
  return (
    <div data-testid={`components-${group}-${theme ?? 'light'}`} className='grid gap-5'>
      {children}
    </div>
  )
}
