import { collectViews, Renderer, type PortReader } from '@thrashplay/wishem-renderer-react'
import { act, createElement } from 'react'
import { createRoot } from 'react-dom/client'
import { afterEach, describe, expect, it } from 'vitest'
import {
  COLOR_FIELD,
  COLOR_TYPE,
  COUNT_FIELD,
  COUNTER_COMPONENT,
  COUNTER_TYPE,
  SAMPLE_ENTITY,
  SPRITE_IMAGE_FIELD,
  SPRITE_TYPE,
} from '../../src/index.js'
import colorSidecar from './ClearColor.view.json' with { type: 'json' }
import countSidecar from './Count.view.json' with { type: 'json' }
import spriteSidecar from './Sprite.view.json' with { type: 'json' }

;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true

const table = collectViews(
  import.meta.glob('./*.view.json', { eager: true }),
  import.meta.glob('./*.tsx', { eager: true }),
)

afterEach(() => {
  document.body.innerHTML = ''
})

describe('the views of the folder', () => {
  it('has one view for Color, one for Counter, and one for Sprite', () => {
    expect([...table.keys()].sort()).toEqual([COLOR_TYPE, COUNTER_TYPE, SPRITE_TYPE].sort())
    expect(table.get(SPRITE_TYPE)?.sidecar).toBe('Sprite.view.json')
    expect(table.get(COLOR_TYPE)?.sidecar).toBe('ClearColor.view.json')
    expect(table.get(COUNTER_TYPE)?.sidecar).toBe('Count.view.json')
  })
})

describe('The sidecars of the sample product have prop maps', () => {
  it('The prop maps', () => {
    expect(colorSidecar.props).toEqual({ color: 'fld_694d6cb2-97e8-444e-961e-aa76744837fb' })
    expect(countSidecar.props).toEqual({ count: 'fld_ef085a2e-22ef-4409-bac4-9cd5648d0705' })
    expect(spriteSidecar.props).toEqual({ image: SPRITE_IMAGE_FIELD })
    expect(colorSidecar.props.color).toBe(COLOR_FIELD)
    expect(countSidecar.props.count).toBe(COUNT_FIELD)
  })

  it('A new label of the count', () => {
    const store = {
      definitions: [
        { id: COUNTER_TYPE, label: 'Counter', fields: [{ id: COUNT_FIELD, label: 'Total', type: 'number' }] },
      ],
      entities: [
        {
          id: SAMPLE_ENTITY,
          enabled: true,
          components: [{ id: COUNTER_COMPONENT, type: COUNTER_TYPE, enabled: true, fields: { [COUNT_FIELD]: 42 } }],
        },
      ],
    }
    const port = { read: () => ({ store }), subscribe: () => () => undefined } as unknown as PortReader
    const host = document.createElement('div')
    document.body.append(host)
    act(() => {
      createRoot(host).render(createElement(Renderer, { port, views: table }))
    })
    expect(host.textContent).toContain('Count 42')
  })
})
