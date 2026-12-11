import type { PackagesPart } from '@thrashplay/wishem-core'
import { describe, expect, it, vi } from 'vitest'
import { pressElement } from '../test/press.js'
import { useRender } from '../test/render.js'
import { PackagesPanel, type PackagesPanelProps } from './PackagesPanel.js'

const manifest = (dependencies: Record<string, string>, devDependencies: Record<string, string> = {}) =>
  JSON.stringify({ dependencies, devDependencies })

const part = (overrides: Partial<PackagesPart> = {}): PackagesPart => ({
  files: {
    'workbench/package.json': null,
    'product/package.json': manifest({ noise: '^1.0.0' }, { png: '~2.1.0' }),
    'pnpm-lock.yaml': null,
  },
  install: { status: 'installed' },
  installed: { workbench: {}, product: { noise: '1.0.0' } },
  ...overrides,
})

describe('PackagesPanel', () => {
  const view = useRender()
  const text = () => view.container.textContent
  const button = (name: string) =>
    Array.from(view.container.querySelectorAll('button')).find(
      (b) => b.textContent === name || b.getAttribute('aria-label') === name,
    )
  const lists = () => Array.from(view.container.querySelectorAll('h3')).map((h) => h.parentElement)

  const draw = (props: Partial<PackagesPanelProps> = {}) => {
    const handlers = {
      onFormChange: vi.fn(),
      onAdd: vi.fn(),
      onOpenCheck: vi.fn(),
      onCancelCheck: vi.fn(),
      onRemove: vi.fn(),
      onInstall: vi.fn(),
      onReinstall: vi.fn(),
    }
    const full: PackagesPanelProps = {
      part: part(),
      form: { name: '', range: 'latest', side: 'product' },
      ...handlers,
      ...props,
    }
    view.draw(<PackagesPanel {...full} />)
    return { props: full, ...handlers }
  }

  it('shows the title, the badge, and `Reinstall all` in the header', () => {
    draw()
    const header = view.container.querySelector('[data-slot="header"]')
    expect(header?.querySelector('h2')?.textContent).toBe('Packages')
    expect(header?.textContent).toContain('Installed')
    expect(header?.textContent).toContain('Reinstall all')
  })

  it('shows the problem of a field under the field', () => {
    draw({ problems: { name: 'The name is bad.' } })
    expect(view.container.querySelector('form')?.textContent).toContain('The name is bad.')
  })

  it('shows a list for the workbench and a list for the product, in that order', () => {
    draw()
    expect(Array.from(view.container.querySelectorAll('h3')).map((h) => h.textContent)).toEqual([
      'Workbench',
      'Product',
    ])
  })

  it('shows the rows with the installed versions: two sides', () => {
    draw()
    const [workbench, product] = lists()
    expect(workbench?.textContent).toContain('No packages.')
    expect(product?.textContent).toContain('noise')
    expect(product?.textContent).toContain('^1.0.0')
    expect(product?.textContent).toContain('1.0.0')
    expect(product?.textContent).toContain('png')
    expect(product?.textContent).toContain('Not installed')
    expect(product?.querySelectorAll('li')).toHaveLength(2)
  })

  it('marks the rows of devDependencies with `dev`', () => {
    draw()
    const rows = Array.from(view.container.querySelectorAll('li'))
    expect(rows.find((r) => r.textContent.includes('noise'))?.textContent).not.toContain('dev')
    expect(rows.find((r) => r.textContent.includes('png'))?.textContent).toContain('dev')
  })

  it('shows the problem in place of the list for a file that is not a JSON object', () => {
    draw({
      part: part({
        files: {
          'workbench/package.json': '[1]',
          'product/package.json': manifest({ noise: '^1.0.0' }),
          'pnpm-lock.yaml': null,
        },
      }),
    })
    const [workbench, product] = lists()
    expect(workbench?.textContent).toContain('workbench/package.json is not a JSON object. Correct the file.')
    expect(workbench?.querySelector('li')).toBeNull()
    expect(product?.querySelector('li')).not.toBeNull()
  })

  it('shows `No packages.` for a side with no file', () => {
    draw({
      part: part({
        files: { 'workbench/package.json': null, 'product/package.json': null, 'pnpm-lock.yaml': null },
      }),
    })
    expect(text().match(/No packages\./g)).toHaveLength(2)
  })

  it('shows a Remove button only for dependencies and devDependencies rows', () => {
    draw({
      part: part({
        files: {
          'workbench/package.json': null,
          'product/package.json': JSON.stringify({
            dependencies: { noise: '^1.0.0' },
            devDependencies: { png: '~2.1.0' },
            optionalDependencies: { opt: '^1.0.0' },
            peerDependencies: { peer: '^1.0.0' },
          }),
          'pnpm-lock.yaml': null,
        },
      }),
    })
    expect(button('Remove noise')).toBeDefined()
    expect(button('Remove png')).toBeDefined()
    expect(button('Remove opt')).toBeUndefined()
    expect(button('Remove peer')).toBeUndefined()
  })

  it('lists the rows of a side that has only optional and peer dependencies', () => {
    draw({
      part: part({
        files: {
          'workbench/package.json': JSON.stringify({ optionalDependencies: { opt: '^1.0.0' } }),
          'product/package.json': JSON.stringify({ peerDependencies: { peer: '^2.0.0' } }),
          'pnpm-lock.yaml': null,
        },
      }),
    })
    const [workbench, product] = lists()
    expect(workbench?.textContent).toContain('opt')
    expect(workbench?.textContent).toContain('optional')
    expect(product?.textContent).toContain('peer')
    expect(product?.textContent).toContain('^2.0.0')
    expect(text()).not.toContain('No packages.')
    expect(view.container.querySelectorAll('li button')).toHaveLength(0)
  })

  it('announces the install state with role status', () => {
    draw()
    const status = view.container.querySelector('[data-slot="header"] [role="status"]')
    expect(status?.textContent).toContain('Installed')
  })

  it('moves the focus to the install badge when Install leaves after a press', () => {
    const { props } = draw({ part: part({ install: { status: 'needed' } }) })
    const install = button('Install')
    install?.focus()
    expect(document.activeElement).toBe(install)
    pressElement(install ?? view.container)
    view.draw(<PackagesPanel {...props} part={part({ install: { status: 'pending' } })} />)
    const status = view.container.querySelector('[data-slot="header"] [role="status"]')
    expect(status?.textContent).toContain('Installing')
    expect(document.activeElement).toBe(status)
  })

  it('moves no focus when the state leaves needed with no press of Install', () => {
    const { props } = draw({ part: part({ install: { status: 'needed' } }) })
    view.draw(<PackagesPanel {...props} part={part({ install: { status: 'installed' } })} />)
    expect(document.activeElement).toBe(document.body)
  })

  describe('the install state', () => {
    it('shows `Needs install` with the line and `Install`, which calls onInstall', () => {
      const { onInstall } = draw({ part: part({ install: { status: 'needed' } }) })
      expect(text()).toContain('Needs install')
      expect(text()).toContain('A package file changed on the disk.')
      pressElement(button('Install') ?? view.container)
      expect(onInstall).toHaveBeenCalledOnce()
    })

    it('shows `Installing` and disables `Reinstall all` for pending and running', () => {
      for (const status of ['pending', 'running'] as const) {
        const { onReinstall } = draw({ part: part({ install: { status } }) })
        expect(text()).toContain('Installing')
        expect(button('Reinstall all')?.hasAttribute('disabled')).toBe(true)
        pressElement(button('Reinstall all') ?? view.container)
        expect(onReinstall).not.toHaveBeenCalled()
      }
    })

    it('calls onReinstall with `Reinstall all`', () => {
      const { onReinstall } = draw()
      pressElement(button('Reinstall all') ?? view.container)
      expect(onReinstall).toHaveBeenCalledOnce()
    })

    it('shows the failed callout with the message and the lines', () => {
      draw({ part: part({ install: { status: 'failed', message: 'It failed.', lines: ['one', 'two'] } }) })
      expect(text()).toContain('Install failed')
      expect(text()).toContain('The install failed')
      expect(text()).toContain('It failed.')
      expect(view.container.querySelector('pre')?.textContent).toBe('one\ntwo')
    })

    it('shows a message and lines with markup as text', () => {
      draw({
        part: part({
          install: {
            status: 'failed',
            message: '<img src=x onerror=alert(1)>',
            lines: ['<script>', '<script>x</script>'],
          },
        }),
      })
      expect(text()).toContain('<img src=x onerror=alert(1)>')
      expect(view.container.querySelector('img')).toBeNull()
      expect(view.container.querySelector('script')).toBeNull()
    })

    it('shows the callout `New versions` with the name', () => {
      draw({ part: part({ install: { status: 'installed', restart: [{ side: 'product', name: 'noise' }] } }) })
      expect(text()).toContain('New versions')
      expect(text()).toContain('noise (product) changed.')
    })
  })

  describe('the form', () => {
    it('passes the form values and the notice, and sends with onAdd', () => {
      const { onAdd } = draw({
        form: { name: 'noise', range: '^1', side: 'workbench' },
        notice: 'Not added. The name is not valid.',
      })
      expect(view.container.querySelector<HTMLInputElement>('input')?.value).toBe('noise')
      expect(text()).toContain('Not added. The name is not valid.')
      pressElement(button('Add package') ?? view.container)
      expect(onAdd).toHaveBeenCalledOnce()
    })

    it('shows the loading state of `Add package` while sending', () => {
      draw({ sending: true })
      expect(button('Add package')?.getAttribute('aria-busy')).toBe('true')
    })
  })

  describe('remove', () => {
    it('names each Remove button and calls onOpenCheck with the side and the name', () => {
      const { onOpenCheck } = draw()
      pressElement(button('Remove noise') ?? view.container)
      expect(onOpenCheck).toHaveBeenCalledExactlyOnceWith({ side: 'product', name: 'noise' })
    })

    it('draws the check below its row and not in the other list', () => {
      const { onCancelCheck, onRemove } = draw({
        check: { side: 'product', name: 'noise', scripts: ['scripts/Count.ts'] },
      })
      const [workbench, product] = lists()
      expect(workbench?.textContent).not.toContain('Remove noise from the product?')
      const row = Array.from(product?.querySelectorAll('li') ?? []).find((r) => r.textContent.includes('noise'))
      expect(row?.textContent).toContain('Remove noise from the product?')
      expect(row?.textContent).toContain('scripts/Count.ts')
      pressElement(
        Array.from(row?.querySelectorAll('button') ?? []).find((b) => b.textContent === 'Cancel') ?? view.container,
      )
      expect(onCancelCheck).toHaveBeenCalledOnce()
      pressElement(
        Array.from(row?.querySelectorAll('button') ?? []).find(
          (b) => b.textContent === 'Remove' && !b.hasAttribute('aria-label'),
        ) ?? view.container,
      )
      expect(onRemove).toHaveBeenCalledOnce()
    })

    it('puts the Remove of the row before `Cancel` and `Remove` of the check', () => {
      draw({ check: { side: 'product', name: 'noise', scripts: [] } })
      const buttons = Array.from(view.container.querySelectorAll('button')).map(
        (b) => b.getAttribute('aria-label') ?? b.textContent,
      )
      const noise = buttons.indexOf('Remove noise')
      expect(buttons.slice(noise, noise + 3)).toEqual(['Remove noise', 'Cancel', 'Remove'])
    })

    it('moves focus to `Cancel` on the open, and back to the Remove of the row on the close', () => {
      const { props } = draw()
      const check = { side: 'product', name: 'noise', scripts: [] } as const
      view.draw(<PackagesPanel {...props} check={check} />)
      expect(document.activeElement?.textContent).toBe('Cancel')
      view.draw(<PackagesPanel {...props} check={undefined} />)
      expect(document.activeElement).toBe(button('Remove noise'))
    })

    it('moves focus to the heading of the list when the row is gone', () => {
      const { props } = draw({ check: { side: 'product', name: 'noise', scripts: [] } })
      view.draw(
        <PackagesPanel
          {...props}
          check={undefined}
          part={part({
            files: {
              'workbench/package.json': null,
              'product/package.json': manifest({}, { png: '~2.1.0' }),
              'pnpm-lock.yaml': null,
            },
          })}
        />,
      )
      expect(document.activeElement).toBe(Array.from(view.container.querySelectorAll('h3'))[1])
    })

    it('shows the check of the workbench list in the workbench list', () => {
      draw({
        part: part({
          files: {
            'workbench/package.json': manifest({ zod: '^4.0.0' }),
            'product/package.json': manifest({ zod: '^4.0.0' }),
            'pnpm-lock.yaml': null,
          },
        }),
        check: { side: 'workbench', name: 'zod', scripts: [] },
      })
      const [workbench, product] = lists()
      expect(workbench?.textContent).toContain('Remove zod from the workbench?')
      expect(product?.textContent).not.toContain('Remove zod from the workbench?')
    })
  })

  it('keeps the Tab order of the spec', () => {
    draw({
      part: part({ install: { status: 'failed', message: 'x', lines: ['y'] } }),
      check: { side: 'product', name: 'noise', scripts: [] },
    })
    const tabbable = Array.from(view.container.querySelectorAll<HTMLElement>('button, input, pre')).filter(
      (e) => e.tabIndex >= 0 && !(e as HTMLButtonElement).disabled,
    )
    const names = tabbable.map(
      (e) => (e as HTMLInputElement).labels?.[0]?.textContent ?? e.getAttribute('aria-label') ?? e.textContent,
    )
    expect(names).toEqual([
      'Reinstall all',
      'y',
      'Remove noise',
      'Cancel',
      'Remove',
      'Remove png',
      'Name',
      'Range',
      'Side',
      'Add package',
    ])
  })

  describe('disabled', () => {
    it('disables each button and field and shows `Not connected`', () => {
      const { onAdd, onInstall, onReinstall, onOpenCheck } = draw({
        disabled: true,
        part: part({ install: { status: 'needed' } }),
      })
      for (const element of Array.from(view.container.querySelectorAll('button, input'))) {
        expect((element as HTMLButtonElement).disabled).toBe(true)
      }
      expect(text()).toContain('Not connected')
      for (const name of ['Install', 'Reinstall all', 'Add package', 'Remove noise']) {
        pressElement(button(name) ?? view.container)
      }
      expect(onAdd).not.toHaveBeenCalled()
      expect(onInstall).not.toHaveBeenCalled()
      expect(onReinstall).not.toHaveBeenCalled()
      expect(onOpenCheck).not.toHaveBeenCalled()
    })

    it('disables each button and field, with an open check', () => {
      draw({ disabled: true, check: { side: 'product', name: 'noise', scripts: ['a.ts'] } })
      expect(button('Cancel')).toBeDefined()
      const controls = Array.from(view.container.querySelectorAll('button, input, select, textarea'))
      expect(controls.length).toBeGreaterThan(5)
      for (const element of controls) {
        expect((element as HTMLButtonElement).disabled).toBe(true)
      }
    })
  })

  it('draws one row and one check for a name in two fields of a side', () => {
    const text2 = JSON.stringify({ dependencies: { noise: '^1.0.0' }, peerDependencies: { noise: '^1.0.0' } })
    draw({
      part: part({ files: { 'workbench/package.json': null, 'product/package.json': text2, 'pnpm-lock.yaml': null } }),
      check: { side: 'product', name: 'noise', scripts: [] },
    })
    expect(view.container.querySelectorAll('li[data-package="noise"]')).toHaveLength(1)
    expect(text().match(/Remove noise from the product\?/g)).toHaveLength(1)
  })

  describe('the fold', () => {
    const body = () => view.container.querySelector<HTMLElement>('[data-slot="body"]')

    it('has the button Fold Packages and gives the other state to onFold', () => {
      const onFold = vi.fn()
      draw({ folded: false, onFold })
      const fold = button('Fold Packages')
      expect(fold?.getAttribute('aria-expanded')).toBe('true')
      pressElement(fold as Element)
      expect(onFold).toHaveBeenCalledWith(true)
    })

    it('shows only the header and the button Open Packages when it is folded', () => {
      draw({ folded: true, onFold: vi.fn() })
      expect(button('Open Packages')?.getAttribute('aria-expanded')).toBe('false')
      expect(body()?.hidden).toBe(true)
      expect(view.container.querySelector('h2')?.textContent).toBe('Packages')
    })

    it('keeps the text of the form while it is folded', () => {
      const form = { name: 'left-pad', range: 'latest', side: 'product' as const }
      draw({ folded: false, onFold: vi.fn(), form })
      const field = view.container.querySelector('input')
      draw({ folded: true, onFold: vi.fn(), form })
      expect(view.container.querySelector('input')).toBe(field)
      expect((field as HTMLInputElement).value).toBe('left-pad')
    })

    it('draws no fold button with no onFold', () => {
      draw()
      expect(button('Fold Packages')).toBeUndefined()
    })
  })
})
