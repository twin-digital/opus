import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { GAMEPAD_BUTTONS } from './input-map.js'

const source = readFileSync(resolve(process.cwd(), 'test-support/fake-gamepad.js'), 'utf8')

interface FakeApi {
  connect: (options?: { index?: number; mapping?: string; id?: string }) => void
  set: (state: { axes?: number[]; pressed?: string[] }) => void
  disconnect: () => void
}

const api = () => (globalThis as unknown as { wishemFakeGamepad: FakeApi }).wishemFakeGamepad

const pads = () => (navigator as unknown as { getGamepads: () => (Gamepad | null)[] }).getGamepads()

beforeEach(() => {
  // The script runs as a plain script of the page.
  ;(0, eval)(source)
})

afterEach(() => {
  Reflect.deleteProperty(navigator, 'getGamepads')
  Reflect.deleteProperty(globalThis, 'wishemFakeGamepad')
})

describe('the fake gamepad', () => {
  it('has the same button names as GAMEPAD_BUTTONS', () => {
    const names = /const BUTTONS = (\[[^\]]*\])/.exec(source)?.[1]
    expect(names).toBeDefined()
    expect((0, eval)(names ?? '[]') as string[]).toEqual([...GAMEPAD_BUTTONS])
  })

  it('gives no gamepad before a connect', () => {
    expect(pads().filter((entry) => entry !== null)).toEqual([])
  })

  it('connects with index 0 and the standard mapping, and sets the axes and the buttons', () => {
    api().connect()
    const [first] = pads()
    expect(first).toMatchObject({ index: 0, mapping: 'standard', connected: true })
    expect(first?.axes).toEqual([0, 0, 0, 0])
    api().set({ axes: [0.5, -1, 0, 0], pressed: ['FaceDown', 'DpadRight'] })
    const now = pads()[0]
    expect(now?.axes).toEqual([0.5, -1, 0, 0])
    expect(now?.buttons.map((button) => button.pressed).flatMap((on, index) => (on ? [index] : []))).toEqual([0, 15])
  })

  it('keeps the members that set does not give', () => {
    api().connect()
    api().set({ axes: [1, 0, 0, 0], pressed: ['Start'] })
    api().set({ pressed: [] })
    expect(pads()[0]?.axes).toEqual([1, 0, 0, 0])
    api().set({ axes: [0, 0, 0, 0] })
    api().set({ pressed: ['Start'] })
    expect(pads()[0]?.buttons[9]?.pressed).toBe(true)
  })

  it('connects with an index, a mapping, and an id', () => {
    api().connect({ index: 2, mapping: '', id: 'Odd' })
    const list = pads()
    expect(list[0]).toBeNull()
    expect(list[2]).toMatchObject({ index: 2, mapping: '', id: 'Odd' })
  })

  it('removes the gamepad at a disconnect', () => {
    api().connect()
    api().set({ axes: [1, 0, 0, 0] })
    api().disconnect()
    expect(pads().filter((entry) => entry !== null)).toEqual([])
    api().connect()
    expect(pads()[0]?.axes).toEqual([0, 0, 0, 0])
  })

  it('throws for a button name that does not exist', () => {
    api().connect()
    expect(() => {
      api().set({ pressed: ['Nope'] })
    }).toThrow(/Nope/)
  })
})
