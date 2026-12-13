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

export const menuPopupClass = `max-w-[min(320px,calc(100vw-16px))] min-w-[160px] ${popupClass}`
