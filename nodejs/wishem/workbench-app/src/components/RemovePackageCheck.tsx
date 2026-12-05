import type { PackageSide } from '@thrashplay/wishem-core'
import { Button } from './Button.js'
import { Callout } from './Callout.js'

export interface RemovePackageCheckProps {
  name: string
  side: PackageSide
  /**
   * The paths of the scripts that import the package.
   */
  scripts: readonly string[]
  /**
   * Shows the loading state of `Remove`.
   */
  removing?: boolean
  /**
   * Disables `Cancel` and `Remove`.
   */
  disabled?: boolean
  onCancel: () => void
  onRemove: () => void
}

/**
 * The question before the remove of a package: the scripts that import it, `Cancel`, and `Remove`. It moves no focus.
 */
export const RemovePackageCheck = ({
  name,
  side,
  scripts,
  removing = false,
  disabled = false,
  onCancel,
  onRemove,
}: RemovePackageCheckProps) => (
  <Callout variant='warning' title={`Remove ${name} from the ${side}?`}>
    <div className='mt-1 grid gap-2'>
      {scripts.length === 0 ?
        <p className='text-small break-words'>{`No script imports ${name}.`}</p>
      : <>
          <p className='text-small break-words'>
            {`These scripts import ${name}. They fail to load after Stop and Run, or after a restart of the workbench.`}
          </p>
          <ul className='grid gap-0.5'>
            {scripts.map((path) => (
              <li key={path} className='font-mono text-small break-all text-fg'>
                {path}
              </li>
            ))}
          </ul>
        </>
      }
      <div className='flex flex-wrap justify-end gap-2'>
        <Button disabled={disabled} onClick={onCancel}>
          Cancel
        </Button>
        <Button variant='danger' loading={removing} disabled={disabled} onClick={onRemove}>
          Remove
        </Button>
      </div>
    </div>
  </Callout>
)
