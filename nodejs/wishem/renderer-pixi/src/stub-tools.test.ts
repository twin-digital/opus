import { Container, Texture } from 'pixi.js'
import { describe, expect, it } from 'vitest'
import { IDLE_TASK } from '@thrashplay/wishem-core'
import type { Component, TaskView } from '@thrashplay/wishem-core'
import { stubPixiViewTools } from './index.js'
import type { PixiView, TextureState } from './index.js'

const HASH = `sha256-${'1'.repeat(64)}`

describe('stubPixiViewTools', () => {
  it('gives no component and the state failed by default', () => {
    const tools = stubPixiViewTools()

    expect(tools.assetComponent('a_x', 'ct_x')).toBeUndefined()
    expect(tools.texture(HASH)).toEqual({ status: 'failed' })
  })

  it('uses the functions that the test gives, and keeps the default of the other function', () => {
    const component: Component = { id: 'c_x', type: 'ct_x', enabled: true, fields: {} }
    const state: TextureState = { status: 'ready', texture: Texture.EMPTY }

    const onlyTexture = stubPixiViewTools({ texture: () => state })
    const onlyAsset = stubPixiViewTools({ assetComponent: () => component })

    expect(onlyTexture.texture(HASH)).toBe(state)
    expect(onlyTexture.assetComponent('a_x', 'ct_x')).toBeUndefined()
    expect(onlyAsset.assetComponent('a_x', 'ct_x')).toBe(component)
    expect(onlyAsset.texture(HASH)).toEqual({ status: 'failed' })
  })
})

describe('the tasks of stubPixiViewTools', () => {
  const working: TaskView = { ...IDLE_TASK, status: 'working', event: 'generate' }

  it('gives IDLE_TASK, no task of a component, and an accepted stop by default', async () => {
    const stub = stubPixiViewTools()

    expect(stub.task).toBe(IDLE_TASK)
    expect(stub.taskOf('c_x')).toBeUndefined()
    expect(stub.calls).toEqual([])
    expect(await stub.stopTask()).toEqual({ ok: true, seq: 1 })
  })

  it('gives the task and the results of taskOf that the test selects, and keeps the images', () => {
    const state: TextureState = { status: 'loading' }
    const stub = stubPixiViewTools(
      { texture: () => state },
      { task: working, taskOf: (component) => (component === 'c_x' ? working : undefined) },
    )

    expect(stub.task).toBe(working)
    expect(stub.taskOf('c_x')).toBe(working)
    expect(stub.taskOf('c_y')).toBeUndefined()
    expect(stub.texture(HASH)).toBe(state)
  })

  it('records each stopTask, and gives the selected outcome', async () => {
    const outcome = { ok: false, reason: 'invalid', problems: [{ message: 'No.' }] } as const
    const stub = stubPixiViewTools({}, { outcome })

    expect(await stub.stopTask()).toBe(outcome)
    expect(await stub.stopTask()).toBe(outcome)
    expect(stub.calls).toEqual([{ kind: 'stopTask' }, { kind: 'stopTask' }])
  })
})

describe('the type of PixiView', () => {
  it('accepts a view whose update has three parameters, and a view that uses the tools', () => {
    const three: PixiView = { create: () => new Container(), update: (_display, _props, _viewport) => undefined }
    const four: PixiView = {
      create: () => new Container(),
      update: (display, _props, _viewport, tools) => {
        display.visible = tools.texture(HASH).status === 'ready'
      },
    }

    const threeDisplay = three.create()
    const fourDisplay = four.create()
    const ready = stubPixiViewTools({ texture: () => ({ status: 'ready', texture: Texture.EMPTY }) })

    three.update(threeDisplay, {}, { width: 1, height: 1 }, stubPixiViewTools())
    four.update(fourDisplay, {}, { width: 1, height: 1 }, stubPixiViewTools())
    expect(fourDisplay.visible).toBe(false)
    four.update(fourDisplay, {}, { width: 1, height: 1 }, ready)
    expect(fourDisplay.visible).toBe(true)
    expect(threeDisplay.visible).toBe(true)
  })
})
