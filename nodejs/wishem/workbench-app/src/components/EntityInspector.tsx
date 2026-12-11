import { useEffect, useId, useRef, useState } from 'react'
import type { ComponentTypeDefinition, FieldValue, Id } from '@thrashplay/wishem-core'
import { Button, Callout, Checkbox, ZeroState } from '@thrashplay/wishem-ui'
import type { AssetOption } from './asset-list-field.js'
import { AssetHeader, type AssetHeaderProps } from './AssetHeader.js'
import { shortId } from './entity-name.js'
import { liveRow } from './live-values.js'
import {
  FieldRow,
  type ChangeOutcome,
  type ComponentOptionGroup,
  type ListChange,
  type ReferenceOption,
  type ReferenceState,
} from './FieldRow.js'

export interface InspectedComponent {
  /**
   * The ID of the component.
   */
  id: Id
  definition: ComponentTypeDefinition
  enabled: boolean
  values: Readonly<Record<Id, FieldValue>>
  /**
   * The options and the state of each `component` field, `asset` field, `asset-list` field, and `image-list` field, by field ID.
   * An `asset-list` entry and an `image-list` entry have `assets` and no `groups`.
   */
  targetFields?: Readonly<
    Record<
      Id,
      { groups?: readonly ComponentOptionGroup[]; reference?: ReferenceState; assets?: readonly AssetOption[] }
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
   * With a value, the inspector shows an asset: the header, and `Asset enabled`.
   */
  asset?: AssetHeaderProps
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

/**
 * The name and the ID of an entity, its flag, and one group of field rows for each of its components.
 */
export const EntityInspector = ({
  entity,
  options,
  onChange,
  onClear,
  onSetEntityEnabled,
  onSetComponentEnabled,
  initialFlag,
  fault,
  waits,
  onOpenType,
  bytesUrl,
  asset,
  live,
  run,
  onKeepLive,
}: EntityInspectorProps) => {
  const scope = useId()
  if (!entity) {
    return (
      <div className='h-32'>
        <ZeroState label='Inspector' message='Select an entity or an asset to change it.' />
      </div>
    )
  }
  return (
    <section aria-label={entity.name} className={`min-w-0${run ? ' border-s-4 border-info' : ''}`}>
      <div className='grid gap-0.5 px-4 py-3'>
        <h2 className='text-ui font-semibold text-fg'>{entity.name}</h2>
        <p className='font-mono text-label font-medium break-all text-fg-muted uppercase'>{entity.id}</p>
      </div>
      {asset && <AssetHeader {...asset} />}
      <EnabledBox
        name={asset ? 'Asset enabled' : 'Entity enabled'}
        checked={entity.enabled}
        onSet={onSetEntityEnabled}
        initial={initialFlag}
      />
      {entity.components.map(({ id, definition, enabled, values, targetFields }) => (
        <fieldset key={id} className='min-w-0 pb-2'>
          <legend className={`px-4 text-ui font-semibold text-fg ${onOpenType ? 'py-0.5' : 'py-2'}`}>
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
            return (
              <FieldRow
                key={field.id}
                field={field}
                value={row.value}
                saved={row.saved}
                live={liveValues !== undefined}
                onKeepLive={onKeepLive && (() => onKeepLive(id, field.id, row.value))}
                options={options}
                groups={targetFields?.[field.id]?.groups}
                reference={targetFields?.[field.id]?.reference}
                assets={targetFields?.[field.id]?.assets}
                bytesUrl={bytesUrl}
                onChange={onChange && ((value) => onChange(id, field.id, { operation: 'set-field', value }))}
                onListChange={onChange && ((change) => onChange(id, field.id, change))}
                onClear={onClear && (() => onClear(id, field.id))}
              />
            )
          })}
        </fieldset>
      ))}
    </section>
  )
}
