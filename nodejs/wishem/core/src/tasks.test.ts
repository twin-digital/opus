import { describe, expect, it } from 'vitest'
import * as api from './index.js'

const C = 'c_00000000-0000-4000-8000-000000000001'
const D = 'c_00000000-0000-4000-8000-000000000002'

const entry = {
  status: 'working',
  event: { type: 'generate' },
  error: null,
  progress: 'Asking the service',
  outOfDate: false,
  cycle: null,
}

describe('the names of the tasks', () => {
  it('gives the ID of the part and the names of the inputs', () => {
    expect(api.TASKS_ID).toBe('tasks')
    expect(api.TASKS_STOP).toBe('tasks/stop')
    expect(api.TASKS_RESTORE).toBe('tasks/restore')
  })
})

describe('taskView', () => {
  it('gives each field of the view of a working entry', () => {
    expect(api.taskView({ [C]: entry }, C)).toEqual({
      status: 'working',
      event: 'generate',
      error: null,
      progress: 'Asking the service',
      outOfDate: false,
      cycle: null,
    })
  })

  it('gives the error, outOfDate, and the cycle of an entry', () => {
    const failed = {
      status: 'failed',
      event: null,
      error: 'The service answered 404.',
      progress: null,
      outOfDate: true,
      cycle: [C, D],
    }
    expect(api.taskView({ [C]: failed }, C)).toEqual({
      status: 'failed',
      event: null,
      error: 'The service answered 404.',
      progress: null,
      outOfDate: true,
      cycle: [C, D],
    })
  })

  it.each(['idle', 'working', 'failed', 'interrupted'])('keeps the status %s', (status) => {
    expect(api.taskView({ [C]: { ...entry, status } }, C).status).toBe(status)
  })

  it('gives idle for a status that is not one of the four, and keeps the other fields', () => {
    expect(api.taskView({ [C]: { ...entry, status: 'paused' } }, C)).toMatchObject({
      status: 'idle',
      event: 'generate',
      progress: 'Asking the service',
    })
  })

  it('gives null for each value that has not the type, and false for outOfDate and cycle with no field', () => {
    expect(api.taskView({ [C]: { status: 'failed', event: { type: 7 }, error: 7, progress: {} } }, C)).toEqual({
      status: 'failed',
      event: null,
      error: null,
      progress: null,
      outOfDate: false,
      cycle: null,
    })
    expect(api.taskView({ [C]: { ...entry, outOfDate: 'yes', cycle: [1] } }, C)).toMatchObject({
      outOfDate: false,
      cycle: null,
    })
  })

  it.each([
    ['no part', undefined],
    ['a part that is null', null],
    ['a part that is not an object', 'tasks'],
    ['no entry', { [D]: entry }],
    ['an entry that is not an object', { [C]: 'working' }],
  ])('gives IDLE_TASK for %s', (_name, tasks) => {
    expect(api.taskView(tasks, C)).toBe(api.IDLE_TASK)
  })

  it('gives IDLE_TASK for a name that every object inherits', () => {
    expect(api.taskView({}, 'constructor')).toBe(api.IDLE_TASK)
    expect(api.taskView({}, '__proto__')).toBe(api.IDLE_TASK)
  })

  it('holds the idle values in IDLE_TASK', () => {
    expect(api.IDLE_TASK).toEqual({
      status: 'idle',
      event: null,
      error: null,
      progress: null,
      outOfDate: false,
      cycle: null,
    })
    expect(Object.isFrozen(api.IDLE_TASK)).toBe(true)
  })

  it('gives a frozen view with a frozen cycle, and does not freeze the entry', () => {
    const source = { ...entry, cycle: [C, D] }
    const view = api.taskView({ [C]: source }, C)

    expect(Object.isFrozen(view)).toBe(true)
    expect(Object.isFrozen(view.cycle)).toBe(true)
    expect(Object.isFrozen(source)).toBe(false)
    expect(Object.isFrozen(source.cycle)).toBe(false)
  })

  it('gives one view object for one entry object, and a different one for a different entry object', () => {
    const view = api.taskView({ [C]: entry }, C)

    expect(api.taskView({ [C]: entry, [D]: { ...entry } }, C)).toBe(view)
    expect(api.taskView({ [C]: { ...entry } }, C)).not.toBe(view)
  })
})
