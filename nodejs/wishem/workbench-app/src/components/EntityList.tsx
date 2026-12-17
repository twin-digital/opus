import { useEffect, useRef, useState, type KeyboardEvent, type RefObject, type Ref } from 'react'
import type { Id } from '@thrashplay/wishem-core'
import { Badge, Button, Menu, ZeroState, type MenuItem } from '@thrashplay/wishem-ui'
import type { ChangeOutcome } from './FieldRow.js'
import { ListFilter } from './ListFilter.js'
import type { MarkSeverity } from './problem-place.js'
import { matchesFilter } from './list-filter.js'
import { FAILED, useStructureAction, type InitialAction } from './use-structure-action.js'

export interface EntityListItem {
  id: Id
  name: string
  /**
   * The stored name, or `undefined`. The text box of the rename starts with it.
   */
  storedName?: string
  shortId: string
  /**
   * With `false`, the item shows the badge `Disabled`.
   */
  enabled: boolean
  /**
   * The highest severity of the problems of the entity. The item shows the badge `Error` or `Warning` before `Script error`.
   */
  problem?: MarkSeverity
  /**
   * With `true`, the item shows the badge `Script error`.
   */
  scriptError?: boolean
  /**
   * With `true`, the item shows the badge `Script waits`.
   */
  scriptWaits?: boolean
  /**
   * The texts that the filter looks in. Default: the name and the ID.
   */
  terms?: readonly string[]
}

/**
 * The actions of a row. Each one acts on the entity with the ID.
 */
export interface EntityListActions {
  duplicate: (id: Id) => void
  remove: (id: Id) => void
  addComponent: (id: Id) => void
}

export interface EntityListProps {
  items: readonly EntityListItem[]
  selected?: Id
  onSelect: (id: Id) => void
  /**
   * Makes and sends a new entity. With no value, the button `Create entity` is disabled.
   */
  onCreate?: () => Promise<ChangeOutcome>
  /**
   * The first state of the button `Create entity`, for the style guide.
   */
  initialCreate?: InitialAction
  /**
   * The ref of the filter box, for a key that moves the focus to it.
   */
  filterRef?: Ref<HTMLInputElement>
  /**
   * Each render, the IDs of the rows that the filter shows, in order.
   */
  shownRef?: RefObject<readonly Id[]>
  /**
   * The first text of the filter, for the style guide and the tests.
   */
  initialFilter?: string
  /**
   * The actions of a row. With no value, a row has no action.
   */
  actions?: EntityListActions
  /**
   * The text of the alert of a refused duplicate. Its place is the place of the alert of `Create entity`.
   */
  duplicateError?: string
  /**
   * Holds the menu of this row open, for the style guide.
   */
  menuOpen?: Id
  /**
   * Sends the name of an entity. With no value, F2 and a double click do nothing.
   */
  onRename?: (id: Id, name: string) => Promise<ChangeOutcome>
  /**
   * The first rename state, for the style guide.
   */
  initialRename?: { entity: Id; state: 'edit' | 'saving' | 'not-saved'; draft: string; reason?: string }
}

type RenamePhase = 'edit' | 'saving' | 'not-saved'

interface Rename {
  entity: Id
  phase: RenamePhase
  draft: string
  reason: string
}

const menuItems: readonly MenuItem[] = [
  { id: 'duplicate', label: 'Duplicate', shortcut: 'Ctrl+D' },
  { id: 'remove', label: 'Remove', shortcut: 'Delete' },
  { id: 'add-component', label: 'Add component' },
]

const isDuplicateKey = (event: KeyboardEvent) =>
  event.ctrlKey && !event.altKey && !event.metaKey && event.key.toLowerCase() === 'd'

const label = 'font-mono text-label font-medium text-fg-muted uppercase'

/**
 * A list of buttons, one for each entity, the button `Create entity`, and a filter box. The filter keeps each item whose terms hold the text. The selected item has `aria-current`. Each button has `data-entity-row` with the ID. The spans with `data-entity-name` and `data-entity-id` hold the label and the short ID.
 *
 * With `onRename`, F2 on a row or a double click changes the row to a text box with the stored name. Enter or a blur sends the name, and Escape closes the box. A key in the box does not reach the keys of the list.
 *
 * Each row has a menu (`Duplicate`, `Remove`, `Add component`) that a right click, Shift+F10, or the menu key opens. With the focus on a row, ArrowDown, ArrowUp, Home, and End select and focus a row, Delete removes, and Ctrl+D duplicates. With no `actions`, the menu does not open, and Delete and Ctrl+D do nothing.
 */
