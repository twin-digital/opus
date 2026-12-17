import { describe, expect, it, vi } from 'vitest'
import {
  clampDockHeight,
  clampPanelWidth,
  DEFAULT_LAYOUT,
  LAYOUT_KEY,
  readLayout,
  RUN_AREA_DEFAULT,
  writeLayout,
  type PageLayout,
} from './layout-store.js'

const storageOf = (text: string | null) => ({ getItem: vi.fn((_key: string) => text) })

describe('constants', () => {
  it('names the key, the default record, and the run area', () => {
    expect(LAYOUT_KEY).toBe('wishem.workbench.layout')
    expect(RUN_AREA_DEFAULT).toBe(672)
    expect(DEFAULT_LAYOUT).toEqual({
      version: 1,
      dockFolded: false,
      largerStage: false,
      hideOutline: false,
    })
  })
})

describe('readLayout', () => {
  it('reads the record of the example and the key', () => {
    const full: PageLayout = {
      version: 1,
      dockHeight: 240,
      dockFolded: true,
      panelWidth: 520,
      largerStage: false,
      hideOutline: true,
      tab: 'packages',
    }
    const storage = storageOf(JSON.stringify(full))
    expect(readLayout(storage)).toEqual(full)
    expect(storage.getItem).toHaveBeenCalledWith(LAYOUT_KEY)
  })

  it('gives the default of each field that is not correct', () => {
    const layout = readLayout(storageOf('{"version":1,"dockFolded":"yes","panelWidth":-5}'))
    expect(layout).toEqual(DEFAULT_LAYOUT)
    expect('panelWidth' in layout).toBe(false)
  })

  it('keeps a correct field next to a field that is not correct', () => {
    expect(readLayout(storageOf('{"version":1,"dockFolded":"yes","panelWidth":500}'))).toEqual({
      ...DEFAULT_LAYOUT,
      panelWidth: 500,
    })
  })

  it.each(['{"version":2}', 'not json', '', '{}', 'null', '[]', '[{"version":1}]', '7', '"x"', 'true'])(
    'gives the default layout for the record %j',
    (text) => {
      expect(readLayout(storageOf(text))).toEqual(DEFAULT_LAYOUT)
    },
  )

  it('gives the default layout for a missing key', () => {
    expect(readLayout(storageOf(null))).toEqual(DEFAULT_LAYOUT)
  })

  it.each([
    ['a string', '"300"'],
    ['0', '0'],
    ['a negative number', '-1'],
    ['null', 'null'],
    ['a flag', 'true'],
    ['a number beyond the range of a double', '1e999'],
  ])('drops a size that is %s', (_name, value) => {
    const layout = readLayout(storageOf(`{"version":1,"dockHeight":${value},"panelWidth":${value}}`))
    expect('dockHeight' in layout).toBe(false)
    expect('panelWidth' in layout).toBe(false)
  })

  it('drops NaN and Infinity, which no JSON text holds, from the storage of a test', () => {
    const storage = { getItem: () => '{"version":1,"dockHeight":"NaN","panelWidth":"Infinity"}' }
    expect(readLayout(storage)).toEqual(DEFAULT_LAYOUT)
  })

  it.each(['"true"', '1', '0', 'null', '[]'])('gives false for a flag that is %s', (value) => {
    expect(readLayout(storageOf(`{"version":1,"dockFolded":${value},"largerStage":${value}}`))).toEqual(DEFAULT_LAYOUT)
  })

  it('reads a true flag of each field', () => {
    expect(readLayout(storageOf('{"version":1,"dockFolded":true,"largerStage":true}'))).toEqual({
      ...DEFAULT_LAYOUT,
      dockFolded: true,
      largerStage: true,
    })
  })

  it('gives hideOutline false for a record with no field', () => {
    const layout = readLayout(storageOf('{"version":1,"dockFolded":false,"largerStage":false}'))
    expect(layout.hideOutline).toBe(false)
  })

  it.each(['"true"', '1', '0', 'null', '[]', '{}'])('gives hideOutline false for a field that is %s', (value) => {
    expect(readLayout(storageOf(`{"version":1,"hideOutline":${value}}`)).hideOutline).toBe(false)
  })

  it('reads and stores hideOutline true', () => {
    const layout = readLayout(storageOf('{"version":1,"hideOutline":true}'))
    expect(layout.hideOutline).toBe(true)
    const storage = { setItem: vi.fn() }
    writeLayout(storage, layout)
    expect(JSON.parse(storage.setItem.mock.calls[0]?.[1] as string)).toMatchObject({ hideOutline: true })
  })

  it('keeps the tab', () => {
    expect(readLayout(storageOf('{"version":1,"tab":"e_mirror"}'))).toEqual({ ...DEFAULT_LAYOUT, tab: 'e_mirror' })
  })

  it.each(['""', '1', 'true', 'null', '[]', '{}'])('leaves out a tab that is %s', (value) => {
    const layout = readLayout(storageOf(`{"version":1,"tab":${value}}`))
    expect('tab' in layout).toBe(false)
  })

  it('reads a record with folds with no fold field', () => {
    expect(readLayout(storageOf('{"version":1,"packagesFolded":true,"settingsFolded":true}'))).toStrictEqual(
      DEFAULT_LAYOUT,
    )
  })

  it('keeps the open images in their order, with the selected stage of each', () => {
    const images = [{ asset: 'a_block' }, { asset: 'a_hero', stage: 'c_file' }]
    expect(readLayout(storageOf(JSON.stringify({ version: 1, images })))).toStrictEqual({ ...DEFAULT_LAYOUT, images })
  })

  it('leaves out each image that is not correct and a second entry of an asset', () => {
    const images = [
      1,
      null,
      {},
      { asset: '' },
      { asset: 'a_hero', stage: 7 },
      { asset: 'a_hero' },
      { asset: 'a_ship', stage: '' },
    ]
    expect(readLayout(storageOf(JSON.stringify({ version: 1, images }))).images).toStrictEqual([
      { asset: 'a_hero' },
      { asset: 'a_ship' },
    ])
  })

  it.each(['[]', '{}', '"a_hero"', 'null', '[1]'])('has no field images for the images %s', (value) => {
    expect('images' in readLayout(storageOf(`{"version":1,"images":${value}}`))).toBe(false)
  })

  it('gives the default layout when getItem throws', () => {
    const storage = {
      getItem: () => {
        throw new Error('denied')
      },
    }
    expect(readLayout(storage)).toEqual(DEFAULT_LAYOUT)
  })

  it('gives the default layout for undefined as the storage', () => {
    expect(readLayout(undefined)).toEqual(DEFAULT_LAYOUT)
  })

  it('gives a new object each time', () => {
    expect(readLayout(undefined)).not.toBe(DEFAULT_LAYOUT)
  })
})

