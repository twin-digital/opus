import { attachProblemList, createProblems, type ProblemsPart, type ProductProblem } from '@thrashplay/wishem-core'
import { createHub } from '@thrashplay/wishem-hub'
import { act } from 'react'
import { describe, expect, it } from 'vitest'
import { fakeTasks, SET_TASKS } from '../test/fake-tasks.js'
import { useRender } from '../test/render.js'
import { joinProblems, useProblems } from './problem-sources.js'

const row = (message: string): ProductProblem => ({ severity: 'error', source: 'model', message })

describe('joinProblems', () => {
  it('gives an empty list for no part and no page list', () => {
    expect(joinProblems(undefined, [])).toEqual([])
  })

  it('takes the keys of the part in code-point order, then the page lists', () => {
    const part: ProblemsPart = {
      '～': [row('wide')],
      b: [row('b1'), row('b2')],
      '\u{1F600}': [row('emoji')],
      a: [row('a')],
    }
    const joined = joinProblems(part, [[row('page 1')], [row('page 2')]])
    expect(joined.map((problem) => problem.message)).toEqual(['a', 'b1', 'b2', 'wide', 'emoji', 'page 1', 'page 2'])
  })

  it('changes no argument', () => {
    const part: ProblemsPart = { a: [row('a')] }
    const page = [row('p')]
    joinProblems(part, [page])
    expect(part).toEqual({ a: [row('a')] })
    expect(page).toEqual([row('p')])
  })
})

describe('joinProblems: one row for a syntax error', () => {
  const loader = (file: string, extra: Partial<ProductProblem> = {}): ProductProblem => ({
    severity: 'error',
    source: 'script',
    file,
    message: `the code file cannot be loaded: ERR_INVALID_TYPESCRIPT_SYNTAX: ${file} has a syntax error`,
    ...extra,
  })
  const check = (file: string, source: 'script' | 'view', extra: Partial<ProductProblem> = {}): ProductProblem => ({
    severity: 'error',
    source,
    file,
    line: 2,
    column: 5,
    message: 'TS1005 ; expected.',
    ...extra,
  })
  const transform = (file: string, extra: Partial<ProductProblem> = {}): ProductProblem => ({
    severity: 'error',
    source: 'view',
    file,
    line: 3,
    column: 18,
    message: 'Unexpected token',
    ...extra,
  })
  const messages = (rows: readonly ProductProblem[]) => rows.map((problem) => problem.message)

  it('hides the row of the loader when the check reports the same script with a line', () => {
    const joined = joinProblems({ scripts: [loader('Count.ts')], check: [check('Count.ts', 'script')] }, [])
    expect(joined).toEqual([check('Count.ts', 'script')])
  })

  it('hides the row of the page server when the check reports a TS1 row of the same view with a line', () => {
    const joined = joinProblems(
      { views: [transform('Count.tsx')], check: [check('Count.tsx', 'view', { line: 3, message: 'TS1128 x' })] },
      [],
    )
    expect(joined).toEqual([check('Count.tsx', 'view', { line: 3, message: 'TS1128 x' })])
  })

  it('keeps a load fault that is not a syntax error', () => {
    const fault = loader('Cross.ts', { message: "the code file cannot be loaded: Cannot find package 'png'" })
    const row = check('Cross.ts', 'script', { message: "TS2307 Cannot find module 'png'." })
    expect(joinProblems({ scripts: [fault], check: [row] }, [])).toEqual([row, fault])
  })

  it('keeps a row of the loader when the check has no row of the same file', () => {
    const rows = joinProblems({ scripts: [loader('Count.ts')], check: [] }, [])
    expect(rows).toEqual([loader('Count.ts')])
  })

  it('hides nothing for a check row with no line', () => {
    const noLine: ProductProblem = { severity: 'error', source: 'script', file: 'Count.ts', message: 'TS1005 x' }
    expect(joinProblems({ scripts: [loader('Count.ts')], check: [noLine] }, [])).toHaveLength(2)
  })

  it('hides nothing for a check row of another file', () => {
    expect(joinProblems({ scripts: [loader('Count.ts')], check: [check('Color.ts', 'script')] }, [])).toHaveLength(2)
  })

  it('hides nothing for a check row of another source', () => {
    expect(joinProblems({ scripts: [loader('Count.ts')], check: [check('Count.ts', 'view')] }, [])).toHaveLength(2)
  })

  it('hides nothing for a check row that is not an error', () => {
    const warning = check('Count.ts', 'script', { severity: 'warning' })
    expect(joinProblems({ scripts: [loader('Count.ts')], check: [warning] }, [])).toHaveLength(2)
  })

  it('keeps a views row with no line', () => {
    const noLine = transform('Count.tsx')
    delete noLine.line
    delete noLine.column
    const row = check('Count.tsx', 'view', { message: 'TS1128 x' })
    expect(joinProblems({ views: [noLine], check: [row] }, [])).toHaveLength(2)
  })

  it('keeps a views row when the check message does not start with TS1', () => {
    const row = check('Count.tsx', 'view', { message: 'TS2322 x' })
    expect(joinProblems({ views: [transform('Count.tsx')], check: [row] }, [])).toHaveLength(2)
  })

  it('keeps a views row that is a warning', () => {
    const warning = transform('Count.tsx', { severity: 'warning' })
    const row = check('Count.tsx', 'view', { message: 'TS1128 x' })
    expect(joinProblems({ views: [warning], check: [row] }, [])).toHaveLength(2)
  })

  it('keeps the order of the other rows and changes no argument', () => {
    const part: ProblemsPart = {
      a: [row('a')],
      check: [check('Count.ts', 'script')],
      scripts: [loader('Count.ts')],
    }
    const copy = structuredClone(part)
    expect(messages(joinProblems(part, [[row('p')]]))).toEqual(['a', 'TS1005 ; expected.', 'p'])
    expect(part).toEqual(copy)
  })
})

