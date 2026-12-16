import { readFile } from 'node:fs/promises'
import { join } from 'node:path'
import { actionValues, collectInputMaps } from '@thrashplay/wishem-renderer-react'
import { describe, expect, it } from 'vitest'
import player from '../project/product/scripts/Player.js'
import { projectFolder } from './index.js'

const FILE = 'Player.input.json'

const read = async (folder: string, name: string): Promise<{ componentType: string }> =>
  JSON.parse(await readFile(join(projectFolder, 'product', folder, name), 'utf8')) as { componentType: string }

describe('The input map of the player', () => {
  it('is a correct input map of the component type of the script Player', async () => {
    const text = await readFile(join(projectFolder, 'product', 'views', 'react', FILE), 'utf8')
    const table = collectInputMaps({ [`views/${FILE}`]: text })

    expect(table.problems).toEqual([])
    expect(table.maps.map(({ name }) => name)).toEqual(['Player'])
    expect(table.maps.at(0)?.map.componentType).toBe((await read('scripts', 'Player.script.json')).componentType)
  })

  it('sends the event that the script handles', async () => {
    const { maps } = collectInputMaps({
      [FILE]: await readFile(join(projectFolder, 'product', 'views', 'react', FILE), 'utf8'),
    })
    expect(Object.keys(player)).toContain(maps.at(0)?.map.event)
  })

  it('gives the arrow keys as move and Space as fire', async () => {
    const { maps } = collectInputMaps({
      [FILE]: await readFile(join(projectFolder, 'product', 'views', 'react', FILE), 'utf8'),
    })
    const map = maps.at(0)?.map
    if (map === undefined) {
      throw new Error('The project has no input map.')
    }
    const held = (...keys: string[]) => actionValues(map, { keys: new Set(keys) })

    expect(held()).toEqual({ move: 0, fire: false })
    expect(held('ArrowLeft')).toEqual({ move: -1, fire: false })
    expect(held('ArrowRight', 'Space')).toEqual({ move: 1, fire: true })
  })
})
