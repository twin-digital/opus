import {
  createStore,
  POSITION_TYPE_ID,
  POSITION_X_FIELD_ID,
  POSITION_Y_FIELD_ID,
  storeInputs,
  type Component,
  type ComponentTypeDefinition,
  type Entity,
  type Model,
} from '@thrashplay/wishem-core'
import { createHub, type Port } from '@thrashplay/wishem-hub'
import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { collectViews, type ViewProps } from './collect-views.js'
import { Renderer } from './Renderer.js'

const CT_COIN = 'ct_cccccccc-0000-4000-8000-000000000003'
const CT_BOARD = 'ct_dddddddd-0000-4000-8000-000000000004'
const FLD_VALUE = 'fld_cccccccc-0000-4000-8000-000000000013'
const FLD_ITEM = 'fld_dddddddd-0000-4000-8000-000000000015'
const E1 = 'e_aaaaaaaa-0000-4000-8000-000000000021'
const E2 = 'e_aaaaaaaa-0000-4000-8000-000000000022'

const inputs = storeInputs()

const positionType: ComponentTypeDefinition = {
  id: POSITION_TYPE_ID,
  label: 'Position',
  fields: [
    { id: POSITION_X_FIELD_ID, label: 'x', type: 'number' },
    { id: POSITION_Y_FIELD_ID, label: 'y', type: 'number' },
  ],
}
const coinType: ComponentTypeDefinition = {
  id: CT_COIN,
  label: 'Coin',
  fields: [{ id: FLD_VALUE, label: 'value', type: 'string' }],
}
const boardType: ComponentTypeDefinition = {
  id: CT_BOARD,
  label: 'Board',
  fields: [{ id: FLD_ITEM, label: 'item', type: 'reference' }],
}

let counter = 0
const part = (type: string, fields: Component['fields'], enabled = true): Component => {
  counter += 1
  return { id: `c_00000000-0000-4000-8000-${String(counter).padStart(12, '0')}`, type, enabled, fields }
}

const at = (x: number, y: number, enabled = true): Component =>
  part(POSITION_TYPE_ID, { [POSITION_X_FIELD_ID]: x, [POSITION_Y_FIELD_ID]: y }, enabled)
const coin = (value: string): Component => part(CT_COIN, { [FLD_VALUE]: value })
const entity = (id: string, components: Component[]): Entity => ({ id, enabled: true, components })

const views = collectViews(
  {
    './views/Coin.view.json': { default: { kind: 'react', componentType: CT_COIN, props: { value: FLD_VALUE } } },
    './views/Board.view.json': { default: { kind: 'react', componentType: CT_BOARD, props: { item: FLD_ITEM } } },
  },
  {
    './views/Coin.tsx': { default: ({ value }: ViewProps) => <b className='coin'>{value as string}</b> },
    './views/Board.tsx': { default: ({ item }: ViewProps) => <section className='board'>{item as never}</section> },
  },
)

const start = (entities: Entity[], withPosition = true) => {
  const model: Model = {
    assets: [],
    definitions: withPosition ? [positionType, coinType, boardType] : [coinType, boardType],
    entities,
  }
  const hub = createHub({ subsystems: [createStore({ model })] })
  hub.start()
  return { input: hub.attach({ id: 'tester', kind: 'input' }), output: hub.attach({ id: 'screen', kind: 'output' }) }
}

describe('Renderer position', () => {
  let container: HTMLDivElement
  let root: Root

  beforeEach(() => {
    ;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true
    container = document.createElement('div')
    document.body.append(container)
    root = createRoot(container)
  })

  afterEach(() => {
    act(() => {
      root.unmount()
    })
    container.remove()
  })

  const draw = (port: Port) => {
    act(() => {
      root.render(<Renderer port={port} views={views} />)
    })
  }
  const boxes = () => Array.from(container.querySelectorAll<HTMLElement>('[data-wishem-position]'))

  it('draws the wrappers of a placed entity in one box at x, y', () => {
    draw(start([entity(E1, [at(200, 120), coin('a')])]).output)
    expect(boxes()).toHaveLength(1)
    const box = boxes()[0]
    expect(box.getAttribute('data-wishem-position')).toBe(E1)
    expect(box.style.position).toBe('absolute')
    expect(box.style.left).toBe('200px')
    expect(box.style.top).toBe('120px')
    expect(box.style.zIndex).toBe('')
    expect(box.parentElement).toBe(container)
    const wrappers = Array.from(box.children)
    expect(wrappers.map((wrapper) => wrapper.getAttribute('data-wishem-component-type'))).toEqual([CT_COIN])
    expect(wrappers[0]?.textContent).toBe('a')
  })

  it('moves the box when x changes in the part store', async () => {
    const place = at(200, 120)
    const { input, output } = start([entity(E1, [place, coin('a')])])
    draw(output)
    await act(async () => {
      const result = await input.submit(
        inputs.setField({ component: place.id, field: POSITION_X_FIELD_ID, value: 210 }),
      )
      expect(result.ok).toBe(true)
    })
    expect(boxes()[0]?.style.left).toBe('210px')
    expect(boxes()[0]?.style.top).toBe('120px')
  })

  it('draws the boxes in the order of the entities', () => {
    draw(start([entity(E1, [at(1, 1), coin('a')]), entity(E2, [at(2, 2), coin('b')])]).output)
    expect(boxes().map((box) => box.getAttribute('data-wishem-position'))).toEqual([E1, E2])
  })

  it('draws an entity with no Position in the flow, with no box', () => {
    draw(start([entity(E1, [coin('a')])]).output)
    expect(boxes()).toEqual([])
    expect(container.firstElementChild?.getAttribute('data-wishem-entity')).toBe(E1)
  })

  it('gives no box for a disabled Position', () => {
    draw(start([entity(E1, [at(5, 5, false), coin('a')])]).output)
    expect(boxes()).toEqual([])
    expect(container.querySelectorAll('[data-wishem-entity]')).toHaveLength(1)
  })

  it('gives no box for an entity that has a Position and no view', () => {
    draw(start([entity(E1, [at(5, 5)])]).output)
    expect(boxes()).toEqual([])
    expect(container.innerHTML).toBe('')
  })

  it('draws the same HTML as before when the model has no definition of the type', () => {
    const component = coin('a')
    draw(start([entity(E1, [component])], false).output)
    expect(container.innerHTML).toBe(
      `<div data-wishem-entity="${E1}" data-wishem-component="${component.id}" data-wishem-component-type="${CT_COIN}" style="display: contents;"><b class="coin">a</b></div>`,
    )
  })

  it('draws a held entity with a Position in its holder, with no box', () => {
    const holder = entity(E2, [part(CT_BOARD, { [FLD_ITEM]: E1 })])
    draw(start([entity(E1, [at(200, 0), coin('a')]), holder]).output)
    expect(boxes()).toEqual([])
    const held = container.querySelector(`[data-wishem-entity="${E2}"] [data-wishem-entity="${E1}"]`)
    expect(held?.textContent).toBe('a')
    expect(container.children).toHaveLength(1)
  })
})
