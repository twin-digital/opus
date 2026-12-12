import { hostname } from 'node:os'
import { beforeEach, describe, expect, it, vi } from 'vitest'

const mocks = vi.hoisted(() => ({
  execFileSync: vi.fn<(command: string, args: string[]) => string>(),
}))

vi.mock('node:child_process', () => ({ execFileSync: mocks.execFileSync }))

import { removeOrphanContainers } from './cleanup.js'

const DEAD_PID = 2 ** 22 + 1

describe('removeOrphanContainers', () => {
  const removals: string[] = []
  let listing = ''

  beforeEach(() => {
    removals.length = 0
    mocks.execFileSync.mockReset().mockImplementation((_command, args) => {
      if (args[0] === 'rm') {
        removals.push(args[2] ?? '')
        return ''
      }
      return args[0] === 'ps' && args.includes('--format') ? listing : ''
    })
  })

  it('removes the container of a session process that has ended', async () => {
    listing = `wishem-playwright-driver-aaa ${hostname()}:${String(DEAD_PID)}\n`
    expect(await removeOrphanContainers()).toEqual(['wishem-playwright-driver-aaa'])
    expect(removals).toContain('wishem-playwright-driver-aaa')
  })

  it('keeps the container of a live session process, of another host, and with no owner label', async () => {
    listing = [
      `wishem-playwright-driver-live ${hostname()}:${String(process.pid)}`,
      `wishem-playwright-driver-other other-host:${String(DEAD_PID)}`,
      'wishem-playwright-driver-none ',
    ].join('\n')
    expect(await removeOrphanContainers()).toEqual([])
    expect(removals).toEqual([])
  })

  it('returns nothing when Docker fails', async () => {
    mocks.execFileSync.mockImplementation(() => {
      throw new Error('no docker')
    })
    expect(await removeOrphanContainers()).toEqual([])
  })
})
