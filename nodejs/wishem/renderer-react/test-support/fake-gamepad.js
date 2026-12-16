/**
 * A fake gamepad for tests and for a person: paste this text into the console of the developer tools.
 * It defines navigator.getGamepads and globalThis.wishemFakeGamepad.
 */
;(() => {
  const BUTTONS = [
    'FaceDown',
    'FaceRight',
    'FaceLeft',
    'FaceUp',
    'ShoulderLeft',
    'ShoulderRight',
    'TriggerLeft',
    'TriggerRight',
    'Select',
    'Start',
    'StickLeft',
    'StickRight',
    'DpadUp',
    'DpadDown',
    'DpadLeft',
    'DpadRight',
  ]
  const BUTTON_COUNT = 17
  /**
   * @typedef {object} FakePad
   * @property {number} index
   * @property {string} id
   * @property {string} mapping
   * @property {number[]} axes
   * @property {boolean[]} pressed
   */
  /**
   * @type {FakePad | null}
   */
  let pad = null

  /**
   * @returns {unknown[]}
   */
  const slots = () => {
    if (pad === null) {
      return [null, null, null, null]
    }
    /** @type {unknown[]} */
    const list = Array.from({ length: Math.max(4, pad.index + 1) }, () => null)
    list[pad.index] = {
      index: pad.index,
      id: pad.id,
      connected: true,
      mapping: pad.mapping,
      timestamp: Date.now(),
      axes: [...pad.axes],
      buttons: pad.pressed.map((pressed) => ({ pressed, touched: pressed, value: pressed ? 1 : 0 })),
    }
    return list
  }

  Object.defineProperty(navigator, 'getGamepads', { value: slots, configurable: true, writable: true })

  /**
   * @type {Record<string, unknown>}
   */
  const api = {
    /**
     * @param {{ index?: number, mapping?: string, id?: string }} [options]
     */
    connect(options = {}) {
      pad = {
        index: options.index ?? 0,
        mapping: options.mapping ?? 'standard',
        id: options.id ?? 'Wishem fake gamepad',
        axes: [0, 0, 0, 0],
        pressed: Array.from({ length: BUTTON_COUNT }, () => false),
      }
    },
    /**
     * @param {{ axes?: number[], pressed?: string[] }} state
     */
    set(state) {
      if (pad === null) {
        throw new Error('wishemFakeGamepad: call connect() before set().')
      }
      if (state.axes !== undefined) {
        pad.axes = [0, 1, 2, 3].map((index) => (state.axes ?? [])[index] ?? 0)
      }
      if (state.pressed !== undefined) {
        const indexes = state.pressed.map((name) => {
          const index = BUTTONS.indexOf(name)
          if (index < 0) {
            throw new Error(`wishemFakeGamepad: "${name}" is not a button name.`)
          }
          return index
        })
        pad.pressed = pad.pressed.map((_, index) => indexes.includes(index))
      }
    },
    disconnect() {
      pad = null
    },
  }
  Object.defineProperty(globalThis, 'wishemFakeGamepad', { value: api, configurable: true, writable: true })
})()
