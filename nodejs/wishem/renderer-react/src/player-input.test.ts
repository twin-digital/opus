import type { Component, Entity, Model } from '@thrashplay/wishem-core'
import { LinkClosedError, type Input } from '@thrashplay/wishem-hub'
import { act, createElement } from 'react'
import { createRoot } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { InputMap } from './input-map.js'
import { attachPlayerInput, type PlayerInputOptions } from './player-input.js'
import type { PortReader } from './Renderer.js'
import { usePlayerInput } from './use-player-input.js'
import type { InputPort } from './view-tools.js'

const CT_RUNNER = 'ct_aaaaaaaa-0000-4000-8000-000000000001'
const CT_DOOR = 'ct_bbbbbbbb-0000-4000-8000-000000000002'

const runnerMap: InputMap = {
  componentType: CT_RUNNER,
  event: 'player-input',
  actions: {
    move: { axis: { negative: ['ArrowLeft'], positive: ['ArrowRight', 'KeyD'] } },
    sword: { button: ['Space', 'KeyJ'] },
  },
}

const doorMap: InputMap = { componentType: CT_DOOR, event: 'door-input', actions: { open: { button: ['KeyO'] } } }

const component = (id: string, type = CT_RUNNER, enabled = true): Component => ({ id, type, enabled, fields: {} })

const entity = (id: string, components: Component[], enabled = true): Entity => ({ id, enabled, components })

const modelOf = (...entities: Entity[]): Model => ({ assets: [], definitions: [], entities })

const oneRunner = modelOf(entity('e_1', [component('c_1')]))

const moved = (move: number, sword = false, id = 'c_1'): Input => ({
  type: 'update/send',
  payload: { component: id, name: 'player-input', values: { move, sword } },
})

/**
 * A page with the element of the subsystem and an element outside it.
 */
const page = () => {
  const element = document.createElement('div')
  element.tabIndex = -1
  const outside = document.createElement('button')
  document.body.append(element, outside)
  element.focus()
  return { element, outside }
}

const recorder = () => {
  const sent: Input[] = []
  const input: InputPort = {
    submit: (message) => {
      sent.push(message)
      return Promise.resolve({ ok: true, seq: sent.length })
    },
  }
  return { sent, input }
}

const stops: (() => void)[] = []

const start = (options: Partial<PlayerInputOptions> & { model?: Model } = {}) => {
  const { element, outside } = page()
  const { sent, input } = recorder()
  let model: Model | undefined = 'model' in options ? options.model : oneRunner
  const port: PortReader = { read: () => ({ store: model }), subscribe: () => () => undefined }
  const stop = attachPlayerInput({ element, maps: [runnerMap], port, input, ...options })
  stops.push(stop)
  const setModel = (next: Model) => {
    model = next
  }
  return { element, outside, sent, stop, setModel }
}

const key = (type: 'keydown' | 'keyup', target: Element, code: string, init: KeyboardEventInit = {}): KeyboardEvent => {
  const event = new KeyboardEvent(type, { ...init, code, bubbles: true, cancelable: true, composed: true })
  target.dispatchEvent(event)
  return event
}

const down = (target: Element, code: string, init?: KeyboardEventInit) => key('keydown', target, code, init)
const up = (target: Element, code: string, init?: KeyboardEventInit) => key('keyup', target, code, init)

const hidePage = (state: DocumentVisibilityState) => {
  vi.spyOn(document, 'visibilityState', 'get').mockReturnValue(state)
  document.dispatchEvent(new Event('visibilitychange'))
}

beforeEach(() => {
  document.body.replaceChildren()
})

afterEach(() => {
  stops.splice(0).forEach((stop) => {
    stop()
  })
  vi.restoreAllMocks()
})

