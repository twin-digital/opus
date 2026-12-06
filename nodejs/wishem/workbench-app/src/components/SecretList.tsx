import { useLayoutEffect, useRef, type ReactNode } from 'react'
import { Button } from '@thrashplay/wishem-ui'

export interface SecretListProps {
  /**
   * The names of the secrets, one row for each.
   */
  names: readonly string[]
  /**
   * The path of the store file. It shows under the heading.
   */
  file?: string
  /**
   * Shows in place of the rows, for example the empty text or the state of a read.
   */
  placeholder?: ReactNode
  /**
   * Disables the row buttons.
   */
  disabled?: boolean
  /**
   * The name whose replace form is open. The form shows below its row.
   */
  replacing?: string
  /**
   * The name whose remove check is open. The check shows below its row.
   */
  checking?: string
  onReplace: (name: string) => void
  onRemove: (name: string) => void
  renderForm: (name: string) => ReactNode
  renderCheck: (name: string) => ReactNode
}

/**
 * The group `Secrets`: a row for each name with `Replace` and `Remove`. The focus moves to the field of a form that
 * opens and to `Cancel` of a check that opens. When a form or a check closes, the focus goes to its button in the
 * row, or to the heading when that button is gone. A first draw moves no focus.
 */
export const SecretList = ({
  names,
  file,
  placeholder,
  disabled = false,
  replacing,
  checking,
  onReplace,
  onRemove,
  renderForm,
  renderCheck,
}: SecretListProps) => {
  const rootRef = useRef<HTMLDivElement>(null)
  const headingRef = useRef<HTMLHeadingElement>(null)
  const previous = useRef({ replacing, checking })

  useLayoutEffect(() => {
    const before = previous.current
    previous.current = { replacing, checking }
    const root = rootRef.current
    const row = (name: string) =>
      Array.from(root?.querySelectorAll<HTMLElement>('li') ?? []).find((li) => li.dataset.secret === name)
    const buttonIn = (name: string, label: string) =>
      Array.from(row(name)?.querySelectorAll('button') ?? []).find(
        (button) => button.getAttribute('aria-label') === label,
      )
    const back = (name: string, label: string) => {
      const button = buttonIn(name, label)
      ;(button !== undefined && !button.disabled ? button : headingRef.current)?.focus()
    }
    if (replacing !== before.replacing) {
      if (replacing !== undefined) {
        row(replacing)?.querySelector('input')?.focus()
      } else if (before.replacing !== undefined) {
        back(before.replacing, `Replace ${before.replacing}`)
      }
    }
    if (checking !== before.checking) {
      if (checking !== undefined) {
        Array.from(row(checking)?.querySelectorAll('button') ?? [])
          .find((button) => button.textContent === 'Cancel')
          ?.focus()
      } else if (before.checking !== undefined) {
        back(before.checking, `Remove ${before.checking}`)
      }
    }
  })

  return (
    <div ref={rootRef} className='grid gap-1.5'>
      <h3 ref={headingRef} tabIndex={-1} className='font-mono text-label text-fg-muted uppercase'>
        Secrets
      </h3>
      {file !== undefined && <p className='font-mono text-small break-all text-fg-muted'>{file}</p>}
      {placeholder ?? (
        <ul className='grid gap-1.5'>
          {names.map((name) => (
            <li key={name} data-secret={name} className='grid gap-1.5'>
              <div className='flex flex-wrap items-center gap-x-2 gap-y-1'>
                <span className='font-mono text-ui break-all text-fg'>{name}</span>
                <span className='ml-auto flex gap-1'>
                  <Button
                    variant='quiet'
                    accessibleName={`Replace ${name}`}
                    disabled={disabled}
                    onClick={() => {
                      onReplace(name)
                    }}
                  >
                    Replace
                  </Button>
                  <Button
                    variant='quiet'
                    accessibleName={`Remove ${name}`}
                    disabled={disabled}
                    onClick={() => {
                      onRemove(name)
                    }}
                  >
                    Remove
                  </Button>
                </span>
              </div>
              {replacing === name && renderForm(name)}
              {checking === name && renderCheck(name)}
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}
