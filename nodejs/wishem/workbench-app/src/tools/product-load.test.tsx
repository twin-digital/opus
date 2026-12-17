import { createModelLoad, createStore, PRODUCT_LOADER_ID, storeInputs } from '@thrashplay/wishem-core'
import { createHub } from '@thrashplay/wishem-hub'
import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { useProductLoaded } from './product-load.js'

const model = { definitions: [], entities: [], assets: [] }

describe('useProductLoaded', () => {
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

  const setup = (load: boolean | undefined) => {
    const hub = createHub({
      subsystems: [
        createStore({ id: 'product', model }),
        ...(load === undefined ? [] : [createModelLoad({ store: 'product', loader: PRODUCT_LOADER_ID, loaded: load })]),
      ],
    })
    hub.start()
    const output = hub.attach({ id: 'screen', kind: 'output' })
    const seen: boolean[] = []
    const Probe = () => {
      seen.push(useProductLoaded(output))
      return null
    }
    act(() => {
      root.render(<Probe />)
    })
    return { hub, seen }
  }

  it('gives true with no part', () => {
    expect(setup(undefined).seen).toEqual([true])
  })

  it('gives true for a loaded part', () => {
    expect(setup(true).seen).toEqual([true])
  })

  it('gives false for a part that is not loaded, then true after the load', async () => {
    const { hub, seen } = setup(false)
    expect(seen).toEqual([false])
    const loader = hub.attach({ id: PRODUCT_LOADER_ID, kind: 'input' })
    await act(async () => {
      await loader.submit(storeInputs('product').replaceModel(model))
    })
    expect(seen.at(-1)).toBe(true)
  })
})