describe('the values go out when a value changes', () => {
  it('sends one input at the press and one at the release of a held key, and nothing for a repeat', () => {
    const { element, sent } = start()
    down(element, 'ArrowRight')
    down(element, 'ArrowRight', { repeat: true })
    down(element, 'ArrowRight', { repeat: true })
    expect(sent).toEqual([moved(1)])
    up(element, 'ArrowRight')
    expect(sent).toEqual([moved(1), moved(0)])
  })

  it('ignores a keydown of a held key that is not a repeat', () => {
    const { element, sent } = start()
    down(element, 'ArrowRight')
    down(element, 'ArrowRight')
    expect(sent).toEqual([moved(1)])
  })

  it('sends nothing for a key that changes no value', () => {
    const { element, sent } = start()
    down(element, 'ArrowRight')
    down(element, 'KeyD')
    up(element, 'ArrowRight')
    expect(sent).toEqual([moved(1)])
    up(element, 'KeyD')
    expect(sent).toEqual([moved(1), moved(0)])
  })

  it('takes a key that was held before the focus came at its next keydown, also a repeat', () => {
    const { element, sent } = start()
    down(element, 'ArrowRight', { repeat: true })
    expect(sent).toEqual([moved(1)])
  })

  it('reads a key of an element inside its element, and no key outside it', () => {
    const { element, outside, sent } = start()
    down(outside, 'ArrowRight')
    expect(sent).toEqual([])
    const inside = element.appendChild(document.createElement('button'))
    down(inside, 'ArrowRight')
    expect(sent).toEqual([moved(1)])
  })

  it('sends to each enabled component of the type, in the order of the entities and of their components', () => {
    const model = modelOf(
      entity('e_2', [component('c_b'), component('c_door', CT_DOOR), component('c_off', CT_RUNNER, false)]),
      entity('e_off', [component('c_hidden')], false),
      entity('e_1', [component('c_a')]),
    )
    const { element, sent } = start({ model })
    down(element, 'ArrowRight')
    expect(sent).toEqual([moved(1, false, 'c_b'), moved(1, false, 'c_a')])
  })

  it('sends nothing with no enabled component, and keeps the held keys for a later component', () => {
    const { element, sent, setModel } = start({ model: modelOf(entity('e_1', [component('c_1')], false)) })
    down(element, 'ArrowRight')
    expect(sent).toEqual([])
    setModel(oneRunner)
    down(element, 'Space')
    expect(sent).toEqual([moved(1, true)])
  })

  it('sends nothing while the port has no part store', () => {
    const { element, sent } = start({ model: undefined })
    down(element, 'ArrowRight')
    expect(sent).toEqual([])
  })

  it('sends only the maps whose values change', () => {
    const model = modelOf(entity('e_1', [component('c_1'), component('c_door', CT_DOOR)]))
    const { element, sent } = start({ model, maps: [runnerMap, doorMap] })
    down(element, 'KeyO')
    expect(sent).toEqual([
      { type: 'update/send', payload: { component: 'c_door', name: 'door-input', values: { open: true } } },
    ])
  })

  it('submits each input without a wait for the result of the one before', () => {
    const sent: Input[] = []
    const input: InputPort = {
      submit: (message) => {
        sent.push(message)
        return new Promise(() => undefined)
      },
    }
    const model = modelOf(entity('e_1', [component('c_1'), component('c_2')]))
    const { element } = start({ model, input })
    down(element, 'ArrowRight')
    up(element, 'ArrowRight')
    expect(sent).toEqual([moved(1), moved(1, false, 'c_2'), moved(0), moved(0, false, 'c_2')])
  })
})