describe('useProblems', () => {
  const view = useRender()

  it('gives the joined list, and a new list when the part changes', async () => {
    const hub = createHub({ subsystems: [createProblems()] })
    hub.start()
    const list = attachProblemList(hub)
    const output = hub.attach({ id: 'screen', kind: 'output' })
    const seen: (readonly ProductProblem[])[] = []
    const Probe = () => {
      seen.push(useProblems({ read: output.read, subscribe: output.subscribe, bytesUrl: (hash) => hash }))
      return null
    }
    view.draw(<Probe />)
    expect(seen.at(-1)).toEqual([])
    await act(async () => {
      await list.set('model', [row('one')])
    })
    expect(seen.at(-1)?.map((problem) => problem.message)).toEqual(['one'])
    const first = seen.at(-1)
    view.draw(<Probe />)
    expect(seen.at(-1)).toBe(first)
    await act(async () => {
      await list.set('model', [])
    })
    expect(seen.at(-1)).toEqual([])
    list.close()
  })

  it('gives the joined list, with one row for a syntax error that two keys report', async () => {
    const hub = createHub({ subsystems: [createProblems()] })
    hub.start()
    const list = attachProblemList(hub)
    const output = hub.attach({ id: 'screen', kind: 'output' })
    let value: readonly ProductProblem[] = []
    const Probe = () => {
      value = useProblems({ read: output.read, subscribe: output.subscribe, bytesUrl: (hash) => hash })
      return null
    }
    view.draw(<Probe />)
    await act(async () => {
      await list.set('scripts', [
        { severity: 'error', source: 'script', file: 'Count.ts', message: 'ERR_INVALID_TYPESCRIPT_SYNTAX: x' },
      ])
      await list.set('check', [
        { severity: 'error', source: 'script', file: 'Count.ts', line: 1, column: 2, message: 'TS1005 x' },
      ])
    })
    expect(value.map((problem) => problem.message)).toEqual(['TS1005 x'])
    list.close()
  })

  it('gives an empty list when the port has no part problems', () => {
    const hub = createHub({ subsystems: [] })
    hub.start()
    const output = hub.attach({ id: 'screen', kind: 'output' })
    let value: readonly ProductProblem[] | undefined
    const Probe = () => {
      value = useProblems({ read: output.read, subscribe: output.subscribe, bytesUrl: (hash) => hash })
      return null
    }
    view.draw(<Probe />)
    expect(value).toEqual([])
  })

  describe('with the part tasks', () => {
    const failed = { status: 'failed', script: 'Trim', error: 'boom' }
    const setup = () => {
      const hub = createHub({ subsystems: [createProblems(), fakeTasks()] })
      hub.start()
      const list = attachProblemList(hub)
      const tester = hub.attach({ id: 'tester', kind: 'input' })
      const output = hub.attach({ id: 'screen', kind: 'output' })
      const seen: (readonly ProductProblem[])[] = []
      const Probe = () => {
        seen.push(useProblems({ read: output.read, subscribe: output.subscribe, bytesUrl: (hash) => hash }))
        return null
      }
      view.draw(<Probe />)
      const setTasks = async (tasks: unknown) => {
        await act(async () => {
          await tester.submit({ type: SET_TASKS, payload: tasks })
        })
      }
      return { list, seen, setTasks, Probe }
    }

    it('puts the rows of the failed tasks after the keys of the part problems', async () => {
      const { list, seen, setTasks } = setup()
      await act(async () => {
        await list.set('model', [row('one')])
      })
      await setTasks({ c_trim: failed })
      expect(seen.at(-1)?.map((problem) => problem.message)).toEqual([
        'one',
        'The task of the workbench script Trim failed: boom',
      ])
      list.close()
    })

    it('keeps the identity while neither part changes, and drops the row when the entry is idle', async () => {
      const { list, seen, setTasks, Probe } = setup()
      await setTasks({ c_trim: failed })
      const first = seen.at(-1)
      expect(first).toHaveLength(1)
      view.draw(<Probe />)
      expect(seen.at(-1)).toBe(first)
      await setTasks({ c_trim: { ...failed, status: 'idle', error: null } })
      expect(seen.at(-1)).toEqual([])
      list.close()
    })
  })
})

