import { Fragment, useEffect, useId, useLayoutEffect, useRef, useState, type KeyboardEvent } from 'react'
import { Button, TextArea, Thumbnail } from '@thrashplay/wishem-ui'
import type { AssetOption } from './asset-list-field.js'
import { shortId } from './entity-name.js'
import { savedText } from './live-values.js'
import { LIST_LIMIT, shownItems } from './list-limit.js'
import { LongListLine } from './LongListLine.js'
import type { FieldDefinition, FieldValue, Id, ImageItem } from '@thrashplay/wishem-core'

export type ChangeOutcome = { saved: true } | { saved: false; reason: string }

export interface ReferenceOption {
  id: Id
  /**
   * For example `Counter, Color · e_99969ed3`.
   */
  text: string
}

export interface ComponentOption {
  id: Id
  /**
   * For example `Sprite · c_9d8c7b6a in asset Sprite · a_5f0e1d2c`.
   */
  text: string
}

export interface ComponentOptionGroup {
  /**
   * No label for a field of the product.
   */
  label?: 'Workbench' | 'Product'
  options: readonly ComponentOption[]
}

/**
 * The state of the value of a `component` field.
 */
export interface ReferenceState {
  /**
   * The text of the selected option.
   */
  text: string
  /**
   * The reason line. No value: the reference is valid.
   */
  problem?: string
}

/**
 * One item of the value of a `component-list` field.
 */
export interface ComponentListItem {
  id: Id
  /**
   * The text of the select of a `component` field. No value: no component has the ID.
   */
  text?: string
}

/**
 * A change of a `reference-list` field.
 */
export interface ListChange {
  operation: 'add-reference' | 'remove-reference'
  reference: Id
}

export interface FieldRowProps {
  field: FieldDefinition
  value: FieldValue | undefined
  /**
   * The options of a `reference` field, and the entities that a `reference-list` field can name.
   */
  options?: readonly ReferenceOption[]
  /**
   * The options of a `component` field and of an `asset` field.
   */
  groups?: readonly ComponentOptionGroup[]
  /**
   * The state of the value of a `component` field and of an `asset` field.
   */
  reference?: ReferenceState
  /**
   * The assets that an `asset-list` field can name, and the text and the image of each item. For an `image-list` field, the assets that give the text of a candidate.
   */
  assets?: readonly AssetOption[]
  /**
   * The items of a `component-list` field, in the order of the value.
   */
  items?: readonly ComponentListItem[]
  /**
   * The address of the bytes of a hash, for the thumbnails of an `asset-list` field and an `image-list` field.
   */
  bytesUrl?: (hash: string) => string
  /**
   * The first state of the thumbnail of each image of an `image-list` field, by hash. For a specimen only.
   */
  imageStates?: Readonly<Record<string, 'loading' | 'not-shown' | 'held'>>
  /**
   * With no value, the control is disabled.
   */
  onChange?: (value: FieldValue) => Promise<ChangeOutcome>
  /**
   * The changes of a `reference-list` field and of an `asset-list` field. With no value, the list control is disabled.
   */
  onListChange?: (change: ListChange) => Promise<ChangeOutcome>
  /**
   * With no value, the button Clear is disabled.
   */
  onClear?: () => Promise<ChangeOutcome>
  /**
   * The saved value of a row whose live value is different. The row shows the line `Saved value` and the button `Keep live value`. A `component-list` row shows the line only.
   */
  saved?: { value: FieldValue | undefined }
  /**
   * The row shows a live value. The control has the description `Live value`, with or without `saved`.
   */
  live?: boolean
  /**
   * Keeps the live value in the saved model. With no value, the button `Keep live value` is disabled.
   */
  onKeepLive?: () => Promise<ChangeOutcome>
  /**
   * The first state, for the style guide and the tests.
   */
  initial?: {
    state: 'saving' | 'not-saved' | 'not-cleared'
    draft?: string | boolean
    /**
     * The text that is not saved, in a text field that the focus left.
     */
    refused?: string
    reason?: string
  }
  /**
   * The first state of the control of a long list: all items shown. For the style guide and the tests.
   */
  initialShowAll?: boolean
}

