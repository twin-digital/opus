// The player input subsystem: the input of a page that sends the values of the input maps.
import { enabledComponents, isEqual, type Model } from '@thrashplay/wishem-core'
import { SEND_INPUT, type EventValues, type SendPayload } from '@thrashplay/wishem-scripts'
import {
  actionValues,
  GAMEPAD_BUTTONS,
  stickSteps,
  usesGamepad,
  type GamepadSnapshot,
  type InputAction,
  type InputMap,
  type StickSteps,
} from './input-map.js'
import type { PortReader } from './Renderer.js'
import { sendInput, type InputPort } from './view-tools.js'

export interface PlayerInputOptions {
  /**
   * The subsystem reads the keys while this element or an element in it has the focus.
   */
  readonly element: HTMLElement
  /**
   * Correct maps.
   */
  readonly maps: readonly InputMap[]
  /**
   * Reads the part `store`.
   */
  readonly port: PortReader
  readonly input: InputPort
}

const keysOfAction = (action: InputAction): readonly string[] => {
  if ('button' in action) {
    return action.button
  }
  return Object.values<readonly string[]>('axis' in action ? action.axis : action.direction).flat()
}

const takesText = (target: EventTarget | null): boolean =>
  target instanceof HTMLElement && (target.matches('input, textarea, select') || target.isContentEditable)

// Ctrl with Alt is an AltGr key on some layouts, so it is not a shortcut.
const isShortcut = (event: KeyboardEvent): boolean =>
  (event.metaKey || (event.ctrlKey && !event.altKey)) && event.code !== 'ControlLeft' && event.code !== 'ControlRight'

const snapshotOf = (pad: Gamepad): GamepadSnapshot => ({
  buttons: GAMEPAD_BUTTONS.map((_, index) => pad.buttons.at(index)?.pressed ?? false),
  axes: [0, 1, 2, 3].map((index) => pad.axes[index] ?? 0),
})

/**
 * Starts the player input subsystem. When a key changes a value of a map, it sends one `update/send` with all the values
 * of the map to each enabled component of the component type. When the focus leaves, it sends the released values. The
 * function that it returns stops the subsystem and sends the released values.
 *
 * ```ts
 * const stop = attachPlayerInput({ element, maps: [map], port, input })
 * ```
 */
export const attachPlayerInput = ({ element, maps, port, input }: PlayerInputOptions): (() => void) => {
  const mapped = new Set(maps.flatMap((map) => Object.values(map.actions).flatMap(keysOfAction)))
  const keys = new Set<string>()
  const polls = maps.some(usesGamepad)
  let snapshot: GamepadSnapshot | undefined
  let memory: StickSteps[] = maps.map(() => ({}))
  const warned = new Set<string>()
  let warnedRead = false
  let frameId = 0

  const send = (map: InputMap, values: EventValues) => {
    const model = port.read().store as Model | undefined
    const components = (model?.entities ?? [])
      .flatMap(enabledComponents)
      .filter((component) => component.type === map.componentType)
    for (const component of components) {
      const payload: SendPayload = { component: component.id, name: map.event, values }
      void sendInput(input, { type: SEND_INPUT, payload }).then((outcome) => {
        if (!outcome.ok) {
          console.error(`wishem: the player input was not sent: ${outcome.reason}`)
        }
      })
    }
  }

  /**
   * Changes the held keys, and sends each map whose values change.
   */
  const valuesOf = () => maps.map((map, index) => actionValues(map, { keys, gamepad: snapshot }, memory[index]))

  const update = (change: () => void) => {
    const before = valuesOf()
    change()
    const after = valuesOf()
    maps.forEach((map, index) => {
      const values = after[index]
      if (!isEqual(values, before[index])) {
        send(map, values)
      }
    })
  }

  const release = () => {
    update(() => {
      keys.clear()
      snapshot = undefined
      memory = maps.map(() => ({}))
    })
  }

  const readPad = (): GamepadSnapshot | undefined => {
    try {
      const pads = (navigator as { getGamepads?: () => (Gamepad | null)[] }).getGamepads?.() ?? []
      for (const pad of pads) {
        if (!pad?.connected) {
          continue
        }
        if (pad.mapping === 'standard') {
          return snapshotOf(pad)
        }
        if (!warned.has(pad.id)) {
          warned.add(pad.id)
          console.warn(`wishem: the gamepad "${pad.id}" has no standard mapping. The player input does not read it.`)
        }
      }
    } catch (error) {
      if (!warnedRead) {
        warnedRead = true
        console.warn(`wishem: the page cannot read gamepads: ${error instanceof Error ? error.message : String(error)}`)
      }
    }
    return undefined
  }

  const page = element.ownerDocument

  const onFrame = () => {
    frameId = requestAnimationFrame(onFrame)
    if (page.activeElement === null || !element.contains(page.activeElement) || page.visibilityState !== 'visible') {
      snapshot = undefined
      return
    }
    update(() => {
      snapshot = readPad()
      memory = maps.map((map, index) => stickSteps(map, snapshot, memory[index] ?? {}))
    })
  }

  const onKey = (event: KeyboardEvent) => {
    if (!mapped.has(event.code)) {
      return
    }
    const pressed = event.type === 'keydown'
    const ignored = event.defaultPrevented || takesText(event.composedPath()[0]) || (pressed && isShortcut(event))
    if (!ignored) {
      event.preventDefault()
    }
    // A release counts also when the event is ignored.
    if (pressed && ignored) {
      return
    }
    update(() => {
      if (pressed) {
        keys.add(event.code)
      } else {
        keys.delete(event.code)
      }
    })
  }

  const onFocusOut = (event: FocusEvent) => {
    if (!(event.relatedTarget instanceof Node && element.contains(event.relatedTarget))) {
      release()
    }
  }

  const onVisibility = () => {
    if (page.visibilityState === 'hidden') {
      release()
    }
  }

  element.addEventListener('keydown', onKey)
  element.addEventListener('keyup', onKey)
  element.addEventListener('focusout', onFocusOut)
  page.addEventListener('visibilitychange', onVisibility)
  page.defaultView?.addEventListener('blur', release)
  if (polls) {
    frameId = requestAnimationFrame(onFrame)
  }

  return () => {
    if (polls) {
      cancelAnimationFrame(frameId)
    }
    element.removeEventListener('keydown', onKey)
    element.removeEventListener('keyup', onKey)
    element.removeEventListener('focusout', onFocusOut)
    page.removeEventListener('visibilitychange', onVisibility)
    page.defaultView?.removeEventListener('blur', release)
    release()
  }
}
