import type { ConstructEntry } from '@thrashplay/wishem-construct-manager'
import { createStore, type Model } from '@thrashplay/wishem-core'
import { createHub, type Hub, type Port } from '@thrashplay/wishem-hub'
import type { Input } from '@thrashplay/wishem-hub'
import { COLOR_FIELD, COLOR_TYPE, COUNT_FIELD, COUNTER_TYPE, SAMPLE_ENTITY } from '@thrashplay/wishem-sample-product'
import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { ProductTool } from './ProductTool.js'
import type { PagePort } from './page-port.js'
import type { StageState } from './use-stage-link.js'
import { cid, comp } from '../test/components.js'
import { pressElement } from '../test/press.js'
import { connected, fakeStagePort, STAGE_OFF, type FakeStage } from '../test/stage.js'

const ASSET = 'a_5f0e1d2c-3b4a-4c5d-9e8f-7a6b5c4d3e2f'
const down = (port: FakeStage): StageState => ({ state: 'down', port })
const COUNTER = cid(SAMPLE_ENTITY, COUNTER_TYPE)
const COLOR = cid(SAMPLE_ENTITY, COLOR_TYPE)

const definitions: Model['definitions'] = [
  { id: COLOR_TYPE, label: 'Color', fields: [{ id: COLOR_FIELD, label: 'color', type: 'string' }] },
  { id: COUNTER_TYPE, label: 'Counter', fields: [{ id: COUNT_FIELD, label: 'count', type: 'number' }] },
]
const entityOf = (count: number | undefined, color = '#1d4ed8') => ({
  id: SAMPLE_ENTITY,
  enabled: true,
  components: [
    comp(SAMPLE_ENTITY, COLOR_TYPE, { [COLOR_FIELD]: color }),
    comp(SAMPLE_ENTITY, COUNTER_TYPE, count === undefined ? {} : { [COUNT_FIELD]: count }),
  ],
})
const productModel: Model = {
  definitions,
  assets: [
    {
      id: ASSET,
      enabled: true,
      components: [comp(ASSET, COLOR_TYPE, { [COLOR_FIELD]: '#00ff00' })],
    },
  ],
  entities: [entityOf(0)],
}
const liveModel = (count: number | undefined, color?: string): Model => ({
  definitions,
  assets: [],
  entities: [entityOf(count, color)],
})

const entry = (patch: Partial<ConstructEntry>): ConstructEntry => ({
  want: 'running',
  startTime: 'running',
  startSeq: 1,
  status: 'running',
  link: 'ws://127.0.0.1:1/link',
  time: 'running',
  ...patch,
})

