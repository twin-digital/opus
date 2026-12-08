import { IDLE_TASK, taskView, type ComponentTypeDefinition, type TaskView } from '@thrashplay/wishem-core'
import { LinkClosedError, type Input } from '@thrashplay/wishem-hub'
import { describe, expect, it } from 'vitest'
import { createViewTools, stubViewTools, type InputPort, type ViewToolsCall } from './view-tools.js'

const C = 'c_00000000-0000-4000-8000-000000000001'
const D = 'c_00000000-0000-4000-8000-000000000002'

const definition: ComponentTypeDefinition = { id: 'ct_aaaaaaaa-0000-4000-8000-000000000001', label: 'A', fields: [] }

const tasks = {
  [C]: {
    status: 'working',
    event: { type: 'generate' },
    error: null,
    progress: 'Asking the service',
    outOfDate: false,
    cycle: null,
  },
  [D]: {
    status: 'failed',
    event: { type: 'generate' },
    error: 'The service answered 500.',
    progress: null,
    outOfDate: true,
    cycle: null,
  },
}

const toolsFor = (input?: InputPort, part?: unknown) =>
  createViewTools({ input, component: C, definition, props: {}, tasks: part })

describe('task of createViewTools', () => {
  it('is the view of the task of the component of the view', () => {
    expect(toolsFor(undefined, tasks).task).toEqual({
      status: 'working',
      event: 'generate',
      error: null,
      progress: 'Asking the service',
      outOfDate: false,
      cycle: null,
    })
  })

  it('is IDLE_TASK with no part and for a component with no entry', () => {
    expect(toolsFor().task).toBe(IDLE_TASK)
    expect(toolsFor(undefined, { [D]: tasks[D] }).task).toBe(IDLE_TASK)
  })

  it('keeps the status and the error of an entry that is out of date', () => {
    const tools = createViewTools({ input: undefined, component: D, definition, props: {}, tasks })

    expect(tools.task).toMatchObject({ status: 'failed', error: 'The service answered 500.', outOfDate: true })
  })
})

describe('taskOf of createViewTools', () => {
  it('gives the view of a different component', () => {
    expect(toolsFor(undefined, tasks).taskOf(D)).toBe(taskView(tasks, D))
  })

  it('gives IDLE_TASK for a component with no entry', () => {
    expect(toolsFor(undefined, tasks).taskOf('c_unknown')).toBe(IDLE_TASK)
    expect(toolsFor().taskOf(D)).toBe(IDLE_TASK)
  })

  it.each([undefined, 5, true, [D]])('gives no value for %j, and sends no input', (value) => {
    const sent: Input[] = []
    const input: InputPort = {
      submit: (message) => {
        sent.push(message)
        return Promise.resolve({ ok: true, seq: 1 })
      },
    }

    expect(toolsFor(input, tasks).taskOf(value as never)).toBeUndefined()
    expect(sent).toEqual([])
  })
})

describe('stopTask of createViewTools', () => {
  it('sends tasks/stop with the component of the view and gives the outcome', async () => {
    const sent: Input[] = []
    const input: InputPort = {
      submit: (message) => {
        sent.push(message)
        return Promise.resolve({ ok: true, seq: 7 })
      },
    }

    expect(await toolsFor(input, tasks).stopTask()).toEqual({ ok: true, seq: 7 })
    expect(sent).toEqual([{ type: 'tasks/stop', payload: { component: C } }])
  })

  it('gives the refusal of the port with its problems', async () => {
    const problems = [{ message: `The component ${C} has no working task.` }]
    const input: InputPort = { submit: () => Promise.resolve({ ok: false, reason: 'invalid', problems }) }

    expect(await toolsFor(input).stopTask()).toEqual({ ok: false, reason: 'invalid', problems })
  })

  it('gives not-permitted with no input port', async () => {
    expect(await toolsFor().stopTask()).toEqual({ ok: false, reason: 'not-permitted', problems: [] })
  })

  it('gives unknown, and does not reject, when the port throws LinkClosedError', async () => {
    const input: InputPort = {
      submit: () => {
        throw new LinkClosedError()
      },
    }

    expect(await toolsFor(input).stopTask()).toEqual({ ok: false, reason: 'unknown', problems: [] })
  })
})

describe('stubViewTools with a task', () => {
  it('gives IDLE_TASK and no value for taskOf by default', () => {
    const { tools, calls } = stubViewTools()

    expect(tools.task).toBe(IDLE_TASK)
    expect(tools.taskOf(D)).toBeUndefined()
    expect(calls).toEqual([])
  })

  it('gives the task and the results of taskOf that the test selects, and records no read', () => {
    const task: TaskView = { ...IDLE_TASK, status: 'working', event: 'generate' }
    const other: TaskView = { ...IDLE_TASK, status: 'interrupted' }
    const { tools, calls } = stubViewTools(undefined, undefined, {
      task,
      taskOf: (component) => (component === D ? other : undefined),
    })

    expect(tools.task).toBe(task)
    expect(tools.taskOf(D)).toBe(other)
    expect(tools.taskOf(C)).toBeUndefined()
    expect(calls).toEqual([])
  })

  it('records stopTask in the order of all calls', async () => {
    const { tools, calls } = stubViewTools()
    await tools.send('generate')

    expect(await tools.stopTask()).toEqual({ ok: true, seq: 2 })
    await tools.send('again')

    const expected: ViewToolsCall[] = [
      { kind: 'send', name: 'generate' },
      { kind: 'stopTask' },
      { kind: 'send', name: 'again' },
    ]
    expect(calls).toEqual(expected)
  })

  it('gives the outcome that the test selects for stopTask', async () => {
    const refusal = { ok: false, reason: 'invalid', problems: [] } as const
    const { tools } = stubViewTools((call) => (call.kind === 'stopTask' ? refusal : { ok: true, seq: 1 }))

    expect(await tools.stopTask()).toBe(refusal)
  })
})