describe('the released values go out when the focus leaves', () => {
  /**
   * Holds two keys, so each released value differs from the value before.
   */
  const holding = (options?: Parameters<typeof start>[0]) => {
    const world = start(options)
    down(world.element, 'ArrowRight')
    down(world.element, 'Space')
    world.sent.splice(0)
    return world
  }

  it('sends them one time when the focus moves out of the element, and nothing at a later release', () => {
    const { element, outside, sent } = holding()
    outside.focus()
    expect(sent).toEqual([moved(0)])
    element.focus()
    up(element, 'ArrowRight')
    up(element, 'Space')
    window.dispatchEvent(new Event('blur'))
    expect(sent).toEqual([moved(0)])
  })

  it('sends them when the focused element loses the focus to no element', () => {
    const { element, sent } = holding()
    element.blur()
    expect(sent).toEqual([moved(0)])
  })

  it('keeps the held keys while the focus moves inside the element', () => {
    const { element, sent } = holding()
    const inside = element.appendChild(document.createElement('button'))
    inside.focus()
    element.focus()
    expect(sent).toEqual([])
    up(element, 'Space')
    expect(sent).toEqual([moved(1)])
  })

  it('sends them one time when the window loses the focus', () => {
    const { sent } = holding()
    window.dispatchEvent(new Event('blur'))
    window.dispatchEvent(new Event('blur'))
    expect(sent).toEqual([moved(0)])
  })

  it('sends them one time when the page is hidden, and nothing when the page is visible', () => {
    const { sent } = holding()
    hidePage('visible')
    expect(sent).toEqual([])
    hidePage('hidden')
    hidePage('hidden')
    expect(sent).toEqual([moved(0)])
  })

  it('sends them one time when it stops, and reads no key after the stop', () => {
    const { element, sent, stop } = holding()
    stop()
    stop()
    expect(sent).toEqual([moved(0)])
    const event = down(element, 'ArrowLeft')
    window.dispatchEvent(new Event('blur'))
    expect(event.defaultPrevented).toBe(false)
    expect(up(element, 'ArrowLeft').defaultPrevented).toBe(false)
    expect(sent).toEqual([moved(0)])
  })

  it('removes each listener that it added when it stops', () => {
    const { element } = page()
    const added: unknown[][] = []
    const removed: unknown[][] = []
    const targets = { element, document, window }
    for (const [name, target] of Object.entries(targets)) {
      const add = target.addEventListener.bind(target)
      const remove = target.removeEventListener.bind(target)
      vi.spyOn(target, 'addEventListener').mockImplementation((type: string, listener) => {
        added.push([name, type, listener])
        add(type, listener)
      })
      vi.spyOn(target, 'removeEventListener').mockImplementation((type: string, listener) => {
        removed.push([name, type, listener])
        remove(type, listener)
      })
    }
    const port: PortReader = { read: () => ({ store: oneRunner }), subscribe: () => () => undefined }
    attachPlayerInput({ element, maps: [runnerMap], port, input: recorder().input })()
    expect(added.map(([name, type]) => [name, type])).toEqual([
      ['element', 'keydown'],
      ['element', 'keyup'],
      ['element', 'focusout'],
      ['document', 'visibilitychange'],
      ['window', 'blur'],
    ])
    expect(removed).toEqual(added)
  })

  it('sends them to each enabled component', () => {
    const model = modelOf(entity('e_1', [component('c_1'), component('c_2')]))
    const { outside, sent } = holding({ model })
    outside.focus()
    expect(sent).toEqual([moved(0), moved(0, false, 'c_2')])
  })

  it('sends nothing when all values are released, and forgets the held keys', () => {
    const { element, outside, sent } = start()
    down(element, 'ArrowRight')
    down(element, 'ArrowLeft')
    sent.splice(0)
    outside.focus()
    window.dispatchEvent(new Event('blur'))
    hidePage('hidden')
    expect(sent).toEqual([])
    element.focus()
    down(element, 'ArrowRight', { repeat: true })
    expect(sent).toEqual([moved(1)])
  })
})