describe('writeLayout', () => {
  it('writes the full record under the key', () => {
    const setItem = vi.fn()
    const layout: PageLayout = { ...DEFAULT_LAYOUT, dockHeight: 300, dockFolded: true }
    writeLayout({ setItem }, layout)
    expect(setItem).toHaveBeenCalledTimes(1)
    expect(setItem.mock.calls[0]?.[0]).toBe(LAYOUT_KEY)
    expect(JSON.parse(setItem.mock.calls[0]?.[1] as string)).toEqual(layout)
  })

  it('writes the open images, and readLayout reads them back', () => {
    let text = ''
    const layout: PageLayout = { ...DEFAULT_LAYOUT, tab: 'a_hero', images: [{ asset: 'a_hero', stage: 'c_file' }] }
    writeLayout(
      {
        setItem: (_key, value) => {
          text = value
        },
      },
      layout,
    )
    expect(readLayout(storageOf(text))).toStrictEqual(layout)
  })

  it('gives no error when setItem throws', () => {
    const storage = {
      setItem: () => {
        throw new Error('quota')
      },
    }
    expect(() => {
      writeLayout(storage, DEFAULT_LAYOUT)
    }).not.toThrow()
  })

  it('gives no error for undefined as the storage', () => {
    expect(() => {
      writeLayout(undefined, DEFAULT_LAYOUT)
    }).not.toThrow()
  })

  it('writes a record that readLayout reads back', () => {
    let text = ''
    const layout: PageLayout = { ...DEFAULT_LAYOUT, panelWidth: 410, largerStage: true }
    writeLayout(
      {
        setItem: (_key, value) => {
          text = value
        },
      },
      layout,
    )
    expect(readLayout(storageOf(text))).toEqual(layout)
  })
})

describe('clampDockHeight', () => {
  it.each([
    [2000, 900, 630],
    [50, 900, 256],
    [300, 900, 300],
    [256, 900, 256],
    [630, 900, 630],
    [631, 900, 630],
    [255, 900, 256],
    [500, 901, 500],
    [900, 901, 630],
  ])('clampDockHeight(%d, %d) is %d', (height, windowHeight, expected) => {
    expect(clampDockHeight(height, windowHeight)).toBe(expected)
  })

  it('gives the least value for a window smaller than the least value', () => {
    expect(clampDockHeight(300, 100)).toBe(256)
    expect(clampDockHeight(50, 0)).toBe(256)
  })
})

describe('clampPanelWidth', () => {
  it.each([
    [100, 1440, 320],
    [2000, 1440, 1080],
    [500, 1440, 500],
    [320, 1440, 320],
    [1080, 1440, 1080],
    [1081, 1440, 1080],
    [319, 1440, 320],
  ])('clampPanelWidth(%d, %d) is %d', (width, mainWidth, expected) => {
    expect(clampPanelWidth(width, mainWidth)).toBe(expected)
  })

  it('gives the least value for a main area smaller than the least value', () => {
    expect(clampPanelWidth(500, 600)).toBe(320)
    expect(clampPanelWidth(500, 0)).toBe(320)
  })
})
