import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { Drive, drivenEvents } from './Drive.js'

describe('Drive', () => {
  let host: HTMLDivElement
  let root: Root

  beforeEach(() => {
    vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
    vi.stubGlobal('requestAnimationFrame', (run: () => void) => setTimeout(run, 0))
    host = document.createElement('div')
    document.body.append(host)
    root = createRoot(host)
  })

  afterEach(() => {
    act(() => {
      root.unmount()
    })
    host.remove()
    vi.unstubAllGlobals()
  })

  it('shows running until the steps end, then done', async () => {
    await act(async () => {
      root.render(
        <Drive drive={async (steps) => steps.press('Missing')}>
          <button type='button'>Go</button>
        </Drive>,
      )
      await Promise.resolve()
    })
    const element = host.querySelector<HTMLElement>('[data-drive]')
    expect(element?.dataset.drive).toBe('running')
    await vi.waitFor(() => {
      expect(element?.dataset.drive).toBe('done')
    })
  })

  it('marks each event that a step sends as driven', async () => {
    const seen: Event[] = []
    const listen = (event: Event) => seen.push(event)
    document.addEventListener('pointerdown', listen)
    document.addEventListener('click', listen)
    await act(async () => {
      root.render(
        <Drive drive={async (steps) => steps.choose('Kind', 'Two')}>
          <label htmlFor='kind'>Kind</label>
          <button type='button' id='kind'>
            One
          </button>
        </Drive>,
      )
      await Promise.resolve()
    })
    await vi.waitFor(() => {
      expect(host.querySelector<HTMLElement>('[data-drive]')?.dataset.drive).toBe('done')
    })
    document.removeEventListener('pointerdown', listen)
    document.removeEventListener('click', listen)
    expect(seen.length).toBeGreaterThan(0)
    expect(seen.every((event) => drivenEvents.has(event))).toBe(true)
    expect(drivenEvents.has(new Event('wheel'))).toBe(false)
  })
})
