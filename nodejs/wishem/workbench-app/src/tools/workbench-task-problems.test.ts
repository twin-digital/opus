import { TASK_STOPPED } from '@thrashplay/wishem-update'
import { describe, expect, it } from 'vitest'
import { workbenchTaskRows } from './workbench-task-problems.js'

const CYCLE = 'The write through the reference "next" enters a cycle: c_gen -> c_trim -> c_gen.'

describe('workbenchTaskRows', () => {
  it('gives one error row for a failed entry with a cycle error, and none for the idle target', () => {
    const rows = workbenchTaskRows({
      c_trim: {
        status: 'failed',
        script: 'Trim',
        error: CYCLE,
        cycle: ['c_gen', 'c_trim', 'c_gen'],
      },
      c_gen: { status: 'idle', script: 'Generator', error: null, cycle: ['c_gen', 'c_trim', 'c_gen'] },
    })
    expect(rows).toEqual([
      {
        severity: 'error',
        source: 'task',
        message: `The task of the workbench script Trim failed: ${CYCLE}`,
      },
    ])
    expect(Object.keys(rows[0])).toEqual(['severity', 'source', 'message'])
  })

  it.each([null, '', undefined])('ends the message with "failed." for the error %j', (error) => {
    expect(workbenchTaskRows({ c_a1: { status: 'failed', script: 'Trim', error } })).toEqual([
      { severity: 'error', source: 'task', message: 'The task of the workbench script Trim failed.' },
    ])
  })

  it('names the component for an empty script', () => {
    expect(workbenchTaskRows({ c_a1: { status: 'failed', script: '', error: 'boom' } })[0].message).toBe(
      'The task of the workbench component c_a1 failed: boom',
    )
    expect(workbenchTaskRows({ c_a1: { status: 'failed', script: '', error: null } })[0].message).toBe(
      'The task of the workbench component c_a1 failed.',
    )
  })

  it('gives no row for a stopped entry', () => {
    expect(workbenchTaskRows({ c_a1: { status: 'failed', script: 'Trim', error: TASK_STOPPED } })).toEqual([])
  })

  it.each(['working', 'idle', 'interrupted'])('gives no row for the status %s', (status) => {
    expect(
      workbenchTaskRows({ c_a1: { status, script: 'Trim', error: 'boom', cycle: ['c_a1', 'c_b2', 'c_a1'] } }),
    ).toEqual([])
  })

  it('orders the rows by code point of the IDs', () => {
    const rows = workbenchTaskRows({
      '\u{1F600}': { status: 'failed', script: 'Emoji', error: 'e' },
      b: { status: 'failed', script: 'B', error: 'b' },
      '～': { status: 'failed', script: 'Wide', error: 'w' },
      a: { status: 'failed', script: 'A', error: 'a' },
    })
    expect(rows.map((row) => row.message)).toEqual([
      'The task of the workbench script A failed: a',
      'The task of the workbench script B failed: b',
      'The task of the workbench script Wide failed: w',
      'The task of the workbench script Emoji failed: e',
    ])
  })

  it.each([undefined, null, 3, 'text', [], true])('gives no row and does not throw for %j', (tasks) => {
    expect(workbenchTaskRows(tasks)).toEqual([])
  })

  it('skips an entry that is not an object', () => {
    expect(
      workbenchTaskRows({ a: null, b: 4, c: 'failed', d: [], e: { status: 'failed', script: 'E', error: null } }),
    ).toHaveLength(1)
  })
})
