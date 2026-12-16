import type { PackageRequest, RunRequest, WishRequest } from '@thrashplay/wishem-agent/wishes'
import { Badge, Button, Callout } from '@thrashplay/wishem-ui'

export interface PackageApprovalProps {
  request: WishRequest
  /**
   * The answer in flight. Both buttons are disabled, and the selected button shows its loading state.
   */
  answering?: 'allow' | 'deny'
  /**
   * Disables both buttons and shows the reason, for example `Not connected`.
   */
  disabledReason?: string
  /**
   * The line of a refused answer, for example `Not answered. <problem>`.
   */
  problem?: string
  onAllow: () => void
  onDeny: () => void
}

/**
 * Writes a size in bytes with 1000 as the base: `<n> bytes` under 1000, else kB or MB with one decimal. A size of
 * `null` gives `Unknown`.
 */
export const formatSize = (size: number | null): string => {
  if (size === null) {
    return 'Unknown'
  }
  if (size < 1000) {
    return `${String(size)} bytes`
  }
  const kilobytes = size / 1000
  if (Number(kilobytes.toFixed(1)) < 1000) {
    return `${kilobytes.toFixed(1)} kB`
  }
  return `${(size / 1_000_000).toFixed(1)} MB`
}

const termClass = 'font-mono text-label text-fg-muted uppercase'
const valueClass = 'min-w-0 font-mono text-ui break-words text-fg'

const PackageTerms = ({ request }: { request: PackageRequest }) => (
  <dl className='grid grid-cols-[auto_1fr] gap-x-3 gap-y-0.5'>
    <dt className={termClass}>Version</dt>
    <dd className={valueClass}>{request.version}</dd>
    <dt className={termClass}>Range</dt>
    <dd className={valueClass}>{request.range}</dd>
    <dt className={termClass}>Size</dt>
    <dd className={valueClass}>{formatSize(request.size)}</dd>
    <dt className={termClass}>Dependencies</dt>
    <dd className={valueClass}>{String(request.dependencies)}</dd>
    <dt className={termClass}>Install script</dt>
    <dd className={valueClass}>
      {request.installScript ?
        <span className='flex flex-wrap items-baseline gap-x-2 gap-y-1'>
          <Badge variant='warning'>Install script</Badge>
          <span className='min-w-0 font-sans text-small text-fg'>
            The workbench installs it with no install script, so it can fail.
          </span>
        </span>
      : 'None in the package'}
    </dd>
  </dl>
)

const titleOf = (request: WishRequest): string =>
  request.kind === 'run' ? `Run ${request.stage} of ${request.file}?` : `Add ${request.name} to the ${request.side}?`

const priceText = (price: RunRequest['price']): string => {
  if (price === null) {
    return ''
  }
  return price === 'unknown' ? ' The price is not known.' : ` The price is about $${String(price)}.`
}

/**
 * The question of a wish to the designer. A package request shows the title, the version, the range that goes into
 * `package.json`, the size, the count of dependencies, and the install script. A run request shows the stage, the
 * file, and the price. Each question has the buttons `Allow` and `Deny`. All content comes from props, and each text
 * shows as a string child. The component moves no focus. The wrapper is a polite live region.
 */
export const PackageApproval = ({
  request,
  answering,
  disabledReason,
  problem,
  onAllow,
  onDeny,
}: PackageApprovalProps) => {
  const inert = answering !== undefined || disabledReason !== undefined
  return (
    <div aria-live='polite' data-package-request=''>
      <Callout variant='warning' title={titleOf(request)}>
        <div className='mt-1 grid gap-2'>
          {request.kind === 'run' ?
            <p className='text-small break-words text-fg'>{`This stage costs money.${priceText(request.price)}`}</p>
          : <PackageTerms request={request} />}
          <div className='flex flex-wrap gap-2'>
            <Button
              variant='maker'
              loading={answering === 'allow'}
              disabled={inert}
              focusableWhenDisabled
              onClick={onAllow}
            >
              Allow
            </Button>
            <Button loading={answering === 'deny'} disabled={inert} focusableWhenDisabled onClick={onDeny}>
              Deny
            </Button>
          </div>
          {disabledReason !== undefined && <p className='text-small text-fg-muted'>{disabledReason}</p>}
          {problem !== undefined && (
            <p data-shown-error='' className='text-small break-words text-danger-text'>
              {problem}
            </p>
          )}
        </div>
      </Callout>
    </div>
  )
}
