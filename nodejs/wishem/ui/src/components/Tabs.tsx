import { Menu as BaseMenu } from '@base-ui/react/menu'
import {
  useCallback,
  useEffect,
  useId,
  useLayoutEffect,
  useRef,
  useState,
  type KeyboardEvent,
  type ReactNode,
} from 'react'
import { menuItemClass, menuPopupClass } from './popup.js'
import { fitTabs } from './tabs-fit.js'
import { useThemeScopeElement } from './ThemeScope.js'

export interface TabItem {
  id: string
  label: string
  /**
   * Dims the tab. It takes no focus and no press, and the arrow keys skip it.
   */
  disabled?: boolean
  /**
   * Shows after the label, inside the tab. Its text is a part of the name of the tab.
   */
  after?: ReactNode
  /**
   * Stays in the tab list when tabs do not fit. Only with `more`.
   */
  keep?: boolean
  /**
   * Gives the tab a button with the accessible name `label`, and the key `Delete`. The button is after the tab, outside
   * the tab list. After the item leaves, the tab at its place has the focus, and is selected when the closed tab was.
   */
  close?: { label: string; onClose: () => void }
}

export interface TabsProps {
  /**
   * The name of the tab list.
   */
  label: string
  items: readonly TabItem[]
  /**
   * The id of the selected item.
   */
  selected: string
  onSelect: (id: string) => void
  /**
   * The panel of the selected tab. Not used with `panels`.
   */
  children?: ReactNode
  /**
   * One panel for each item. Each panel stays mounted, and each panel of a tab that is not selected is hidden.
   */
  panels?: Readonly<Record<string, ReactNode>>
  /**
   * Takes the height of the container. Each panel scrolls by itself. Only with `panels`.
   */
  fill?: boolean
  /**
   * The label of the menu button of the tabs that do not fit. With no value, each tab is in the tab list.
   */
  more?: string
}

const tabClass = [
  '-mb-px border-b-2 px-3 py-1.5 text-ui font-medium',
  'st-focus-visible:outline-2 st-focus-visible:outline-offset-2 st-focus-visible:outline-maker-text',
].join(' ')

const restClass = 'border-transparent text-fg-muted st-hover:text-fg'

const closeClass = [
  '-mb-px -ms-1 border-b-2 px-1.5 py-1.5 text-ui font-medium text-fg-muted',
  'st-focus-visible:outline-2 st-focus-visible:outline-offset-2 st-focus-visible:outline-maker-text',
].join(' ')

const closeMark = <span aria-hidden='true'>×</span>

/**
 * The item that the person closed, and the tab at its place.
 */
interface Closing {
  id: string
  target: string | undefined
}

/**
 * Gives the focus to the tab at the place of a closed item, after the item leaves.
 */
const useCloseFocus = (
  items: readonly TabItem[],
  selected: string,
  onSelect: (id: string) => void,
  tabOf: (id: string) => HTMLElement | undefined,
) => {
  const closing = useRef<Closing>(undefined)
  useLayoutEffect(() => {
    const pending = closing.current
    if (pending === undefined) {
      return
    }
    closing.current = undefined
    if (!items.some((item) => item.id === pending.id) && pending.target !== undefined) {
      // A tab that went into the menu has no element: the selected tab takes the focus.
      ;(tabOf(pending.target) ?? tabOf(selected))?.focus()
    }
  })

  return (id: string) => {
    const index = items.findIndex((item) => item.id === id)
    const target = items.at(index + 1 < items.length ? index + 1 : index - 1)?.id
    closing.current = { id, target }
    items[index].close?.onClose()
    if (id === selected && target !== undefined) {
      onSelect(target)
    }
  }
}

const contentOf = (item: TabItem) =>
  item.after === undefined ?
    item.label
  : <span className='inline-flex flex-wrap items-center gap-1.5'>
      {item.label}
      {item.after}
    </span>