describe('the other keys', () => {
  it('prevents the default of each keydown and keyup of a key of a map, and stops no propagation', () => {
    const { element } = start()
    const heard: string[] = []
    const listener = (event: Event) => heard.push(event.type)
    document.body.addEventListener('keydown', listener)
    document.body.addEventListener('keyup', listener)
    const events = [
      down(element, 'Space'),
      down(element, 'Space', { repeat: true }),
      up(element, 'Space'),
      up(element, 'KeyD'),
    ]
    document.body.removeEventListener('keydown', listener)
    document.body.removeEventListener('keyup', listener)
    expect(events.map((event) => event.defaultPrevented)).toEqual([true, true, true, true])
    expect(heard).toEqual(['keydown', 'keydown', 'keyup', 'keyup'])
  })

  it('leaves a key of no map alone', () => {
    const { element, sent } = start()
    const events = [down(element, 'KeyQ'), up(element, 'KeyQ')]
    expect(events.map((event) => event.defaultPrevented)).toEqual([false, false])
    expect(sent).toEqual([])
  })

  it('leaves Tab alone, and sends the released values when the focus moves to the next element', () => {
    const { element, outside, sent } = start()
    down(element, 'ArrowRight')
    expect(down(element, 'Tab').defaultPrevented).toBe(false)
    outside.focus()
    expect(sent).toEqual([moved(1), moved(0)])
  })

  const TEXT_CONTROLS = ['input', 'textarea', 'select', 'contenteditable']

  const textControl = (kind: string): HTMLElement => {
    const control = document.createElement(kind === 'contenteditable' ? 'div' : kind)
    if (kind === 'contenteditable') {
      // jsdom has no isContentEditable.
      Object.defineProperty(control, 'isContentEditable', { value: true })
    }
    return control
  }

  const shadowRootIn = (element: HTMLElement) =>
    element.appendChild(document.createElement('div')).attachShadow({ mode: 'open' })

  it.each(TEXT_CONTROLS)('ignores a keydown and a keyup of a text control: %s', (kind) => {
    const { element, sent } = start()
    const control = element.appendChild(textControl(kind))
    const events = [down(control, 'Space'), up(control, 'Space')]
    expect(events.map((event) => event.defaultPrevented)).toEqual([false, false])
    expect(sent).toEqual([])
  })

  it.each(TEXT_CONTROLS)('ignores a keydown and a keyup of a text control in an open shadow root: %s', (kind) => {
    const { element, sent } = start()
    const control = shadowRootIn(element).appendChild(textControl(kind))
    const events = [down(control, 'Space'), up(control, 'Space')]
    expect(events.map((event) => event.defaultPrevented)).toEqual([false, false])
    expect(sent).toEqual([])
  })

  it('takes a keydown and a keyup of a button in an open shadow root', () => {
    const { element, sent } = start()
    const button = shadowRootIn(element).appendChild(document.createElement('button'))
    const events = [down(button, 'ArrowRight'), up(button, 'ArrowRight')]
    expect(events.map((event) => event.defaultPrevented)).toEqual([true, true])
    expect(sent).toEqual([moved(1), moved(0)])
  })

  it('ignores a key whose default action a view prevented', () => {
    const { element, sent } = start()
    const view = element.appendChild(document.createElement('div'))
    view.addEventListener('keydown', (event) => {
      event.preventDefault()
    })
    down(view, 'KeyJ')
    expect(sent).toEqual([])
  })

  it('releases a held key at a keyup that a view prevented', () => {
    const { element, sent } = start()
    const view = element.appendChild(document.createElement('div'))
    view.addEventListener('keyup', (event) => {
      event.preventDefault()
    })
    down(view, 'KeyJ')
    up(view, 'KeyJ')
    expect(sent).toEqual([moved(0, true), moved(0)])
  })

  it('releases a held key at a keyup in a text box, and does not prevent that keyup', () => {
    const { element, sent } = start()
    const box = element.appendChild(document.createElement('input'))
    down(element, 'ArrowRight')
    box.focus()
    const event = up(box, 'ArrowRight')
    expect(sent).toEqual([moved(1), moved(0)])
    expect(event.defaultPrevented).toBe(false)
  })

  const shortcutMap: InputMap = {
    componentType: CT_RUNNER,
    event: 'player-input',
    actions: { reload: { button: ['KeyR'] }, crouch: { button: ['ControlLeft', 'ControlRight'] } },
  }

  it.each(['ctrlKey', 'metaKey'])('ignores a keydown with %s', (modifier) => {
    const { element, sent } = start({ maps: [shortcutMap] })
    const event = down(element, 'KeyR', { [modifier]: true })
    expect(sent).toEqual([])
    expect(event.defaultPrevented).toBe(false)
  })

  const altGrMap: InputMap = {
    componentType: CT_RUNNER,
    event: 'player-input',
    actions: { reload: { button: ['KeyR'] }, jump: { button: ['AltRight'] } },
  }

  it.each(['KeyR', 'AltRight'])('takes a keydown of %s with ctrlKey and altKey, as an AltGr key does', (code) => {
    const { element, sent } = start({ maps: [altGrMap] })
    const event = down(element, code, { ctrlKey: true, altKey: true })
    expect(sent).toHaveLength(1)
    expect(event.defaultPrevented).toBe(true)
  })

  it('ignores a keydown with metaKey and altKey', () => {
    const { element, sent } = start({ maps: [altGrMap] })
    const event = down(element, 'KeyR', { metaKey: true, altKey: true })
    expect(sent).toEqual([])
    expect(event.defaultPrevented).toBe(false)
  })

  it.each(['ControlLeft', 'ControlRight'])('takes a keydown of %s with ctrlKey', (code) => {
    const { element, sent } = start({ maps: [shortcutMap] })
    const event = down(element, code, { ctrlKey: true })
    expect(sent).toEqual([
      {
        type: 'update/send',
        payload: { component: 'c_1', name: 'player-input', values: { reload: false, crouch: true } },
      },
    ])
    expect(event.defaultPrevented).toBe(true)
  })

  it.each(['ctrlKey', 'metaKey'])('releases and prevents a keyup with %s', (modifier) => {
    const { element, sent } = start()
    down(element, 'ArrowRight')
    const event = up(element, 'ArrowRight', { [modifier]: true })
    expect(sent).toEqual([moved(1), moved(0)])
    expect(event.defaultPrevented).toBe(true)
  })
})