export const EntityList = ({
  items,
  selected,
  onSelect,
  onCreate,
  initialCreate,
  filterRef,
  shownRef,
  initialFilter = '',
  actions,
  duplicateError,
  menuOpen,
  onRename,
  initialRename,
}: EntityListProps) => {
  const [filter, setFilter] = useState(initialFilter)
  const action = useStructureAction('The entity is not created.', onCreate, initialCreate)
  const button = (
    <Button variant='maker' data-create-entity disabled={!onCreate} loading={action.pending} onClick={action.run}>
      Create entity
    </Button>
  )
  const alertText = action.error ?? duplicateError
  const alert = alertText !== undefined && (
    <p role='alert' className='px-4 pb-2 text-ui break-words text-danger-text'>
      {alertText}
    </p>
  )
  const [rename, setRename] = useState<Rename | undefined>(
    initialRename && {
      entity: initialRename.entity,
      phase: initialRename.state,
      draft: initialRename.draft,
      reason: initialRename.reason ?? '',
    },
  )
  const phaseRef = useRef<RenamePhase | 'read'>(initialRename?.state ?? 'read')
  const mounted = useRef(true)
  const focusBox = useRef(false)
  const focusRow = useRef<Id>(undefined)

  useEffect(() => {
    mounted.current = true
    return () => {
      mounted.current = false
    }
  }, [])

  useEffect(() => {
    if (focusBox.current && rename) {
      focusBox.current = false
      const input = document.querySelector<HTMLInputElement>('[data-entity-name-box]')
      input?.focus()
      input?.select()
    }
    if (focusRow.current !== undefined && !rename) {
      document.querySelector<HTMLElement>(`[data-entity-row="${CSS.escape(focusRow.current)}"]`)?.focus()
      focusRow.current = undefined
    }
  })

  const open = (item: EntityListItem) => {
    if (!onRename) {
      return
    }
    phaseRef.current = 'edit'
    focusBox.current = true
    setRename({ entity: item.id, phase: 'edit', draft: item.storedName ?? '', reason: '' })
  }

  const close = (refocus: boolean, id: Id) => {
    phaseRef.current = 'read'
    focusRow.current = refocus ? id : undefined
    setRename(undefined)
  }

  const commit = (refocus: boolean) => {
    if (!onRename || !rename || (phaseRef.current !== 'edit' && phaseRef.current !== 'not-saved')) {
      return
    }
    const id = rename.entity
    const text = rename.draft.trim()
    const stored = items.find((item) => item.id === id)?.storedName ?? ''
    if (text === stored) {
      close(refocus, id)
      return
    }
    phaseRef.current = 'saving'
    setRename({ ...rename, phase: 'saving', reason: '' })
    const fail = (reason: string) => {
      if (mounted.current) {
        phaseRef.current = 'not-saved'
        setRename((current) => current && { ...current, phase: 'not-saved', reason })
      }
    }
    let sent: Promise<ChangeOutcome>
    try {
      sent = onRename(id, text)
    } catch (thrown) {
      console.error(thrown)
      fail(FAILED)
      return
    }
    void sent.then(
      (outcome) => {
        if (!mounted.current) {
          return
        }
        if (outcome.saved) {
          close(refocus, id)
        } else {
          fail(outcome.reason)
        }
      },
      (thrown: unknown) => {
        console.error(thrown)
        fail(FAILED)
      },
    )
  }

  const onBoxKey = (event: KeyboardEvent<HTMLInputElement>) => {
    event.stopPropagation()
    if (event.key === 'Enter' && !event.nativeEvent.isComposing) {
      event.preventDefault()
      commit(true)
    } else if (event.key === 'Escape' && phaseRef.current !== 'saving' && rename) {
      event.preventDefault()
      close(true, rename.entity)
    }
  }

  const filtering = filter.trim() !== ''
  const shown = items.filter((item) => matchesFilter(filter, item.terms ?? [item.name, item.id]))
  useEffect(() => {
    if (shownRef) {
      shownRef.current = shown.map(({ id }) => id)
    }
  })

  const moveTo = (id: Id) => {
    onSelect(id)
    document.querySelector<HTMLElement>(`[data-entity-row="${CSS.escape(id)}"]`)?.focus()
  }

  const onRowKey = (event: KeyboardEvent<HTMLElement>, index: number) => {
    const id = shown[index].id
    const target =
      event.key === 'ArrowDown' ? index + 1
      : event.key === 'ArrowUp' ? index - 1
      : event.key === 'Home' ? 0
      : event.key === 'End' ? shown.length - 1
      : undefined
    if (target !== undefined) {
      event.preventDefault()
      if (target !== index && target >= 0 && target < shown.length) {
        moveTo(shown[target].id)
      }
    } else if (event.key === 'F2' && onRename) {
      event.preventDefault()
      open(shown[index])
    } else if (event.key === 'Delete' && actions) {
      onSelect(id)
      actions.remove(id)
    } else if (isDuplicateKey(event) && actions) {
      event.preventDefault()
      onSelect(id)
      actions.duplicate(id)
    }
  }

  const choose = (id: Id, item: string) => {
    if (actions === undefined) {
      return
    }
    if (item === 'duplicate') {
      actions.duplicate(id)
    } else if (item === 'remove') {
      actions.remove(id)
    } else {
      actions.addComponent(id)
    }
  }
  return (
    <nav aria-label='Entities' tabIndex={-1} className='min-w-0 focus:outline-none'>
      {items.length === 0 ?
        <div className='grid justify-items-center gap-3 px-4 py-6'>
          <ZeroState label='Entities' message='No entities yet.' />
          {button}
          {alert}
        </div>
      : <>
          <div className='flex flex-wrap items-center gap-x-2 gap-y-1 px-4 py-2'>
            <span className={label}>Entities</span>
            <span className={label}>{filtering ? `${shown.length} of ${items.length}` : items.length}</span>
            <span className='ms-auto'>{button}</span>
          </div>
          {alert}
          <ListFilter
            label='Filter entities'
            value={filter}
            onChange={setFilter}
            status={filtering ? `${shown.length} of ${items.length} entities shown` : ''}
            inputRef={filterRef}
          />
          {shown.length === 0 ?
            <p className='px-4 py-2 text-small text-fg-muted'>No entity matches the filter.</p>
          : <ul>
              {shown.map((item, index) => {
                const current = item.id === selected
                if (rename?.entity === item.id) {
                  return (
                    <li key={item.id}>
                      <div
                        className={`grid gap-1 border-s-2 px-4 py-2 ${current ? 'border-accent' : 'border-transparent'}`}
                      >
                        <span className='flex items-center gap-2'>
                          <input
                            type='text'
                            data-entity-name-box
                            aria-label={`Name of ${item.name}`}
                            placeholder={item.name}
                            value={rename.draft}
                            readOnly={rename.phase === 'saving'}
                            aria-busy={rename.phase === 'saving' ? true : undefined}
                            onChange={(event) => {
                              setRename({ ...rename, draft: event.target.value })
                            }}
                            onKeyDown={onBoxKey}
                            onBlur={() => {
                              if (phaseRef.current === 'edit') {
                                commit(false)
                              }
                            }}
                            className='min-w-0 flex-1 rounded-sm border border-control-border bg-surface px-2 py-1 text-control text-fg caret-maker focus-visible:outline-2 focus-visible:outline-accent'
                          />
                          {rename.phase === 'saving' && <span className={label}>Saving</span>}
                        </span>
                        <span data-entity-id className={label}>
                          {item.shortId}
                        </span>
                        {rename.phase === 'not-saved' && (
                          <p role='alert' className='text-ui break-words text-danger-text'>
                            The name is not saved. {rename.reason}
                          </p>
                        )}
                      </div>
                    </li>
                  )
                }
                return (
                  <li key={item.id}>
                    <Menu
                      label={`Actions of ${item.name} ${item.shortId}`}
                      items={menuItems}
                      disabled={!actions}
                      open={menuOpen === item.id}
                      onSelect={(choice) => {
                        choose(item.id, choice)
                      }}
                    >
                      {(target) => (
                        <button
                          type='button'
                          ref={target.ref}
                          data-entity-row={item.id}
                          aria-current={current ? 'true' : undefined}
                          onClick={() => {
                            onSelect(item.id)
                          }}
                          onDoubleClick={() => {
                            open(item)
                          }}
                          onContextMenu={(event) => {
                            target.onContextMenu(event)
                            if (event.defaultPrevented) {
                              onSelect(item.id)
                            }
                          }}
                          onKeyDown={(event) => {
                            target.onKeyDown(event)
                            if (event.defaultPrevented) {
                              onSelect(item.id)
                              return
                            }
                            onRowKey(event, index)
                          }}
                          className={`grid w-full gap-0.5 border-s-2 px-4 py-2 text-start hover:bg-ground focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-accent ${current ? 'border-accent' : 'border-transparent'}`}
                        >
                          <span className='flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1'>
                            <span
                              data-entity-name
                              className={`text-ui break-words ${current ? 'text-accent-text' : 'text-fg'}`}
                            >
                              {item.name}
                            </span>
                            {!item.enabled && <Badge>Disabled</Badge>}
                            {item.problem !== undefined && (
                              <Badge variant={item.problem === 'error' ? 'danger' : 'warning'}>
                                {item.problem === 'error' ? 'Error' : 'Warning'}
                              </Badge>
                            )}
                            {item.scriptError === true && <Badge variant='danger'>Script error</Badge>}
                            {item.scriptWaits === true && <Badge variant='warning'>Script waits</Badge>}
                          </span>
                          <span data-entity-id className={label}>
                            {item.shortId}
                          </span>
                        </button>
                      )}
                    </Menu>
                  </li>
                )
              })}
            </ul>
          }
        </>
      }
    </nav>
  )
}
