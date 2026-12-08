import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { parseSidecar, REACT_KIND, stubViewTools } from '@thrashplay/wishem-renderer-react'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import { fullSizeIds, fullSizeModel } from '../full-size.ts'
import Room from './Room.tsx'

const { types, fields } = fullSizeIds
const rooms = fullSizeModel()
  .entities.flatMap((entity) => entity.components)
  .filter((component) => component.type === types.room)

const draw = (index: number) => {
  const container = document.createElement('div')
  const values = rooms[index].fields
  container.innerHTML = renderToStaticMarkup(
    createElement(Room, {
      tiles: values[fields.room.tiles] as string,
      shown: values[fields.room.shown] as boolean,
      wishem: stubViewTools().tools,
    }),
  )
  return container
}

describe('the Room view', () => {
  it('has a sidecar of the kind react for the component type Room', () => {
    const sidecar = JSON.parse(readFileSync(resolve(import.meta.dirname, 'Room.view.json'), 'utf8')) as unknown

    expect(parseSidecar(sidecar)).toEqual({
      kind: REACT_KIND,
      componentType: types.room,
      props: { tiles: fields.room.tiles, shown: fields.room.shown },
    })
  })

  it('draws 800 tiles of the shown room in a grid of 40 columns with cells of 16 pixels', () => {
    const container = draw(0)
    const grid = container.firstElementChild as HTMLElement

    expect(container.querySelectorAll('[data-tile]')).toHaveLength(800)
    expect(grid.style.display).toBe('grid')
    expect(grid.style.gridTemplateColumns).toBe('repeat(40, 16px)')
    expect(grid.style.gridAutoRows).toBe('16px')
  })

  it('gives each tile the class of its character', () => {
    const container = draw(0)
    const tiles = container.querySelectorAll('[data-tile]')

    // The first row is wall, and the second row is floor between two walls.
    expect(tiles[0].className).toBe('tile-wall')
    expect(tiles[41].className).toBe('tile-floor')
    expect(container.querySelectorAll('.tile-wall')).toHaveLength(116)
    expect(container.querySelectorAll('.tile-floor')).toHaveLength(684)
  })

  it('draws nothing for a room that is not shown', () => {
    expect(draw(1).childElementCount).toBe(0)
  })
})
