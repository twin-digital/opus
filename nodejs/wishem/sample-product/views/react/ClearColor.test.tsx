import { act } from 'react'
import { createRoot } from 'react-dom/client'
import { afterEach, describe, expect, it } from 'vitest'
import type { FieldValue } from '@thrashplay/wishem-core'
import type { ViewTools } from '@thrashplay/wishem-renderer-react'
import { COLOR_CASES, FALLBACK_COLOR } from '@thrashplay/wishem-sample-product/color-cases'
import ClearColor from './ClearColor.js'

const wishem = {} as ViewTools

;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true

const draw = (color: FieldValue | undefined): HTMLElement => {
  const host = document.createElement('div')
  document.body.append(host)
  act(() => {
    createRoot(host).render(<ClearColor color={color} wishem={wishem} />)
  })
  return host
}

const rgb = (hex: string): string => `rgb(${[1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16)).join(', ')})`

afterEach(() => {
  document.body.innerHTML = ''
})

describe('the ClearColor view', () => {
  it('draws an image box of 320 by 180 pixels with the color', () => {
    const box = draw('#1d4ed8').querySelector('[role="img"]') as HTMLElement
    expect(box.getAttribute('aria-label')).toBe('Color #1d4ed8')
    expect(box.style.backgroundColor).toBe('rgb(29, 78, 216)')
    expect(box.style.width).toBe('320px')
    expect(box.style.height).toBe('180px')
  })

  it.each(COLOR_CASES)('draws $color for $name', ({ value, color }) => {
    const box = draw(value).querySelector('[role="img"]') as HTMLElement
    expect(box.getAttribute('aria-label')).toBe(`Color ${color}`)
    expect(box.style.backgroundColor).toBe(rgb(color))
  })

  it('draws the FALLBACK_COLOR of the color cases when it has no value', () => {
    const box = draw(undefined).querySelector('[role="img"]') as HTMLElement
    expect(box.getAttribute('aria-label')).toBe(`Color ${FALLBACK_COLOR}`)
  })
})
