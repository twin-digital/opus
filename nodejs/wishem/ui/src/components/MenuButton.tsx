import { Menu as BaseMenu } from '@base-ui/react/menu'
import { Button, type ButtonVariant } from './Button.js'
import type { MenuItem } from './Menu.js'
import { itemDisabledClass, itemHighlightClass, moveOverEnabled, popupClass } from './popup.js'
import { useThemeScopeElement } from './ThemeScope.js'

export interface MenuButtonItem extends MenuItem {
  /**
   * Makes the item a link. A link item calls no `onSelect`.
   */
  href?: string
}

export interface MenuButtonProps {
  /**
   * The text of the button and the accessible name of the menu.
   */
  label: string
  items: readonly MenuButtonItem[]
  onSelect: (id: string) => void
  /**
   * The look of the button. Default: `neutral`.
   */
  variant?: ButtonVariant
  disabled?: boolean
  /**
   * Holds the menu open with no interaction, for the style guide.
   */
  open?: boolean
}

const itemClass = [
  'flex cursor-default items-baseline rounded-sm px-2 py-[5px] break-words no-underline outline-0 select-none',
  itemHighlightClass,
  'not-data-disabled:st-hover:bg-[color-mix(in_srgb,var(--fg)_9%,transparent)]',
  itemDisabledClass,
].join(' ')

const menuPopupClass = `max-w-[min(320px,calc(100vw-16px))] min-w-[160px] ${popupClass}`

/**
 * A button that opens a menu of actions below it. The menu is drawn in the nearest theme scope. Enter, Space, or
 * Down Arrow opens it. Escape closes it with no choice. After a close, the button has the focus.
 * `onSelect` gets the ID of a chosen item that is not a link.
 */
export const MenuButton = ({ label, items, onSelect, variant = 'neutral', disabled, open }: MenuButtonProps) => {
  const scope = useThemeScopeElement()
  return (
    <BaseMenu.Root modal={false} open={open === true ? true : undefined}>
      <BaseMenu.Trigger render={<Button variant={variant} disabled={disabled} />}>
        {label}
        <span aria-hidden='true' className='ml-1.5'>
          ▾
        </span>
      </BaseMenu.Trigger>
      <BaseMenu.Portal container={scope ?? undefined}>
        <BaseMenu.Positioner side='bottom' align='end' sideOffset={4} className='z-10 outline-0'>
          <BaseMenu.Popup aria-label={label} onKeyDownCapture={moveOverEnabled} className={menuPopupClass}>
            {items.map((item) => (
              <BaseMenu.Item
                key={item.id}
                label={item.label}
                disabled={item.disabled}
                aria-keyshortcuts={item.shortcut}
                className={itemClass}
                render={item.href === undefined ? undefined : <a href={item.href} />}
                onClick={() => {
                  if (item.href === undefined) {
                    onSelect(item.id)
                  }
                }}
              >
                <span className='min-w-0 flex-1'>{item.label}</span>
                {item.shortcut === undefined ? null : (
                  <span className='ml-6 shrink-0 text-fg-muted'>{item.shortcut}</span>
                )}
              </BaseMenu.Item>
            ))}
          </BaseMenu.Popup>
        </BaseMenu.Positioner>
      </BaseMenu.Portal>
    </BaseMenu.Root>
  )
}
