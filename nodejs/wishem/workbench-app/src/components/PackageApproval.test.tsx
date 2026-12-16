import type { PackageRequest, RunRequest } from '@thrashplay/wishem-agent/wishes'
import { describe, expect, it, vi } from 'vitest'
import { useRender } from '../test/render.js'
import { formatSize, PackageApproval, type PackageApprovalProps } from './PackageApproval.js'

const HTML = '<img src=x onerror="window.injected=1">'

const request: PackageRequest = {
  seq: 7,
  name: 'simplex-noise',
  range: '^4.0.0',
  side: 'product',
  version: '4.0.3',
  size: 108215,
  dependencies: 0,
  installScript: false,
  status: 'waiting',
}

describe('formatSize', () => {
  it.each([
    [0, '0 bytes'],
    [999, '999 bytes'],
    [1000, '1.0 kB'],
    [108215, '108.2 kB'],
    [999999, '1.0 MB'],
    [2500000, '2.5 MB'],
    [null, 'Unknown'],
  ])('writes %s as %s', (size, text) => {
    expect(formatSize(size)).toBe(text)
  })
})

describe('PackageApproval', () => {
  const view = useRender()
  const draw = (extra: Partial<PackageApprovalProps> = {}, changes: Partial<PackageRequest> = {}) => {
    const props: PackageApprovalProps = {
      request: { ...request, ...changes },
      onAllow: vi.fn(),
      onDeny: vi.fn(),
      ...extra,
    }
    view.draw(<PackageApproval {...props} />)
    return props
  }
  const text = () => view.container.textContent
  const title = () => view.container.querySelector('[data-slot="title"]')?.textContent
  const button = (name: string) =>
    Array.from(view.container.querySelectorAll('button')).find((item) => item.textContent === name)
  const terms = () => Array.from(view.container.querySelectorAll('dt')).map((item) => item.textContent)
  const values = () => Array.from(view.container.querySelectorAll('dd')).map((item) => item.textContent)

  it('shows the title, the terms, and the values of a package with no install script', () => {
    draw()
    expect(title()).toBe('Add simplex-noise to the product?')
    expect(terms()).toEqual(['Version', 'Range', 'Size', 'Dependencies', 'Install script'])
    expect(values()).toEqual(['4.0.3', '^4.0.0', '108.2 kB', '0', 'None in the package'])
    expect(button('Allow')).toBeDefined()
    expect(button('Deny')).toBeDefined()
    expect(text()).not.toContain('Not answered')
  })

  it('shows the side of the workbench in the title', () => {
    draw({}, { side: 'workbench' })
    expect(title()).toBe('Add simplex-noise to the workbench?')
  })

  it('uses the maker button for Allow and the neutral button for Deny, Allow first', () => {
    draw()
    const items = Array.from(view.container.querySelectorAll('button'))
    expect(items.map((item) => item.textContent)).toEqual(['Allow', 'Deny'])
    expect(items[0]?.className).toContain('bg-maker')
    expect(items[1]?.className).toContain('bg-surface')
  })

  it('shows the range `latest` as the range', () => {
    draw({}, { range: 'latest' })
    expect(values()[1]).toBe('latest')
  })

  it('shows the badge and the text of an install script, and `Unknown` for a size of null', () => {
    draw({}, { installScript: true, size: null })
    expect(values()[2]).toBe('Unknown')
    expect(text()).toContain('The workbench installs it with no install script, so it can fail.')
    expect(text()).not.toContain('None in the package')
    const badge = Array.from(view.container.querySelectorAll('dd span')).find(
      (item) => item.textContent === 'Install script',
    )
    expect(badge?.className).toContain('text-warning-text')
  })

  it('shows the count of dependencies', () => {
    draw({}, { dependencies: 12 })
    expect(values()[3]).toBe('12')
  })

  it('shows each text as a string', () => {
    draw({}, { name: HTML, range: HTML, version: HTML })
    expect(view.container.querySelector('img')).toBeNull()
    expect(title()).toBe(`Add ${HTML} to the product?`)
    expect(values()[0]).toBe(HTML)
    expect(values()[1]).toBe(HTML)
  })

  it('calls onAllow and onDeny', () => {
    const props = draw()
    button('Allow')?.click()
    button('Deny')?.click()
    expect(props.onAllow).toHaveBeenCalledOnce()
    expect(props.onDeny).toHaveBeenCalledOnce()
  })

  it('disables both buttons while answering', () => {
    const props = draw({ answering: 'allow' })
    button('Allow')?.click()
    button('Deny')?.click()
    expect(props.onAllow).not.toHaveBeenCalled()
    expect(props.onDeny).not.toHaveBeenCalled()
    for (const name of ['Allow', 'Deny']) {
      expect(button(name)?.getAttribute('aria-disabled')).toBe('true')
    }
  })

  it('shows the loading state on the selected button only', () => {
    draw({ answering: 'allow' })
    expect(button('Allow')?.getAttribute('aria-busy')).toBe('true')
    expect(button('Deny')?.getAttribute('aria-busy')).toBeNull()
    draw({ answering: 'deny' })
    expect(button('Deny')?.getAttribute('aria-busy')).toBe('true')
    expect(button('Allow')?.getAttribute('aria-busy')).toBeNull()
  })

  it('disables both buttons with a reason and shows the reason', () => {
    const props = draw({ disabledReason: 'Not connected' })
    button('Allow')?.click()
    expect(props.onAllow).not.toHaveBeenCalled()
    expect(button('Deny')?.getAttribute('aria-disabled')).toBe('true')
    expect(text()).toContain('Not connected')
  })

  it('shows a problem in text-small text-danger-text', () => {
    draw({ problem: 'Not answered. The workbench does not run.' })
    const line = Array.from(view.container.querySelectorAll('p')).find(
      (item) => item.textContent === 'Not answered. The workbench does not run.',
    )
    expect(line?.className).toContain('text-danger-text')
    expect(line?.className).toContain('text-small')
  })

  it('marks the problem as a shown error, and marks nothing with no problem', () => {
    draw({ problem: 'Not answered. The workbench does not run.' })
    expect(view.container.querySelector('[data-shown-error]')?.textContent).toBe(
      'Not answered. The workbench does not run.',
    )
    draw()
    expect(view.container.querySelector('[data-shown-error]')).toBeNull()
  })

  it('keeps the buttons enabled with a problem', () => {
    const props = draw({ problem: 'Not answered. The workbench does not run.' })
    button('Allow')?.click()
    expect(props.onAllow).toHaveBeenCalledOnce()
  })

  it('has a polite live region and moves no focus', () => {
    draw()
    expect(view.container.querySelector('[aria-live="polite"]')).not.toBeNull()
    expect(document.activeElement).toBe(document.body)
  })
})