type Phase = 'idle' | 'saving' | 'not-saved'
type Act = 'save' | 'clear'
/**
 * Where the focus goes after an accepted change of the list.
 */
type FocusPlan =
  { kind: 'remove'; id: Id; index: number; accepted: boolean } | { kind: 'add'; id: Id; accepted: boolean }

const FAILED = 'The workbench failed to apply the change.'
const NOT_A_NUMBER = 'Type a number.'

const controlClass =
  'min-w-0 rounded-sm border border-control-border bg-surface px-2 py-1 text-control text-fg focus-visible:outline-2 focus-visible:outline-accent disabled:text-fg-muted'

/**
 * The class of a short ID such as `e_2a3b4c5d`.
 */
const shortIdClass = 'font-mono text-label font-medium text-fg-muted uppercase'

/**
 * The address of a row with no `bytesUrl`: the thumbnail shows `not shown`.
 */
const noBytes = (): string => {
  throw new Error('No address for the bytes.')
}

/**
 * The text of a scalar value; a list has no text.
 */
const textOf = (value: FieldValue): string => (typeof value === 'object' ? '' : String(value))

/**
 * A text area gives LF line breaks only.
 */
const toLf = (text: string) => text.replace(/\r\n?/g, '\n')

/**
 * The name and the short ID of an option text such as `Card · e_2a3b4c5d`.
 */
const splitText = (text: string) => {
  const cut = text.lastIndexOf(' · ')
  return cut < 0 ? { name: text, short: '' } : { name: text.slice(0, cut), short: text.slice(cut + 3) }
}

/**
 * The key of an item of an `asset-list`: its ID, and the count of earlier equal IDs for a repeated ID.
 */
const itemKey = (items: readonly Id[], index: number) => {
  const item = items[index]
  const earlier = items.slice(0, index).filter((other) => other === item).length
  return earlier === 0 ? item : `${item}#${earlier}`
}

/**
 * One field of a component: its label, its type, and the control that changes its value.
 */
