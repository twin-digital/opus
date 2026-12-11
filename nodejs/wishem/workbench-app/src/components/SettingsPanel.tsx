import { Callout, Panel, Spinner } from '@thrashplay/wishem-ui'
import { RemoveSecretCheck } from './RemoveSecretCheck.js'
import { SecretKeyForm } from './SecretKeyForm.js'
import { SecretList } from './SecretList.js'

export interface SettingsPanelProps {
  status: 'loading' | 'ready' | 'error'
  /**
   * The path of the store file.
   */
  file?: string
  names: readonly string[]
  /**
   * The error text of the store. It shows when the status is `error`.
   */
  error?: string
  /**
   * The outcome line, for example `The key of <name> is saved.` It shows in a region with `role="status"`.
   */
  notice?: string
  /**
   * The open replace form. `value` is the text of its field.
   */
  replacing?: { name: string; value: string; saving?: boolean; error?: string }
  /**
   * The open remove check.
   */
  checking?: { name: string; removing?: boolean; error?: string }
  onReplace: (name: string) => void
  onReplaceChange: (value: string) => void
  onReplaceSave: () => void
  onReplaceCancel: () => void
  onRemove: (name: string) => void
  onCancelRemove: () => void
  onConfirmRemove: () => void
  /**
   * A folded panel shows only its header. Only with `onFold`. Default false.
   */
  folded?: boolean
  /**
   * Draws the fold button in the header.
   */
  onFold?: (folded: boolean) => void
}

/**
 * The panel Settings with the group `Secrets`: the file of the store, the names of the secrets, and the forms to
 * replace and to remove one. It holds no state and never shows a value.
 */
export const SettingsPanel = ({
  status,
  file,
  names,
  error,
  notice,
  replacing,
  checking,
  onReplace,
  onReplaceChange,
  onReplaceSave,
  onReplaceCancel,
  onRemove,
  onCancelRemove,
  onConfirmRemove,
  folded,
  onFold,
}: SettingsPanelProps) => {
  const ready = status === 'ready'
  const placeholder =
    status === 'loading' ?
      <p className='flex items-center text-small text-fg-muted'>
        <Spinner />
        Reading the secret store
      </p>
    : status === 'error' ? <Callout variant='danger'>{error}</Callout>
    : names.length === 0 ?
      <p className='text-small text-fg-muted'>
        No secrets yet. A component type panel asks for each secret that its script declares.
      </p>
    : undefined
  return (
    <Panel title='Settings' folded={folded} onFold={onFold}>
      <div role='status' className='text-small break-words text-fg-muted empty:sr-only'>
        {notice}
      </div>
      <SecretList
        names={ready ? names : []}
        {...(ready && file !== undefined && { file })}
        placeholder={placeholder}
        replacing={replacing?.name}
        checking={checking?.name}
        onReplace={onReplace}
        onRemove={onRemove}
        renderForm={(name) => (
          <SecretKeyForm
            name={name}
            label={`New value of ${name}`}
            value={replacing?.value ?? ''}
            saving={replacing?.saving}
            error={replacing?.error}
            onChange={onReplaceChange}
            onSubmit={onReplaceSave}
            onCancel={onReplaceCancel}
          />
        )}
        renderCheck={(name) => (
          <RemoveSecretCheck
            name={name}
            removing={checking?.removing}
            error={checking?.error}
            onCancel={onCancelRemove}
            onRemove={onConfirmRemove}
          />
        )}
      />
    </Panel>
  )
}
