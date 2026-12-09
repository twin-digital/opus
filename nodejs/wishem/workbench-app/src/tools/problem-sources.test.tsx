import { attachProblemList, createProblems, type ProblemsPart, type ProductProblem } from '@thrashplay/wishem-core'
import { createHub } from '@thrashplay/wishem-hub'
import { act } from 'react'
import { describe, expect, it } from 'vitest'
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
})