const moreContentOf = (label: string) => (
  <span className='inline-flex items-center gap-1.5'>
    {label}
    <span aria-hidden='true' className='size-[6px] -translate-y-[2px] rotate-45 border-r-[1.5px] border-b-[1.5px]' />
  </span>
)

interface Sizes {
  available: number
  moreWidth: number
  /**
   * The width of each item, in the order of the items. Each width holds one gap of the row.
   */
  widths: readonly number[]
}

const sameSizes = (a: Sizes | undefined, b: Sizes) =>
  a?.available === b.available &&
  a.moreWidth === b.moreWidth &&
  a.widths.length === b.widths.length &&
  a.widths.every((width, index) => width === b.widths[index])

/**
 * Measures the row and the copies of the buttons: one for each item, then the button of the menu.
 */
const useSizes = (enabled: boolean) => {
  const rowRef = useRef<HTMLDivElement>(null)
  const copiesRef = useRef<HTMLDivElement>(null)
  const [sizes, setSizes] = useState<Sizes>()

  const measure = useCallback(() => {
    const row = rowRef.current
    const copies = copiesRef.current
    if (!row || !copies) {
      return
    }
    const width = row.getBoundingClientRect().width
    // A hidden row has no width, so it gets no gaps: each tab then shows.
    const gap = width > 0 ? Number.parseFloat(getComputedStyle(copies).columnGap) || 0 : 0
    const widths = Array.from(copies.children, (copy) => copy.getBoundingClientRect().width + gap)
    const moreWidth = widths.pop() ?? 0
    const next = { available: width + gap, moreWidth, widths }
    setSizes((previous) => (sameSizes(previous, next) ? previous : next))
  }, [])

  useLayoutEffect(measure)

  useEffect(() => {
    const row = rowRef.current
    const copies = copiesRef.current
    if (!enabled || !row || !copies || typeof ResizeObserver === 'undefined') {
      return
    }
    const observer = new ResizeObserver(measure)
    observer.observe(row)
    observer.observe(copies)
    return () => {
      observer.disconnect()
    }
  }, [enabled, measure])

  return { rowRef, copiesRef, sizes }
}

interface MoreMenuProps {
  label: string
  items: readonly TabItem[]
  onSelect: (id: string) => void
  /**
   * The tab of an ID, when it is in the tab list.
   */
  tabOf: (id: string) => HTMLElement | undefined
  /**
   * The place of the button in a row that orders its parts.
   */
  order?: number
}

/**
 * The button of the tabs that do not fit, and its menu. The menu is drawn in the nearest theme scope.
 */
const MoreMenu = ({ label, items, onSelect, tabOf, order }: MoreMenuProps) => {
  const scope = useThemeScopeElement()
  const chosenRef = useRef<string>(undefined)

  const focusChosen = useCallback(() => {
    requestAnimationFrame(() => {
      const chosen = chosenRef.current
      chosenRef.current = undefined
      if (chosen !== undefined) {
        tabOf(chosen)?.focus()
      }
    })
  }, [tabOf])

  // A choice that leaves no tab for the menu unmounts it before the menu closes.
  useEffect(() => focusChosen, [focusChosen])

  return (
    <BaseMenu.Root
      modal={false}
      onOpenChange={(open) => {
        if (open) {
          chosenRef.current = undefined
        }
      }}
      onOpenChangeComplete={(open) => {
        if (!open) {
          focusChosen()
        }
      }}
    >
      <BaseMenu.Trigger
        className={`${tabClass} ${restClass} cursor-pointer`}
        style={order === undefined ? undefined : { order }}
      >
        {moreContentOf(label)}
      </BaseMenu.Trigger>
      <BaseMenu.Portal container={scope ?? undefined}>
        <BaseMenu.Positioner side='bottom' align='end' sideOffset={4} className='z-10 outline-0'>
          <BaseMenu.Popup className={menuPopupClass} finalFocus={() => chosenRef.current === undefined}>
            {items.map((item) => (
              <BaseMenu.Item
                key={item.id}
                label={item.label}
                disabled={item.disabled}
                className={menuItemClass}
                onClick={() => {
                  chosenRef.current = item.id
                  onSelect(item.id)
                }}
              >
                {contentOf(item)}
              </BaseMenu.Item>
            ))}
          </BaseMenu.Popup>
        </BaseMenu.Positioner>
      </BaseMenu.Portal>
    </BaseMenu.Root>
  )
}

