import type { ConstructEntry } from '@thrashplay/wishem-construct-manager'
import { describe, expect, it } from 'vitest'
import type { RunControl } from '../components/run-bar-types.js'
import { HELD_RUN_REASON, runState } from './run-state.js'

const entry = (patch: Partial<ConstructEntry> = {}): ConstructEntry => ({
  want: 'running',
  startTime: 'running',
  startSeq: 1,
  status: 'running',
  link: 'ws://127.0.0.1:1/link',
  time: 'running',
  ...patch,
})
const time = (ticks: number, running = true) => ({ now: ticks * 50, ticks, running })
const enabled = (...controls: RunControl[]) => new Set(controls)

describe('runState', () => {
  it('has the status Stopped and only Run with no entry', () => {
    const state = runState({ canSend: true })
    expect(state.status).toBe('Stopped')
    expect(state.enabled).toEqual(enabled('run'))
    expect(state.readout).toBeUndefined()
  })

  it('has the status Starting and only Stop for the status pending', () => {
    const state = runState({ entry: entry({ status: 'pending', link: undefined, time: undefined }), canSend: true })
    expect(state.status).toBe('Starting')
    expect(state.enabled).toEqual(enabled('stop'))
  })

  it('has the status Running with Stop and Pause while the time state is running', () => {
    const state = runState({ entry: entry(), time: time(3), canSend: true })
    expect(state.status).toBe('Running')
    expect(state.enabled).toEqual(enabled('stop', 'pause'))
  })

  it('has the status Paused with Stop, Resume, Step, and Step back', () => {
    const state = runState({ entry: entry({ time: 'paused' }), time: time(3, false), canSend: true })
    expect(state.status).toBe('Paused')
    expect(state.enabled).toEqual(enabled('stop', 'resume', 'step', 'back'))
  })

  it('disables Step back at the tick 0', () => {
    const state = runState({ entry: entry({ time: 'paused' }), time: time(0, false), canSend: true })
    expect(state.enabled).toEqual(enabled('stop', 'resume', 'step'))
  })

  it('disables Step and Step back when the stage link has no part time', () => {
    const state = runState({ entry: entry({ time: 'paused' }), canSend: true })
    expect(state.enabled).toEqual(enabled('stop', 'resume'))
    expect(state.readout).toBeUndefined()
  })

  it('has the status Stopped and only Run when the entry is wanted to stop', () => {
    const state = runState({ entry: entry({ want: 'stopped' }), canSend: true })
    expect(state.status).toBe('Stopped')
    expect(state.enabled).toEqual(enabled('run'))
  })

  it('has the status Stopped and only Run for the status stopped', () => {
    const state = runState({ entry: entry({ status: 'stopped', time: undefined }), canSend: true })
    expect(state.status).toBe('Stopped')
    expect(state.enabled).toEqual(enabled('run'))
  })

  it('has the status Failed with the message and only Run', () => {
    const state = runState({
      entry: entry({
        status: 'failed',
        message:
          'The script Count failed at the event time/advance: boom. Correct the script, then press Stop and Run.',
        link: undefined,
        time: undefined,
      }),
      canSend: true,
    })
    expect(state.status).toBe('Failed')
    expect(state.message).toBe(
      'The script Count failed at the event time/advance: boom. Correct the script, then press Stop and Run.',
    )
    expect(state.enabled).toEqual(enabled('run'))
  })

  it('gives the readout Tick 42 and 2.10 s', () => {
    const state = runState({ entry: entry({ time: 'paused' }), time: time(42, false), canSend: true })
    expect(state.readout).toEqual({ ticks: 42, seconds: '2.10' })
  })

  it('gives the seconds with two decimals', () => {
    const state = runState({ entry: entry(), time: { now: 0, ticks: 0, running: true }, canSend: true })
    expect(state.readout?.seconds).toBe('0.00')
  })

  it('disables each control with no input port', () => {
    for (const patch of [{}, { time: 'paused' as const }, { want: 'stopped' as const }]) {
      const state = runState({ entry: entry(patch), time: time(3, false), canSend: false })
      expect(state.enabled.size).toBe(0)
    }
    expect(runState({ canSend: false }).enabled.size).toBe(0)
  })

  it('keeps the status when no input port exists', () => {
    expect(runState({ entry: entry(), canSend: false }).status).toBe('Running')
  })

  it('disables Step and keeps Stop, Resume, and Step back while a fault is held', () => {
    const state = runState({ entry: entry({ time: 'paused' }), time: time(3, false), canSend: true, fault: true })
    expect(state.status).toBe('Paused')
    expect(state.enabled).toEqual(enabled('stop', 'resume', 'back'))
  })

  it('keeps Step while no fault is held', () => {
    const state = runState({ entry: entry({ time: 'paused' }), time: time(3, false), canSend: true, fault: false })
    expect(state.enabled).toEqual(enabled('stop', 'resume', 'step', 'back'))
  })

  it('disables each control with a fault and no input port', () => {
    const state = runState({ entry: entry({ time: 'paused' }), time: time(3, false), canSend: false, fault: true })
    expect(state.enabled.size).toBe(0)
  })

  describe('with held', () => {
    it('has no Run and the reason, and the status Stopped', () => {
      const state = runState({ canSend: true, held: true })
      expect(state.status).toBe('Stopped')
      expect(state.enabled).toEqual(enabled())
      expect(state.reason).toBe('Run is not available: the model of the product on the disk is not correct.')
      expect(state.reason).toBe(HELD_RUN_REASON)
    })

    it('has no Run after a failure, and keeps the message', () => {
      const state = runState({ entry: entry({ status: 'failed', message: 'It broke.' }), canSend: true, held: true })
      expect(state.status).toBe('Failed')
      expect(state.enabled).toEqual(enabled())
      expect(state.message).toBe('It broke.')
      expect(state.reason).toBe(HELD_RUN_REASON)
    })

    it('keeps Stop, Pause, Step, and Step back as before', () => {
      const running = runState({ entry: entry(), time: time(3), canSend: true, held: true })
      expect(running.enabled).toEqual(enabled('stop', 'pause'))
      expect(running.reason).toBe(HELD_RUN_REASON)
      const paused = runState({ entry: entry({ time: 'paused' }), time: time(3, false), canSend: true, held: true })
      expect(paused.enabled).toEqual(enabled('stop', 'resume', 'step', 'back'))
    })

    it('has no reason with held false or with no value', () => {
      expect(runState({ canSend: true, held: false }).reason).toBeUndefined()
      expect(runState({ canSend: true }).reason).toBeUndefined()
      expect(runState({ canSend: true }).enabled).toEqual(enabled('run'))
    })
  })
})
