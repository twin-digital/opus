import { MenuButton, ThemeScope, type MenuButtonItem } from '@thrashplay/wishem-ui'
import { useState } from 'react'
import { useSectionTheme } from '../../Section.js'
import { Specimen } from '../../Specimen.js'

const items: MenuButtonItem[] = [
  { id: 'build', label: 'Build' },
  { id: 'guide', label: 'Guide' },
  { id: 'export', label: 'Export', disabled: true },
]

const noop = () => undefined

/**
 * The menu button closed, open, and to try. The specimens have their own scope, so the open popup is inside the
 * screenshot element of the group.
 */
export const MenuButtonSpecimens = () => {
  const theme = useSectionTheme() ?? 'light'
  const [last, setLast] = useState('none')

  return (
    <ThemeScope theme={theme}>
      <div className='grid gap-5'>
        <Specimen label='Menu button, closed'>
          <div className='h-[48px] w-[240px] p-2' data-testid='menu-button-closed'>
            <MenuButton label='Project' items={items} onSelect={noop} />
          </div>
        </Specimen>
        <Specimen label='Menu button, open'>
          <div className='h-[160px] w-[240px] p-2' data-testid='menu-button-open'>
            <MenuButton label='Project' items={items} onSelect={noop} open />
          </div>
        </Specimen>
        <Specimen label='Menu button, try it'>
          <div className='grid min-h-[160px] content-start gap-2 p-2' data-testid='menu-button-try'>
            <div>
              <MenuButton
                label='Project'
                items={items}
                onSelect={(id) => {
                  setLast(items.find((item) => item.id === id)?.label ?? id)
                }}
              />
            </div>
            <p aria-live='polite' className='text-control text-fg-muted'>
              Last choice: {last}
            </p>
          </div>
        </Specimen>
      </div>
    </ThemeScope>
  )
}
