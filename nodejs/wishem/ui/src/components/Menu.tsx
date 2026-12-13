import { Menu as BaseMenu } from '@base-ui/react/menu'
import { useCallback, useEffect, useRef, useState, type KeyboardEvent, type MouseEvent, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { itemDisabledClass, itemHighlightClass, popupClass } from './popup.js'
import { useThemeScopeElement } from './ThemeScope.js'

export interface MenuItem {
  id: string
  label: string
  /**
   * Dims the item. A person cannot choose it, and the arrow keys and type-ahead skip it.
   */
  disabled?: boolean
  /**
   * The key of the same action outside the menu, for example `F2`. Shown at the end; also `aria-keyshortcuts`.
   */
  shortcut?: string
}

/**
 * The props that the caller spreads on the target element.
 */
export interface MenuTarget {
  ref: (element: HTMLElement | null) => void
  onContextMenu: (event: MouseEvent<HTMLElement>) => void
  onKeyDown: (event: KeyboardEvent<HTMLElement>) => void
}

export interface MenuProps {
  /**
   * The accessible name of the menu.
   */
  label: string
  items: readonly MenuItem[]
  /**
   * Told the ID of the chosen item, after the menu closes and the focus is back.
   */
  onSelect: (id: string) => void
  /**
   * The menu does not open, and the menu of the web browser stays.
   */
  disabled?: boolean
  /**
   * Holds the menu open below the target with no interaction, for the style guide.
   */
  open?: boolean
  children: (target: MenuTarget) => ReactNode
}

type Anchor = { kind: 'point'; x: number; y: number } | { kind: 'target' }

const isTextControl = (element: EventTarget | null) =>
  element instanceof HTMLElement &&
  (element instanceof HTMLInputElement || element instanceof HTMLTextAreaElement || element.isContentEditable)

const isMenuKey = (event: KeyboardEvent) =>
  event.key === 'ContextMenu' ||
  (event.key === 'F10' && event.shiftKey && !event.ctrlKey && !event.altKey && !event.metaKey)

const itemClass = [
  'flex cursor-default items-baseline rounded-sm px-2 py-[5px] break-words outline-0 select-none',
  itemHighlightClass,
  'not-data-disabled:st-hover:bg-[color-mix(in_srgb,var(--fg)_9%,transparent)]',
  itemDisabledClass,
].join(' ')

const TYPE_AHEAD_RESET_MS = 500

/**
 * Moves the focus over the items that are not disabled, as Base UI keeps a disabled item in the arrow order.
 */
const moveByArrow = (event: KeyboardEvent<HTMLElement>) => {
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

/**
 * Keeps each key of the open menu from the React ancestors of the menu, except Tab.
 */
const keepKeys = (event: KeyboardEvent<HTMLElement>) => {
  if (event.key !== 'Tab') {
    event.stopPropagation()
  }
}

const isTypeAheadKey = (event: KeyboardEvent, typed: string) =>
  event.key.length === 1 && !(event.key === ' ' && typed === '') && !event.ctrlKey && !event.altKey && !event.metaKey

/**
 * Returns the index of the item to focus for the typed text, or -1. The search runs over the enabled items, with a wrap.
 */
const findTypeAhead = (labels: readonly string[], current: number, typed: string) => {
  const repeated = typed.length > 1 && typed.split('').every((character) => character === typed[0])
  const query = repeated ? typed.slice(0, 1) : typed
  const start =
    current === -1 ? 0
    : typed.length === 1 || repeated ? current + 1
    : current
  for (let offset = 0; offset < labels.length; offset++) {
    const index = (start + offset) % labels.length
    if (labels[index].startsWith(query)) {
      return index
    }
  }
  return -1
}

const menuPopupClass = `max-w-[min(320px,calc(100vw-16px))] min-w-[160px] ${popupClass}`

/**
 * A menu of actions for one target, such as a row of a list. A right click, Shift+F10, or the menu key on
 * the target opens it. The caller spreads the `MenuTarget` on its own element, so the menu adds no element
 * beside the target: the parent of the target can be a list that permits only its items.
 * A caller with its own `onKeyDown` calls `target.onKeyDown(event)` first, and acts only when
 * `event.defaultPrevented` is false. The menu is drawn in the nearest theme scope.
 * A key in the open menu does not reach an ancestor of the menu, except Tab.
 */
export const Menu = ({ label, items, onSelect, disabled, open: forcedOpen, children }: MenuProps) => {
  const scope = useThemeScopeElement()
  const [opened, setOpened] = useState(false)
  const [anchor, setAnchor] = useState<Anchor>({ kind: 'target' })
  const [targetElement, setTargetElement] = useState<HTMLElement | null>(null)
  const returnRef = useRef<Element | null>(null)
  const closeReasonRef = useRef<string>('')
  const openReasonRef = useRef<'pointer' | 'keyboard'>('pointer')
  const pendingRef = useRef<string | null>(null)
  const typedRef = useRef('')
  const typedTimerRef = useRef<ReturnType<typeof setTimeout> | undefined>(undefined)
  const isOpen = forcedOpen === true || opened

  const clearTyped = () => {
    clearTimeout(typedTimerRef.current)
    typedTimerRef.current = undefined
    typedRef.current = ''
  }

  useEffect(
    () => () => {
      clearTimeout(typedTimerRef.current)
    },
    [],
  )

  /**
   * Type-ahead over the enabled items, then the arrow keys. It stops the event, so Base UI does not run its own.
   */
  const moveOverEnabled = (event: KeyboardEvent<HTMLElement>) => {
    if (!isTypeAheadKey(event, typedRef.current)) {
      moveByArrow(event)
      return
    }
    const enabled = Array.from(
      event.currentTarget.querySelectorAll<HTMLElement>('[role="menuitem"]:not([data-disabled])'),
    )
    const labels = items.filter((item) => item.disabled !== true).map((item) => item.label.toLowerCase())
    const typed = typedRef.current + event.key.toLowerCase()
    const index = findTypeAhead(labels, enabled.indexOf(document.activeElement as HTMLElement), typed)
    event.preventDefault()
    event.stopPropagation()
    if (index === -1) {
      clearTyped()
      return
    }
    typedRef.current = typed
    clearTimeout(typedTimerRef.current)
    typedTimerRef.current = setTimeout(clearTyped, TYPE_AHEAD_RESET_MS)
    enabled[index]?.focus()
  }

  const ref = useCallback((element: HTMLElement | null) => {
    setTargetElement(element)
  }, [])

  /**
   * Returns true when the event is for the menu. It then prevents the event.
   */
  const accept = (event: { target: EventTarget | null; preventDefault: () => void }) => {
    if (isTextControl(event.target) || disabled === true || items.length === 0) {
      return false
    }
    event.preventDefault()
    return true
  }

  const openAt = (next: Anchor, reason: 'pointer' | 'keyboard') => {
    if (isOpen) {
      return
    }
    returnRef.current = document.activeElement
    openReasonRef.current = reason
    setAnchor(next)
    setOpened(true)
  }

  const onContextMenu = (event: MouseEvent<HTMLElement>) => {
    if (accept(event)) {
      openAt({ kind: 'point', x: event.clientX, y: event.clientY }, 'pointer')
    }
  }

  const onKeyDown = (event: KeyboardEvent<HTMLElement>) => {
    if (isMenuKey(event) && accept(event)) {
      openAt({ kind: 'target' }, 'keyboard')
    }
  }

  const positionerAnchor =
    anchor.kind === 'point' && forcedOpen !== true ?
      { getBoundingClientRect: () => DOMRect.fromRect({ x: anchor.x, y: anchor.y, width: 0, height: 0 }) }
    : targetElement
  const atPoint = anchor.kind === 'point' && forcedOpen !== true

  const focusFirstItem = useCallback(
    (popup: HTMLElement | null) => {
      if (popup !== null && openReasonRef.current === 'keyboard' && forcedOpen !== true) {
        requestAnimationFrame(() => {
          popup.querySelector<HTMLElement>('[role="menuitem"]:not([data-disabled])')?.focus({ preventScroll: true })
        })
      }
    },
    [forcedOpen],
  )

  return (
    <>
      {children({ ref, onContextMenu, onKeyDown })}
      <BaseMenu.Root
        open={isOpen}
        modal={false}
        onOpenChange={(next, details) => {
          if (!next) {
            closeReasonRef.current = details.reason
            clearTyped()
          }
          setOpened(next)
        }}
        onOpenChangeComplete={(next) => {
          if (!next) {
            requestAnimationFrame(() => {
              const id = pendingRef.current
              pendingRef.current = null
              if (id !== null) {
                onSelect(id)
              }
            })
          }
        }}
      >
        {/* Base UI puts its own elements at the place of the portal: keep them out of the parent of the target. */}
        {targetElement &&
          createPortal(
            <BaseMenu.Portal container={scope ?? undefined}>
              <BaseMenu.Positioner
                anchor={positionerAnchor}
                side='bottom'
                align='start'
                sideOffset={atPoint ? 0 : 4}
                className='z-10 outline-0'
              >
                <BaseMenu.Popup
                  ref={focusFirstItem}
                  aria-label={label}
                  onKeyDownCapture={moveOverEnabled}
                  onKeyDown={keepKeys}
                  className={menuPopupClass}
                  finalFocus={() => {
                    const reason = closeReasonRef.current
                    if (reason === 'escape-key' || reason === 'item-press') {
                      const back = returnRef.current
                      return back instanceof HTMLElement && back.isConnected ? back : true
                    }
                    return false
                  }}
                >
                  {items.map((item) => (
                    <BaseMenu.Item
                      key={item.id}
                      label={item.label}
                      disabled={item.disabled}
                      aria-keyshortcuts={item.shortcut}
                      className={itemClass}
                      onClick={() => {
                        pendingRef.current = item.id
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
            </BaseMenu.Portal>,
            scope ?? targetElement.ownerDocument.body,
          )}
      </BaseMenu.Root>
    </>
  )
}
