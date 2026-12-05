import type { InstallState, PackageRef } from '@thrashplay/wishem-core'
import { Badge } from './Badge.js'
import { Button } from './Button.js'
import { Callout } from './Callout.js'
import { Spinner } from './Spinner.js'

export interface InstallBadgeProps {
  install: InstallState
}

/**
 * The badge of the install state: `Installed`, `Installing`, `Needs install`, or `Install failed`.
 */
export const InstallBadge = ({ install }: InstallBadgeProps) => {
  switch (install.status) {
    case 'installed':
      return <Badge variant='success'>Installed</Badge>
    case 'pending':
    case 'running':
      return (
        <Badge variant='info'>
          <Spinner />
          Installing
        </Badge>
      )
    case 'needed':
      return <Badge variant='warning'>Needs install</Badge>
    case 'failed':
      return <Badge variant='danger'>Install failed</Badge>
  }
}

export interface InstallStatusProps {
  install: InstallState
  /**
   * Disables `Install`.
   */
  disabled?: boolean
  onInstall: () => void
}

const pronoun = (refs: readonly PackageRef[]) => (refs.length === 1 ? 'it' : 'them')

const RestartCallout = ({ restart }: { restart: readonly PackageRef[] }) => {
  const product = restart.filter((ref) => ref.side === 'product')
  const workbench = restart.filter((ref) => ref.side === 'workbench')
  return (
    <Callout variant='info' title='New versions'>
      <div className='mt-1 grid gap-1 text-small'>
        <p className='break-words'>{`${restart.map((ref) => `${ref.name} (${ref.side})`).join(', ')} changed.`}</p>
        {product.length > 0 && <p>{`Press Stop and Run to load ${pronoun(product)} in the product.`}</p>}
        {workbench.length > 0 && (
          <p>{`Restart the workbench to load ${pronoun(workbench)} in the workbench scripts.`}</p>
        )}
      </div>
    </Callout>
  )
}

/**
 * The body of the install state: the `Install` line for `needed`, the failed callout with the lines of the install,
 * and the callout `New versions` for `restart`. Other states have no body. The texts show as text. Use `InstallBadge`
 * for the header.
 */
export const InstallStatus = ({ install, disabled = false, onInstall }: InstallStatusProps) => {
  switch (install.status) {
    case 'needed':
      return (
        <div className='flex flex-wrap items-center gap-2'>
          <p className='text-small'>A package file changed on the disk.</p>
          <Button disabled={disabled} onClick={onInstall}>
            Install
          </Button>
        </div>
      )
    case 'failed':
      return (
        <Callout variant='danger' title='The install failed'>
          <div className='mt-1 grid gap-1.5'>
            <p className='text-small break-words'>{install.message}</p>
            {install.lines.length > 0 && (
              <pre
                tabIndex={0}
                className='max-h-48 overflow-auto rounded-sm border border-line bg-ground p-2 font-mono text-small text-fg st-focus-visible:outline-2 st-focus-visible:outline-offset-2 st-focus-visible:outline-maker-text'
              >
                {install.lines.join('\n')}
              </pre>
            )}
          </div>
        </Callout>
      )
    case 'installed':
      return install.restart !== undefined && install.restart.length > 0 ?
          <RestartCallout restart={install.restart} />
        : null
    default:
      return null
  }
}
