import { useId, useRef, type KeyboardEvent, type ReactNode } from 'react'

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
}

const tabClass = [
  '-mb-px border-b-2 px-3 py-1.5 text-ui font-medium',
  'st-focus-visible:outline-2 st-focus-visible:outline-offset-2 st-focus-visible:outline-maker-text',
].join(' ')

/**
 * A tab list and the panel of the selected tab. With no `panels`, only the panel of the selected tab renders. With
 * `panels`, each panel renders, and each tab has `aria-controls` of its own panel.
 *
 * Left and Right move the focus to the previous and the next enabled tab and select it. They wrap at the ends. Home and
 * End move to the first and the last enabled tab. Only the selected tab is in the focus order.
 */
export const Tabs = ({ label, items, selected, onSelect, children, panels }: TabsProps) => {
  const base = useId()
  const refs = useRef(new Map<string, HTMLButtonElement>())
  const tabId = (id: string) => `${base}-tab-${id}`
  const panelId = (id: string) => (panels ? `${base}-panel-${id}` : `${base}-panel`)

  const move = (event: KeyboardEvent<HTMLButtonElement>, from: string) => {
    const enabled = items.filter((item) => !item.disabled)
    const index = enabled.findIndex((item) => item.id === from)
    let target: TabItem
    if (event.key === 'ArrowRight') {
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

  return (
    <div>
      <div role='tablist' aria-label={label} className='flex gap-1 border-b border-line'>
        {items.map((item) => {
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
                : 'border-transparent text-fg-muted st-hover:text-fg'
              } ${item.disabled ? 'cursor-not-allowed opacity-50' : 'cursor-pointer'}`}
            >
              {item.after === undefined ?
                item.label
              : <span className='inline-flex flex-wrap items-center gap-1.5'>
                  {item.label}
                  {item.after}
                </span>
              }
            </button>
          )
        })}
      </div>
      {panels ?
        items.map((item) => (
          <div
            key={item.id}
            role='tabpanel'
            id={panelId(item.id)}
            aria-labelledby={tabId(item.id)}
            hidden={item.id !== selected}
            className='pt-3'
          >
            {panels[item.id]}
          </div>
        ))
      : <div role='tabpanel' id={panelId(selected)} aria-labelledby={tabId(selected)} className='pt-3'>
          {children}
        </div>
      }
    </div>
  )
}