describe('a refused send', () => {
  it('gives one console.error line for each refused send only, and the next change sends the full values', async () => {
    const error = vi.spyOn(console, 'error').mockImplementation(() => undefined)
    const sent: Input[] = []
    const input: InputPort = {
      submit: (message) => {
        sent.push(message)
        return Promise.resolve(
          sent.length === 1 || sent.length === 3 ?
            { ok: false, reason: 'not-running', problems: [] }
          : { ok: true, seq: 1 },
        )
      },
    }
    const { element } = start({ input })
    down(element, 'ArrowRight')
    await vi.waitFor(() => {
      expect(error).toHaveBeenCalled()
    })
    down(element, 'Space')
    up(element, 'Space')
    expect(sent).toEqual([moved(1), moved(1, true), moved(1)])
    // The line of the third send comes after the result of the second.
    const line = ['wishem: the player input was not sent: not-running']
    await vi.waitFor(() => {
      expect(error.mock.calls.length).toBeGreaterThan(1)
    })
    expect(error.mock.calls).toEqual([line, line])
  })

  it('gives the line for a link that ends before the result', async () => {
    const error = vi.spyOn(console, 'error').mockImplementation(() => undefined)
    const input: InputPort = { submit: () => Promise.reject(new LinkClosedError('closed')) }
    const { element } = start({ input })
    down(element, 'ArrowRight')
    await vi.waitFor(() => {
      expect(error.mock.calls).toEqual([['wishem: the player input was not sent: unknown']])
    })
  })
})

const padMap: InputMap = {
  componentType: CT_RUNNER,
  event: 'player-input',
  actions: {
    move: {
      axis: { negative: ['ArrowLeft'], positive: ['ArrowRight'] },
      gamepad: { stick: 'LeftX' },
    },
    sword: { button: ['Space'], gamepad: { buttons: ['FaceDown'] } },
  },
}

interface FakePad {
  index: number
  id: string
  connected: boolean
  mapping: string
  axes: number[]
  buttons: { pressed: boolean }[]
}

const pad = (options: Partial<FakePad> = {}, axes: number[] = [0, 0, 0, 0], pressed: number[] = []): FakePad => ({
  index: 0,
  id: 'Fake pad',
  connected: true,
  mapping: 'standard',
  ...options,
  axes,
  buttons: Array.from({ length: 17 }, (_, index) => ({ pressed: pressed.includes(index) })),
})

const padMoved = (move: number, sword: boolean, gamepad: boolean, id = 'c_1'): Input => ({
  type: 'update/send',
  payload: { component: id, name: 'player-input', values: { move, sword, gamepad } },
})

