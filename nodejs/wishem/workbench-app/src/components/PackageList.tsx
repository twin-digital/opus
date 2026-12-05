import type { PackageSide } from '@thrashplay/wishem-core'
import { useLayoutEffect, useRef, type ReactNode } from 'react'
import { Badge } from './Badge.js'
import { Button } from './Button.js'
import { Callout } from './Callout.js'

export interface PackageRow {
  name: string
  range: string
  /**
   * The installed version. With no version, the row shows `Not installed`.
   */
  version?: string
  /**
   * The package is in `devDependencies`.
   */
  dev: boolean
  /**
   * The package is in `optionalDependencies` or `peerDependencies`. The row has no `Remove` button.
   */
  kind?: 'optional' | 'peer'
}

export interface PackageListProps {
  side: PackageSide
  /**
   * The rows of the side, or `not-valid` when the `package.json` of the side is not a JSON object.
   */
  rows: readonly PackageRow[] | 'not-valid'
  /**
   * Disables each `Remove` button.
   */
  disabled?: boolean
  onRemove: (name: string) => void
  /**
   * The remove check. It shows below the row `checkFor`.
   */
  check?: ReactNode
  checkFor?: string
}

const SIDE_LABEL: Record<PackageSide, string> = { workbench: 'Workbench', product: 'Product' }

/**
 * The packages of one side, one row for each package. The focus moves to `Cancel` of the check when it opens. When it
 * closes, the focus goes to `Remove` of its row, or to the heading when that button is gone or disabled. A first draw
 * with an open check moves no focus.
 */
export const PackageList = ({ side, rows, disabled = false, onRemove, check, checkFor }: PackageListProps) => {
  const rootRef = useRef<HTMLDivElement>(null)
  const headingRef = useRef<HTMLHeadingElement>(null)
  const previousCheckFor = useRef(checkFor)

  useLayoutEffect(() => {
    const before = previousCheckFor.current
    if (before === checkFor) {
      return
    }
    previousCheckFor.current = checkFor
    const buttons = Array.from(rootRef.current?.querySelectorAll('button') ?? [])
    if (checkFor !== undefined) {
      buttons
        .find((button) => button.textContent === 'Cancel' && button.closest('li')?.dataset.package === checkFor)
        ?.focus()
      return
    }
    const remove = buttons.find((button) => button.getAttribute('aria-label') === `Remove ${before ?? ''}`)
    if (remove !== undefined && !remove.disabled) {
      remove.focus()
    } else {
      headingRef.current?.focus()
    }
  })

  return (
    <div ref={rootRef} className='grid gap-1.5'>
      <h3 ref={headingRef} tabIndex={-1} className='font-mono text-label text-fg-muted uppercase'>
        {SIDE_LABEL[side]}
      </h3>
      {rows === 'not-valid' ?
        <Callout variant='danger'>{`${side}/package.json is not a JSON object. Correct the file.`}</Callout>
      : rows.length === 0 ?
        <p className='text-small text-fg-muted'>No packages.</p>
      : <ul className='grid gap-1'>
          {rows.map((row) => (
            <li key={`${row.name}:${row.kind ?? String(row.dev)}`} data-package={row.name} className='grid gap-1.5'>
              <div className='flex flex-wrap items-center gap-x-2 gap-y-1'>
                <span className='font-mono text-ui break-all text-fg'>{row.name}</span>
                <span className='font-mono text-small break-all text-fg-muted'>{row.range}</span>
                {row.version === undefined ?
                  <Badge variant='warning'>Not installed</Badge>
                : <Badge>{row.version}</Badge>}
                {row.dev && <Badge>dev</Badge>}
                {row.kind !== undefined && <Badge>{row.kind}</Badge>}
                {row.kind === undefined && (
                  <span className='ml-auto'>
                    <Button
                      variant='quiet'
                      accessibleName={`Remove ${row.name}`}
                      disabled={disabled}
                      onClick={() => {
                        onRemove(row.name)
                      }}
                    >
                      Remove
                    </Button>
                  </span>
                )}
              </div>
              {checkFor === row.name && check}
            </li>
          ))}
        </ul>
      }
    </div>
  )
}
