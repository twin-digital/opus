import type { InstallState } from '@thrashplay/wishem-core'
import { describe, expect, it, vi } from 'vitest'
import { pressElement } from '../test/press.js'
import { useRender } from '../test/render.js'
import { InstallBadge, InstallStatus } from './InstallStatus.js'

describe('InstallStatus', () => {
  const view = useRender()
  const text = () => view.container.textContent
  const button = (name: string) =>
    Array.from(view.container.querySelectorAll('button')).find((b) => b.textContent === name)

  const draw = (install: InstallState, disabled?: boolean) => {
    const onInstall = vi.fn()
    view.draw(<InstallStatus install={install} disabled={disabled} onInstall={onInstall} />)
    return { onInstall }
  }

  const badge = (install: InstallState) => {
    view.draw(<InstallBadge install={install} />)
    return view.container.textContent
  }

  describe('the badge', () => {
    it.each<[InstallState, string]>([
      [{ status: 'installed' }, 'Installed'],
      [{ status: 'pending' }, 'Installing'],
      [{ status: 'running' }, 'Installing'],
      [{ status: 'needed' }, 'Needs install'],
      [{ status: 'failed', message: 'm', lines: [] }, 'Install failed'],
    ])('shows the label for %j', (install, label) => {
      expect(badge(install)).toBe(label)
    })

    it('shows the spinner only while installing', () => {
      badge({ status: 'running' })
      expect(view.container.querySelector('[data-spinner]')).not.toBeNull()
      badge({ status: 'installed' })
      expect(view.container.querySelector('[data-spinner]')).toBeNull()
    })

    it('uses the role of each status', () => {
      const cls = (install: InstallState) => {
        badge(install)
        return view.container.querySelector('span')?.className ?? ''
      }
      expect(cls({ status: 'installed' })).toContain('text-success-text')
      expect(cls({ status: 'running' })).toContain('text-info-text')
      expect(cls({ status: 'needed' })).toContain('text-warning-text')
      expect(cls({ status: 'failed', message: '', lines: [] })).toContain('text-danger-text')
    })
  })

  it('shows no body for installed, pending, and running', () => {
    for (const status of ['installed', 'pending', 'running'] as const) {
      draw({ status })
      expect(text()).toBe('')
    }
  })

  it('shows the `needed` line and `Install`, which calls onInstall', () => {
    const { onInstall } = draw({ status: 'needed' })
    expect(text()).toContain('A package file changed on the disk.')
    pressElement(button('Install') ?? view.container)
    expect(onInstall).toHaveBeenCalledOnce()
  })

  it('disables `Install` when disabled', () => {
    const { onInstall } = draw({ status: 'needed' }, true)
    expect(button('Install')?.disabled).toBe(true)
    pressElement(button('Install') ?? view.container)
    expect(onInstall).not.toHaveBeenCalled()
  })

  describe('failed', () => {
    it('shows the callout with the message and the lines in a pre that a keyboard can scroll', () => {
      draw({ status: 'failed', message: 'pnpm stopped with code 1.', lines: ['ERR one', 'ERR two'] })
      expect(view.container.querySelector('[data-slot="title"]')?.textContent).toBe('The install failed')
      expect(text()).toContain('pnpm stopped with code 1.')
      const pre = view.container.querySelector('pre')
      expect(pre?.textContent).toBe('ERR one\nERR two')
      expect(pre?.tabIndex).toBe(0)
      expect(pre?.className).toContain('font-mono')
      expect(pre?.className).toContain('max-h-48')
      expect(pre?.className).toContain('overflow-auto')
    })

    it('shows no pre for no line', () => {
      draw({ status: 'failed', message: 'Failed.', lines: [] })
      expect(view.container.querySelector('pre')).toBeNull()
    })

    it('shows a message and lines with markup as text', () => {
      draw({
        status: 'failed',
        message: '<img src=x onerror=alert(1)>',
        lines: ['<script>alert(1)</script>', '<script>'],
      })
      expect(text()).toContain('<img src=x onerror=alert(1)>')
      expect(view.container.querySelector('pre')?.textContent).toBe('<script>alert(1)</script>\n<script>')
      expect(view.container.querySelector('img')).toBeNull()
      expect(view.container.querySelector('script')).toBeNull()
    })
  })

  describe('restart', () => {
    const restart = (...refs: ['product' | 'workbench', string][]): InstallState => ({
      status: 'installed',
      restart: refs.map(([side, name]) => ({ side, name })),
    })

    it('names one product package and says `it`', () => {
      draw(restart(['product', 'noise']))
      expect(view.container.querySelector('[data-slot="title"]')?.textContent).toBe('New versions')
      expect(text()).toContain('noise (product) changed.')
      expect(text()).toContain('Press Stop and Run to load it in the product.')
      expect(text()).not.toContain('workbench scripts')
    })

    it('names two product packages, says `them`, and has no workbench sentence', () => {
      draw(restart(['product', 'noise'], ['product', 'png']))
      expect(text()).toContain('noise (product), png (product) changed.')
      expect(text()).toContain('Press Stop and Run to load them in the product.')
      expect(text()).not.toContain('Save a workbench script')
    })

    it('names workbench packages only and has no product sentence', () => {
      draw(restart(['workbench', 'ws']))
      expect(text()).toContain('ws (workbench) changed.')
      expect(text()).toContain('Save a workbench script to load it in the workbench scripts.')
      expect(text()).not.toContain('Restart the workbench')
      expect(text()).not.toContain('Stop and Run')
      draw(restart(['workbench', 'ws'], ['workbench', 'zod']))
      expect(text()).toContain('Save a workbench script to load them in the workbench scripts.')
    })

    it('has both sentences for both sides, each with the pronoun of its side', () => {
      draw(restart(['product', 'noise'], ['workbench', 'ws'], ['workbench', 'zod']))
      expect(text()).toContain('noise (product), ws (workbench), zod (workbench) changed.')
      expect(text()).toContain('Press Stop and Run to load it in the product.')
      expect(text()).toContain('Save a workbench script to load them in the workbench scripts.')
    })

    it('shows no callout for an empty or missing restart list', () => {
      draw({ status: 'installed', restart: [] })
      expect(text()).toBe('')
      draw({ status: 'installed' })
      expect(text()).toBe('')
    })
  })
})
