import { Menu, ThemeScope, type MenuItem } from '@thrashplay/wishem-ui'
import { useState, type ReactNode } from 'react'
import { Forced } from '../../Forced.js'
import { useSectionTheme } from '../../Section.js'
import { Specimen } from '../../Specimen.js'

const items: MenuItem[] = [
  { id: 'rename', label: 'Rename', shortcut: 'F2' },
  { id: 'replace', label: 'Replace' },
  { id: 'duplicate', label: 'Duplicate', disabled: true },
  { id: 'remove', label: 'Remove', shortcut: 'Delete' },
]

const narrowItems: MenuItem[] = [
  { id: 'rename', label: 'Rename', shortcut: 'F2' },
  { id: 'replace', label: 'Replace the picture with a file from the computer' },
]

const noop = () => undefined

const targetClass = [
  'rounded-sm border border-line bg-ground px-2 py-1 text-control',
  'st-focus-visible:outline-2 st-focus-visible:outline-offset-2 st-focus-visible:outline-maker-text',
].join(' ')

/**
 * The target of a menu in the specimens. It is a helper of the style guide, not a component of the catalog.
 */
const AssetHero = ({ children, ...rest }: React.ComponentProps<'div'> & { children?: ReactNode }) => (
  <div role='group' aria-label='Asset hero' className={targetClass} {...rest}>
    hero.png
    {children}
  </div>
)

/**
 * The menu in four cases: open, with a highlighted item, narrow, and a menu to try.
 * The specimens have their own scope, so the open popups are inside the screenshot element of the group.
 */
export const MenuSpecimens = () => {
  const theme = useSectionTheme() ?? 'light'
  const [last, setLast] = useState('none')

  return (
    <ThemeScope theme={theme}>
      <div className='grid gap-5'>
        <div className='grid gap-4 min-[900px]:grid-cols-2'>
          <Specimen label='Menu, open'>
            <div className='h-[200px] w-[240px] p-2' data-testid='menu-open'>
              <Menu label='Actions of hero.png' items={items} onSelect={noop} open>
                {(target) => <AssetHero {...target} />}
              </Menu>
            </div>
          </Specimen>
          <Specimen label='Menu, highlighted item'>
            <Forced state='hover' testId='menu-highlighted'>
              <div className='h-[120px] w-[240px] p-2'>
                <Menu label='Actions of hero.png' items={items.slice(0, 1)} onSelect={noop} open>
                  {(target) => <AssetHero {...target} />}
                </Menu>
              </div>
            </Forced>
          </Specimen>
        </div>
        <Specimen label='Menu, narrow'>
          <div className='h-[200px] w-[200px] p-2' data-testid='menu-narrow'>
            <Menu label='Actions of hero.png' items={narrowItems} onSelect={noop} open>
              {(target) => <AssetHero {...target} />}
            </Menu>
          </div>
        </Specimen>
        <Specimen label='Menu, try it'>
          <div className='grid min-h-[260px] content-start gap-2 p-2' data-testid='menu-try'>
            <Menu
              label='Actions of hero.png'
              items={items}
              onSelect={(id) => {
                setLast(items.find((item) => item.id === id)?.label ?? id)
              }}
            >
              {(target) => <AssetHero {...target} tabIndex={0} />}
            </Menu>
            <p aria-live='polite' className='text-control text-fg-muted'>
              Last choice: {last}
            </p>
          </div>
        </Specimen>
      </div>
    </ThemeScope>
  )
}
