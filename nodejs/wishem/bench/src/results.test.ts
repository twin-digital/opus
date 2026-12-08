// @vitest-environment node
import { describe, expect, it, vi } from 'vitest'
import { environment } from './results.ts'

vi.mock(import('node:os'), async (importOriginal) => {
  const os = await importOriginal()
  const cpu = { model: 'Test CPU', speed: 0, times: { user: 0, nice: 0, sys: 0, idle: 0, irq: 0 } }
  return { ...os, availableParallelism: () => 2, cpus: () => [cpu, cpu, cpu] }
})

describe('The environment of a result file', () => {
  it('gives the cores that the process can use, not each core of the computer', () => {
    expect(environment()).toEqual({ cpu: 'Test CPU', cores: 2, node: process.version })
  })
})
