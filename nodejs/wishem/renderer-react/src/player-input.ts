// The player input subsystem: the input of a page that sends the values of the input maps.
import { enabledComponents, isEqual, type Model } from '@thrashplay/wishem-core'
import { SEND_INPUT, type EventValues, type SendPayload } from '@thrashplay/wishem-scripts'
import { actionValues, type InputAction, type InputMap } from './input-map.js'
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

const isShortcut = (event: KeyboardEvent): boolean =>
  (event.ctrlKey || event.metaKey) && event.code !== 'ControlLeft' && event.code !== 'ControlRight'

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
  const update = (change: () => void) => {
    const before = maps.map((map) => actionValues(map, { keys }))
    change()
    maps.forEach((map, index) => {
      const values = actionValues(map, { keys })
      if (!isEqual(values, before[index])) {
        send(map, values)
      }
    })
  }

  const release = () => {
    update(() => {
      keys.clear()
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

  const page = element.ownerDocument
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

  return () => {
    element.removeEventListener('keydown', onKey)
    element.removeEventListener('keyup', onKey)
    element.removeEventListener('focusout', onFocusOut)
    page.removeEventListener('visibilitychange', onVisibility)
    page.defaultView?.removeEventListener('blur', release)
    release()
  }
}