export const FieldRow = ({
  field,
  value,
  options = [],
  groups = [],
  assets = [],
  items: componentItems = [],
  bytesUrl,
  imageStates,
  reference,
  onChange,
  onListChange,
  onClear,
  saved,
  live,
  onKeepLive,
  initial,
  initialShowAll,
}: FieldRowProps) => {
  const id = useId()
  const [phase, setPhase] = useState<Phase>(
    initial?.state === 'not-cleared' ? 'not-saved'
    : initial?.state === 'not-saved' || initial?.state === 'saving' ? initial.state
    : 'idle',
  )
  const [draft, setDraft] = useState<string | boolean | undefined>(initial?.draft)
  const [reason, setReason] = useState(initial?.reason ?? '')
  const [refused, setRefused] = useState(initial?.refused)
  // True after the focus left the text field.
  const left = useRef(false)
  const [failed, setFailed] = useState<Act>(initial?.state === 'not-cleared' ? 'clear' : 'save')
  // The phase as a ref, so that a handler sees a change before the next render.
  const phaseRef = useRef<Phase>(phase)
  const mounted = useRef(true)
  const [pick, setPick] = useState('')
  const group = useRef<HTMLDivElement>(null)
  const addSelect = useRef<HTMLSelectElement>(null)
  const plan = useRef<FocusPlan>(undefined)
  const clearButton = useRef<HTMLButtonElement>(null)
  const [showAll, setShowAll] = useState(initialShowAll ?? false)
  const clearFocus = useRef(false)
  // True after a press of `Keep live value`, until the focus goes to the control.
  const keepFocus = useRef(false)
  // The check box or the select of a value.
  const choiceControl = useRef<HTMLInputElement & HTMLSelectElement>(null)
  const choiceFocus = useRef(false)
  const focusListener = useRef<(event: FocusEvent) => void>(undefined)

  const unwatchFocus = () => {
    if (focusListener.current) {
      document.removeEventListener('focusin', focusListener.current)
      focusListener.current = undefined
    }
  }

  useEffect(() => {
    mounted.current = true
    return () => {
      mounted.current = false
      unwatchFocus()
    }
  }, [])

  const go = (next: Phase) => {
    phaseRef.current = next
    setPhase(next)
  }

  const end = () => {
    setDraft(undefined)
    setRefused(undefined)
    setReason('')
    go('idle')
  }

  /**
   * A choice shows the value again. A text field shows it only without the focus, and the alert names the text.
   */
  const reject = (message: string, act: Act, text?: string) => {
    if (text === undefined || left.current) {
      setDraft(undefined)
      setRefused(text)
    }
    setReason(message)
    setFailed(act)
    go('not-saved')
  }

  /**
   * Calls the change or the clear, and shows the outcome.
   */
  const run = (act: Act, call: () => Promise<ChangeOutcome>, text?: string) => {
    setRefused(undefined)
    setReason('')
    go('saving')
    const fail = (error: unknown) => {
      console.error(error)
      if (mounted.current) {
        reject(FAILED, act, text)
      }
    }
    let sent: Promise<ChangeOutcome>
    try {
      sent = call()
    } catch (error) {
      fail(error)
      return
    }
    void sent.then((outcome) => {
      if (!mounted.current) {
        return
      }
      if (outcome.saved) {
        end()
      } else {
        reject(outcome.reason, act, text)
      }
    }, fail)
  }

  const send = (next: FieldValue, text?: string) => {
    if (onChange) {
      run('save', () => onChange(next), text)
    }
  }

  const keep = () => {
    if (onKeepLive && canCommit()) {
      keepFocus.current = true
      run('save', () =>
        onKeepLive().then(
          (outcome) => {
            if (!outcome.saved) {
              keepFocus.current = false
            }
            return outcome
          },
          (error: unknown) => {
            keepFocus.current = false
            throw error
          },
        ),
      )
    }
  }

  const clear = () => {
    if (onClear && canCommit()) {
      run('clear', onClear)
    }
  }

  const canCommit = () => phaseRef.current !== 'saving'

  const commitText = (text: string) => {
    if (!onChange || !canCommit()) {
      return
    }
    if (field.type === 'number') {
      if (value === undefined && text === '') {
        end()
        return
      }
      const number = Number(text)
      if (text.trim() === '' || !Number.isFinite(number)) {
        reject(NOT_A_NUMBER, 'save', text)
        return
      }
      if (number === value) {
        end()
        return
      }
      send(number, text)
      return
    }
    const current = value === undefined ? '' : textOf(value)
    const next = toLf(text)
    if (next === toLf(current)) {
      end()
      return
    }
    send(current.includes('\r\n') ? next.replace(/\n/g, '\r\n') : next, text)
  }

  const commitChoice = (next: FieldValue) => {
    if (!canCommit()) {
      return
    }
    if (next === value) {
      end()
      return
    }
    choiceFocus.current = document.activeElement === choiceControl.current
    if (choiceFocus.current) {
      focusListener.current = (event) => {
        if (event.target !== choiceControl.current) {
          choiceFocus.current = false
        }
      }
      document.addEventListener('focusin', focusListener.current)
    }
    setDraft(typeof next === 'boolean' ? next : textOf(next))
    send(next)
  }

  const saving = phase === 'saving'
  const busy = saving ? true : undefined
  const disabled = !onChange || saving
  const items = Array.isArray(value) ? (value as readonly Id[]) : []
  const isAssets = field.type === 'asset-list'
  const isImages = field.type === 'image-list'
  const isList = isAssets || field.type === 'reference-list'
  const isComponents = field.type === 'component-list'
  const pictures = isImages && Array.isArray(value) ? (value as readonly ImageItem[]) : []
  const imageWindow = shownItems(pictures, showAll)
  const listWindow = isAssets ? shownItems(items, showAll) : { shown: items, first: 0, long: false }
  const longCount =
    isImages ? pictures.length
    : isAssets ? items.length
    : isComponents ? componentItems.length
    : 0
  // A list that falls to the limit or below shows the last items when it grows again.
  if (showAll && longCount <= LIST_LIMIT) {
    setShowAll(false)
  }
  const choices: readonly ReferenceOption[] = isAssets ? assets : options
  const available = choices.filter((option) => !items.includes(option.id))
  const picked = available.some((option) => option.id === pick) ? pick : (available[0]?.id ?? '')

  const focusClear = () => {
    clearFocus.current = true
  }

  const changeList = (change: ListChange, next: FocusPlan) => {
    if (!onListChange || !canCommit()) {
      return
    }
    plan.current = next
    run('save', () =>
      onListChange(change).then(
        (outcome) => {
          if (outcome.saved && plan.current === next) {
            next.accepted = true
          } else {
            plan.current = undefined
          }
          return outcome
        },
        (error: unknown) => {
          plan.current = undefined
          throw error
        },
      ),
    )
  }

  // After an accepted change that the part shows, the focus follows the rules of the list.
  useLayoutEffect(() => {
    if (clearFocus.current) {
      clearFocus.current = false
      clearButton.current?.focus()
    }
    if (keepFocus.current && phaseRef.current !== 'saving') {
      keepFocus.current = false
      const control = document.getElementById(id)
      const target = control && !(control as HTMLInputElement).disabled ? control : group.current
      target?.focus()
    }
    // A disabled control loses the focus. It returns only if no other element took it.
    if (phaseRef.current !== 'saving') {
      unwatchFocus()
      if (choiceFocus.current) {
        choiceFocus.current = false
        if (document.activeElement === document.body) {
          choiceControl.current?.focus()
        }
      }
    }
    const current = plan.current
    if (!current?.accepted || phaseRef.current === 'saving') {
      return
    }
    const removes = Array.from(group.current?.querySelectorAll<HTMLElement>('[data-item] button') ?? [])
    if (current.kind === 'remove') {
      if (items.includes(current.id)) {
        return
      }
      plan.current = undefined
      // The item that now has the whole index of the removed item, or the last shown Remove.
      const position = Math.max(0, current.index - listWindow.first)
      const target = (removes[Math.min(position, removes.length - 1)] as HTMLElement | undefined) ?? addSelect.current
      target?.focus()
    } else {
      if (!items.includes(current.id)) {
        return
      }
      plan.current = undefined
      if (available.length === 0) {
        removes.at(-1)?.focus()
      }
    }
  })
  const shownText =
    typeof draft === 'string' ? draft
    : value === undefined ? ''
    : textOf(value)
  const savedLine =
    saved === undefined ? undefined : `Saved value: ${savedText(field, saved.value, { options, groups, assets })}`
  const liveIds =
    saved !== undefined ? `${id}-live ${id}-saved`
    : live ? `${id}-live`
    : undefined
  const describedBy = (own: string | undefined) =>
    [own, liveIds].filter((part) => part !== undefined).join(' ') || undefined
  const isString = field.type === 'string'
  const lineCount = isString ? toLf(shownText).split('\n').length : 1

  const onKeyDown = (event: KeyboardEvent<HTMLInputElement | HTMLTextAreaElement>) => {
    // Shift+Enter makes a line break in a text area.
    if (event.key === 'Enter' && !(isString && event.shiftKey) && !event.nativeEvent.isComposing) {
      event.preventDefault()
      if (typeof draft === 'string') {
        commitText(draft)
      }
    } else if (event.key === 'Escape' && canCommit()) {
      event.preventDefault()
      end()
    }
  }

  const onFocus = () => {
    left.current = false
  }

  const onEdit = (text: string) => {
    // An edit removes the alert of a text that the field no longer holds.
    if (refused !== undefined) {
      end()
    }
    setDraft(text)
  }

  const onBlur = () => {
    left.current = true
    // Enter has ended the draft; a blur after it has nothing to commit.
    if (typeof draft === 'string' && phaseRef.current !== 'saving') {
      commitText(draft)
    }
  }

  let control
  if (field.type === 'boolean') {
    control = (
      <input
        id={id}
        ref={choiceControl}
        type='checkbox'
        checked={typeof draft === 'boolean' ? draft : value === true}
        disabled={disabled}
        aria-busy={busy}
        aria-describedby={liveIds}
        onChange={(event) => {
          commitChoice(event.target.checked)
        }}
        className='size-4 accent-maker focus-visible:outline-2 focus-visible:outline-accent'
      />
    )
  } else if (isImages) {
    control = (
      <div className='min-w-0 flex-1'>
        {value === undefined && (
          <span className='font-mono text-label font-medium whitespace-nowrap text-fg-muted uppercase'>no value</span>
        )}
        {value !== undefined && pictures.length === 0 && (
          <span className='font-mono text-label font-medium whitespace-nowrap text-fg-muted uppercase'>empty list</span>
        )}
        {imageWindow.long && (
          <LongListLine
            id={id}
            count={pictures.length}
            shown={imageWindow.shown.length}
            open={showAll}
            label={field.label}
            onToggle={() => {
              setShowAll(!showAll)
            }}
            onFocusLost={focusClear}
          />
        )}
        {pictures.length > 0 && (
          <ol
            id={`${id}-items`}
            start={imageWindow.first + 1}
            aria-labelledby={`${id}-label`}
            aria-describedby={describedBy(imageWindow.long ? `${id}-shown` : undefined)}
            aria-busy={busy}
            className='grid list-decimal gap-2 pl-6'
          >
            {imageWindow.shown.map((picture, position) => {
              const index = imageWindow.first + position
              const candidate =
                picture.candidate === undefined ?
                  undefined
                : splitText(
                    assets.find((option) => option.id === picture.candidate)?.text ?? shortId(picture.candidate),
                  )
              const notes = Object.entries(picture.notes).sort(([a], [b]) => a.localeCompare(b))
              return (
                <li key={`${index}:${picture.image}`} data-item className='min-w-0'>
                  <div className='flex min-w-0 items-start gap-2'>
                    <Thumbnail
                      hash={picture.image}
                      bytesUrl={bytesUrl ?? noBytes}
                      initial={imageStates?.[picture.image]}
                    />
                    <div className='grid min-w-0 gap-1'>
                      <span className='flex min-w-0 flex-wrap items-baseline gap-x-2'>
                        {candidate === undefined ?
                          <span className='text-ui text-fg-muted'>no candidate</span>
                        : <>
                            <span className='min-w-0 text-ui break-words text-fg'>{candidate.name}</span>
                            {candidate.short !== '' && <span className={shortIdClass}>{candidate.short}</span>}
                          </>
                        }
                      </span>
                      {notes.length === 0 ?
                        <span className='text-ui text-fg-muted'>no notes</span>
                      : <dl className='grid gap-x-2 @lg:grid-cols-[auto_minmax(0,1fr)]'>
                          {notes.map(([name, note]) => (
                            <Fragment key={name}>
                              <dt className='font-mono text-label font-medium text-fg-muted uppercase'>{name}</dt>
                              <dd className='min-w-0 text-ui break-words text-fg'>{String(note)}</dd>
                            </Fragment>
                          ))}
                        </dl>
                      }
                    </div>
                  </div>
                </li>
              )
            })}
          </ol>
        )}
      </div>
    )
  } else if (isComponents) {
    const long = componentItems.length > LIST_LIMIT
    const shown = showAll ? componentItems : componentItems.slice(0, LIST_LIMIT)
    control = (
      <div className='min-w-0 flex-1'>
        {componentItems.length === 0 && <span className='text-ui text-fg-muted'>No components.</span>}
        {long && (
          <LongListLine
            id={id}
            count={componentItems.length}
            shown={shown.length}
            open={showAll}
            label={field.label}
            openText={`Show the first ${LIST_LIMIT}`}
            onToggle={() => {
              setShowAll(!showAll)
            }}
            // The row has no control that can take the focus.
            onFocusLost={() => undefined}
          />
        )}
        {componentItems.length > 0 && (
          <ol
            id={`${id}-items`}
            aria-labelledby={`${id}-label`}
            aria-describedby={describedBy(long ? `${id}-shown` : undefined)}
            className='grid list-decimal gap-2 pl-6'
          >
            {shown.map((item, index) => (
              <li key={`${index}:${item.id}`} data-item className='min-w-0'>
                {item.text === undefined ?
                  <span className='text-ui text-fg-muted'>Not found</span>
                : <span className='text-ui break-words text-fg'>{item.text}</span>}
              </li>
            ))}
          </ol>
        )}
      </div>
    )
  } else if (isList) {
    const listDisabled = !onListChange || saving
    control = (
      <div
        ref={group}
        role='group'
        tabIndex={-1}
        aria-labelledby={`${id}-label`}
        aria-describedby={liveIds}
        aria-busy={busy}
        className='flex min-w-0 flex-1 flex-col gap-2'
      >
        {value === undefined && (
          <span className='font-mono text-label font-medium whitespace-nowrap text-fg-muted uppercase'>no value</span>
        )}
        {value !== undefined && items.length === 0 && (
          <span className='font-mono text-label font-medium whitespace-nowrap text-fg-muted uppercase'>empty list</span>
        )}
        {isAssets && listWindow.long && (
          <LongListLine
            id={id}
            count={items.length}
            shown={listWindow.shown.length}
            open={showAll}
            label={field.label}
            onToggle={() => {
              setShowAll(!showAll)
            }}
            onFocusLost={focusClear}
          />
        )}
        {items.length > 0 && (
          <ul
            id={`${id}-items`}
            aria-describedby={isAssets && listWindow.long ? `${id}-shown` : undefined}
            className='grid gap-1'
          >
            {listWindow.shown.map((item, position) => {
              const index = listWindow.first + position
              const option = choices.find((candidate) => candidate.id === item)
              const known = assets.find((candidate) => candidate.id === item)
              const label = option?.text ?? (isAssets ? shortId(item) : item)
              const { name, short } = splitText(label)
              return (
                <li
                  key={isAssets ? itemKey(items, index) : `${index}:${item}`}
                  data-item
                  className='flex items-center justify-between gap-3'
                >
                  <span className={`flex min-w-0 gap-2 ${isAssets ? 'items-center' : 'items-baseline'}`}>
                    {isAssets && (
                      <Thumbnail hash={known?.hash} bytesUrl={bytesUrl ?? noBytes} initial={known?.initial} />
                    )}
                    <span className='flex min-w-0 flex-wrap items-baseline gap-x-2'>
                      <span className='min-w-0 text-ui break-words text-fg'>{name}</span>
                      {short !== '' && <span className={shortIdClass}>{short}</span>}
                    </span>
                  </span>
                  <span className='shrink-0'>
                    <Button
                      accessibleName={`Remove ${label}`}
                      disabled={listDisabled}
                      focusableWhenDisabled
                      onClick={() => {
                        changeList(
                          { operation: 'remove-reference', reference: item },
                          { kind: 'remove', id: item, index, accepted: false },
                        )
                      }}
                    >
                      Remove
                    </Button>
                  </span>
                </li>
              )
            })}
          </ul>
        )}
        <div className='flex min-w-0 items-center justify-between gap-3'>
          <select
            id={id}
            ref={addSelect}
            aria-label={`Add to ${field.label}`}
            value={picked}
            disabled={listDisabled || available.length === 0}
            onChange={(event) => {
              setPick(event.target.value)
            }}
            className={`${controlClass} min-w-0 flex-1`}
          >
            {available.map((option) => (
              <option key={option.id} value={option.id}>
                {option.text}
              </option>
            ))}
          </select>
          <span className='shrink-0'>
            <Button
              disabled={listDisabled || available.length === 0}
              focusableWhenDisabled
              onClick={() => {
                if (picked !== '') {
                  changeList(
                    { operation: 'add-reference', reference: picked },
                    { kind: 'add', id: picked, accepted: false },
                  )
                }
              }}
            >
              Add
            </Button>
          </span>
        </div>
      </div>
    )
  } else if (field.type === 'component' || field.type === 'asset') {
    const isAsset = field.type === 'asset'
    // The state of the reference describes the stored value, not a draft.
    const known =
      typeof draft === 'string' ? draft
      : typeof value === 'string' ? value
      : ''
    const listed = groups.some(({ options: items }) => items.some((option) => option.id === known))
    const invalid = reference?.problem !== undefined && known === value
    const selected = known !== '' && (listed || reference !== undefined || isAsset) ? known : ''
    const closedText =
      selected === '' ? ''
      : listed ? (groups.flatMap(({ options: items }) => items).find((option) => option.id === selected)?.text ?? '')
      : reference && known === value ? reference.text
      : shortId(selected)
    const closed = splitText(closedText)
    const layered = isAsset && selected !== '' && !invalid && closed.short !== ''
    const optionClass = layered ? '[-webkit-text-fill-color:currentcolor]' : undefined
    const choice = (
      <select
        id={id}
        ref={choiceControl}
        value={selected}
        disabled={disabled}
        aria-busy={busy}
        aria-invalid={invalid ? true : undefined}
        aria-describedby={describedBy(invalid ? `${id}-problem` : undefined)}
        onChange={(event) => {
          commitChoice(event.target.value)
        }}
        className={`${controlClass} w-full aria-invalid:border-danger-text${isAsset ? ' truncate' : ''}${layered ? ' [-webkit-text-fill-color:transparent] forced-colors:[-webkit-text-fill-color:initial]' : ''}`}
      >
        {selected === '' && (
          <option value='' disabled>
            No value
          </option>
        )}
        {isAsset && selected !== '' && !listed && (
          <option value={selected} disabled className={optionClass}>
            {reference && known === value ? reference.text : shortId(selected)}
          </option>
        )}
        {!isAsset && selected !== '' && !listed && (
          <option value={selected} disabled>
            {known === value && reference ? reference.text : shortId(selected)}
            {invalid ? ' (not valid)' : ''}
          </option>
        )}
        {groups.map(({ label, options: items }) => {
          const entries = items.map((option) => (
            <option
              key={option.id}
              value={option.id}
              disabled={invalid && option.id === selected}
              className={optionClass}
            >
              {option.text}
              {invalid && option.id === selected ? ' (not valid)' : ''}
            </option>
          ))
          return label === undefined ? entries : (
              <optgroup key={label} label={label} className={optionClass}>
                {entries}
              </optgroup>
            )
        })}
      </select>
    )
    control =
      isAsset ?
        <div className='relative w-full min-w-0'>
          {choice}
          {layered && (
            <span
              aria-hidden='true'
              data-closed-text
              className='pointer-events-none absolute inset-y-px right-6 left-px flex min-w-0 items-center gap-2 overflow-hidden pl-2 text-control forced-colors:hidden'
            >
              <span className={`min-w-0 truncate ${disabled ? 'text-fg-muted' : 'text-fg'}`}>{closed.name}</span>
              <span className={`shrink-0 ${shortIdClass}`}>{closed.short}</span>
            </span>
          )}
        </div>
      : choice
  } else if (field.type === 'reference') {
    const known =
      typeof draft === 'string' ? draft
      : typeof value === 'string' ? value
      : ''
    const selected = options.some((option) => option.id === known) ? known : ''
    control = (
      <select
        id={id}
        ref={choiceControl}
        value={selected}
        disabled={disabled}
        aria-busy={busy}
        aria-describedby={liveIds}
        onChange={(event) => {
          commitChoice(event.target.value)
        }}
        className={`${controlClass} w-full`}
      >
        {selected === '' && (
          <option value='' disabled>
            No value
          </option>
        )}
        {options.map((option) => (
          <option key={option.id} value={option.id}>
            {option.text}
          </option>
        ))}
      </select>
    )
  } else if (isString) {
    control = (
      <div className='min-w-0 flex-1'>
        <TextArea
          id={id}
          rows={Math.min(lineCount, 12)}
          value={shownText}
          disabled={!onChange}
          readOnly={saving}
          aria-busy={busy}
          aria-describedby={liveIds}
          onChange={(event) => {
            onEdit(event.target.value)
          }}
          onKeyDown={onKeyDown}
          onFocus={onFocus}
          onBlur={onBlur}
        />
      </div>
    )
  } else {
    control = (
      <input
        id={id}
        type='text'
        inputMode={field.type === 'number' ? 'decimal' : undefined}
        value={shownText}
        disabled={!onChange}
        readOnly={saving}
        aria-busy={busy}
        aria-describedby={liveIds}
        onChange={(event) => {
          onEdit(event.target.value)
        }}
        onKeyDown={onKeyDown}
        onFocus={onFocus}
        onBlur={onBlur}
        className={`${controlClass} w-full caret-maker`}
      />
    )
  }

  // The layout follows the width of this container (@lg: 512 px), not the viewport.
  return (
    <div className='@container'>
      <div className='grid grid-cols-[auto_1fr] items-center gap-x-3 gap-y-1 px-4 py-2 @lg:grid-cols-[8rem_5rem_minmax(0,1fr)]'>
        <label
          id={`${id}-label`}
          htmlFor={isList || isImages || isComponents ? undefined : id}
          className='min-w-0 text-ui break-words text-fg'
        >
          {field.label}
        </label>
        <span className='font-mono text-label font-medium text-fg-muted uppercase'>{field.type}</span>
        <div
          className={`col-span-2 flex min-w-0 gap-3 @lg:col-span-1 ${isList || isImages || isComponents || lineCount > 1 ? 'items-start' : 'items-center'}`}
        >
          {control}
          {!isComponents && (
            <span className='shrink-0'>
              <Button
                ref={clearButton}
                accessibleName={`Clear ${field.label}`}
                disabled={!onClear || saving || value === undefined}
                focusableWhenDisabled
                onClick={clear}
              >
                Clear
              </Button>
            </span>
          )}
          {saving && <span className='font-mono text-label font-medium text-fg-muted uppercase'>Saving</span>}
          {value === undefined && !saving && field.type !== 'reference' && !isList && !isImages && !isComponents && (
            <span className='font-mono text-label font-medium whitespace-nowrap text-fg-muted uppercase'>no value</span>
          )}
        </div>
        {(live === true || saved !== undefined) && (
          <span id={`${id}-live`} className='sr-only'>
            Live value
          </span>
        )}
        {saved !== undefined && (
          <div className='col-span-2 flex min-w-0 flex-wrap items-center gap-x-3 gap-y-1 @lg:col-span-1 @lg:col-start-3'>
            <span id={`${id}-saved`} className='min-w-0 text-label break-words text-fg-muted'>
              {savedLine}
            </span>
            {!isComponents && (
              <Button
                variant='quiet'
                accessibleName={`Keep live value of ${field.label}`}
                disabled={!onKeepLive || saving}
                focusableWhenDisabled
                aria-busy={busy}
                onClick={keep}
              >
                Keep live value
              </Button>
            )}
          </div>
        )}
        {reference?.problem !== undefined && (typeof draft !== 'string' || draft === value) && (
          <p
            id={`${id}-problem`}
            data-shown-error=''
            className='col-span-2 text-ui text-danger-text @lg:col-span-1 @lg:col-start-3'
          >
            {reference.problem}
          </p>
        )}
        {phase === 'not-saved' && (
          <p
            role='alert'
            className='col-span-2 min-w-0 text-ui break-words whitespace-pre-wrap text-danger-text @lg:col-span-1 @lg:col-start-3'
          >
            {refused === undefined ?
              `The value is not ${failed === 'clear' ? 'cleared' : 'saved'}.`
            : `"${refused.replace(/["\\]/g, '\\$&')}" is not saved.`}{' '}
            {reason}
          </p>
        )}
      </div>
    </div>
  )
}
