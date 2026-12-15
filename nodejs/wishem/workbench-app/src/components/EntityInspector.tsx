import { useEffect, useId, useLayoutEffect, useRef, useState, type ReactNode } from 'react'
import type { ComponentTypeDefinition, FieldValue, Id, ProblemSeverity } from '@thrashplay/wishem-core'
import { Button, Callout, Checkbox, Field, Select, ZeroState, type SelectOption } from '@thrashplay/wishem-ui'
import type { AssetOption } from './asset-list-field.js'
import { AssetHeader, type AssetHeaderProps } from './AssetHeader.js'
import { shortId } from './entity-name.js'
import { liveRow } from './live-values.js'
import {
  FieldRow,
  type ChangeOutcome,
  type ComponentListItem,
  type ComponentOptionGroup,
  type ListChange,
  type ReferenceOption,
  type ReferenceState,
} from './FieldRow.js'
import { PixelView } from './PixelView.js'
import { markClass, scrollToMark } from './reveal-mark.js'
import { useStructureAction, type InitialAction } from './use-structure-action.js'

export interface InspectedComponent {
  /**
   * The ID of the component.
   */
  id: Id
  definition: ComponentTypeDefinition
  enabled: boolean
  values: Readonly<Record<Id, FieldValue>>
  /**
   * The options and the state of each `component` field, `asset` field, `asset-list` field, and `image-list` field, and
   * the items of each `component-list` field, by field ID. An `asset-list` entry and an `image-list` entry have `assets`
   * and no `groups`. A `component-list` entry has `items` only.
   */
  targetFields?: Readonly<
    Record<
      Id,
      {
        groups?: readonly ComponentOptionGroup[]
        reference?: ReferenceState
        assets?: readonly AssetOption[]
        items?: readonly ComponentListItem[]
      }
    >
  >
}

/**
 * A change of a field: a new value, or a change of a list.
 */
export type FieldChange = { operation: 'set-field'; value: FieldValue } | ListChange

export interface EntityInspectorProps {
  /**
   * With no value: the zero state "Select an entity or an asset to change it."
   */
  entity?: { id: Id; name: string; enabled: boolean; components: readonly InspectedComponent[] }
  options: readonly ReferenceOption[]
  /**
   * The component types of the model, in the order of the definitions: the options of the select `Component type`.
   */
  types: readonly { id: Id; label: string }[]
  /**
   * Sends a new component of the type. With no value, the select `Component type` and the button `Add component` are disabled.
   */
  onAddComponent?: (type: Id) => Promise<ChangeOutcome>
  /**
   * The first state of the button `Add component`, for the style guide.
   */
  initialAdd?: InitialAction
  /**
   * Called by the button `Remove entity`. With no value, the button is disabled.
   */
  onRemoveEntity?: () => void
  /**
   * Called by the button `Remove asset` of an asset. With no value, the button is disabled.
   */
  onRemoveAsset?: () => void
  /**
   * Called by the button `Remove` of a group, with the ID of the component. With no value, each button is disabled.
   */
  onRemoveComponent?: (component: Id) => void
  /**
   * The remove button whose input waits: `entity`, `asset`, or the ID of a component. It shows its loading state.
   */
  removing?: Id
  /**
   * The alert line below a remove button: `entity`, `asset`, or the ID of a component, and the text.
   */
  removeError?: { target: Id; text: string }
  /**
   * The check of the removal of the entity. It shows below the heading line.
   */
  entityCheck?: ReactNode
  /**
   * The check of the removal of a component. It shows below the legend of its group.
   */
  componentCheck?: { component: Id; node: ReactNode }
  /**
   * With no value, the check box `Enabled` of the entity is disabled.
   */
  onSetEntityEnabled?: (enabled: boolean) => Promise<ChangeOutcome>
  /**
   * With no value, the check box `Enabled` of each component is disabled.
   */
  onSetComponentEnabled?: (component: Id, enabled: boolean) => Promise<ChangeOutcome>
  /**
   * The first state of the check box of the entity, for the style guide.
   */
  initialFlag?: InitialFlag
  onChange?: (component: Id, field: Id, change: FieldChange) => Promise<ChangeOutcome>
  onClear?: (component: Id, field: Id) => Promise<ChangeOutcome>
  /**
   * The fault of a script: the component of the fault and the text of the callout in its group.
   */
  fault?: { component: Id; text: string }
  /**
   * The text of the callout `Script waits`, by component ID.
   */
  waits?: Readonly<Record<Id, string>>
  /**
   * With a value, the label of each component type is a button that calls it.
   */
  onOpenType?: (component: Id, type: Id) => void
  /**
   * The address of the bytes of a hash, for the thumbnails of an `asset-list` field and an `image-list` field.
   */
  bytesUrl?: (hash: string) => string
  /**
   * With a value, the inspector shows an asset: the header, the pixel view, and `Asset enabled`.
   */
  asset?: AssetHeaderProps
  /**
   * With a value, the inspector shows the button `Edit image` below the header of the asset.
   */
  onEditImage?: () => void
  /**
   * The live values of each component, by component ID. With a value, the inspector is in the run mode.
   */
  live?: Readonly<Record<Id, Readonly<Record<Id, FieldValue>>>>
  /**
   * The run mode. With a value, the inspector has a border in the color `info`.
   */
  run?: 'running' | 'paused'
  /**
   * Keeps a live value in the saved model. With no value, the button `Keep live value` is disabled.
   */
  onKeepLive?: (component: Id, field: Id, value: FieldValue | undefined) => Promise<ChangeOutcome>
  /**
   * The target of a go-to: a component, or a field of it. At each new `n`, it scrolls into view. With `n` 0, it does not scroll (the style guide). It shows an outline in the role of the severity.
   */
  mark?: { component: Id; field?: Id; severity: ProblemSeverity; n: number }
}

