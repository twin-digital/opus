import { useEffect } from 'react'
import type { InputMap } from './input-map.js'
import { attachPlayerInput } from './player-input.js'
import type { PortReader } from './Renderer.js'
import type { InputPort } from './view-tools.js'

/**
 * Runs `attachPlayerInput` when the element, the port, and the input exist and `maps` is not empty. A new element, list,
 * port, or input stops the subsystem and starts it again, so keep `maps` the same list while the maps do not change.
 *
 * ```tsx
 * const [element, setElement] = useState<HTMLElement | null>(null)
 * usePlayerInput(element, maps, port, input)
 * return <div ref={setElement} tabIndex={0} />
 * ```
 */
export const usePlayerInput = (
  element: HTMLElement | null,
  maps: readonly InputMap[],
  port: PortReader | undefined,
  input: InputPort | undefined,
): void => {
  useEffect(() => {
    if (!element || maps.length === 0 || !port || !input) {
      return undefined
    }
    return attachPlayerInput({ element, maps, port, input })
  }, [element, maps, port, input])
}
