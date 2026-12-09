import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { parseSidecar, REACT_KIND, stubViewTools } from '@thrashplay/wishem-renderer-react'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import { fullSizeIds } from '../full-size.ts'
import Mover from './Mover.tsx'

const { types, fields } = fullSizeIds

const draw = (x: number | undefined, y: number | undefined, frame?: number) => {
  const container = document.createElement('div')
  container.innerHTML = renderToStaticMarkup(createElement(Mover, { x, y, frame, wishem: stubViewTools().tools }))
  return container
}

describe('the Mover view', () => {
  it('has a sidecar of the kind react for the component type Mover', () => {
    const sidecar = JSON.parse(readFileSync(resolve(import.meta.dirname, 'Mover.view.json'), 'utf8')) as unknown

    expect(parseSidecar(sidecar)).toEqual({
      kind: REACT_KIND,
      componentType: types.mover,
      props: { x: fields.mover.x, y: fields.mover.y, frame: fields.mover.frame },
    })
  })

  it('draws one element of 16 by 16 pixels at its position', () => {
    const container = draw(104.5, 36, 2)
    const mover = container.firstElementChild as HTMLElement

    expect(container.querySelectorAll('[data-mover]')).toHaveLength(1)
    expect(mover.getAttribute('data-x')).toBe('104.5')
    expect(mover.getAttribute('data-y')).toBe('36')
    expect(mover.getAttribute('data-frame')).toBe('2')
    expect(mover.style.transform).toBe('translate(104.5px, 36px)')
    expect([mover.style.width, mover.style.height]).toEqual(['16px', '16px'])
  })

  it('writes no data-frame with no frame', () => {
    expect(draw(1, 2).firstElementChild?.hasAttribute('data-frame')).toBe(false)
  })

  it('draws nothing with no position', () => {
    expect(draw(undefined, undefined).childElementCount).toBe(0)
  })
})