/**
 * The first state of the check box of the entity, for the style guide.
 */
export interface InitialFlag {
  state: 'saving' | 'not-saved'
  reason?: string
}

const FAILED = 'The workbench failed to apply the change.'

interface EnabledBoxProps {
  name: string
  /**
   * The flag of the part `product`.
   */
  checked: boolean
  onSet?: (enabled: boolean) => Promise<ChangeOutcome>
  /**
   * The first state, for the style guide.
   */
  initial?: InitialFlag
}

/**
 * The check box `Enabled`: disabled and busy while its change waits, with an alert line after a rejection.
 */
const EnabledBox = ({ name, checked, onSet, initial }: EnabledBoxProps) => {
  const [saving, setSaving] = useState(initial?.state === 'saving')
  const [reason, setReason] = useState<string | undefined>(
    initial?.state === 'not-saved' ? (initial.reason ?? '') : undefined,
  )
  const box = useRef<HTMLInputElement>(null)
  const mounted = useRef(true)
  const refocus = useRef(false)

  useEffect(() => {
    mounted.current = true
    return () => {
      mounted.current = false
    }
  }, [])

  // A disabled box loses the focus. The focus returns to the box when its change ends.
  useEffect(() => {
    if (!saving && refocus.current) {
      refocus.current = false
      box.current?.focus()
    }
  }, [saving])

  const change = (enabled: boolean) => {
    if (!onSet || saving) {
      return
    }
    refocus.current = document.activeElement === box.current
    setReason(undefined)
    setSaving(true)
    const done = (message?: string) => {
      if (mounted.current) {
        setReason(message)
        setSaving(false)
      }
    }
    let sent: Promise<ChangeOutcome>
    try {
      sent = onSet(enabled)
    } catch (error) {
      console.error(error)
      done(FAILED)
      return
    }
    void sent.then(
      (outcome) => {
        done(outcome.saved ? undefined : outcome.reason)
      },
      (error: unknown) => {
        console.error(error)
        done(FAILED)
      },
    )
  }

  return (
    <div className='grid gap-1 px-4 py-1'>
      <Checkbox
        ref={box}
        checked={checked}
        disabled={!onSet || saving}
        aria-label={name}
        aria-busy={saving ? true : undefined}
        onChange={change}
      >
        Enabled
      </Checkbox>
      {reason !== undefined && (
        <p role='alert' className='text-ui text-danger-text'>
          The change is not saved. {reason}
        </p>
      )}
    </div>
  )
}

interface AddComponentRowProps {
  types: readonly { id: Id; label: string }[]
  onAdd?: (type: Id) => Promise<ChangeOutcome>
  initial?: InitialAction
}

