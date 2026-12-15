import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { DEFAULT_LAYOUT, LAYOUT_KEY, type PageLayout } from './layout-store.js'
import { usePageLayout } from './use-page-layout.js'

;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true

type Change = Partial<Omit<PageLayout, 'version'>>

let root: Root
let host: HTMLElement
let layout: PageLayout
let change: (change: Change) => void
let draws: number

const Probe = () => {
  const [value, set] = usePageLayout()
  layout = value
  change = set
  draws += 1
  return null
}

const mount = () => {
  act(() => {
    root.render(<Probe />)
  })
}

const stubStorage = (items: Record<string, string>) => {
  const getItem = vi.fn((key: string) => items[key] ?? null)
  const setItem = vi.fn((key: string, value: string) => {
    items[key] = value
  })
  vi.stubGlobal('localStorage', { getItem, setItem })
  return { getItem, setItem }
}

beforeEach(() => {
  draws = 0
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

describe('usePageLayout', () => {
  it('reads the record one time at the first draw and writes nothing', () => {
    const { getItem, setItem } = stubStorage({ [LAYOUT_KEY]: '{"version":1,"panelWidth":500}' })
    mount()
    expect(layout).toEqual({ ...DEFAULT_LAYOUT, panelWidth: 500 })
    act(() => {
      root.render(<Probe />)
    })
    expect(draws).toBeGreaterThan(1)
    expect(getItem).toHaveBeenCalledTimes(1)
    expect(setItem).not.toHaveBeenCalled()
  })

  it('writes the full record after a change', () => {
    const { setItem } = stubStorage({ [LAYOUT_KEY]: '{"version":1,"panelWidth":500}' })
    mount()
    act(() => {
      change({ dockFolded: true })
    })
    expect(layout.dockFolded).toBe(true)
    expect(setItem).toHaveBeenCalledTimes(1)
    expect(setItem.mock.calls[0]?.[0]).toBe(LAYOUT_KEY)
    expect(JSON.parse(setItem.mock.calls[0]?.[1])).toEqual({
      ...DEFAULT_LAYOUT,
      panelWidth: 500,
      dockFolded: true,
    })
  })

  it('writes nothing for an equal change', () => {
    const { setItem } = stubStorage({})
    mount()
    act(() => {
      change({ dockFolded: false })
    })
    act(() => {
      change({})
    })
    expect(setItem).not.toHaveBeenCalled()
    act(() => {
      change({ dockHeight: 240 })
    })
    act(() => {
      change({ dockHeight: 240 })
    })
    expect(setItem).toHaveBeenCalledTimes(1)
  })

  it('removes a size that a change sets to undefined', () => {
    const { setItem } = stubStorage({ [LAYOUT_KEY]: '{"version":1,"dockHeight":300,"panelWidth":500}' })
    mount()
    act(() => {
      change({ dockHeight: undefined })
    })
    expect('dockHeight' in layout).toBe(false)
    expect(JSON.parse(setItem.mock.calls[0]?.[1])).toEqual({ ...DEFAULT_LAYOUT, panelWidth: 500 })
  })

  it('merges two changes in one batch', () => {
    const { setItem } = stubStorage({})
    mount()
    act(() => {
      change({ dockFolded: true })
      change({ largerStage: true })
    })
    expect(layout).toEqual({ ...DEFAULT_LAYOUT, dockFolded: true, largerStage: true })
    expect(setItem).toHaveBeenCalledTimes(1)
  })

  it('keeps the stored tab and writes a new one', () => {
    const { setItem } = stubStorage({ [LAYOUT_KEY]: '{"version":1,"tab":"e_mirror","packagesFolded":true}' })
    mount()
    expect(layout).toStrictEqual({ ...DEFAULT_LAYOUT, tab: 'e_mirror' })
    act(() => {
      change({ tab: 'game' })
    })
    expect(JSON.parse(setItem.mock.calls[0]?.[1])).toStrictEqual({ ...DEFAULT_LAYOUT, tab: 'game' })
  })

  it('keeps the layout in memory when the storage throws on each call', () => {
    const fail = () => {
      throw new Error('denied')
    }
    vi.stubGlobal('localStorage', { getItem: fail, setItem: fail })
    mount()
    expect(layout).toEqual(DEFAULT_LAYOUT)
    act(() => {
      change({ dockFolded: true })
    })
    expect(layout.dockFolded).toBe(true)
  })

  it('keeps the layout in memory when the property localStorage throws', () => {
    Object.defineProperty(window, 'localStorage', {
      configurable: true,
      get: () => {
        throw new Error('security')
      },
    })
    try {
      mount()
      act(() => {
        change({ tab: 'settings' })
      })
      expect(layout.tab).toBe('settings')
    } finally {
      // @ts-expect-error remove the test property
      delete window.localStorage
    }
  })
})
