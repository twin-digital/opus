import { manifestEntries, type PackageRef, type PackageSide, type PackagesPart } from '@thrashplay/wishem-core'
import { AddPackageForm, type AddPackageFormValues } from './AddPackageForm.js'
import { Button } from './Button.js'
import { InstallBadge, InstallStatus } from './InstallStatus.js'
import { PackageList, type PackageRow } from './PackageList.js'
import { Panel } from './Panel.js'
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
}

const SIDES: readonly PackageSide[] = ['workbench', 'product']

const rowsOf = (part: PackagesPart, side: PackageSide): PackageRow[] | 'not-valid' => {
  const entries = manifestEntries(part.files[`${side}/package.json`])
  if (entries === undefined) {
    return part.files[`${side}/package.json`] === null ? [] : 'not-valid'
  }
  const first = entries.filter((entry, index) => entries.findIndex((other) => other.name === entry.name) === index)
  return first.map((entry) => ({
    name: entry.name,
    range: entry.range,
    version: part.installed[side][entry.name],
    dev: entry.field === 'devDependencies',
  }))
}

/**
 * The Packages panel: the install state, the list of each side, and the form. It holds no state and reads no hub.
 * A page gives it the part and the page state.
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
}: PackagesPanelProps) => {
  const installing = part.install.status === 'pending' || part.install.status === 'running'
  return (
    <Panel
      title='Packages'
      headerEnd={
        <div className='flex flex-wrap items-center justify-end gap-2'>
          <InstallBadge install={part.install} />
          <Button disabled={disabled || installing} onClick={onReinstall}>
            Reinstall all
          </Button>
        </div>
      }
    >
      <InstallStatus install={part.install} disabled={disabled} onInstall={onInstall} />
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
