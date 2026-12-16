import { Button, Callout } from '@thrashplay/wishem-ui'
import { useEffect, useRef } from 'react'
import type { RemovalHolder, RemovalImpact } from './removal.js'

export interface RemoveCheckProps {
  kind: 'entity' | 'component' | 'asset'
  /**
   * The name or the type label.
   */
  name: string
  shortId: string
  impact: RemovalImpact
  /**
   * The store of the panel. A holder of a different store gets the model name.
   */
  store: string
  /**
   * Shows the loading state of `Remove`.
   */
  removing?: boolean
  /**
   * The refusal of the removal. It shows as an alert above the buttons.
   */
  error?: string
  onCancel: () => void
  onRemove: () => void
  onSelectHolder: (holder: RemovalHolder) => void
}

const MODEL_NAMES: Readonly<Record<string, string>> = { product: 'Product', store: 'Workbench' }

const lineOf = ({ fieldLabel, ownerText }: RemovalHolder): string => `${fieldLabel} of ${ownerText}`

/**
 * The question before the removal of an entity, a component, or an asset. It lists the fields that the removal breaks,
 * the fields that block it, and for an asset the uses that it clears. With a blocking field it has `Cancel` only. The focus goes to `Cancel` when it opens, and
 * Escape calls `onCancel`.
 */
export const RemoveCheck = ({
  kind,
  name,
  shortId,
  impact,
  store,
  removing = false,
  error,
  onCancel,
  onRemove,
  onSelectHolder,
}: RemoveCheckProps) => {
  const box = useRef<HTMLDivElement>(null)
  useEffect(() => {
    box.current?.querySelector<HTMLButtonElement>('[data-remove-check-cancel]')?.focus()
  }, [])
  const blocked = impact.blocking.length > 0
  const cleared = impact.cleared
  const named = (holder: RemovalHolder) =>
    holder.store === store ? lineOf(holder) : `${lineOf(holder)} (${MODEL_NAMES[holder.store] ?? holder.store})`
  return (
    <Callout variant='warning'>
      <div
        ref={box}
        className='grid gap-2'
        onKeyDown={(event) => {
          if (event.key === 'Escape') {
            event.preventDefault()
            event.stopPropagation()
            onCancel()
          }
        }}
      >
        <p className='text-small font-medium break-words'>{`Remove the ${kind} ${name} · ${shortId}?`}</p>
        {kind === 'asset' && cleared.length > 0 && (
          <>
            <p className='text-small break-words'>
              {cleared.length === 1 ? 'It clears 1 use.' : `It clears ${cleared.length} uses.`}
            </p>
            <p className='text-small break-words'>These fields use the asset. The removal clears them:</p>
            <ul className='grid justify-items-start gap-1 text-small'>
              {cleared.map((holder, index) => (
                <li
                  key={`${holder.store}/${holder.component}/${holder.field}/${holder.owner}/${String(index)}`}
                  className='break-words'
                >
                  {holder.ownerKind === 'entity' ?
                    <Button
                      variant='quiet'
                      onClick={() => {
                        onSelectHolder(holder)
                      }}
                    >
                      <span className='text-left break-words whitespace-normal'>{named(holder)}</span>
                    </Button>
                  : named(holder)}
                </li>
              ))}
            </ul>
          </>
        )}
        {kind !== 'asset' && impact.values > 0 && (
          <p className='text-small break-words'>
            {impact.values === 1 ? 'It loses 1 value.' : `It loses ${impact.values} values.`}
          </p>
        )}
        {impact.broken.length > 0 && (
          <>
            <p className='text-small break-words'>
              These fields name a component that the removal removes. They show as not valid after it:
            </p>
            <ul className='grid gap-1 text-small'>
              {impact.broken.map((holder) => (
                <li key={`${holder.store}/${holder.component}/${holder.field}`} className='break-words'>
                  {named(holder)}
                </li>
              ))}
            </ul>
          </>
        )}
        {blocked && (
          <>
            <p className='text-small break-words'>These fields name the entity. Clear each one first:</p>
            <ul className='grid justify-items-start gap-1 text-small'>
              {impact.blocking.map((holder) => (
                <li key={`${holder.store}/${holder.component}/${holder.field}/${holder.owner}`} className='break-words'>
                  {holder.ownerKind === 'entity' ?
                    <Button
                      variant='quiet'
                      onClick={() => {
                        onSelectHolder(holder)
                      }}
                    >
                      <span className='text-left break-words whitespace-normal'>{named(holder)}</span>
                    </Button>
                  : named(holder)}
                </li>
              ))}
            </ul>
          </>
        )}
        {error !== undefined && error !== '' && (
          <p role='alert' className='text-small break-words text-danger-text'>
            {error}
          </p>
        )}
        <div className='flex flex-wrap justify-end gap-2'>
          <Button data-remove-check-cancel='' onClick={onCancel}>
            Cancel
          </Button>
          {!blocked && (
            <Button variant='danger' loading={removing} onClick={onRemove}>
              Remove
            </Button>
          )}
        </div>
      </div>
    </Callout>
  )
}
