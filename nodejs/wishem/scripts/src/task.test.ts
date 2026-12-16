import { describe, expect, it } from 'vitest'
import { checkScripts } from './check.js'
import { TASK_MARK, isTask, task, taskNames, taskOptions, taskWarnings } from './task.js'
import type { LoadedScript } from './types.js'

const TYPE = 'ct_d85ac719-7dd0-45d8-bf98-0da9e6ab0512'
const OTHER_TYPE = 'ct_6af38bd9-a91d-49d9-9370-fa4e6c04769d'
const LIMIT_MESSAGE = 'The time limit of a task is an integer from 1 to 3600 seconds.'

const load = (name: string, handlers: Record<string, unknown>, componentType = TYPE): LoadedScript =>
  checkScripts([{ name, sidecar: { componentType, props: {} }, code: { default: handlers } }])[0]

describe('task', () => {
  it('gives a function that isTask finds, with the default time limit', () => {
    const marked = task(() => Promise.resolve(undefined))
    expect(typeof marked).toBe('function')
    expect(isTask(marked)).toBe(true)
    expect(taskOptions(marked)).toEqual({ timeLimit: 120 })
  })

  it('keeps the time limit of the options in a frozen mark', () => {
    const marked = task(() => Promise.resolve(undefined), { timeLimit: 3600 })
    expect(taskOptions(marked)).toEqual({ timeLimit: 3600 })
    expect(Object.isFrozen(marked[TASK_MARK])).toBe(true)
    expect(taskOptions(task(() => Promise.resolve(undefined), { timeLimit: 1 }))).toEqual({ timeLimit: 1 })
  })

  it('keeps the option partial in the mark only when it is true', () => {
    const run = () => Promise.resolve(undefined)
    expect(taskOptions(task(run, { partial: true }))).toStrictEqual({ timeLimit: 120, partial: true })
    expect(taskOptions(task(run, { partial: false }))).toStrictEqual({ timeLimit: 120 })
    expect(taskOptions(task(run))).toStrictEqual({ timeLimit: 120 })
  })

  it.each([0, 3601, 1.5, Number.NaN, -1])('throws a TypeError for the time limit %s', (timeLimit) => {
    expect(() => task(() => Promise.resolve(undefined), { timeLimit })).toThrow(new TypeError(LIMIT_MESSAGE))
  })

  it('calls the handler with its arguments and gives its result', async () => {
    const calls: unknown[][] = []
    const marked = task((...args: unknown[]) => {
      calls.push(args)
      return Promise.resolve({ count: 2 })
    })
    const context = {} as never
    expect(await (marked as unknown as (...args: unknown[]) => Promise<unknown>)({ count: 1 }, context)).toEqual({
      count: 2,
    })
    expect(calls).toEqual([[{ count: 1 }, context]])
  })

  it('gives false for a value that is not a task', () => {
    expect(isTask(() => undefined)).toBe(false)
    expect(isTask({ [TASK_MARK]: { timeLimit: 120 } })).toBe(false)
    expect(isTask(undefined)).toBe(false)
    expect(taskOptions(() => undefined)).toBeUndefined()
  })

  it('finds a mark of the registry symbol that a second copy made', () => {
    const copy = Object.assign(() => undefined, { [Symbol.for('wishem.task')]: Object.freeze({ timeLimit: 30 }) })
    expect(TASK_MARK).toBe(Symbol.for('wishem.task'))
    expect(isTask(copy)).toBe(true)
    expect(taskOptions(copy)).toEqual({ timeLimit: 30 })
  })

  it('gives false for a mark with a time limit that is not correct', () => {
    const copy = Object.assign(() => undefined, { [Symbol.for('wishem.task')]: { timeLimit: 0 } })
    expect(isTask(copy)).toBe(false)
  })

  it('gives false for a value that throws when it is read', () => {
    const hostile = new Proxy(() => undefined, {
      get: () => {
        throw new Error('no')
      },
    })
    expect(isTask(hostile)).toBe(false)
  })
})

describe('a task in a script', () => {
  const marked = task(() => Promise.resolve(undefined))

  it('is accepted by checkScripts for an event name and for a custom name', () => {
    const script = load('Generator', { start: marked, generate: marked, reload: () => undefined })
    expect(script.handlers.start).toBe(marked)
    expect(script.handlers.generate).toBe(marked)
  })

  it('is named by taskNames', () => {
    expect(taskNames(load('Generator', { generate: marked }))).toEqual(['generate'])
    expect(taskNames(load('Mixed', { start: () => undefined, generate: marked, 'make-it': marked }))).toEqual([
      'generate',
      'make-it',
    ])
    expect(taskNames(load('Plain', { start: () => undefined }))).toEqual([])
  })
})

describe('taskWarnings', () => {
  const marked = task(() => Promise.resolve(undefined))

  it('gives one line for each script with a task on time/advance', () => {
    const scripts = [
      load('Poll', { 'time/advance': marked }),
      load('Other', { 'time/advance': () => undefined, generate: marked }, OTHER_TYPE),
    ]
    expect(taskWarnings(scripts)).toEqual(['the script Poll runs a task at each tick of time/advance'])
  })

  it('gives no line for a task on another name', () => {
    expect(taskWarnings([load('Generator', { generate: marked, start: marked })])).toEqual([])
  })
})
