import type { Model } from '@thrashplay/wishem-core'
import { createCode, createModelLoad, createStore, PRODUCT_LOADER_ID, storeInputs } from '@thrashplay/wishem-core'
import {
  CONSTRUCT_MANAGER_ID,
  constructInputs,
  createConstructList,
  type ConstructList,
  type ReportPayload,
} from '@thrashplay/wishem-construct-manager'
import { createHub, type Hub, type Input, type Port, type SubmitResult } from '@thrashplay/wishem-hub'
import type { InputPort, ViewProps, ViewTable, ViewTools } from '@thrashplay/wishem-renderer-react'
import { act, type ComponentType } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { ProductViews } from './product-views.js'
import { RunTool, type RunToolProps } from './RunTool.js'
import type { StageFrameProps } from '../components/StageFrame.js'
import { comp } from '../test/components.js'
import { colorFault, connected, fakeStagePort, updatePart } from '../test/stage.js'
import { usePart } from './use-part.js'
import { useStageLink, type StageState } from './use-stage-link.js'

const frames = vi.hoisted(() => [] as unknown[])

vi.mock('../components/StageFrame.js', async (original) => {
  const actual = await original<typeof import('../components/StageFrame.js')>()
  return {
    ...actual,
    StageFrame: (props: Parameters<typeof actual.StageFrame>[0]) => {
      frames.push(props)
      return actual.StageFrame(props)
    },
  }
})

class FakeWebSocket {
  static instances: FakeWebSocket[] = []
  private readonly handlers = new Map<string, ((event: { data?: unknown }) => void)[]>()

  readonly url: string
  readyState = 0
  readonly sent: string[] = []

  constructor(url: string) {
    this.url = url
    FakeWebSocket.instances.push(this)
    queueMicrotask(() => {
      this.readyState = 1
      this.emit('open')
    })
  }

  addEventListener = (type: string, handler: (event: { data?: unknown }) => void) => {
    this.handlers.set(type, [...(this.handlers.get(type) ?? []), handler])
  }

  send = (data: string) => {
    this.sent.push(data)
  }

  close = () => {
    this.readyState = 3
  }

  emit = (type: string, data?: string) => {
    this.handlers.get(type)?.forEach((handler) => {
      handler({ data })
    })
  }

  welcome = (state: Record<string, unknown>) => {
    this.emit('message', JSON.stringify({ t: 'welcome', protocol: 2, status: 'running', seq: 0, state }))
  }
}

const LINK = 'ws://127.0.0.1:4000/link'
const TYPE = 'ct_color'
const FIELD = 'fld_color'
const model: Model = {
  assets: [],
  definitions: [{ id: TYPE, label: 'Color', fields: [{ id: FIELD, label: 'color', type: 'string' }] }],
  entities: [{ id: 'e_1', enabled: true, components: [comp('e_1', TYPE, { [FIELD]: '#1d4ed8' })] }],
}
const ColorView: ComponentType<{ color?: string }> = ({ color }) => <p>Color {color}</p>
const views: ViewTable = new Map([
  [TYPE, { sidecar: 'Color.view.json', componentType: TYPE, props: { color: FIELD }, view: ColorView as never }],
])
const withViews: ProductViews = { views, problems: [], loadFailed: new Set() }
const noViews: ProductViews = { views: new Map(), problems: [], loadFailed: new Set() }
const NO_VIEWS =
  'The product has no React views. A view draws a component on the stage. Select New view in the tab Code of a component type to make one, or make a wish in Wishes.'
const NO_TYPE =
  'The product has no component type. A view draws a component on the stage. Select New component type in the product panel to make a type and then its view, or make a wish in Wishes.'

const time = (ticks: number, running: boolean, stepMs?: number) => ({
  now: ticks * 50,
  ticks,
  running,
  ...(stepMs === undefined ? {} : { stepMs }),
})

interface HarnessProps {
  port: Port
  input: InputPort | undefined
  productViews: ProductViews | undefined
  extra?: Pick<RunToolProps, 'outline' | 'onPick' | 'selected' | 'onGoToView' | 'onGoToNewType'>
  /**
   * With a value, the harness gives this stage to the tool and not the stage link.
   */
  stage: StageState | undefined
}

/**
 * Opens the stage link as the page does, and gives it to the tool.
 */
const Harness = ({ port, input, productViews, stage, extra }: HarnessProps) => {
  const constructs = usePart(port, 'constructs') as ConstructList | undefined
  const link = useStageLink('play', constructs?.constructs.play)
  return <RunTool port={port} input={input} productViews={productViews} stage={stage ?? link} {...extra} />
}

