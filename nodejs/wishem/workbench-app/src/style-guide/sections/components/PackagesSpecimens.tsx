import type { InstallState, PackagesPart } from '@thrashplay/wishem-core'
import type { ReactNode } from 'react'
import { AddPackageForm, type AddPackageFormProps } from '../../../components/AddPackageForm.js'
import { InstallBadge, InstallStatus } from '../../../components/InstallStatus.js'
import { PackageList, type PackageListProps, type PackageRow } from '../../../components/PackageList.js'
import { PackagesPanel, type PackagesPanelProps } from '../../../components/PackagesPanel.js'
import { RemovePackageCheck, type RemovePackageCheckProps } from '../../../components/RemovePackageCheck.js'
import { Specimen } from '../../Specimen.js'

const noop = () => undefined

const ROWS: PackageRow[] = [
  { name: 'noise', range: '^1.0.0', version: '1.0.2', dev: false },
  { name: '@scope/png-tools', range: '~2.1.0', version: '2.1.4', dev: false },
  { name: 'vitest', range: '^4.0.0', version: '4.1.11', dev: true },
]

const NOT_INSTALLED: PackageRow[] = [
  { name: 'noise', range: '^1.0.0', dev: false },
  { name: 'vitest', range: '^4.0.0', dev: true },
]

const FORM = { name: '', range: 'latest', side: 'product' } as const
const FILLED = { name: 'noise', range: '^1.0.0', side: 'product' } as const
const SCRIPTS = ['scripts/Count.ts', 'scripts/Color.ts']

const manifest = (dependencies: Record<string, string>, devDependencies: Record<string, string> = {}) =>
  JSON.stringify({ dependencies, devDependencies })

const part = (install: InstallState): PackagesPart => ({
  files: {
    'workbench/package.json': manifest({ zod: '^4.0.0' }),
    'product/package.json': manifest({ noise: '^1.0.0', '@scope/png-tools': '~2.1.0' }, { vitest: '^4.0.0' }),
    'pnpm-lock.yaml': null,
  },
  install,
  installed: {
    workbench: { zod: '4.1.0' },
    product: { noise: '1.0.2', '@scope/png-tools': '2.1.4' },
  },
})

const Box = ({ children }: { children: ReactNode }) => <div className='bg-surface p-3'>{children}</div>

const List = (props: Partial<PackageListProps>) => (
  <Box>
    <PackageList side='product' rows={ROWS} onRemove={noop} {...props} />
  </Box>
)

const Form = (props: Partial<AddPackageFormProps>) => (
  <Box>
    <AddPackageForm values={FORM} onChange={noop} onSubmit={noop} {...props} />
  </Box>
)

const Check = (props: Partial<RemovePackageCheckProps>) => (
  <Box>
    <RemovePackageCheck name='noise' side='product' scripts={SCRIPTS} onCancel={noop} onRemove={noop} {...props} />
  </Box>
)

const Status = ({ install, disabled }: { install: InstallState; disabled?: boolean }) => (
  <Box>
    <div className='grid gap-2.5'>
      <div>
        <InstallBadge install={install} />
      </div>
      <InstallStatus install={install} disabled={disabled} onInstall={noop} />
    </div>
  </Box>
)

const Panel = (props: Partial<PackagesPanelProps>) => (
  <PackagesPanel
    part={part({ status: 'installed' })}
    form={FORM}
    onFormChange={noop}
    onAdd={noop}
    onOpenCheck={noop}
    onCancelCheck={noop}
    onRemove={noop}
    onInstall={noop}
    onReinstall={noop}
    {...props}
  />
)

const FAILED: InstallState = {
  status: 'failed',
  message: 'pnpm stopped with code 1.',
  lines: [
    'Progress: resolved 1, reused 0, downloaded 0, added 0',
    'ERR_PNPM_NO_MATCHING_VERSION No matching version found for noise@^9.0.0',
    'This error happened while installing the dependencies of product@',
  ],
}

const RESTART: InstallState = {
  status: 'installed',
  restart: [
    { side: 'product', name: 'noise' },
    { side: 'product', name: '@scope/png-tools' },
    { side: 'workbench', name: 'zod' },
  ],
}

/**
 * The package list, the add package form, the remove check, the install status, and the Packages panel, each in each
 * state.
 */
export const PackagesSpecimens = () => (
  <div className='grid gap-4'>
    <Specimen label='Package list'>
      <List />
    </Specimen>
    <Specimen label='Package list, empty'>
      <List rows={[]} side='workbench' />
    </Specimen>
    <Specimen label='Package list, not installed'>
      <List rows={NOT_INSTALLED} />
    </Specimen>
    <Specimen label='Package list, not valid'>
      <List rows='not-valid' side='workbench' />
    </Specimen>
    <Specimen label='Package list, disabled'>
      <List disabled />
    </Specimen>
    <Specimen label='Add package'>
      <Form />
    </Specimen>
    <Specimen label='Add package, problems'>
      <Form
        values={{ name: 'Noise!', range: 'next', side: 'product' }}
        problems={{ name: 'The name is not valid.', range: 'The range is not valid.' }}
      />
    </Specimen>
    <Specimen label='Add package, sending'>
      <Form values={FILLED} sending />
    </Specimen>
    <Specimen label='Add package, not added'>
      <Form values={FILLED} notice='Not added. The workbench has no registry for this name.' />
    </Specimen>
    <Specimen label='Add package, disabled'>
      <Form disabled />
    </Specimen>
    <Specimen label='Remove check, scripts'>
      <Check />
    </Specimen>
    <Specimen label='Remove check, no script'>
      <Check scripts={[]} />
    </Specimen>
    <Specimen label='Remove check, removing'>
      <Check removing />
    </Specimen>
    <Specimen label='Install status, installing'>
      <Status install={{ status: 'running' }} />
    </Specimen>
    <Specimen label='Install status, needs install'>
      <Status install={{ status: 'needed' }} />
    </Specimen>
    <Specimen label='Install status, failed'>
      <Status install={FAILED} />
    </Specimen>
    <Specimen label='Install status, restart'>
      <Status install={RESTART} />
    </Specimen>
    <Specimen label='Install status, disabled'>
      <Status install={{ status: 'needed' }} disabled />
    </Specimen>
    <Specimen label='Packages panel'>
      <Panel />
    </Specimen>
    <Specimen label='Packages panel, installing'>
      <Panel part={part({ status: 'running' })} />
    </Specimen>
    <Specimen label='Packages panel, disabled'>
      <Panel part={part({ status: 'needed' })} disabled />
    </Specimen>
    <Specimen label='Packages panel, narrow'>
      <div className='w-[320px]' data-testid='packages-narrow'>
        <Panel
          part={part(RESTART)}
          form={FILLED}
          notice='Not added. The name is already a package of the product.'
          check={{ side: 'product', name: '@scope/png-tools', scripts: SCRIPTS }}
        />
      </div>
    </Specimen>
  </div>
)
