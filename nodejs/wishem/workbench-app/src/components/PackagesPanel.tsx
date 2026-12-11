import { useLayoutEffect, useRef } from 'react'
import { manifestEntries, type PackageRef, type PackageSide, type PackagesPart } from '@thrashplay/wishem-core'
import { AddPackageForm, type AddPackageFormValues } from './AddPackageForm.js'
import { Button, Panel } from '@thrashplay/wishem-ui'
import { InstallBadge, InstallStatus } from './InstallStatus.js'
import { PackageList, type PackageRow } from './PackageList.js'
import { RemovePackageCheck } from './RemovePackageCheck.js'

export interface PackagesPanelProps {
  part: PackagesPart
  /**
   * Disables each button and field, and shows `Not connected`.
   */
  disabled?: boolean
  form: AddPackageFormValues
  onFormChange: (form: AddPackageFormValues) => void
  sending?: boolean
  /**
   * The problem of a field. The field shows it under its label.
   */
  problems?: { name?: string; range?: string }
  /**
   * The outcome line: `Not added. <problem>`, `Not removed. <problem>`, or `Not sent.`
   */
  notice?: string
  /**
   * The open remove check, with the paths of the scripts that import the package.
   */
  check?: { side: PackageSide; name: string; scripts: readonly string[] }
  removing?: boolean
  onAdd: () => void
  onOpenCheck: (ref: PackageRef) => void
  onCancelCheck: () => void
  onRemove: () => void
  onInstall: () => void
  onReinstall: () => void
  /**
   * A folded panel shows only its header. Only with `onFold`. Default false.
   */
  folded?: boolean
  /**
   * Draws the fold button in the header.
   */
  onFold?: (folded: boolean) => void
}

const SIDES: readonly PackageSide[] = ['workbench', 'product']

const rowsOf = (part: PackagesPart, side: PackageSide): PackageRow[] | 'not-valid' => {
  const entries = manifestEntries(part.files[`${side}/package.json`])
  if (entries === undefined) {
    return part.files[`${side}/package.json`] === null ? [] : 'not-valid'
  }
  const rowOf = (entry: (typeof entries)[number]): PackageRow => ({
    name: entry.name,
    range: entry.range,
    version: part.installed[side][entry.name],
    dev: entry.field === 'devDependencies',
    ...(entry.field === 'optionalDependencies' ? { kind: 'optional' as const }
    : entry.field === 'peerDependencies' ? { kind: 'peer' as const }
    : {}),
  })
  const removable = entries.filter((entry) => entry.field === 'dependencies' || entry.field === 'devDependencies')
  const others = entries.filter((entry) => !removable.includes(entry))
  const rows: PackageRow[] = []
  for (const entry of [...removable, ...others]) {
    if (!rows.some((row) => row.name === entry.name)) {
      rows.push(rowOf(entry))
    }
  }
  return rows
}

/**
 * The Packages panel: the install state, the list of each side, and the form. It holds no hub state. A page gives it
 * the part and the page state. A row of `optionalDependencies` or `peerDependencies` has no `Remove` button. When a
 * person presses `Install` and the button leaves, the focus moves to the install badge.
 */
export const PackagesPanel = ({
  part,
  disabled = false,
  form,
  onFormChange,
  sending,
  problems,
  notice,
  check,
  removing,
  onAdd,
  onOpenCheck,
  onCancelCheck,
  onRemove,
  onInstall,
  onReinstall,
  folded,
  onFold,
}: PackagesPanelProps) => {
  const installing = part.install.status === 'pending' || part.install.status === 'running'
  const badgeRef = useRef<HTMLDivElement>(null)
  const installPressed = useRef(false)
  const previousStatus = useRef(part.install.status)

  useLayoutEffect(() => {
    const before = previousStatus.current
    previousStatus.current = part.install.status
    if (before !== 'needed' || part.install.status === 'needed' || !installPressed.current) {
      return
    }
    installPressed.current = false
    const active = document.activeElement
    if (active === null || active === document.body) {
      badgeRef.current?.focus()
    }
  })

  return (
    <Panel
      title='Packages'
      folded={folded}
      onFold={onFold}
      headerEnd={
        <div className='flex flex-wrap items-center justify-end gap-2'>
          <div
            ref={badgeRef}
            role='status'
            tabIndex={-1}
            className='inline-flex rounded-sm st-focus-visible:outline-2 st-focus-visible:outline-offset-2 st-focus-visible:outline-maker-text'
          >
            <InstallBadge install={part.install} />
          </div>
          <Button disabled={disabled || installing} onClick={onReinstall}>
            Reinstall all
          </Button>
        </div>
      }
    >
      <InstallStatus
        install={part.install}
        disabled={disabled}
        onInstall={() => {
          installPressed.current = true
          onInstall()
        }}
      />
      {SIDES.map((side) => (
        <PackageList
          key={side}
          side={side}
          rows={rowsOf(part, side)}
          disabled={disabled}
          onRemove={(name) => {
            onOpenCheck({ side, name })
          }}
          checkFor={check?.side === side ? check.name : undefined}
          check={
            check?.side === side ?
              <RemovePackageCheck
                name={check.name}
                side={side}
                scripts={check.scripts}
                removing={removing}
                disabled={disabled}
                onCancel={onCancelCheck}
                onRemove={onRemove}
              />
            : undefined
          }
        />
      ))}
      <AddPackageForm
        values={form}
        sending={sending}
        problems={problems}
        disabled={disabled}
        notice={notice}
        onChange={onFormChange}
        onSubmit={onAdd}
      />
    </Panel>
  )
}
