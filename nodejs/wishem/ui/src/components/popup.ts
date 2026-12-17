import type { KeyboardEvent } from 'react'

/**
 * The classes that the select menu and the menus share.
 */
export const popupClass = 'rounded-md border border-line bg-surface p-1 text-control text-fg shadow-md outline-0'

export const itemHighlightClass = 'data-highlighted:bg-[color-mix(in_srgb,var(--fg)_9%,transparent)]'

export const itemDisabledClass = 'data-disabled:cursor-not-allowed data-disabled:text-fg-muted data-disabled:opacity-60'

export const menuItemClass = [
  'flex cursor-default items-baseline rounded-sm px-2 py-[5px] break-words outline-0 select-none',
  itemHighlightClass,
  'not-data-disabled:st-hover:bg-[color-mix(in_srgb,var(--fg)_9%,transparent)]',
  itemDisabledClass,
].join(' ')

export const menuPopupClass = `max-h-(--available-height) max-w-[min(320px,calc(100vw-16px))] min-w-[160px] overflow-y-auto ${popupClass}`

/**
 * Moves the focus over the items that are not disabled, as Base UI keeps a disabled item in the arrow order.
 */
export const moveOverEnabled = (event: KeyboardEvent<HTMLElement>) => {
  const step = { ArrowDown: 1, ArrowUp: -1, Home: 0, End: 0 }[event.key]
  if (step === undefined) {
    return
  }
  const enabled = Array.from(
    event.currentTarget.querySelectorAll<HTMLElement>('[role="menuitem"]:not([data-disabled])'),
  )
  if (enabled.length === 0) {
    return
  }
  const current = enabled.indexOf(document.activeElement as HTMLElement)
  const next =
    event.key === 'Home' ? 0
    : event.key === 'End' ? enabled.length - 1
    : current === -1 ?
      step === 1 ?
        0
      : enabled.length - 1
    : (current + step + enabled.length) % enabled.length
  event.preventDefault()
  event.stopPropagation()
  enabled[next]?.focus()
}
