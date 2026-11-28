import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { parseWorkbenchArgs, workbenchOptions } from './workbench.js'

const root = '/install/root'

describe('workbenchOptions', () => {
  it('maps a project to the options of runWorkbench', () => {
    const project = {
      root: '/p',
      workbenchModel: '/p/workbench/model',
      productModel: '/p/product/model',
      productViews: '/p/product/views/react',
      productCode: '/p/product/behaviors.mjs',
    }
    expect(workbenchOptions(project, { port: 5000, hubPort: 6000 }, root)).toEqual({
      model: '/p/workbench/model',
      product: '/p/product/model',
      productCode: '/p/product/behaviors.mjs',
      productViews: '/p/product/views/react',
      port: 5000,
      hubPort: 6000,
      viewTypes: false,
      cacheDir: join('/p', '.wishem', 'vite'),
      serveFolders: [root, '/p'],
    })
  })

  it('leaves out productCode when the project has none', () => {
    const options = workbenchOptions(
      { root: '/p', workbenchModel: '/p/w', productModel: '/p/m', productViews: '/p/v' },
      { port: 0, hubPort: 0 },
      root,
    )
    expect(options).not.toHaveProperty('productCode')
    expect(options.port).toBe(0)
  })
})

describe('parseWorkbenchArgs', () => {
  it('uses the defaults', () => {
    expect(parseWorkbenchArgs([])).toEqual({ folder: undefined, port: 5173, hubPort: 4747 })
  })

  it('reads the folder and the ports', () => {
    expect(parseWorkbenchArgs(['my-game', '--port', '0', '--hub-port', '12'])).toEqual({
      folder: 'my-game',
      port: 0,
      hubPort: 12,
    })
  })

  it.each([
    ['--port', 'x'],
    ['--port', '70000'],
    ['--hub-port', '1.5'],
  ])('refuses %s %s', (name, value) => {
    expect(() => parseWorkbenchArgs([name, value])).toThrow(`${name} must be a number from 0 to 65535`)
  })

  it('refuses a second folder', () => {
    expect(() => parseWorkbenchArgs(['a', 'b'])).toThrow()
  })
})