/**
 * A tab list and the panel of the selected tab. With no `panels`, only the panel of the selected tab renders. With
 * `panels`, each panel renders, and each tab has `aria-controls` of its own panel.
 *
 * Left and Right move the focus to the previous and the next enabled tab and select it. They wrap at the ends. Home and
 * End move to the first and the last enabled tab. Only the selected tab is in the focus order.
 *
 * With `more`, the tabs that do not fit in the width go into a menu button after the tab list, and the keys move only
 * among the tabs in the tab list.
 */
export const Tabs = ({ label, items, selected, onSelect, children, panels, fill, more }: TabsProps) => {
  const base = useId()
  const refs = useRef(new Map<string, HTMLButtonElement>())
  const tabId = (id: string) => `${base}-tab-${id}`
  const panelId = (id: string) => (panels ? `${base}-panel-${id}` : `${base}-panel`)
  const hasMore = more !== undefined
  const filled = fill === true && panels !== undefined
  const { rowRef, copiesRef, sizes } = useSizes(hasMore)
  const tabOf = useCallback((id: string) => refs.current.get(id), [])
  const close = useCloseFocus(items, selected, onSelect, tabOf)
  const hasClose = items.some((item) => item.close !== undefined)
  // The structure stays after the last closable item leaves, so that React keeps the tabs and their focus.
  const [closable, setClosable] = useState(hasClose)
  if (hasClose && !closable) {
    setClosable(true)
  }
  // The tabs and the close buttons are in two groups; the order of the row puts each button after its tab.
  const orderOf = (id: string) => (closable ? { order: 2 * items.findIndex((item) => item.id === id) } : undefined)

  const ids = items.map((item) => item.id)
  const shownIds = new Set(
    hasMore && sizes ?
      fitTabs({
        ids,
        widths: new Map(ids.map((id, index) => [id, sizes.widths[index] ?? 0])),
        moreWidth: sizes.moreWidth,
        available: sizes.available,
        keep: new Set([...items.filter((item) => item.keep).map((item) => item.id), selected]),
      })
    : ids,
  )
  const shown = items.filter((item) => shownIds.has(item.id))
  const hidden = items.filter((item) => !shownIds.has(item.id))

  const move = (event: KeyboardEvent<HTMLButtonElement>, from: string) => {
    const enabled = shown.filter((item) => !item.disabled)
    const index = enabled.findIndex((item) => item.id === from)
    let target: TabItem
    if (event.key === 'Delete') {
      if (items.find((item) => item.id === from)?.close) {
        event.preventDefault()
        close(from)
      }
      return
    } else if (event.key === 'ArrowRight') {
      target = enabled[(index + 1) % enabled.length]
    } else if (event.key === 'ArrowLeft') {
      target = enabled[(index - 1 + enabled.length) % enabled.length]
    } else if (event.key === 'Home') {
      target = enabled[0]
    } else if (event.key === 'End') {
      target = enabled[enabled.length - 1]
    } else {
      return
    }
    event.preventDefault()
    refs.current.get(target.id)?.focus()
    onSelect(target.id)
  }

  const panelClass = filled ? 'min-h-0 flex-1 overflow-auto pt-3' : 'pt-3'
  const rowClass = `flex gap-1 border-b border-line${filled ? ' shrink-0' : ''}`
  // The scroll area has 4 pixels of padding and the same negative margin, so the focus ring of a tab is not clipped. The inner row keeps the border.
  const scrollAreaClass = `relative -my-1 min-w-0 overflow-x-auto py-1${filled ? ' shrink-0' : ''}`
  const scrollRowClass = 'flex w-max min-w-full gap-1 border-b border-line'

  const inRow = hasMore || closable
  const tabList = (
    <div
      role='tablist'
      aria-label={label}
      className={
        closable ? 'contents'
        : hasMore ?
          'flex gap-1'
        : rowClass
      }
    >
      {shown.map((item) => {
        const isSelected = item.id === selected
        return (
          <button
            key={item.id}
            ref={(element) => {
              if (element) {
                refs.current.set(item.id, element)
              } else {
                refs.current.delete(item.id)
              }
            }}
            type='button'
            role='tab'
            id={tabId(item.id)}
            aria-selected={isSelected}
            aria-controls={panels || isSelected ? panelId(item.id) : undefined}
            tabIndex={isSelected ? 0 : -1}
            style={orderOf(item.id)}
            disabled={item.disabled}
            onClick={() => {
              onSelect(item.id)
            }}
            onKeyDown={(event) => {
              move(event, item.id)
            }}
            className={`${tabClass} ${
              isSelected ? 'border-accent-text text-fg'
              : item.disabled ? 'border-transparent text-fg-muted'
              : restClass
            } ${item.disabled ? 'cursor-not-allowed opacity-50' : 'cursor-pointer'}`}
          >
            {contentOf(item)}
          </button>
        )
      })}
    </div>
  )

  return (
    <div
      className={[filled ? 'flex h-full min-h-0 flex-col' : '', hasMore ? 'min-w-0' : ''].join(' ').trim() || undefined}
    >
      {inRow ?
        <div ref={rowRef} className={hasMore ? scrollAreaClass : `relative ${rowClass}`}>
          <div className={hasMore ? scrollRowClass : 'contents'}>
            {tabList}
            {shown.map((item) =>
              item.close === undefined ?
                null
              : <button
                  key={item.id}
                  type='button'
                  aria-label={item.close.label}
                  tabIndex={item.id === selected ? 0 : -1}
                  style={{ order: (orderOf(item.id)?.order ?? 0) + 1 }}
                  onClick={() => {
                    close(item.id)
                  }}
                  className={`${closeClass} cursor-pointer st-hover:text-fg ${item.id === selected ? 'border-accent-text' : 'border-transparent'}`}
                >
                  {closeMark}
                </button>,
            )}
            {hidden.length > 0 && more !== undefined && (
              <MoreMenu
                label={more}
                items={hidden}
                onSelect={onSelect}
                tabOf={tabOf}
                order={closable ? 2 * items.length : undefined}
              />
            )}
          </div>
          {hasMore && (
            <div aria-hidden='true' className='invisible absolute inset-x-0 top-0 h-0 overflow-hidden'>
              <div ref={copiesRef} className='flex w-max gap-1'>
                {items.map((item) => (
                  <button key={item.id} type='button' tabIndex={-1} className={`${tabClass} border-transparent`}>
                    {contentOf(item)}
                    {item.close && <span className='-me-3 px-1.5'>{closeMark}</span>}
                  </button>
                ))}
                <button type='button' tabIndex={-1} className={`${tabClass} border-transparent`}>
                  {moreContentOf(more)}
                </button>
              </div>
            </div>
          )}
        </div>
      : tabList}
      {panels ?
        items.map((item) => (
          <div
            key={item.id}
            role='tabpanel'
            id={panelId(item.id)}
            aria-labelledby={tabId(item.id)}
            hidden={item.id !== selected}
            tabIndex={filled ? 0 : undefined}
            className={panelClass}
          >
            {panels[item.id]}
          </div>
        ))
      : <div role='tabpanel' id={panelId(selected)} aria-labelledby={tabId(selected)} className={panelClass}>
          {children}
        </div>
      }
    </div>
  )
}