describe('useProblems with page lists', () => {
  const view = useRender()

  const setup = () => {
    const hub = createHub({ subsystems: [createProblems()] })
    hub.start()
    const list = attachProblemList(hub)
    const output = hub.attach({ id: 'screen', kind: 'output' })
    const port = { read: output.read, subscribe: output.subscribe, bytesUrl: (hash: string) => hash }
    const seen: (readonly ProductProblem[])[] = []
    const Probe = ({ lists }: { lists: readonly (readonly ProductProblem[])[] }) => {
      seen.push(useProblems(port, lists))
      return null
    }
    return { list, seen, Probe }
  }

  it('puts the page lists after the rows of the part, in order', async () => {
    const { list, seen, Probe } = setup()
    await act(async () => {
      await list.set('model', [row('part')])
    })
    view.draw(<Probe lists={[[row('first')], [row('second')]]} />)
    expect(seen.at(-1)?.map((problem) => problem.message)).toEqual(['part', 'first', 'second'])
    list.close()
  })

  it('gives the same list for new list arrays with the same lists, and a new list for a new list', () => {
    const { seen, Probe, list } = setup()
    const first = [row('first')]
    view.draw(<Probe lists={[first]} />)
    const before = seen.at(-1)
    view.draw(<Probe lists={[first]} />)
    expect(seen.at(-1)).toBe(before)
    view.draw(<Probe lists={[[row('changed')]]} />)
    expect(seen.at(-1)).not.toBe(before)
    expect(seen.at(-1)?.map((problem) => problem.message)).toEqual(['changed'])
    list.close()
  })
})