const typeOptions = (types: readonly { id: Id; label: string }[]): SelectOption[] =>
  types.map((type) => ({
    value: type.id,
    label:
      types.filter((other) => other.label === type.label).length > 1 ?
        `${type.label} · ${shortId(type.id)}`
      : type.label,
  }))

/**
 * The select `Component type` and the button `Add component`. The select keeps its value after an add.
 */
const AddComponentRow = ({ types, onAdd, initial }: AddComponentRowProps) => {
  const [type, setType] = useState<Id>()
  const action = useStructureAction(
    'The component is not added.',
    onAdd && type !== undefined ? () => onAdd(type) : undefined,
    initial,
  )
  const none = types.length === 0
  return (
    <div data-add-component className='grid gap-1 px-4 py-3'>
      <div className='flex flex-wrap items-end gap-2'>
        <div className='min-w-0 flex-[1_1_16rem]'>
          <Field label='Component type'>
            <Select
              options={typeOptions(types)}
              value={type}
              placeholder='Select a type'
              disabled={!onAdd || none}
              onChange={setType}
            />
          </Field>
        </div>
        <Button disabled={!onAdd || none || type === undefined} loading={action.pending} onClick={action.run}>
          Add component
        </Button>
      </div>
      {none && <p className='text-ui text-fg-muted'>The model has no component types.</p>}
      {action.error !== undefined && (
        <p role='alert' className='text-ui break-words text-danger-text'>
          {action.error}
        </p>
      )}
    </div>
  )
}

const RemoveAlert = ({ text }: { text: string }) => (
  <p role='alert' className='text-ui break-words text-danger-text'>
    {text}
  </p>
)

/**
 * The name and the ID of an entity, its flag, and one group of field rows for each of its components.
 */