describe('the gamepad', () => {
  let pads: (FakePad | null)[] = []
  let getGamepads: ReturnType<typeof vi.fn<() => (FakePad | null)[]>>

  const frame = (count = 1) => {
    vi.advanceTimersByTime(17 * count)
  }

  const startPad = (options: Parameters<typeof start>[0] = {}) => start({ maps: [padMap], ...options })

  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['requestAnimationFrame', 'cancelAnimationFrame'] })
    pads = []
    getGamepads = vi.fn(() => pads)
    Object.defineProperty(navigator, 'getGamepads', { value: getGamepads, configurable: true, writable: true })
  })

  afterEach(() => {
    stops.splice(0).forEach((stop) => {
      stop()
    })
    vi.useRealTimers()
    Reflect.deleteProperty(navigator, 'getGamepads')
  })

  it('sends one event for a stick that is held for 120 frames', () => {
    const { sent } = startPad()
    pads = [pad({}, [1, 0, 0, 0])]
    frame(120)
    expect(sent).toEqual([padMoved(1, false, true)])
  })

  it('sends gamepad true at a connect, and a button press as a value', () => {
    const { sent } = startPad()
    frame(3)
    expect(sent).toEqual([])
    pads = [pad()]
    frame()
    expect(sent).toEqual([padMoved(0, false, true)])
    pads = [pad({}, [0, 0, 0, 0], [0])]
    frame()
    expect(sent.at(-1)).toEqual(padMoved(0, true, true))
  })

  it('sends one event with the released values when the gamepad goes away', () => {
    const { sent } = startPad()
    pads = [pad({}, [1, 0, 0, 0], [0])]
    frame()
    sent.splice(0)
    pads = []
    frame(5)
    expect(sent).toEqual([padMoved(0, false, false)])
  })

  it('keeps the values of the held keys when the gamepad goes away', () => {
    const { element, sent } = startPad()
    pads = [pad({}, [-1, 0, 0, 0])]
    frame()
    down(element, 'ArrowRight')
    sent.splice(0)
    pads = []
    frame()
    expect(sent).toEqual([padMoved(1, false, false)])
  })

  it('reads no gamepad while the focus is outside, and sends at the first frame after it comes back', () => {
    const { element, outside, sent } = startPad()
    pads = [pad({}, [1, 0, 0, 0])]
    frame()
    sent.splice(0)
    outside.focus()
    expect(sent).toEqual([padMoved(0, false, false)])
    sent.splice(0)
    pads = [pad({}, [-1, 0, 0, 0], [0])]
    getGamepads.mockClear()
    frame(5)
    expect(sent).toEqual([])
    expect(getGamepads).not.toHaveBeenCalled()
    element.focus()
    frame()
    expect(sent).toEqual([padMoved(-1, true, true)])
  })

  it('reads no gamepad while the page is hidden', () => {
    const { sent } = startPad()
    pads = [pad({}, [1, 0, 0, 0])]
    hidePage('hidden')
    frame(3)
    expect(sent).toEqual([])
    hidePage('visible')
    frame()
    expect(sent).toEqual([padMoved(1, false, true)])
  })

  it('reads the standard gamepad with the lowest index, and skips null and disconnected entries', () => {
    const { sent } = startPad()
    pads = [
      null,
      pad({ index: 1, connected: false }, [1, 0, 0, 0]),
      pad({ index: 2, mapping: '' }, [1, 0, 0, 0]),
      pad({ index: 3 }, [-1, 0, 0, 0]),
      pad({ index: 4 }, [1, 0, 0, 0]),
    ]
    vi.spyOn(console, 'warn').mockImplementation(() => undefined)
    frame()
    expect(sent).toEqual([padMoved(-1, false, true)])
  })

  it('writes one warning for a gamepad with another mapping over 10 frames, and gamepad stays false', () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined)
    const { sent } = startPad()
    pads = [pad({ mapping: '', id: 'Odd pad' }, [1, 0, 0, 0])]
    frame(10)
    expect(sent).toEqual([])
    expect(warn.mock.calls).toEqual([
      ['wishem: the gamepad "Odd pad" has no standard mapping. The player input does not read it.'],
    ])
  })

  it('writes one warning when getGamepads throws, and gives no snapshot', () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined)
    getGamepads.mockImplementation(() => {
      throw new Error('blocked')
    })
    const { element, sent } = startPad()
    frame(5)
    expect(sent).toEqual([])
    expect(warn.mock.calls).toEqual([['wishem: the page cannot read gamepads: blocked']])
    down(element, 'ArrowRight')
    expect(sent).toEqual([padMoved(1, false, false)])
  })

  it('gives no snapshot when navigator.getGamepads does not exist', () => {
    Reflect.deleteProperty(navigator, 'getGamepads')
    const { element, sent } = startPad()
    frame(3)
    down(element, 'ArrowRight')
    expect(sent).toEqual([padMoved(1, false, false)])
  })

  it('gives the values of #1572 and gamepad false with no gamepad', () => {
    const { element, sent } = startPad()
    frame(3)
    down(element, 'ArrowRight')
    down(element, 'Space')
    expect(sent).toEqual([padMoved(1, false, false), padMoved(1, true, false)])
  })

  it('starts no frame loop for a map with no gamepad source, and stops the loop at the stop', () => {
    const request = vi.spyOn(globalThis, 'requestAnimationFrame')
    const cancel = vi.spyOn(globalThis, 'cancelAnimationFrame')
    const plain = start()
    expect(request).not.toHaveBeenCalled()
    plain.stop()
    const { sent, stop } = startPad()
    expect(request).toHaveBeenCalled()
    pads = [pad({}, [1, 0, 0, 0])]
    stop()
    expect(cancel).toHaveBeenCalled()
    sent.splice(0)
    frame(5)
    expect(sent).toEqual([])
  })

  it('sends the released values with gamepad false at a stop while the stick is pushed', () => {
    const { sent, stop } = startPad()
    pads = [pad({}, [1, 0, 0, 0], [0])]
    frame()
    sent.splice(0)
    stop()
    expect(sent).toEqual([padMoved(0, false, false)])
  })

  it('sends the stick value of the last frame at a key event, and no other stick change', () => {
    const { element, sent } = startPad()
    // Scaled 0.72 is raw 0.79 and gives the step 0.75.
    pads = [pad({}, [0.79, 0, 0, 0])]
    frame()
    expect(sent).toEqual([padMoved(0.75, false, true)])
    // The stick moves, but no frame runs before the key event.
    pads = [pad({}, [1, 0, 0, 0])]
    down(element, 'Space')
    expect(sent.at(-1)).toEqual(padMoved(0.75, true, true))
    expect(sent).toHaveLength(2)
    frame()
    expect(sent.at(-1)).toEqual(padMoved(1, true, true))
  })

  it('sends gamepad false and no stick value at a key event before the first frame after the focus comes back', () => {
    const { element, outside, sent } = startPad()
    pads = [pad({}, [1, 0, 0, 0], [0])]
    frame()
    outside.focus()
    sent.splice(0)
    element.focus()
    down(element, 'ArrowRight')
    expect(sent).toEqual([padMoved(1, false, false)])
  })

  it('sends one event with each stick and each button of two maps', () => {
    const doorPad: InputMap = {
      componentType: CT_DOOR,
      event: 'door-input',
      actions: { open: { button: ['KeyO'], gamepad: { buttons: ['FaceUp'] } } },
    }
    const model = modelOf(entity('e_1', [component('c_1'), component('c_door', CT_DOOR)]))
    const { sent } = startPad({ model, maps: [padMap, doorPad] })
    pads = [pad({}, [0, 0, 0, 0], [3])]
    frame()
    expect(sent).toEqual([
      padMoved(0, false, true),
      {
        type: 'update/send',
        payload: { component: 'c_door', name: 'door-input', values: { open: true, gamepad: true } },
      },
    ])
  })
})