describe('PackageApproval of a run request', () => {
  const view = useRender()
  const run: RunRequest = {
    seq: 9,
    kind: 'run',
    stage: 'Generate',
    file: 'assets/ship.png',
    price: 0.02,
    status: 'waiting',
  }
  const draw = (changes: Partial<RunRequest> = {}) => {
    const props: PackageApprovalProps = { request: { ...run, ...changes }, onAllow: vi.fn(), onDeny: vi.fn() }
    view.draw(<PackageApproval {...props} />)
    return props
  }
  const title = () => view.container.querySelector('[data-slot="title"]')?.textContent
  const lines = () => Array.from(view.container.querySelectorAll('p')).map((item) => item.textContent)
  const buttons = () => Array.from(view.container.querySelectorAll('button'))

  it('shows the title and the text with the price', () => {
    draw()
    expect(title()).toBe('Run Generate of assets/ship.png?')
    expect(lines()).toEqual(['This stage costs money. The price is about $0.02.'])
    expect(view.container.querySelector('dl')).toBeNull()
  })

  it('says that the price is not known', () => {
    draw({ price: 'unknown' })

    expect(lines()).toEqual(['This stage costs money. The price is not known.'])
  })

  it('shows no price sentence for a price of null', () => {
    draw({ price: null })
    expect(lines()).toEqual(['This stage costs money.'])
  })

  it('has the buttons Allow and Deny, and calls their handlers', () => {
    const props = draw()
    expect(buttons().map((item) => item.textContent)).toEqual(['Allow', 'Deny'])
    for (const button of buttons()) {
      button.click()
    }
    expect(props.onAllow).toHaveBeenCalledOnce()
    expect(props.onDeny).toHaveBeenCalledOnce()
  })
})