export const EntityInspector = ({
  entity,
  options,
  types,
  onAddComponent,
  initialAdd,
  onChange,
  onClear,
  onSetEntityEnabled,
  onSetComponentEnabled,
  onRemoveEntity,
  onRemoveAsset,
  onRemoveComponent,
  removing,
  removeError,
  entityCheck,
  componentCheck,
  initialFlag,
  fault,
  waits,
  onOpenType,
  bytesUrl,
  asset,
  onEditImage,
  live,
  run,
  onKeepLive,
  mark,
}: EntityInspectorProps) => {
  const scope = useId()
  const root = useRef<HTMLElement>(null)
  useLayoutEffect(() => {
    if (mark !== undefined && mark.n > 0) {
      scrollToMark(root.current?.querySelector('[data-problem-mark]'))
    }
  }, [mark?.n]) // eslint-disable-line react-hooks/exhaustive-deps
  if (!entity) {
    return (
      <div className='h-32'>
        <ZeroState label='Inspector' message='Select an entity or an asset to change it.' />
      </div>
    )
  }
  return (
    <section ref={root} aria-label={entity.name} className={`min-w-0${run ? ' border-s-4 border-info' : ''}`}>
      <div className='grid gap-0.5 px-4 py-3'>
        <div className='flex flex-wrap items-center justify-between gap-x-2'>
          <h2 className='min-w-0 text-ui font-semibold break-words text-fg'>{entity.name}</h2>
          <span className='-me-3'>
            {asset ?
              <Button
                variant='quiet'
                data-remove-asset=''
                accessibleName={`Remove asset ${entity.name} ${shortId(entity.id)}`}
                disabled={!onRemoveAsset}
                loading={removing === 'asset'}
                onClick={onRemoveAsset}
              >
                Remove asset
              </Button>
            : <Button
                variant='quiet'
                data-remove-entity=''
                accessibleName={`Remove entity ${entity.name} ${shortId(entity.id)}`}
                disabled={!onRemoveEntity}
                loading={removing === 'entity'}
                onClick={onRemoveEntity}
              >
                Remove entity
              </Button>
            }
          </span>
        </div>
        <p className='font-mono text-label font-medium break-all text-fg-muted uppercase'>{entity.id}</p>
        {(removeError?.target === 'entity' || removeError?.target === 'asset') && (
          <RemoveAlert text={removeError.text} />
        )}
      </div>
      {entityCheck !== undefined && <div className='px-4 pb-2'>{entityCheck}</div>}
      {asset && <AssetHeader {...asset} />}
      {asset && onEditImage && (
        <div className='px-4 py-1'>
          <Button onClick={onEditImage}>Edit image</Button>
        </div>
      )}
      {asset && <PixelView hash={asset.hash} bytesUrl={asset.bytesUrl} entry={asset.entry} />}
      <EnabledBox
        name={asset ? 'Asset enabled' : 'Entity enabled'}
        checked={entity.enabled}
        onSet={onSetEntityEnabled}
        initial={initialFlag}
      />
      {entity.components.map(({ id, definition, enabled, values, targetFields }) => (
        <fieldset
          key={id}
          data-component={id}
          {...(mark?.component === id && mark.field === undefined && { 'data-problem-mark': '' })}
          className={`relative min-w-0 pb-2${mark?.component === id && mark.field === undefined ? ` ${markClass(mark.severity)}` : ''}`}
        >
          <legend className={`px-4 pe-28 text-ui font-semibold text-fg ${onOpenType ? 'py-0.5' : 'py-2'}`}>
            {onOpenType ?
              <span className='-mx-3 inline-block'>
                <Button
                  variant='quiet'
                  data-type-button={id}
                  aria-describedby={`${scope}-open-type-${id}`}
                  onClick={() => {
                    onOpenType(id, definition.id)
                  }}
                >
                  {definition.label}
                </Button>
              </span>
            : definition.label}{' '}
            <span className='font-mono text-label font-medium text-fg-muted uppercase'>{shortId(id)}</span>
          </legend>
          {onOpenType && (
            <span id={`${scope}-open-type-${id}`} className='sr-only'>
              Opens the component type panel
            </span>
          )}
          <span className='absolute end-1 top-0'>
            <Button
              variant='quiet'
              data-remove-component={id}
              accessibleName={`Remove the component ${definition.label} ${shortId(id)}`}
              disabled={!onRemoveComponent}
              loading={removing === id}
              onClick={() => onRemoveComponent?.(id)}
            >
              Remove
            </Button>
          </span>
          {removeError?.target === id && (
            <div className='px-4 py-1'>
              <RemoveAlert text={removeError.text} />
            </div>
          )}
          {componentCheck?.component === id && <div className='px-4 py-1'>{componentCheck.node}</div>}
          <EnabledBox
            name={`${definition.label} ${shortId(id)} enabled`}
            checked={enabled}
            onSet={onSetComponentEnabled && ((next) => onSetComponentEnabled(id, next))}
          />
          {!asset && fault?.component === id && (
            <div className='px-4 py-1'>
              <Callout variant='danger' title='Script error'>
                {fault.text}
              </Callout>
            </div>
          )}
          {!asset && waits?.[id] !== undefined && (
            <div className='px-4 py-1'>
              <Callout variant='warning' title='Script waits'>
                {waits[id]}
              </Callout>
            </div>
          )}
          {definition.fields.map((field) => {
            const liveValues = live?.[id]
            const row = liveRow(values, liveValues, field.id)
            const marked = mark?.component === id && mark.field === field.id
            return (
              <div
                key={field.id}
                data-field={`${id}:${field.id}`}
                {...(marked && { 'data-problem-mark': '' })}
                className={marked ? markClass(mark.severity) : undefined}
              >
                <FieldRow
                  field={field}
                  value={row.value}
                  saved={row.saved}
                  live={liveValues !== undefined}
                  onKeepLive={onKeepLive && (() => onKeepLive(id, field.id, row.value))}
                  options={options}
                  groups={targetFields?.[field.id]?.groups}
                  reference={targetFields?.[field.id]?.reference}
                  assets={targetFields?.[field.id]?.assets}
                  items={targetFields?.[field.id]?.items}
                  bytesUrl={bytesUrl}
                  onChange={onChange && ((value) => onChange(id, field.id, { operation: 'set-field', value }))}
                  onListChange={onChange && ((change) => onChange(id, field.id, change))}
                  onClear={onClear && (() => onClear(id, field.id))}
                />
              </div>
            )
          })}
        </fieldset>
      ))}
      <AddComponentRow types={types} onAdd={onAddComponent} initial={initialAdd} />
    </section>
  )
}
