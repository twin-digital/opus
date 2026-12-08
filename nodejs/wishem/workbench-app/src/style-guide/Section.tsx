import { createContext, useContext, type ReactNode } from 'react'
import { ThemeScope, type Theme } from '@thrashplay/wishem-ui'
import { pageOnly, shows } from './only.js'

export interface SectionProps {
  /**
   * Names the section, for example "tokens". The scopes get the test ids `<id>-light` and `<id>-dark`.
   */
  id: string
  title: string
  children: ReactNode
  /**
   * Shows the light scope above the dark scope at each width, for specimens wider than half of the page.
   */
  stacked?: boolean
}

const themes: readonly Theme[] = ['light', 'dark']

const SectionTheme = createContext<Theme | undefined>(undefined)

/**
 * The theme of the section scope that holds the caller, or `undefined` outside a section.
 */
export const useSectionTheme = () => useContext(SectionTheme)

/**
 * A style guide section, drawn once in a light scope and once in a dark scope.
 * With the query parameter `only`, the section draws only the named scopes, or nothing.
 */
export const Section = ({ id, title, children, stacked = false }: SectionProps) => {
  const shown = themes.filter((theme) => shows(pageOnly, id, theme))
  return shown.length === 0 ?
      null
    : <section aria-labelledby={`${id}-title`} className='grid gap-4'>
        <h2 id={`${id}-title`} className='border-b border-line pb-2 font-display text-h2 font-extrabold'>
          {title}
        </h2>
        <div className={`grid gap-4 ${stacked ? '' : 'min-[900px]:grid-cols-2'}`}>
          {shown.map((theme) => (
            <div key={theme} className='overflow-hidden rounded-md border border-line'>
              <ThemeScope theme={theme} testId={`${id}-${theme}`}>
                <SectionTheme value={theme}>
                  <div className='grid gap-5 p-6'>{children}</div>
                </SectionTheme>
              </ThemeScope>
            </div>
          ))}
        </div>
      </section>
}
