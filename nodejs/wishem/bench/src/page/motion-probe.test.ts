// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import type { PageData } from './check-commit.ts'
import { startMotionProbe } from './motion-probe.ts'

afterEach(() => {
  vi.unstubAllGlobals()
  document.body.innerHTML = ''
})

describe('the motion probe', () => {
  it('adds the drawn position of the mover at each frame until it stops', () => {
    document.body.innerHTML = '<div data-wishem-component="c1"><div data-mover data-x="1.5" data-y="2"></div></div>'
    const frames: ((time: number) => void)[] = []
    vi.stubGlobal('requestAnimationFrame', (callback: (time: number) => void) => frames.push(callback))
    vi.stubGlobal('cancelAnimationFrame', () => undefined)
    const data = { positions: [] } as unknown as PageData

    const stop = startMotionProbe(data, 'c1', () => 5)
    frames.shift()?.(0)
    document.querySelector('[data-mover]')?.setAttribute('data-x', '4')
    frames.shift()?.(0)
    stop()

    expect(data.positions).toEqual([
      { at: 5, x: 1.5, y: 2 },
      { at: 5, x: 4, y: 2 },
    ])
  })

  it('adds nothing while the element is missing', () => {
    const frames: ((time: number) => void)[] = []
    vi.stubGlobal('requestAnimationFrame', (callback: (time: number) => void) => frames.push(callback))
    vi.stubGlobal('cancelAnimationFrame', () => undefined)
    const data = { positions: [] } as unknown as PageData

    startMotionProbe(data, 'c1', () => 5)
    frames.shift()?.(0)

    expect(data.positions).toEqual([])
  })
})