describe('usePlayerInput', () => {
  const Host = (props: {
    element: HTMLElement | null
    maps: readonly InputMap[]
    port?: PortReader
    input?: InputPort
  }) => {
    usePlayerInput(props.element, props.maps, props.port, props.input)
    return null
  }

  const mount = () => {
    vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
    const { element } = page()
    const { sent, input } = recorder()
    const port: PortReader = { read: () => ({ store: oneRunner }), subscribe: () => () => undefined }
    const root = createRoot(document.createElement('div'))
    const render = (props: Parameters<typeof Host>[0]) => {
      act(() => {
        root.render(createElement(Host, props))
      })
    }
    const unmount = () => {
      act(() => {
        root.unmount()
      })
      vi.unstubAllGlobals()
    }
    return { element, sent, input, port, render, unmount }
  }

  it('attaches when the element, the maps, the port, and the input exist', () => {
    const { element, sent, input, port, render, unmount } = mount()
    const maps = [runnerMap]
    const listen = vi.spyOn(element, 'addEventListener')
    render({ element: null, maps, port, input })
    render({ element, maps: [], port, input })
    expect(listen).not.toHaveBeenCalled()
    render({ element, maps, input })
    expect(down(element, 'ArrowRight').defaultPrevented).toBe(false)
    render({ element, maps, port })
    expect(down(element, 'ArrowRight').defaultPrevented).toBe(false)
    render({ element, maps, port, input })
    down(element, 'ArrowRight')
    render({ element, maps, port, input })
    expect(sent).toEqual([moved(1)])
    unmount()
    expect(sent).toEqual([moved(1), moved(0)])
  })

  it('sends the released values at a new list of maps', () => {
    const { element, sent, input, port, render, unmount } = mount()
    render({ element, maps: [runnerMap], port, input })
    down(element, 'ArrowRight')
    render({ element, maps: [runnerMap], port, input })
    expect(sent).toEqual([moved(1), moved(0)])
    unmount()
  })
})
