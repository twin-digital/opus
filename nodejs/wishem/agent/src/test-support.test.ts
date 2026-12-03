import { describe, expect, it } from 'vitest'
import { parseStat, processEnded } from './test-support.js'

const statOf = (comm: string, state: string, pgrp: number, flags: number): string =>
  `4242 (${comm}) ${state} 1 ${String(pgrp)} 4242 0 -1 ${String(flags)} 100 0 0 0 1 2 0 0 20 0 1 0 5000 1000000 500`

describe('processEnded', () => {
  it('counts the state Z as ended', () => {
    expect(processEnded(statOf('node', 'Z', 4242, 0x400000))).toBe(true)
  })

  it('counts a process with PF_EXITING (0x4) in the flags as ended', () => {
    expect(processEnded(statOf('node', 'S', 4242, 0x400004))).toBe(true)
  })

  it('counts a live process without PF_EXITING as not ended', () => {
    expect(processEnded(statOf('node', 'S', 4242, 0x400000))).toBe(false)
  })

  it('reads the state and the flags after the last ")" of a name that holds ") "', () => {
    expect(processEnded(statOf('a) Z 1 (b', 'S', 4242, 0x400000))).toBe(false)
    expect(processEnded(statOf('a) S 1 (b', 'Z', 4242, 0x400000))).toBe(true)
  })
})

describe('parseStat', () => {
  it('gives the state, the process group, and the flags', () => {
    expect(parseStat(statOf('x) y', 'R', 77, 0x400004))).toEqual({ state: 'R', pgrp: 77, flags: 0x400004 })
  })
})