describe('ProductTool, the live values', () => {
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

  const setup = (play: ConstructEntry | undefined) => {
    const hub: Hub = createHub({
      subsystems: [
        createStore({ model: { definitions: [], entities: [] } }),
        createStore({ id: 'product', model: productModel }),
      ],
    })
    hub.start()
    const output: Port = hub.attach({ id: 'screen', kind: 'output' })
    const input: Port = hub.attach({ id: 'screen-input', kind: 'input' })
    const submit = vi.fn((message: Input) => input.submit(message))
    const listeners = new Set<Parameters<PagePort['subscribe']>[0]>()
    let constructs: unknown = play && { constructs: { play } }
    const port: PagePort = {
      read: () => ({ ...output.read(), constructs }),
      subscribe: (listener) => {
        listeners.add(listener)
        const stop = output.subscribe(listener)
        return () => {
          listeners.delete(listener)
          stop()
        }
      },
      bytesUrl: (hash) => `/bytes/${hash}`,
    }
    const setPlay = (next: ConstructEntry | undefined) => {
      constructs = next && { constructs: { play: next } }
      act(() => {
        listeners.forEach((listener) => {
          listener({ type: 'started' })
        })
      })
    }
    return { port, input: { submit }, submit, setPlay }
  }
  const draw = (port: PagePort, input: Pick<Port, 'submit'> | undefined, stage: StageState) => {
    act(() => {
      root.render(<ProductTool port={port} input={input} stage={stage} />)
    })
  }
  const stageOf = (count: number | undefined, color?: string): FakeStage =>
    fakeStagePort({ store: liveModel(count, color) })
  const select = (index: number) => {
    act(() => {
      container.querySelectorAll<HTMLButtonElement>('nav li button')[index].click()
    })
  }
  const textbox = (name: string) =>
    Array.from(container.querySelectorAll('label')).find((label) => label.textContent === name)
      ?.control as HTMLInputElement
  const type = (input: HTMLInputElement, value: string) => {
    act(() => {
      Object.getOwnPropertyDescriptor(Object.getPrototypeOf(input), 'value')?.set?.call(input, value)
      input.dispatchEvent(new Event('input', { bubbles: true }))
    })
  }
  const enter = async (input: HTMLInputElement) => {
    await act(async () => {
      input.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true }))
      await new Promise((done) => setTimeout(done, 0))
    })
  }
  const keep = (name: string) =>
    container.querySelector<HTMLButtonElement>(`button[aria-label="Keep live value of ${name}"]`) ??
    Array.from(container.querySelectorAll('button')).find((button) => button.textContent === 'Keep live value')
  const keepAll = () =>
    Array.from(container.querySelectorAll('button')).filter((b) => b.textContent === 'Keep live value')
  const run = () => container.textContent.includes('the inspector shows live values.')

  it.each([
    ['Running', entry({}), 'Running: the inspector shows live values.'],
    ['Paused', entry({ time: 'paused' }), 'Paused: the inspector shows live values.'],
  ])('shows the live value with the status %s', (_name, play, text) => {
    const { port, input } = setup(play)
    draw(port, input, connected(stageOf(7)))
    select(0)
    expect(container.textContent).toContain(text)
    expect(textbox('count').value).toBe('7')
    expect(container.textContent).toContain('Saved value: 0')
    expect(keepAll()).toHaveLength(1)
  })

  it.each([
    ['Starting', entry({ status: 'pending', time: undefined, link: undefined }), connected(stageOf(7))],
    ['Failed', entry({ status: 'failed' }), connected(stageOf(7))],
    [
      'Stopped with a down link that keeps a part store',
      entry({ want: 'stopped', status: 'stopped' }),
      down(stageOf(7)),
    ],
    ['no entry', undefined, down(stageOf(7))],
  ])('shows the saved value with %s', (_name, play, stage) => {
    const { port, input } = setup(play)
    draw(port, input, stage)
    select(0)
    expect(textbox('count').value).toBe('0')
    expect(run()).toBe(false)
    expect(container.textContent).not.toContain('Saved value')
    expect(keepAll()).toHaveLength(0)
  })

  it('shows the saved value while the stage link connects and has no port', () => {
    const { port, input } = setup(entry({}))
    draw(port, input, { state: 'connecting' })
    select(0)
    expect(textbox('count').value).toBe('0')
    expect(run()).toBe(false)
  })

  it('shows the saved value with the model Workbench (tools)', () => {
    const { port, input } = setup(entry({}))
    draw(port, input, connected(stageOf(7)))
    const label = Array.from(container.querySelectorAll('label')).find((l) => l.textContent === 'Model')
    pressElement(label?.control as HTMLButtonElement)
    pressElement(
      Array.from(document.querySelectorAll('[role="option"]')).find(
        (o) => o.textContent === 'Workbench (tools)',
      ) as Element,
    )
    expect(run()).toBe(false)
    expect(container.textContent).not.toContain('Saved value')
  })

  it('shows the saved values of an asset in the run mode', () => {
    const { port, input } = setup(entry({}))
    draw(port, input, connected(stageOf(7)))
    act(() => {
      container.querySelector<HTMLElement>('[data-assets] [role="option"]')?.click()
    })
    expect(textbox('color').value).toBe('#00ff00')
    expect(container.textContent).not.toContain('Saved value')
    expect(keepAll()).toHaveLength(0)
  })

  it('follows a new part store, as a tick, a Step, and a Step back give it', () => {
    const { port, input } = setup(entry({ time: 'paused' }))
    const stage = stageOf(12)
    draw(port, input, connected(stage))
    select(0)
    expect(textbox('count').value).toBe('12')
    act(() => {
      stage.set({ store: liveModel(13) })
    })
    expect(textbox('count').value).toBe('13')
    expect(textbox('count').value).not.toBe('12')
    act(() => {
      stage.set({ store: liveModel(12) })
    })
    expect(textbox('count').value).toBe('12')
  })

  it('sends one product/set-field input for a commit during a run', async () => {
    const { port, input, submit } = setup(entry({}))
    draw(port, input, connected(stageOf(7)))
    select(0)
    type(textbox('color'), '#ff0000')
    await enter(textbox('color'))
    expect(submit).toHaveBeenCalledTimes(1)
    expect(submit.mock.calls[0]?.[0]).toMatchObject({
      type: 'product/set-field',
      payload: { component: COLOR, field: COLOR_FIELD, value: '#ff0000' },
    })
  })

  describe('Keep live value', () => {
    const press = async (button: HTMLButtonElement) => {
      await act(async () => {
        pressElement(button)
        await new Promise((done) => setTimeout(done, 0))
      })
    }

    it('sends product/set-field with the live value', async () => {
      const { port, input, submit } = setup(entry({}))
      draw(port, input, connected(stageOf(7)))
      select(0)
      await press(keep('count') as HTMLButtonElement)
      expect(submit).toHaveBeenCalledTimes(1)
      expect(submit.mock.calls[0]?.[0]).toMatchObject({
        type: 'product/set-field',
        payload: { component: COUNTER, field: COUNT_FIELD, value: 7 },
      })
    })

    it('sends product/clear-field when the live field has no value', async () => {
      const { port, input, submit } = setup(entry({}))
      draw(port, input, connected(stageOf(undefined)))
      select(0)
      await press(keep('count') as HTMLButtonElement)
      expect(submit).toHaveBeenCalledTimes(1)
      expect(submit.mock.calls[0]?.[0]).toMatchObject({
        type: 'product/clear-field',
        payload: { component: COUNTER, field: COUNT_FIELD },
      })
    })

    it('shows the refusal of the workbench', async () => {
      const { port, submit } = setup(entry({}))
      submit.mockResolvedValue({ ok: false, error: { code: 'rejected', message: 'No.' } } as never)
      draw(port, { submit }, connected(stageOf(7)))
      select(0)
      await press(keep('count') as HTMLButtonElement)
      expect(container.querySelector('[role="alert"]')?.textContent).toContain('The value is not saved.')
    })
  })
  describe('the run-only assets', () => {
    const GLOW = 'a_9c8b7a6d-1111-4222-8333-444455556666'
    const TEXT = 'An asset with the badge Added in run is in the running game only. Stop removes it.'
    const withGlow = (): Model => ({
      ...liveModel(7),
      assets: [...productModel.assets, { id: GLOW, enabled: true, components: [comp(GLOW, COLOR_TYPE)] }],
    })
    const glowStage = () => fakeStagePort({ store: withGlow() })
    const options = () => Array.from(container.querySelectorAll<HTMLElement>('[data-assets] [role="option"]'))
    const badged = () => options().filter((option) => option.textContent.includes('Added in run'))

    it.each([
      ['Running', entry({})],
      ['Paused', entry({ time: 'paused' })],
    ])('shows the live asset that the saved model does not have with the status %s', (_name, play) => {
      const { port, input } = setup(play)
      draw(port, input, connected(glowStage()))
      expect(options()).toHaveLength(2)
      expect(badged()).toHaveLength(1)
      expect(options().at(-1)).toBe(badged()[0])
      expect(container.textContent).toContain(TEXT)
    })

    it('shows the item when the live model gets the asset, and no item for the saved asset', () => {
      const { port, input } = setup(entry({}))
      const stage = stageOf(7)
      draw(port, input, connected(stage))
      expect(options()).toHaveLength(1)
      expect(container.textContent).not.toContain(TEXT)
      act(() => {
        stage.set({ store: withGlow() })
      })
      expect(badged()).toHaveLength(1)
      act(() => {
        stage.set({ store: liveModel(7) })
      })
      expect(badged()).toHaveLength(0)
    })

    it('shows no item with Stopped and a down link that keeps the part store', () => {
      const { port, input } = setup(entry({ want: 'stopped', status: 'stopped' }))
      draw(port, input, down(glowStage()))
      expect(options()).toHaveLength(1)
      expect(badged()).toHaveLength(0)
      expect(container.textContent).not.toContain(TEXT)
    })

    it('shows no item with the model Workbench (tools)', () => {
      const { port, input } = setup(entry({}))
      draw(port, input, connected(glowStage()))
      const label = Array.from(container.querySelectorAll('label')).find((l) => l.textContent === 'Model')
      pressElement(label?.control as HTMLButtonElement)
      pressElement(
        Array.from(document.querySelectorAll('[role="option"]')).find(
          (o) => o.textContent === 'Workbench (tools)',
        ) as Element,
      )
      expect(badged()).toHaveLength(0)
      expect(container.textContent).not.toContain(TEXT)
    })

    it('moves the focus to the option of the Tab order when Stop removes the focused run-only option', () => {
      const { port, input, setPlay } = setup(entry({}))
      const stage = glowStage()
      draw(port, input, connected(stage))
      act(() => {
        badged()[0]?.focus()
      })
      expect(document.activeElement).toBe(badged()[0])
      setPlay(entry({ want: 'stopped', status: 'stopped' }))
      draw(port, input, down(stage))
      expect(badged()).toHaveLength(0)
      expect(document.activeElement).toBe(container.querySelector('[data-assets] [role="option"][tabindex="0"]'))
      expect(document.activeElement).toBe(options()[0])
    })
  })
})
