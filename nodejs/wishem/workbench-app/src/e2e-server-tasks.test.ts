import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { resolve } from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { copyTasksFixture, TASKS_FIXTURES, tasksRefusal } from '../scripts/e2e-server-tasks.ts'

const root = resolve(import.meta.dirname, '..')
const fixtures = resolve(root, 'tests', 'fixtures')
const json = (...path: string[]) => JSON.parse(readFileSync(resolve(...path), 'utf8')) as unknown

describe('tasksRefusal', () => {
  it('gives the line for a fixture that is not known', () => {
    expect(tasksRefusal({ tasks: true, 'tasks-fixture': 'other' })).toBe(
      'e2e-server: --tasks-fixture must be tasks-status, tasks-milestone, motion, or run-asset',
    )
  })

  it('gives the line for a fixture with no --tasks', () => {
    expect(tasksRefusal({ 'tasks-fixture': 'tasks-milestone' })).toBe('e2e-server: --tasks-fixture needs --tasks')
  })

  it('gives the line for --task-wish with no --service', () => {
    expect(tasksRefusal({ 'task-wish': true })).toBe('e2e-server: --task-wish needs --service')
  })

  it.each([
    [{ tasks: true }],
    [{ tasks: true, 'tasks-fixture': 'tasks-milestone' }],
    [{ 'task-wish': true, service: 'http://127.0.0.1:1' }],
    [{}],
  ])('gives no line for %j', (values) => {
    expect(tasksRefusal(values)).toBeUndefined()
  })

  it('knows the four fixtures', () => {
    expect(TASKS_FIXTURES).toEqual(['tasks-status', 'tasks-milestone', 'motion', 'run-asset'])
  })
})

describe('copyTasksFixture', () => {
  let tasksRoot = ''

  beforeEach(() => {
    tasksRoot = mkdtempSync(resolve(tmpdir(), 'e2e-tasks-module-'))
  })

  afterEach(() => {
    rmSync(tasksRoot, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 })
  })

  it('copies the fixture of the milestone and the product of tasks-status', async () => {
    await copyTasksFixture({ root, fixture: 'tasks-milestone', tasksRoot })
    expect(json(tasksRoot, 'workbench', 'model', 'state.json')).toEqual(
      json(fixtures, 'tasks-milestone', 'workbench', 'model', 'state.json'),
    )
    expect(existsSync(resolve(tasksRoot, 'workbench', 'scripts', 'Trim.ts'))).toBe(true)
    expect(existsSync(resolve(tasksRoot, 'workbench', 'views', 'Trim.tsx'))).toBe(true)
    expect(json(tasksRoot, 'product', 'model', 'state.json')).toEqual(
      json(fixtures, 'tasks-status', 'product', 'model', 'state.json'),
    )
    // The start, not the copy, adds the stage types.
    expect(readdirSync(resolve(tasksRoot, 'workbench', 'model', 'definitions')).sort()).toEqual(
      ['generator.json', 'trim.json'].sort(),
    )
  })

  it('copies the fixture into a root that holds only a facts file, and keeps that file', async () => {
    const facts = resolve(tasksRoot, 'workbench', 'model', '.wishem', 'tasks.json')
    mkdirSync(resolve(facts, '..'), { recursive: true })
    writeFileSync(facts, '{')
    await copyTasksFixture({ root, fixture: 'tasks-status', tasksRoot })
    expect(json(tasksRoot, 'workbench', 'model', 'state.json')).toEqual(
      json(fixtures, 'tasks-status', 'workbench', 'model', 'state.json'),
    )
    expect(existsSync(resolve(tasksRoot, 'workbench', 'scripts', 'Generator.ts'))).toBe(true)
    expect(readFileSync(facts, 'utf8')).toBe('{')
  })

  it('copies nothing when the model has a state file, so a changed model stays', async () => {
    const state = resolve(tasksRoot, 'workbench', 'model', 'state.json')
    mkdirSync(resolve(state, '..'), { recursive: true })
    writeFileSync(state, '{"changed":true}')
    await copyTasksFixture({ root, fixture: 'tasks-milestone', tasksRoot })
    expect(readFileSync(state, 'utf8')).toBe('{"changed":true}')
    expect(existsSync(resolve(tasksRoot, 'product'))).toBe(false)
    expect(existsSync(resolve(tasksRoot, 'workbench', 'scripts'))).toBe(false)
  })
})
