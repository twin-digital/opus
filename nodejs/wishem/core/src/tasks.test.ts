import { describe, expect, it } from 'vitest'
import * as api from './index.js'

describe('the names of the tasks', () => {
  it('gives the ID of the part and the names of the inputs', () => {
    expect(api.TASKS_ID).toBe('tasks')
    expect(api.TASKS_STOP).toBe('tasks/stop')
    expect(api.TASKS_RESTORE).toBe('tasks/restore')
  })
})