describe('RunTool', () => {
  let container: HTMLDivElement
  let root: Root
  let hub: Hub
  let output: Port
  let input: Port
  let manager: Port

  beforeEach(() => {
    ;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true
    FakeWebSocket.instances = []
    vi.stubGlobal('WebSocket', FakeWebSocket)
    vi.spyOn(console, 'warn').mockImplementation(() => undefined)
    container = document.createElement('div')
    document.body.append(container)
    root = createRoot(container)
    hub = createHub({
      subsystems: [createStore(), createConstructList(), createCode({ id: 'product-code', files: {} })],
    })
    hub.start()
    output = hub.attach({ id: 'screen', kind: 'output' })
    input = hub.attach({ id: 'screen-input', kind: 'input' })
    manager = hub.attach({ id: CONSTRUCT_MANAGER_ID, kind: 'input' })
  })

  afterEach(() => {
    vi.useRealTimers()
    act(() => {
      root.unmount()
    })
    container.remove()
    vi.unstubAllGlobals()
    vi.restoreAllMocks()
  })

  const draw = (
    inputPort: InputPort | null = input,
    productViews: ProductViews | null = withViews,
    stage?: StageState,
    extra?: HarnessProps['extra'],
  ) => {
    act(() => {
      root.render(
        <Harness
          port={output}
          input={inputPort ?? undefined}
          productViews={productViews ?? undefined}
          stage={stage}
          extra={extra}
        />,
      )
    })
  }
  const settle = async () => {
    await act(async () => {
      await Promise.resolve()
      await Promise.resolve()
      await new Promise((resolve) => setTimeout(resolve, 0))
    })
  }
  const report = async (payload: Partial<ReportPayload> & Pick<ReportPayload, 'status'>) => {
    await act(async () => {
      await manager.submit(constructInputs.report({ construct: 'play', ...payload }))
    })
  }
  /**
   * Starts `play` and reports it as running on the link.
   */
  const running = async (timeState: 'running' | 'paused' = 'running') => {
    await act(async () => {
      await input.submit(constructInputs.start('play'))
    })
    await report({ status: 'running', link: LINK, time: timeState })
    await settle()
  }
  /**
   * Reports the pass of the last input of the page as done.
   */
  const ack = async (timeState: 'running' | 'paused') => {
    const seq = lastInputs().at(-1)?.seq ?? 0
    await report({ status: 'running', link: LINK, time: timeState, lastSend: { seq, result: { ok: true, seq } } })
    await settle()
  }
  const welcome = async (stageTime?: ReturnType<typeof time>) => {
    FakeWebSocket.instances.at(-1)?.welcome({ store: model, ...(stageTime ? { time: stageTime } : {}) })
    await settle()
  }
  const button = (name: string) =>
    Array.from(container.querySelectorAll('button')).find(
      (candidate) => candidate.textContent === name,
    ) as HTMLButtonElement
  const press = async (name: string) => {
    await act(async () => {
      button(name).click()
      await Promise.resolve()
    })
    await settle()
  }
  const lastInputs = () => hub.record().filter((item) => item.source === 'screen-input')
  const alertText = () => container.querySelector('[role="alert"]')?.textContent
  const stage = () => container.querySelector('section[aria-label="Stage"]')

  it('shows the toolbar and a Run button that is enabled with no entry', () => {
    draw()
    expect(container.querySelector('[role="toolbar"]')?.getAttribute('aria-label')).toBe('Product controls')
    expect(button('Run').getAttribute('aria-disabled')).toBeNull()
    expect(button('Pause').getAttribute('aria-disabled')).toBe('true')
    expect(container.querySelector('[role="status"]')?.textContent).toBe('Stopped')
  })

  describe('while the product model is not correct', () => {
    const REASON = 'Run is not available: the model of the product on the disk is not correct.'
    const held = () => {
      hub = createHub({
        subsystems: [
          createStore(),
          createConstructList(),
          createCode({ id: 'product-code', files: {} }),
          createModelLoad({ store: 'product', loader: PRODUCT_LOADER_ID, loaded: false }),
        ],
      })
      hub.start()
      output = hub.attach({ id: 'screen', kind: 'output' })
      input = hub.attach({ id: 'screen-input', kind: 'input' })
      draw()
    }
    const line = () => container.querySelector<HTMLElement>('p[id]')

    it('disables Run, shows the line, and sends nothing for a press or for Ctrl+P', async () => {
      held()
      expect(button('Run').getAttribute('aria-disabled')).toBe('true')
      expect(line()?.textContent).toBe(REASON)
      expect(button('Run').getAttribute('aria-describedby')).toBe(line()?.id)
      await press('Run')
      act(() => {
        window.dispatchEvent(new KeyboardEvent('keydown', { key: 'p', ctrlKey: true, bubbles: true }))
      })
      await settle()
      expect(lastInputs()).toEqual([])
    })

    it('enables Run and removes the line when the part changes to loaded', async () => {
      held()
      await act(async () => {
        await hub
          .attach({ id: PRODUCT_LOADER_ID, kind: 'input' })
          .submit(storeInputs('product').replaceModel({ definitions: [], entities: [], assets: [] }))
      })
      expect(button('Run').getAttribute('aria-disabled')).toBeNull()
      expect(line()).toBeNull()
      await press('Run')
      expect(lastInputs()[0]).toMatchObject({ type: 'constructs/start' })
    })
  })

  it('sends constructs/start through the input port when Run is pressed', async () => {
    draw()
    await press('Run')
    const [sent] = lastInputs()
    expect(sent).toMatchObject({ type: 'constructs/start', payload: { construct: 'play' } })
    expect(container.querySelector('[role="status"]')?.textContent).toBe('Starting')
  })

  it('sends constructs/stop when Stop is pressed', async () => {
    draw()
    await running()
    await press('Stop')
    expect(lastInputs().at(-1)).toMatchObject({ type: 'constructs/stop', payload: { construct: 'play' } })
    expect(container.querySelector('[role="status"]')?.textContent).toBe('Stopped')
    expect(button('Run')).toBeDefined()
  })

  it('sends constructs/stop and then constructs/start for Run after a failure', async () => {
    draw()
    await act(async () => {
      await input.submit(constructInputs.start('play'))
    })
    await report({
      status: 'failed',
      message: 'The script Count failed at the event time/advance: boom. Correct the script, then press Stop and Run.',
    })
    const before = lastInputs().length
    expect(alertText()).toBe(
      'The script Count failed at the event time/advance: boom. Correct the script, then press Stop and Run.',
    )
    await press('Run')
    expect(
      lastInputs()
        .slice(before)
        .map(({ type }) => type),
    ).toEqual(['constructs/stop', 'constructs/start'])
  })

  it('sends time/set-running false for Pause and true for Resume', async () => {
    draw()
    await running()
    await press('Pause')
    expect(lastInputs().at(-1)).toMatchObject({
      type: 'constructs/send',
      payload: { construct: 'play', input: { type: 'time/set-running', payload: { running: false } } },
    })
    await ack('paused')
    await press('Resume')
    expect(lastInputs().at(-1)).toMatchObject({
      payload: { input: { type: 'time/set-running', payload: { running: true } } },
    })
  })

  it('sends time/advance with the step length of the part time', async () => {
    draw()
    await running('paused')
    await welcome(time(3, false, 20))
    await press('Step')
    expect(lastInputs().at(-1)).toMatchObject({
      payload: { construct: 'play', input: { type: 'time/advance', payload: { ms: 20 } } },
    })
  })

  it('sends time/advance of 50 milliseconds when the part time has no step length', async () => {
    draw()
    await running('paused')
    await welcome(time(4, false))
    await press('Step')
    expect(lastInputs().at(-1)).toMatchObject({ payload: { input: { type: 'time/advance', payload: { ms: 50 } } } })
  })

  it('sends constructs/rewind with one tick for Step back, and shows the readout', async () => {
    draw()
    await running('paused')
    await welcome(time(42, false))
    expect(container.textContent).toContain('Tick 42')
    expect(container.textContent).toContain('2.10 s')
    await press('Step back')
    expect(lastInputs().at(-1)).toMatchObject({ type: 'constructs/rewind', payload: { construct: 'play', ticks: 1 } })
  })

  it('disables each control with no input port', async () => {
    draw(null)
    await running()
    draw(null)
    for (const name of ['Stop', 'Pause', 'Step', 'Step back']) {
      expect(button(name).getAttribute('aria-disabled')).toBe('true')
    }
  })

  it('shows the refusal of the workbench, and the next accepted control removes it', async () => {
    const refusing: InputPort = {
      submit: (): Promise<SubmitResult> => Promise.resolve({ ok: false, reason: 'not-running', problems: [] }),
    }
    draw(refusing)
    await press('Run')
    expect(alertText()).toBe('Not done. The workbench does not run. Start it, and try again.')
    draw(input)
    await press('Run')
    expect(alertText()).toBeUndefined()
  })

  it('shows a line with the name of the control for a pass that is not ok', async () => {
    draw()
    await running()
    await press('Pause')
    const seq = lastInputs().at(-1)?.seq ?? 0
    expect(button('Pause').getAttribute('aria-busy')).toBe('true')
    await report({
      status: 'running',
      link: LINK,
      time: 'running',
      lastSend: { seq, result: { ok: false, reason: 'invalid', problems: [{ message: 'The clock refused.' }] } },
    })
    await settle()
    expect(alertText()).toBe('Pause was not done. The clock refused.')
    expect(button('Pause').getAttribute('aria-busy')).toBeNull()
  })

  it('ends a control with no line when the result of its sequence number comes', async () => {
    draw()
    await running()
    await press('Pause')
    const seq = lastInputs().at(-1)?.seq ?? 0
    await report({ status: 'running', link: LINK, time: 'paused', lastSend: { seq, result: { ok: true, seq } } })
    await settle()
    expect(alertText()).toBeUndefined()
    expect(container.querySelector('[aria-busy="true"]')).toBeNull()
  })

  it('waits for the result at most 5 seconds', async () => {
    draw()
    await running()
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] })
    await act(async () => {
      button('Pause').click()
      await vi.advanceTimersByTimeAsync(4900)
    })
    expect(container.querySelector('[aria-busy="true"]')).not.toBeNull()
    await act(async () => {
      await vi.advanceTimersByTimeAsync(200)
    })
    expect(container.querySelector('[aria-busy="true"]')).toBeNull()
    expect(alertText()).toBeUndefined()
  })

  it('shows the stage zero states', async () => {
    draw()
    expect(stage()?.textContent).toContain('Stopped. Press Run to start the product.')
    await running()
    expect(stage()?.textContent).toContain('Connecting to the product.')
    await welcome(time(0, false))
    expect(stage()?.textContent).toContain('Color #1d4ed8')
    draw(input, noViews)
    expect(stage()?.textContent).toContain(NO_VIEWS)
    draw(input, { ...withViews, views, error: 'The views of the product are not correct.' })
    expect(stage()?.textContent).toContain('The views of the product are not correct.')
  })

  /**
   * Replaces the hub with a hub that has the part `product`.
   */
  const useProduct = (productModel?: Model) => {
    hub.stop()
    hub = createHub({
      subsystems: [createStore(), createStore({ id: 'product', model: productModel }), createConstructList()],
    })
    hub.start()
    output = hub.attach({ id: 'screen', kind: 'output' })
    input = hub.attach({ id: 'screen-input', kind: 'input' })
    manager = hub.attach({ id: CONSTRUCT_MANAGER_ID, kind: 'input' })
  }

  it('shows the no-type line for a product with no component type', async () => {
    useProduct()
    draw(input, noViews)
    await running()
    await welcome(time(0, false))
    expect(stage()?.textContent).toContain(NO_TYPE)
  })

  it('shows the no-views line for a product with a component type and no view', async () => {
    useProduct({
      assets: [],
      definitions: [{ id: 'ct_00000000-0000-4000-8000-000000000001', label: 'Color', fields: [] }],
      entities: [],
    })
    draw(input, noViews)
    await running()
    await welcome(time(0, false))
    expect(stage()?.textContent).toContain(NO_VIEWS)
    expect(stage()?.textContent).not.toContain(NO_TYPE)
  })

  describe('the next step of the zero state', () => {
    const PLAYER = 'ct_00000000-0000-4000-8000-000000000002'
    const IMAGE = 'ct_00000000-0000-4000-8000-000000000001'
    const PLAYER_ENTITY = 'e_00000000-0000-4000-8000-0000000000a1'
    const typed: Model = {
      assets: [],
      definitions: [
        { id: PLAYER, label: 'Player', fields: [] },
        { id: IMAGE, label: 'Image', fields: [] },
      ],
      entities: [{ id: PLAYER_ENTITY, enabled: true, components: [comp(PLAYER_ENTITY, PLAYER, {})] }],
    }
    const next = () => container.querySelector('[data-stage-next]')

    it('shows the maker button with the type, and a press gives the type ID', async () => {
      const onGoToView = vi.fn()
      useProduct(typed)
      draw(input, noViews, undefined, { onGoToView })
      await running()
      await welcome(time(0, false))
      expect(next()?.textContent).toBe('Go to New view of Image')
      expect(next()?.tagName).toBe('BUTTON')
      await press('Go to New view of Image')
      expect(onGoToView).toHaveBeenCalledExactlyOnceWith(IMAGE)
    })

    it('follows the selected entity', async () => {
      useProduct(typed)
      draw(input, noViews, undefined, { onGoToView: vi.fn(), selected: PLAYER_ENTITY })
      await running()
      await welcome(time(0, false))
      expect(next()?.textContent).toBe('Go to New view of Player')
      draw(input, noViews, undefined, { onGoToView: vi.fn() })
      expect(next()?.textContent).toBe('Go to New view of Image')
    })

    it('shows no button with no onGoToView', async () => {
      useProduct(typed)
      draw(input, noViews)
      await running()
      await welcome(time(0, false))
      expect(stage()?.textContent).toContain(NO_VIEWS)
      expect(next()).toBeNull()
    })

    it('shows no button with a picture', async () => {
      useProduct(typed)
      draw(input, withViews, undefined, { onGoToView: vi.fn() })
      await running()
      await welcome(time(0, false))
      expect(next()).toBeNull()
    })
  })

  describe('the next step with no component type', () => {
    const button = () => container.querySelector<HTMLButtonElement>('[data-stage-next]')

    it('shows the maker button, and a press calls onGoToNewType', async () => {
      const onGoToNewType = vi.fn()
      useProduct()
      draw(input, noViews, undefined, { onGoToNewType })
      await running()
      await welcome(time(0, false))
      expect(button()?.textContent).toBe('Go to New component type')
      expect(button()?.disabled).toBe(false)
      await press('Go to New component type')
      expect(onGoToNewType).toHaveBeenCalledOnce()
    })

    it('disables the button with no input', async () => {
      useProduct()
      draw(null, noViews, undefined, { onGoToNewType: vi.fn() })
      await running()
      await welcome(time(0, false))
      expect(button()?.disabled).toBe(true)
    })

    it('shows no button with no onGoToNewType', async () => {
      useProduct()
      draw(input, noViews)
      await running()
      await welcome(time(0, false))
      expect(button()).toBeNull()
    })
  })

  it('shows connecting, not the no-views line, while the product views are not loaded', async () => {
    draw(input, null)
    await running()
    await welcome(time(0, false))
    expect(stage()?.textContent).toContain('Connecting to the product.')
    expect(stage()?.textContent).not.toContain('The product has no React views.')
    draw(input, withViews)
    expect(stage()?.textContent).toContain('Color #1d4ed8')
  })

  it('shows connecting for a running entry with no link', async () => {
    draw()
    await act(async () => {
      await input.submit(constructInputs.start('play'))
    })
    await report({ status: 'running' })
    await settle()
    expect(stage()?.textContent).toContain('Connecting to the product.')
    expect(stage()?.textContent).not.toContain('Stopped.')
  })

  it('keeps the picture and shows a note when the stage link is down', async () => {
    draw()
    await running()
    await welcome(time(0, false))
    FakeWebSocket.instances.at(-1)?.emit('close')
    await settle()
    expect(stage()?.textContent).toContain('Color #1d4ed8')
    expect(stage()?.textContent).toContain('The product is not reachable. The page tries again.')
  })

  describe('the pick and the outline', () => {
    const lastFrame = () => frames.at(-1) as StageFrameProps

    beforeEach(() => {
      // jsdom has no layout.
      Range.prototype.getBoundingClientRect = () => new DOMRect(0, 0, 0, 0)
    })
    afterEach(() => {
      Reflect.deleteProperty(Range.prototype, 'getBoundingClientRect')
    })

    it('gives outline and onPick to the frame of the picture', async () => {
      const onPick = vi.fn()
      draw(input, withViews, undefined, { outline: 'e_1', onPick })
      await running()
      await welcome(time(0, false))
      expect(stage()?.textContent).toContain('Color #1d4ed8')
      expect(lastFrame().outline).toBe('e_1')
      expect(lastFrame().onPick).toBe(onPick)
    })

    it('gives no outline and no onPick when the tool gets none', async () => {
      draw()
      await running()
      await welcome(time(0, false))
      expect(lastFrame().outline).toBeUndefined()
      expect(lastFrame().onPick).toBeUndefined()
    })

    it('gives no listener to the frame with a message', () => {
      const onPick = vi.fn()
      draw(input, withViews, undefined, { outline: 'e_1', onPick })
      expect(lastFrame().message).toBeDefined()
      expect(lastFrame().onPick).toBeUndefined()
      expect(lastFrame().outline).toBeUndefined()
    })
  })

  it('gives the views of the stage no input port', async () => {
    draw()
    await running()
    await welcome(time(0, false))
    expect(lastInputs().every(({ type }) => type.startsWith('constructs/'))).toBe(true)
    const hello = JSON.parse(FakeWebSocket.instances.at(-1)?.sent[0] ?? '{}') as { subsystems: { kind: string }[] }
    expect(hello.subsystems.map(({ kind }) => kind)).toEqual(['output'])
  })

  describe('the stage input', () => {
    const captured: { tools?: ViewTools<{ color: string }> } = {}
    const Capture = (_props: ViewProps) => null
    let viewRenders = 0
    const capturing: ViewTable = new Map([
      [
        TYPE,
        {
          sidecar: 'Color.view.json',
          componentType: TYPE,
          props: { color: FIELD },
          view: ((props: ViewProps) => {
            viewRenders += 1
            captured.tools = props.wishem
            return Capture(props)
          }) as never,
        },
      ],
    ])

    const stageWith = async () => {
      draw()
      await running('paused')
      const stagePort = fakeStagePort({ store: model, time: time(3, false) })
      draw(input, { ...withViews, views: capturing }, connected(stagePort))
      return stagePort
    }

    it('sends wishem.send as constructs/send for play, and gives the result of the construct', async () => {
      await stageWith()
      const outcome = captured.tools?.send('reset')
      await settle()
      const sent = lastInputs().at(-1)
      expect(sent).toMatchObject({
        type: 'constructs/send',
        payload: { construct: 'play', input: { type: 'update/send', payload: { name: 'reset' } } },
      })
      await report({
        status: 'running',
        link: LINK,
        time: 'paused',
        lastSend: { seq: sent?.seq ?? 0, result: { ok: true, seq: 12 } },
      })
      await expect(outcome).resolves.toEqual({ ok: true, seq: 12 })
    })

    it('gives the rejection of the construct with its problem', async () => {
      await stageWith()
      const outcome = captured.tools?.send('reset')
      await settle()
      const seq = lastInputs().at(-1)?.seq ?? 0
      const problems = [{ message: 'A fault of the script Color holds the construct.' }]
      await report({
        status: 'running',
        link: LINK,
        time: 'paused',
        lastSend: { seq, result: { ok: false, reason: 'invalid', problems } },
      })
      await expect(outcome).resolves.toEqual({ ok: false, reason: 'invalid', problems })
    })

    it('sends wishem.stopTask as constructs/send with tasks/stop, and shows no message', async () => {
      await stageWith()
      const outcome = captured.tools?.stopTask()
      await settle()
      const sent = lastInputs().at(-1)
      expect(sent).toMatchObject({
        type: 'constructs/send',
        payload: { construct: 'play', input: { type: 'tasks/stop' } },
      })
      await report({
        status: 'running',
        link: LINK,
        time: 'paused',
        lastSend: { seq: sent?.seq ?? 0, result: { ok: true, seq: 12 } },
      })
      await expect(outcome).resolves.toEqual({ ok: true, seq: 12 })
      expect(container.querySelector('[role="status"][aria-label="Stage message"]')?.textContent).toBe('')
    })

    it('rejects a field input from the stage with not-permitted and records nothing', async () => {
      await stageWith()
      const before = lastInputs().length
      await expect(captured.tools?.setField('color', '#fff')).resolves.toMatchObject({
        ok: false,
        reason: 'not-permitted',
      })
      expect(lastInputs()).toHaveLength(before)
    })

    const NOTICE =
      'The stage takes only custom events and the stop of a task. Ask the agent to use a custom event for this input.'
    const notice = () => container.querySelector('[role="status"][aria-label="Stage message"]')

    it('shows no message before a refusal, in a polite live region next to the stage', async () => {
      await stageWith()
      expect(notice()?.textContent).toBe('')
      expect(notice()?.previousElementSibling).toBe(stage())
    })

    it('shows one message that names the rule and what to ask when the stage refuses an input', async () => {
      await stageWith()
      await captured.tools?.setField('color', '#fff')
      await settle()
      expect(notice()?.textContent).toBe(NOTICE)
    })

    it('shows no message for an accepted send, and keeps one message after two refusals', async () => {
      await stageWith()
      void captured.tools?.send('reset')
      await settle()
      expect(notice()?.textContent).toBe('')
      await captured.tools?.setField('color', '#fff')
      await captured.tools?.submit({ type: 'time/advance' })
      await settle()
      expect(container.querySelectorAll('[role="status"][aria-label="Stage message"] > *')).toHaveLength(1)
      expect(notice()?.textContent).toBe(NOTICE)
    })

    it('keeps the message node and renders the stage no more often during a burst of refusals', async () => {
      await stageWith()
      await captured.tools?.setField('color', '#fff')
      await settle()
      const message = notice()?.firstElementChild
      const renders = viewRenders
      expect(message).toBeTruthy()
      for (let index = 0; index < 50; index += 1) {
        await captured.tools?.setField('color', '#fff')
      }
      await settle()
      expect(notice()?.firstElementChild).toBe(message)
      expect(notice()?.children).toHaveLength(1)
      expect(viewRenders).toBe(renders)
    })

    it('removes the message when play starts again', async () => {
      await stageWith()
      await captured.tools?.setField('color', '#fff')
      await settle()
      expect(notice()?.textContent).toBe(NOTICE)
      await act(async () => {
        await input.submit(constructInputs.stop('play'))
      })
      await report({ status: 'stopped' })
      await running('paused')
      expect(notice()?.textContent).toBe('')
    })

    it('does not move the focus and does not disable the stage', async () => {
      await stageWith()
      const focused = document.activeElement
      await captured.tools?.setField('color', '#fff')
      await settle()
      expect(document.activeElement).toBe(focused)
      expect(notice()?.querySelector('button, a, [tabindex]')).toBeNull()
      expect(stage()?.hasAttribute('inert')).toBe(false)
    })

    it('removes the message when play stops', async () => {
      await stageWith()
      await captured.tools?.setField('color', '#fff')
      await settle()
      await report({ status: 'stopped' })
      await settle()
      expect(notice()?.textContent).toBe('')
    })
  })

  describe('the run keys', () => {
    const runKey = (init: KeyboardEventInit, target: Element | null = stage()) => {
      const event = new KeyboardEvent('keydown', { bubbles: true, cancelable: true, composed: true, ...init })
      act(() => {
        target?.dispatchEvent(event)
      })
      return event
    }
    const ctrlP = { key: 'p', ctrlKey: true }

    it('sends constructs/start for Ctrl+P on the frame of the stage', async () => {
      draw()
      const event = runKey(ctrlP)
      await settle()
      expect(event.defaultPrevented).toBe(true)
      expect(lastInputs()).toMatchObject([{ type: 'constructs/start', payload: { construct: 'play' } }])
    })

    it('sends nothing for F10 while the product runs, and prevents the key', async () => {
      draw()
      await running('running')
      const before = lastInputs().length
      const event = runKey({ key: 'F10' })
      await settle()
      expect(event.defaultPrevented).toBe(true)
      expect(lastInputs()).toHaveLength(before)
    })

    it('sends time/set-running true for Ctrl+P while paused, and keeps the focus', async () => {
      draw()
      await running('paused')
      const stagePort = fakeStagePort({ store: model, time: time(3, false) })
      draw(input, withViews, connected(stagePort))
      const frame = stage() as HTMLElement
      frame.tabIndex = 0
      frame.focus()
      runKey(ctrlP, frame)
      await settle()
      expect(lastInputs().at(-1)).toMatchObject({
        payload: { input: { type: 'time/set-running', payload: { running: true } } },
      })
      expect(document.activeElement).toBe(frame)
    })

    it('sends nothing and prevents the key with no input port', async () => {
      draw(null)
      await running()
      const before = lastInputs().length
      const event = runKey(ctrlP)
      await settle()
      expect(event.defaultPrevented).toBe(true)
      expect(lastInputs()).toHaveLength(before)
    })

    it('prevents Ctrl+P while a control is busy', async () => {
      draw()
      await running()
      await press('Pause')
      expect(button('Pause').getAttribute('aria-busy')).toBe('true')
      const event = runKey(ctrlP)
      await settle()
      expect(event.defaultPrevented).toBe(true)
    })

    it('removes the listener when the tool unmounts', () => {
      draw()
      act(() => {
        root.render(<div />)
      })
      expect(runKey(ctrlP, document.body).defaultPrevented).toBe(false)
    })
  })

  describe('the keys of the input maps', () => {
    const mapText = (key: string, componentType = TYPE) =>
      JSON.stringify({ componentType, event: 'player-input', actions: { sword: { button: [key] } } })
    const write = async (files: Record<string, string | null>) => {
      await act(async () => {
        await manager.submit({ type: 'product-code/set-files', payload: { files } })
      })
    }
    const keyDown = (code: string) => {
      const event = new KeyboardEvent('keydown', { code, bubbles: true, cancelable: true })
      act(() => {
        stage()?.dispatchEvent(event)
      })
      return event
    }
    const keyUp = (code: string) => {
      act(() => {
        stage()?.dispatchEvent(new KeyboardEvent('keyup', { code, bubbles: true, cancelable: true }))
      })
    }
    const sent = () =>
      lastInputs()
        .filter(({ type }) => type === 'constructs/send')
        .map((item) => (item.payload as { input: Input }).input)
    const sword = (value: boolean) => ({
      type: 'update/send',
      payload: { name: 'player-input', values: { sword: value } },
    })
    const shown = async (files: Record<string, string> = {}) => {
      await write(files)
      draw()
      await running('paused')
      const stagePort = fakeStagePort({ store: model, time: time(3, false) })
      draw(input, withViews, connected(stagePort))
      await settle()
      return stagePort
    }
    const notes = () =>
      Array.from(stage()?.firstElementChild?.nextElementSibling?.children ?? [], (line) => line.textContent)

    it('takes the keys of a map of the part product-code, and sends through the stage input', async () => {
      await shown({ 'views/Color.input.json': mapText('Space') })
      expect(stage()?.getAttribute('tabindex')).toBe('0')
      expect(keyDown('Space').defaultPrevented).toBe(true)
      await settle()
      keyUp('Space')
      await settle()
      expect(sent()).toMatchObject([sword(true), sword(false)])
    })

    it('does not release a held key when the stage draws again', async () => {
      const stagePort = await shown({ 'views/Color.input.json': mapText('Space') })
      keyDown('Space')
      await settle()
      act(() => {
        stagePort.set({ store: model, time: time(4, false) })
      })
      await settle()
      draw(input, withViews, connected(stagePort))
      await settle()
      expect(sent()).toHaveLength(1)
      expect(sent()).toMatchObject([sword(true)])
    })

    it('uses a new map and a changed map with no new mount', async () => {
      await shown()
      const frame = stage()
      expect(frame?.getAttribute('tabindex')).toBe('-1')
      await write({ 'views/Color.input.json': mapText('Space') })
      expect(stage()).toBe(frame)
      expect(frame?.getAttribute('tabindex')).toBe('0')
      keyDown('Space')
      await settle()
      expect(sent()).toMatchObject([sword(true)])
      await write({ 'views/Color.input.json': mapText('KeyJ') })
      await settle()
      expect(keyDown('Space').defaultPrevented).toBe(false)
      keyDown('KeyJ')
      await settle()
      expect(sent()).toMatchObject([sword(true), sword(false), sword(true)])
    })

    it('shows the first problem of a wrong map as a note, and does not use the map', async () => {
      await shown({ 'views/Runner.input.json': mapText('Tab') })
      expect(notes()).toEqual(['The input map Runner is not correct: The key "Tab" is not a valid key name.'])
      expect(stage()?.getAttribute('tabindex')).toBe('-1')
      keyDown('Tab')
      await settle()
      expect(sent()).toEqual([])
      await write({ 'views/Runner.input.json': mapText('KeyJ') })
      expect(notes()).toEqual([])
    })

    it('keeps the other maps, and puts the line of a link that is down first', async () => {
      const stagePort = await shown({
        'views/Color.input.json': mapText('Space'),
        'views/Bad.input.json': 'no',
        'views/Worse.input.json': mapText('Tab', 'ct_other'),
      })
      draw(input, withViews, { state: 'down', port: stagePort })
      expect(notes()).toEqual([
        'The product is not reachable. The page tries again.',
        'The input map Bad is not correct: The file is not JSON.',
        'The input map Worse is not correct: The key "Tab" is not a valid key name.',
      ])
      keyDown('Space')
      await settle()
      expect(sent()).toMatchObject([sword(true)])
    })

    it('changes nothing with no map: tabindex -1, no key send, and the key keeps its default', async () => {
      await shown({ 'scripts/Color.input.json': mapText('Space') })
      expect(stage()?.getAttribute('tabindex')).toBe('-1')
      expect(keyDown('Space').defaultPrevented).toBe(false)
      await settle()
      expect(sent()).toEqual([])
      expect(notes()).toEqual([])
    })

    it('takes no map from an entry of tests/', async () => {
      await shown({ 'tests/color.playtest.json': mapText('Space') })
      expect(stage()?.getAttribute('tabindex')).toBe('-1')
      expect(keyDown('Space').defaultPrevented).toBe(false)
      await settle()
      expect(sent()).toEqual([])
      expect(notes()).toEqual([])
    })

    it('has no tabindex while the frame draws no picture', async () => {
      await write({ 'views/Color.input.json': mapText('Space') })
      draw()
      expect(stage()?.hasAttribute('tabindex')).toBe(false)
    })
  })

  it('does not call the input port when a control is disabled', async () => {
    const submit = vi.fn<(message: Input) => Promise<SubmitResult>>()
    draw({ submit })
    await press('Pause')
    await press('Step')
    expect(submit).not.toHaveBeenCalled()
  })

  describe('the fault of a script', () => {
    const LINE = 'The script Color failed at the event time/advance: boom. Correct the script, then press Resume.'
    const lines = () => Array.from(container.querySelectorAll('[role="alert"]')).map((line) => line.textContent)

    /**
     * Runs `play` paused at the tick 3, with a stage that a test makes.
     */
    const faulted = async (held = true) => {
      draw()
      await running('paused')
      const stagePort = fakeStagePort({ time: time(3, false), update: updatePart(held ? colorFault() : null) })
      draw(input, withViews, connected(stagePort))
      return stagePort
    }

    it('shows the status Paused and the line of the fault', async () => {
      await faulted()
      expect(container.querySelector('[role="status"]')?.textContent).toBe('Paused')
      expect(lines()).toEqual([LINE])
    })

    it('disables Step, and keeps Resume, Stop, and Step back enabled', async () => {
      await faulted()
      expect(button('Step').getAttribute('aria-disabled')).toBe('true')
      for (const name of ['Resume', 'Stop', 'Step back']) {
        expect(button(name).getAttribute('aria-disabled')).toBeNull()
      }
    })

    it('shows only the line of the fault when Step is pressed while the fault is held', async () => {
      await faulted()
      const before = lastInputs().length
      await press('Step')
      expect(lastInputs()).toHaveLength(before)
      expect(lines()).toEqual([LINE])
    })

    it('shows no line with no fault, and Step is enabled', async () => {
      await faulted(false)
      expect(lines()).toEqual([])
      expect(button('Step').getAttribute('aria-disabled')).toBeNull()
    })

    it('removes the line when the fault goes, and shows it again when a fault comes', async () => {
      const stagePort = await faulted()
      act(() => {
        stagePort.set({ time: time(3, false), update: updatePart(null) })
      })
      expect(lines()).toEqual([])
      expect(button('Step').getAttribute('aria-disabled')).toBeNull()
      act(() => {
        stagePort.set({ time: time(4, false), update: updatePart(colorFault({ script: 'Count', message: 'bang' })) })
      })
      expect(lines()).toEqual([
        'The script Count failed at the event time/advance: bang. Correct the script, then press Resume.',
      ])
    })

    it('adds no second period to a message that ends with a period', async () => {
      draw()
      await running('paused')
      const message =
        'ERR_ACCESS_DENIED: Access to this API has been restricted. Use --allow-fs-read to manage permissions.'
      draw(
        input,
        withViews,
        connected(fakeStagePort({ time: time(3, false), update: updatePart(colorFault({ message })) })),
      )
      expect(lines()).toEqual([
        `The script Color failed at the event time/advance: ${message} Correct the script, then press Resume.`,
      ])
    })

    it('sends time/set-running true for Resume while the fault is held', async () => {
      await faulted()
      await press('Resume')
      expect(lastInputs().at(-1)).toMatchObject({
        payload: { construct: 'play', input: { type: 'time/set-running', payload: { running: true } } },
      })
    })

    it('shows no line when the stage link is off', async () => {
      draw()
      await running('paused')
      expect(lines()).toEqual([])
    })

    it('shows the line while the link is down, from the last part', async () => {
      draw()
      await running('paused')
      const stagePort = fakeStagePort({ time: time(3, false), update: updatePart(colorFault()) })
      draw(input, withViews, { state: 'down', port: stagePort })
      expect(lines()).toEqual([LINE])
    })
  })

  describe('the reload of the scripts', () => {
    const FAULT = 'The script Color failed at the event time/advance: boom.'
    const FAULT_LINE = `${FAULT} Correct the script, then press Resume.`
    const NEW_CODE = `${FAULT} The construct has the new code. Press Resume to continue.`
    const FAILED = 'The scripts cannot be loaded again: Count.ts: the code file cannot be loaded: SyntaxError: x.'
    const FAILED_LINE = `${FAILED.replace(/\.$/, '')}. The construct runs the earlier code.`
    const lines = () => Array.from(container.querySelectorAll('[role="alert"]')).map((line) => line.textContent)
    const failedReload = { message: `Count.ts: the code file cannot be loaded: SyntaxError: x`, seq: 9 }
    const bar = () => container.querySelector('[role="toolbar"]')?.parentElement as HTMLElement

    const stageOf = async (update: unknown, mode: 'running' | 'paused' = 'paused') => {
      draw()
      await running(mode)
      const port = fakeStagePort({ time: time(3, mode === 'running'), ...(update ? { update } : {}) })
      draw(input, withViews, connected(port))
      return port
    }
    it('shows the line of a fault with Resume', async () => {
      await stageOf(updatePart(colorFault()))
      expect(lines()).toEqual([FAULT_LINE])
    })

    it('shows the line of Resume when a reload of a handler of reload made the fault, and no reload corrected it', async () => {
      const missed = { live: [], changed: {}, reloaded: ['Color'], corrected: [] }
      await stageOf(updatePart(colorFault(), { missed, version: 2 }))
      expect(lines()).toEqual([FAULT_LINE])
    })

    it('shows the line of the new code when the reload held the script of the fault', async () => {
      const fault = colorFault()
      const missed = { live: [], changed: {}, reloaded: ['Color'], corrected: ['Color'] }
      await stageOf(updatePart(fault, { missed, version: 2 }))
      expect(lines()).toEqual([NEW_CODE])
      expect(button('Resume').getAttribute('aria-disabled')).toBeNull()
    })

    describe('a fault of a write through a reference', () => {
      const REFERENCE_MESSAGE =
        'The reference "target" is not valid: no component has the ID c_9d8c7b6a-5f4e-4d3c-8b2a-1f0e9d8c7b6a.'
      const referenceFault = () => colorFault({ script: 'Painter', message: REFERENCE_MESSAGE, reference: 'target' })

      it('shows the line with the second sentence of a reference', async () => {
        await stageOf(updatePart(referenceFault()))
        expect(lines()).toEqual([
          'The script Painter failed at the event time/advance: The reference "target" is not valid: no component has the ID c_9d8c7b6a-5f4e-4d3c-8b2a-1f0e9d8c7b6a. Select a different component, or repair the target, then press Resume.',
        ])
      })

      it('shows the line of the new code when a reload held the script of the fault', async () => {
        const missed = { live: [], changed: {}, reloaded: ['Painter'], corrected: ['Painter'] }
        await stageOf(updatePart(referenceFault(), { missed, version: 2 }))
        expect(lines()).toEqual([
          `The script Painter failed at the event time/advance: ${REFERENCE_MESSAGE} The construct has the new code. Press Resume to continue.`,
        ])
      })
    })

    it('shows the line of Resume when the reload held a different script', async () => {
      const missed = { live: [], changed: {}, reloaded: ['Count'], corrected: ['Count'] }
      await stageOf(updatePart(colorFault(), { missed, version: 2 }))
      expect(lines()).toEqual([FAULT_LINE])
    })

    it('adds no second period to a failed reload that ends with a period', async () => {
      await stageOf(updatePart(null, { reloadError: { message: 'It broke.', seq: 1 } }))
      expect(lines()).toEqual(['The scripts cannot be loaded again: It broke. The construct runs the earlier code.'])
    })

    it('shows the line of a failed reload, and leaves the controls as they are', async () => {
      await stageOf(updatePart(null, { reloadError: failedReload }), 'running')
      expect(lines()).toEqual([FAILED_LINE])
      expect(container.querySelector('[role="status"]')?.textContent).toBe('Running')
      expect(button('Pause').getAttribute('aria-disabled')).toBeNull()
    })

    it('removes the line of a failed reload after a reload, and shows it again for a new failure', async () => {
      const port = await stageOf(updatePart(null, { reloadError: failedReload }), 'running')
      act(() => {
        port.set({ time: time(3, true), update: updatePart(null, { version: 2 }) })
      })
      expect(lines()).toEqual([])
      act(() => {
        port.set({ time: time(3, true), update: updatePart(null, { version: 2, reloadError: failedReload }) })
      })
      expect(lines()).toEqual([FAILED_LINE])
    })

    it('shows the line of the fault first, and the failed reload under it, in one alert', async () => {
      await stageOf(updatePart(colorFault(), { reloadError: failedReload }))
      expect(container.querySelectorAll('[role="alert"]')).toHaveLength(1)
      const paragraphs = Array.from(container.querySelectorAll('[role="alert"] > *')).map((line) => line.textContent)
      expect(paragraphs).toEqual([FAULT_LINE, FAILED_LINE])
    })

    it('keeps Step disabled, and shows the fault first, when a failed reload comes with a held fault', async () => {
      await stageOf(updatePart(colorFault(), { reloadError: failedReload }))
      expect(button('Step').getAttribute('aria-disabled')).toBe('true')
      expect(button('Resume').getAttribute('aria-disabled')).toBeNull()
      expect(container.querySelector('[role="alert"] > :first-child')?.textContent).toBe(FAULT_LINE)
      expect(container.querySelector('[role="alert"] > :last-child')?.textContent).toBe(FAILED_LINE)
    })

    it('sets data-scripts-version to the version of the part update', async () => {
      const port = await stageOf(updatePart(null, { version: 1 }), 'running')
      expect(container.querySelector('[data-scripts-version]')?.getAttribute('data-scripts-version')).toBe('1')
      act(() => {
        port.set({ time: time(3, true), update: updatePart(null, { version: 2 }) })
      })
      expect(container.querySelector('[data-scripts-version]')?.getAttribute('data-scripts-version')).toBe('2')
    })

    it('sets no data-scripts-version with no part update', async () => {
      await stageOf(undefined, 'running')
      expect(container.querySelector('[data-scripts-version]')).toBeNull()
      expect(bar()).not.toBeNull()
    })
  })
})
