import { createCode, createPackages, PACKAGES_ID, type InstallState, type PackagesPart } from '@thrashplay/wishem-core'
import { createHub, type Hub, type Port } from '@thrashplay/wishem-hub'
import type { InputPort } from '@thrashplay/wishem-renderer-react'
import { act } from 'react'
import { describe, expect, it, vi } from 'vitest'
import { pressElement } from '../test/press.js'
import { useRender } from '../test/render.js'
import { PackagesTool } from './PackagesTool.js'

const manifest = (dependencies: Record<string, string>) => JSON.stringify({ dependencies })

describe('PackagesTool', () => {
  const view = useRender()

  const setup = (
    options: {
      product?: Record<string, string>
      workbench?: Record<string, string> | null
      install?: InstallState
      productCode?: Record<string, string>
      code?: Record<string, string>
    } = {},
  ) => {
    const hub: Hub = createHub({
      subsystems: [
        createCode({ id: 'code', files: options.code ?? {} }),
        createCode({ id: 'product-code', files: options.productCode ?? {} }),
        createPackages({
          files: {
            'workbench/package.json': options.workbench === null ? null : manifest(options.workbench ?? {}),
            'product/package.json': manifest(options.product ?? { noise: '^1.0.0' }),
            'pnpm-lock.yaml': null,
          },
          install: options.install ?? { status: 'installed' },
          installed: { workbench: {}, product: { noise: '1.0.0' } },
        }),
      ],
    })
    const output = hub.attach({ id: 'screen', kind: 'output' })
    const page = hub.attach({ id: 'screen-input', kind: 'input' })
    hub.start()
    return { hub, output, page }
  }
  type Setup = ReturnType<typeof setup>

  const draw = (
    s: Setup,
    input: InputPort | null = s.page,
    folded = false,
    onFold: (folded: boolean) => void = () => undefined,
  ) => {
    view.draw(
      <PackagesTool
        port={{ read: s.output.read, subscribe: s.output.subscribe, bytesUrl: (hash) => `/bytes/${hash}` }}
        input={input ?? undefined}
        folded={folded}
        onFold={onFold}
      />,
    )
  }

  const flush = () =>
    act(async () => {
      await new Promise((done) => setTimeout(done, 0))
    })
  const text = () => view.container.textContent
  const button = (name: string) =>
    Array.from(view.container.querySelectorAll('button')).find(
      (b) => b.textContent === name || b.getAttribute('aria-label') === name,
    )
  const inCheck = (name: string) =>
    Array.from(view.container.querySelectorAll('button')).find(
      (b) => b.textContent === name && !b.hasAttribute('aria-label'),
    )
  const press = async (name: string) => {
    pressElement(button(name) as HTMLElement)
    await flush()
  }
  const field = (label: string) => {
    const id = Array.from(view.container.querySelectorAll('label')).find((l) => l.textContent === label)?.htmlFor ?? ''
    return view.container.querySelector<HTMLInputElement>(`input[id="${id}"]`) as HTMLInputElement
  }
  const type = (label: string, value: string) => {
    act(() => {
      const element = field(label)
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')?.set?.call(element, value)
      element.dispatchEvent(new Event('input', { bubbles: true }))
    })
  }
  const part = (s: Setup) => s.hub.read()[PACKAGES_ID] as PackagesPart
  const sent = (s: Setup, type: string) => s.hub.record().filter((entry) => entry.type === type)

  it('passes folded and onFold to the panel', () => {
    const s = setup()
    const onFold = vi.fn()
    draw(s, s.page, true, onFold)
    const open = button('Open Packages')
    expect(open).toBeDefined()
    pressElement(open as HTMLElement)
    expect(onFold).toHaveBeenCalledWith(false)
  })

  it('shows the rows of the part with the installed versions', () => {
    const s = setup()
    draw(s)
    expect(text()).toContain('Packages')
    expect(text()).toContain('noise')
    expect(text()).toContain('^1.0.0')
    expect(text()).toContain('1.0.0')
    expect(text()).toContain('Installed')
  })

  it('sends packages/add with the values of the form, and empties the name after the outcome', async () => {
    const s = setup()
    draw(s)
    type('Name', 'png')
    type('Range', '~2.0.0')
    await press('Add package')
    const added = sent(s, 'packages/add')
    expect(added).toHaveLength(1)
    expect(added[0]?.payload).toEqual({ name: 'png', range: '~2.0.0', side: 'product' })
    expect(text()).toContain('png')
    expect(field('Name').value).toBe('')
    expect(field('Range').value).toBe('latest')
  })

  it('shows the problem of the name under the field and sends nothing', async () => {
    const s = setup()
    draw(s)
    type('Name', '../x')
    await press('Add package')
    expect(text()).toContain('The name "../x" is not the name of an npm package.')
    expect(sent(s, 'packages/add')).toHaveLength(0)
  })

  it('trims the name before the check and sends the trimmed name', async () => {
    const s = setup()
    draw(s)
    type('Name', ' noise2 ')
    await press('Add package')
    expect(text()).not.toContain('is not the name of an npm package')
    expect(sent(s, 'packages/add')[0]?.payload).toEqual({ name: 'noise2', range: 'latest', side: 'product' })
  })

  it('shows the problem of a name with an inner space', async () => {
    const s = setup()
    draw(s)
    type('Name', 'no ise')
    await press('Add package')
    expect(text()).toContain('is not the name of an npm package')
    expect(sent(s, 'packages/add')).toHaveLength(0)
  })

  it('trims the range before the check and sends the trimmed range', async () => {
    const s = setup()
    draw(s)
    type('Name', 'png')
    type('Range', ' ~2.0.0 ')
    await press('Add package')
    expect(sent(s, 'packages/add')[0]?.payload).toEqual({ name: 'png', range: '~2.0.0', side: 'product' })
  })

  it('shows the problem of the range under the field and sends nothing', async () => {
    const s = setup()
    draw(s)
    type('Name', 'png')
    type('Range', 'file:../x')
    await press('Add package')
    expect(view.container.querySelector('form')?.textContent).not.toBe('')
    expect(sent(s, 'packages/add')).toHaveLength(0)
  })

  it('removes a problem line when a value changes', async () => {
    const s = setup()
    draw(s)
    type('Name', '../x')
    await press('Add package')
    type('Name', 'png')
    expect(text()).not.toContain('is not the name of an npm package')
  })

  it('shows `Not added.` with the problem of a refused add, and keeps the values', async () => {
    const s = setup()
    draw(s)
    type('Name', 'noise')
    type('Range', '^1.0.0')
    await press('Add package')
    expect(text()).toContain('Not added. The product already has noise ^1.0.0.')
    expect(field('Name').value).toBe('noise')
    expect(field('Range').value).toBe('^1.0.0')
  })

  it('disables the form when the page has no link', () => {
    const s = setup()
    draw(s, null)
    expect((button('Add package') as HTMLButtonElement).disabled).toBe(true)
    expect(text()).toContain('Not connected')
  })

  it('opens a check that lists the scripts of the product that import the package', async () => {
    const s = setup({
      productCode: {
        'scripts/Count.ts': "import { step } from 'noise'",
        'scripts/Other.ts': "import x from 'png'",
        'scripts/Sub.ts': "import { a } from 'noise/sub'",
      },
      code: { 'scripts/AppBar.ts': "import { step } from 'noise'" },
    })
    draw(s)
    await press('Remove noise')
    expect(text()).toContain('Remove noise from the product?')
    expect(text()).toContain('scripts/Count.ts')
    expect(text()).toContain('scripts/Sub.ts')
    expect(text()).not.toContain('scripts/Other.ts')
    expect(text()).not.toContain('scripts/AppBar.ts')
    expect(sent(s, 'packages/remove')).toHaveLength(0)
  })

  it('takes the scripts of the workbench from the part code', async () => {
    const s = setup({
      workbench: { noise: '^1.0.0' },
      product: {},
      code: { 'scripts/AppBar.ts': "import { step } from 'noise'" },
      productCode: { 'scripts/Count.ts': "import { step } from 'noise'" },
    })
    draw(s)
    await press('Remove noise')
    expect(text()).toContain('Remove noise from the workbench?')
    expect(text()).toContain('scripts/AppBar.ts')
    expect(text()).not.toContain('scripts/Count.ts')
  })

  it('shows `No script imports` when no script imports the package', async () => {
    const s = setup({ productCode: { 'scripts/Count.ts': "import x from 'png'" } })
    draw(s)
    await press('Remove noise')
    expect(text()).toContain('No script imports noise.')
  })

  it('lists the scripts only, not the views', async () => {
    const s = setup({
      productCode: { 'views/Card.tsx': "import x from 'noise'", 'scripts/Count.ts': "import x from 'noise'" },
    })
    draw(s)
    await press('Remove noise')
    expect(text()).toContain('scripts/Count.ts')
    expect(text()).not.toContain('views/Card.tsx')
  })

  it('does not list an entry of tests/ that holds the name of the package', async () => {
    const s = setup({
      productCode: {
        'tests/count-adds-one.playtest.json': "import x from 'noise'",
        'scripts/Count.ts': "import x from 'noise'",
      },
    })
    draw(s)
    await press('Remove noise')
    expect(text()).toContain('scripts/Count.ts')
    expect(text()).not.toContain('tests/count-adds-one.playtest.json')
  })

  it('sends nothing on Cancel and closes the check', async () => {
    const s = setup()
    draw(s)
    await press('Remove noise')
    await press('Cancel')
    expect(text()).not.toContain('Remove noise from the product?')
    expect(s.hub.record().filter((entry) => entry.type.startsWith('packages/'))).toHaveLength(0)
  })

  it('sends packages/remove with the side and the name on Remove of the check', async () => {
    const s = setup()
    draw(s)
    await press('Remove noise')
    pressElement(inCheck('Remove') as HTMLElement)
    await flush()
    expect(sent(s, 'packages/remove')[0]?.payload).toEqual({ name: 'noise', side: 'product' })
    expect(text()).not.toContain('Remove noise from the product?')
    expect(view.container.querySelectorAll('li')).toHaveLength(0)
  })

  it('shows `Not removed.` and keeps the check after a refused remove', async () => {
    const s = setup()
    draw(s)
    await press('Remove noise')
    // The package goes away from the file before the remove input arrives.
    const refuse = vi.fn(() =>
      Promise.resolve({
        ok: false as const,
        reason: 'invalid' as const,
        problems: [{ severity: 'error' as const, message: 'The product has no noise.', path: [] }],
      }),
    )
    draw(s, { submit: refuse })
    pressElement(inCheck('Remove') as HTMLElement)
    await flush()
    expect(text()).toContain('Not removed. The product has no noise.')
    expect(text()).toContain('Remove noise from the product?')
  })

  it('closes the check when its row goes away', async () => {
    const s = setup()
    draw(s)
    await press('Remove noise')
    expect(text()).toContain('Remove noise from the product?')
    await act(async () => {
      await s.page.submit({ type: 'packages/remove', payload: { name: 'noise', side: 'product' } })
    })
    expect(text()).not.toContain('Remove noise from the product?')
  })

  it('moves the focus to the heading of the list when the row of the check goes away', async () => {
    const s = setup()
    draw(s)
    await press('Remove noise')
    expect(document.activeElement?.textContent).toBe('Cancel')
    await act(async () => {
      await s.page.submit({ type: 'packages/remove', payload: { name: 'noise', side: 'product' } })
    })
    expect(document.activeElement?.tagName).toBe('H3')
    expect(document.activeElement?.textContent).toBe('Product')
  })

  it('sends packages/install with no payload on Install', async () => {
    const s = setup({ install: { status: 'needed' } })
    draw(s)
    await press('Install')
    expect(sent(s, 'packages/install')[0]?.payload).toEqual({})
  })

  it('sends packages/install with force on Reinstall all', async () => {
    const s = setup()
    draw(s)
    await press('Reinstall all')
    expect(sent(s, 'packages/install')[0]?.payload).toEqual({ force: true })
  })

  it('shows `Not sent.` when an install input is refused', async () => {
    const s = setup()
    draw(s, {
      submit: () => Promise.resolve({ ok: false, reason: 'not-running', problems: [] }),
    } as unknown as InputPort)
    await press('Reinstall all')
    expect(text()).toContain('Not sent. The workbench does not run. Start it, and try again.')
  })

  it('shows the install state of the part', () => {
    const s = setup({ install: { status: 'failed', message: 'pnpm ended with the exit code 1.', lines: ['ERR x'] } })
    draw(s)
    expect(text()).toContain('Install failed')
    expect(text()).toContain('pnpm ended with the exit code 1.')
    expect(part(s).install.status).toBe('failed')
  })
})
