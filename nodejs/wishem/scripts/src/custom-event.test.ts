import { describe, expect, it } from 'vitest'
import { isCustomEventName, SEND_INPUT } from './custom-event.js'
import { SCRIPT_EVENTS } from './types.js'

describe('isCustomEventName', () => {
  it.each(['generate', 'reset-title', 'step-2', 'level2'])('gives true for the correct name %s', (name) => {
    expect(isCustomEventName(name)).toBe(true)
  })

  it.each(['Reset', 'reset_title', '-reset', 'reset-', '2fast', '', 'time/advance', 'a--b', 'reset title'])(
    'gives false for the name %j that is not correct',
    (name) => {
      expect(isCustomEventName(name)).toBe(false)
    },
  )

  it.each([...SCRIPT_EVENTS])('gives false for the event name %s', (name) => {
    expect(isCustomEventName(name)).toBe(false)
  })

  it('names the input of a custom event', () => {
    expect(SEND_INPUT).toBe('update/send')
  })
})
