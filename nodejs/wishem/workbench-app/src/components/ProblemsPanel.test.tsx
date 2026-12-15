import type { ProductProblem } from '@thrashplay/wishem-core'
import { act, useState } from 'react'
import { describe, expect, it, vi } from 'vitest'
import { useRender } from '../test/render.js'
import { problemKey, type PlaceResult } from './problem-place.js'
import { START_VIEW, type ProblemScope, type ProblemView } from './problem-view.js'
import { ProblemsPanel } from './ProblemsPanel.js'

const row = (extra: Partial<ProductProblem> & { message: string }): ProductProblem => ({
  severity: 'error',
  source: 'model',
  ...extra,
})

describe('ProblemsPanel', () => {
  const view = useRender()
  const text = () => view.container.textContent
  const cells = (index: number) =>
    Array.from(view.container.querySelectorAll('tbody tr')[index].querySelectorAll('td')).map(
      (cell) => cell.textContent,
    )

  it('shows the table Problems with the five columns', () => {
    view.draw(<ProblemsPanel problems={[row({ message: 'm' })]} />)
    expect(view.container.querySelector('table')?.getAttribute('aria-label')).toBe('Problems')
    expect(Array.from(view.container.querySelectorAll('th')).map((cell) => cell.textContent)).toEqual([
      'Severity▲',
      'Message',
      'File',
      'Line',
      'Thing',
    ])
  })

  it('shows `No problems.` and no table with no problem', () => {
    view.draw(<ProblemsPanel problems={[]} />)
    expect(text()).toContain('No problems.')
    expect(text()).not.toContain('shown.')
    expect(view.container.querySelector('table')).toBeNull()
  })

  it('shows the badge texts and the roles of the severities, in the order of the rows', () => {
    view.draw(
      <ProblemsPanel
        problems={[
          row({ message: 'i', severity: 'message' }),
          row({ message: 'w', severity: 'warning' }),
          row({ message: 'e' }),
        ]}
      />,
    )
    expect([0, 1, 2].map((index) => cells(index)[0])).toEqual(['Error', 'Warning', 'Message'])
    const badges = Array.from(view.container.querySelectorAll('tbody td:first-child > span'))
    expect(badges[0].className).toContain('text-danger-text')
    expect(badges[1].className).toContain('text-warning-text')
    expect(badges[2].className).toContain('text-info-text')
  })

  it('shows the file, `line:column`, the line alone, empty cells, and the label of the thing', () => {
    view.draw(
      <ProblemsPanel
        problems={[
          row({
            message: 'full',
            file: 'state.json',
            line: 14,
            column: 5,
            thing: { kind: 'entity', entity: 'e_1', label: 'Entity e_1' },
          }),
          row({ message: 'line only', file: 'a.json', line: 3 }),
          row({ message: 'bare', severity: 'message' }),
        ]}
      />,
    )
    expect(cells(1)).toEqual(['Error', 'full', 'state.json', '14:5', 'Entity e_1'])
    expect(cells(0)).toEqual(['Error', 'line only', 'a.json', '3', ''])
    expect(cells(2)).toEqual(['Message', 'bare', '', '', ''])
  })

  it('sets the file and the line in the mono font', () => {
    view.draw(<ProblemsPanel problems={[row({ message: 'm', file: 'a.json', line: 1, column: 2 })]} />)
    const tds = view.container.querySelectorAll('tbody td')
    expect(tds[2].querySelector('span')?.className).toContain('font-mono')
    expect(tds[3].querySelector('span')?.className).toContain('font-mono')
  })

  it('shows 100 rows and the limit line for 130 problems', () => {
    const problems = Array.from({ length: 130 }, (_, index) => row({ message: `m${String(index).padStart(3, '0')}` }))
    view.draw(<ProblemsPanel problems={problems} />)
    expect(text()).toContain('100 of 130 shown.')
    expect(view.container.querySelectorAll('tbody tr')).toHaveLength(100)
    expect(cells(99)[1]).toBe('m099')
  })

  it('shows no limit line at the limit or below it', () => {
    view.draw(
      <ProblemsPanel problems={Array.from({ length: 100 }, (_, index) => row({ message: `m${String(index)}` }))} />,
    )
    expect(text()).not.toContain('shown.')
    expect(view.container.querySelectorAll('tbody tr')).toHaveLength(100)
  })

  it('takes a limit', () => {
    view.draw(
      <ProblemsPanel limit={2} problems={[row({ message: 'a' }), row({ message: 'b' }), row({ message: 'c' })]} />,
    )
    expect(text()).toContain('2 of 3 shown.')
    expect(view.container.querySelectorAll('tbody tr')).toHaveLength(2)
  })

  it('orders the rows with orderProblems', () => {
    view.draw(<ProblemsPanel problems={[row({ message: 'm', severity: 'message' }), row({ message: 'e' })]} />)
    expect(cells(0)[1]).toBe('e')
  })

  it('shows two rows with equal content', () => {
    view.draw(<ProblemsPanel problems={[row({ message: 'same' }), row({ message: 'same' })]} />)
    expect(view.container.querySelectorAll('tbody tr')).toHaveLength(2)
  })

  describe('with onGoTo', () => {
    const entityRow = row({
      message: 'bad value',
      file: 'state.json',
      line: 3,
      column: 12,
      thing: { kind: 'entity', entity: 'e_1', label: 'Entity e_1' },
    })
    const bareRow = row({ message: 'no file', severity: 'warning' })
    const found = (kind: 'entity' | 'asset' | 'type' | 'code'): PlaceResult => ({
      found: true,
      label: 'Thing X',
      place:
        kind === 'entity' ? { kind, entity: 'e_1' }
        : kind === 'asset' ? { kind, asset: 'a_1' }
        : kind === 'type' ? { kind, componentType: 'ct_1' }
        : { kind, componentType: 'ct_1', file: 'scripts/A.ts' },
    })
    const bodyRows = () => Array.from(view.container.querySelectorAll<HTMLElement>('tbody tr'))
    const status = () => view.container.querySelector('[role="status"]')
    const copyButton = () =>
      Array.from(view.container.querySelectorAll('button')).find((button) => button.textContent === 'Copy location')
    const press = (element: Element | undefined, key: string) => {
      act(() => {
        element?.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true }))
      })
    }
    const click = (element: Element | undefined) => {
      act(() => {
        ;(element as HTMLElement).click()
      })
    }

    it('selects the row on a click and calls onGoTo one time with the problem', () => {
      const onGoTo = vi.fn((): PlaceResult => found('entity'))
      view.draw(<ProblemsPanel problems={[entityRow]} onGoTo={onGoTo} />)
      expect(status()).toBeNull()
      click(bodyRows()[0])
      expect(onGoTo).toHaveBeenCalledTimes(1)
      expect(onGoTo).toHaveBeenCalledWith(entityRow)
      expect(bodyRows()[0].getAttribute('aria-selected')).toBe('true')
    })

    it.each([
      ['entity', 'Shown in the product panel: Thing X'],
      ['asset', 'Shown in the assets: Thing X'],
      ['type', 'Shown in the component type: Thing X'],
      ['code', 'Shown in the component type: Thing X'],
    ] as const)('shows the text of a %s place', (kind, text) => {
      view.draw(<ProblemsPanel problems={[entityRow]} onGoTo={() => found(kind)} />)
      click(bodyRows()[0])
      expect(status()?.textContent).toContain(text)
    })

    it('shows the text of a place that is gone, and of a row with no place', () => {
      const result: PlaceResult = { found: false, text: 'Entity e_1 is not on the page now.' }
      view.draw(<ProblemsPanel problems={[entityRow]} onGoTo={() => result} />)
      click(bodyRows()[0])
      expect(status()?.textContent).toContain('Entity e_1 is not on the page now.')
      view.draw(
        <ProblemsPanel
          problems={[entityRow]}
          onGoTo={() => ({ found: false, text: 'This problem has no place on the page.' })}
        />,
      )
      click(bodyRows()[0])
      expect(status()?.textContent).toContain('This problem has no place on the page.')
    })

    it('keeps the focus on the row after Enter', () => {
      view.draw(<ProblemsPanel problems={[entityRow, bareRow]} onGoTo={() => found('entity')} />)
      bodyRows()[0].focus()
      press(bodyRows()[0], 'Enter')
      expect(bodyRows()[0].getAttribute('aria-selected')).toBe('true')
      expect(document.activeElement).toBe(bodyRows()[0])
    })

    it('copies file and line, file alone, and says so', async () => {
      const writeText = vi.fn(() => Promise.resolve())
      vi.stubGlobal('navigator', { clipboard: { writeText } })
      try {
        view.draw(<ProblemsPanel problems={[entityRow]} onGoTo={() => found('entity')} />)
        click(bodyRows()[0])
        await act(async () => {
          copyButton()?.click()
          await Promise.resolve()
        })
        expect(writeText).toHaveBeenCalledWith('state.json:3')
        expect(status()?.textContent).toContain('Copied state.json:3.')
        view.draw(
          <ProblemsPanel
            key='file-only'
            problems={[row({ message: 'm', file: 'tasks/Fetch.ts' })]}
            onGoTo={() => found('entity')}
            initialSelected={problemKey(row({ message: 'm', file: 'tasks/Fetch.ts' }))}
          />,
        )
        await act(async () => {
          copyButton()?.click()
          await Promise.resolve()
        })
        expect(writeText).toHaveBeenLastCalledWith('tasks/Fetch.ts')
        expect(status()?.textContent).toContain('Copied tasks/Fetch.ts.')
      } finally {
        vi.unstubAllGlobals()
      }
    })

    it('says that the location cannot be copied when the clipboard rejects', async () => {
      vi.stubGlobal('navigator', { clipboard: { writeText: () => Promise.reject(new Error('no')) } })
      try {
        view.draw(<ProblemsPanel problems={[entityRow]} onGoTo={() => found('entity')} />)
        click(bodyRows()[0])
        await act(async () => {
          copyButton()?.click()
          await Promise.resolve()
        })
        expect(status()?.textContent).toContain('The location cannot be copied.')
      } finally {
        vi.unstubAllGlobals()
      }
    })

    it('says that the location cannot be copied with no clipboard', async () => {
      vi.stubGlobal('navigator', {})
      try {
        view.draw(<ProblemsPanel problems={[entityRow]} onGoTo={() => found('entity')} />)
        click(bodyRows()[0])
        await act(async () => {
          copyButton()?.click()
          await Promise.resolve()
        })
        expect(status()?.textContent).toContain('The location cannot be copied.')
      } finally {
        vi.unstubAllGlobals()
      }
    })

    it('shows no Copy location for a row with no file', () => {
      view.draw(<ProblemsPanel problems={[bareRow]} onGoTo={() => found('entity')} />)
      click(bodyRows()[0])
      expect(status()).not.toBeNull()
      expect(copyButton()).toBeUndefined()
    })

    it('shows the label of the file and the line when the place has the label of the file', () => {
      const result: PlaceResult = { found: true, place: { kind: 'type', componentType: 'ct_1' }, label: 'state.json:3' }
      view.draw(<ProblemsPanel problems={[entityRow]} onGoTo={() => result} />)
      click(bodyRows()[0])
      expect(status()?.textContent).toContain('Shown in the component type: state.json:3')
    })

    it('keeps the selection on a new list with the same key, and drops it when the key leaves', () => {
      const other = row({ message: 'other' })
      view.draw(<ProblemsPanel problems={[entityRow, other]} onGoTo={() => found('entity')} />)
      click(bodyRows().find((each) => each.textContent.includes('bad value')))
      view.draw(
        <ProblemsPanel
          problems={[{ ...entityRow }, other, row({ message: 'third' })]}
          onGoTo={() => found('entity')}
        />,
      )
      expect(view.container.querySelector('tr[aria-selected="true"]')?.textContent).toContain('bad value')
      expect(status()).not.toBeNull()
      view.draw(<ProblemsPanel problems={[other]} onGoTo={() => found('entity')} />)
      expect(view.container.querySelector('tr[aria-selected="true"]')).toBeNull()
      expect(status()).toBeNull()
      view.draw(<ProblemsPanel problems={[entityRow, other]} onGoTo={() => found('entity')} />)
      expect(view.container.querySelector('tr[aria-selected="true"]')).toBeNull()
      expect(status()).toBeNull()
    })

    it('shows initialSelected as selected with its line', () => {
      view.draw(
        <ProblemsPanel
          problems={[entityRow, bareRow]}
          onGoTo={() => found('asset')}
          initialSelected={problemKey(bareRow)}
        />,
      )
      expect(view.container.querySelector('tr[aria-selected="true"]')?.textContent).toContain('no file')
      expect(status()?.textContent).toContain('Shown in the assets: Thing X')
    })

    it('shows the panel of the previous change with no onGoTo', () => {
      view.draw(<ProblemsPanel problems={[entityRow]} />)
      expect(view.container.querySelector('table')?.getAttribute('role')).toBeNull()
      click(bodyRows()[0])
      expect(status()).toBeNull()
      expect(view.container.querySelector('[role="region"]')?.getAttribute('tabindex')).toBe('0')
    })

    it('shows two rows with equal content with their own keys', () => {
      const onGoTo = vi.fn((): PlaceResult => found('entity'))
      view.draw(<ProblemsPanel problems={[row({ message: 'same' }), row({ message: 'same' })]} onGoTo={onGoTo} />)
      click(bodyRows()[1])
      expect(bodyRows().map((each) => each.getAttribute('aria-selected'))).toEqual(['false', 'true'])
    })
  })
})

describe('ProblemsPanel filters and sort', () => {
  const view = useRender()
  const text = () => view.container.textContent
  const bodyRows = () => Array.from(view.container.querySelectorAll<HTMLElement>('tbody tr'))
  const messages = () => bodyRows().map((each) => each.querySelectorAll('td')[1].textContent)
  const button = (name: string | RegExp) =>
    Array.from(view.container.querySelectorAll<HTMLButtonElement>('button')).find((each) =>
      typeof name === 'string' ? each.textContent.replace(/^✓/, '').trim() === name : name.test(each.textContent),
    )
  const box = () => view.container.querySelector<HTMLInputElement>('input[type="search"]')
  const click = (element: Element | undefined) => {
    act(() => {
      ;(element as HTMLElement).click()
    })
  }
  const type = (value: string) => {
    const input = box()
    if (input === null) {
      throw new Error('no text box')
    }
    act(() => {
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')?.set?.call(input, value)
      input.dispatchEvent(new Event('input', { bubbles: true }))
    })
  }

  const guide: ProductProblem[] = [
    row({
      message: 'Count failed in tick: no coin left',
      source: 'run',
      file: 'Count.ts',
      line: 3,
      thing: { kind: 'entity', entity: 'e_1', label: 'Entity e_99969ed3 · Counter' },
    }),
    row({ message: 'the text is not valid JSON', file: 'state.json', line: 3, column: 12 }),
    row({ message: 'warn a', severity: 'warning', file: 'a.json' }),
    row({ message: 'warn b', severity: 'warning', file: 'b.json' }),
    row({ message: 'warn coin', severity: 'warning', file: 'c.json' }),
    row({ message: 'note', severity: 'message' }),
  ]

  const off = (...severities: ('error' | 'warning' | 'message')[]): ProblemView => ({
    ...START_VIEW,
    severities: {
      ...START_VIEW.severities,
      ...Object.fromEntries(severities.map((severity) => [severity, false])),
    },
  })

  // Holds the view in state, like the page.
  const Held = ({
    problems = guide,
    start = START_VIEW,
    scope,
    onView,
    limit,
    onGoTo,
  }: {
    problems?: readonly ProductProblem[]
    start?: ProblemView
    scope?: ProblemScope
    onView?: (view: ProblemView) => void
    limit?: number
    onGoTo?: () => PlaceResult
  }) => {
    const [current, setCurrent] = useState(start)
    return (
      <ProblemsPanel
        problems={problems}
        view={current}
        scope={scope}
        {...(limit !== undefined && { limit })}
        {...(onGoTo && { onGoTo })}
        onView={(next) => {
          onView?.(next)
          setCurrent(next)
        }}
      />
    )
  }

  describe('the bar', () => {
    it('is a group Filters with the controls in the order of the design', () => {
      view.draw(<ProblemsPanel problems={guide} view={START_VIEW} onView={vi.fn()} />)
      const group = view.container.querySelector('[role="group"][aria-label="Filters"]')
      expect(group).not.toBeNull()
      const controls = Array.from(group?.querySelectorAll('button, input') ?? [])
      expect(controls.map((each) => each.getAttribute('aria-label') ?? each.textContent)).toEqual([
        '✓Errors 2',
        '✓Warnings 3',
        '✓Messages 1',
        'Filter problems',
        'Selected entity only',
      ])
    })

    it('has the text box with the name and the placeholder Filter problems and no label', () => {
      view.draw(<ProblemsPanel problems={guide} view={START_VIEW} onView={vi.fn()} />)
      expect(box()?.getAttribute('aria-label')).toBe('Filter problems')
      expect(box()?.placeholder).toBe('Filter problems')
      expect(view.container.querySelector('label')).toBeNull()
    })

    it('counts the buttons from the full list, also with a filter on', () => {
      view.draw(<ProblemsPanel problems={guide} view={off('error')} onView={vi.fn()} />)
      expect(button('Errors 2')?.getAttribute('aria-pressed')).toBe('false')
      expect(button('Warnings 3')?.getAttribute('aria-pressed')).toBe('true')
      expect(button('Messages 1')).toBeDefined()
    })

    it('calls onView with the severity off on a press', () => {
      const onView = vi.fn()
      view.draw(<ProblemsPanel problems={guide} view={START_VIEW} onView={onView} />)
      click(button('Warnings 3'))
      expect(onView).toHaveBeenCalledWith({ ...START_VIEW, severities: { error: true, warning: false, message: true } })
    })

    it('calls onView with the text and with entityOnly', () => {
      const onView = vi.fn()
      view.draw(<ProblemsPanel problems={guide} view={START_VIEW} onView={onView} />)
      type('coin')
      expect(onView).toHaveBeenLastCalledWith({ ...START_VIEW, text: 'coin' })
      click(button('Selected entity only'))
      expect(onView).toHaveBeenLastCalledWith({ ...START_VIEW, entityOnly: true })
    })

    it('filters the rows by severity and by text', () => {
      view.draw(<Held />)
      click(button('Warnings 3'))
      click(button('Messages 1'))
      expect(messages()).toEqual(['Count failed in tick: no coin left', 'the text is not valid JSON'])
      click(button('Warnings 3'))
      type('coin')
      expect(messages()).toEqual(['Count failed in tick: no coin left', 'warn coin'])
    })

    it('filters by the scope with entityOnly', () => {
      const scope: ProblemScope = (problem) => problem.file === 'a.json'
      view.draw(<Held scope={scope} />)
      click(button('Selected entity only'))
      expect(messages()).toEqual(['warn a'])
    })
  })

  describe('the lines', () => {
    it('shows `2 of 6 shown.` with Clear filters when two rows show', () => {
      view.draw(<Held start={off('warning', 'message')} />)
      expect(text()).toContain('2 of 6 shown.')
      expect(button('Clear filters')).toBeDefined()
    })

    it('shows `100 of 130 shown.` with no button for the limit alone', () => {
      const many = Array.from({ length: 130 }, (_, index) => row({ message: `m${String(index).padStart(3, '0')}` }))
      view.draw(<Held problems={many} />)
      expect(text()).toContain('100 of 130 shown.')
      expect(button('Clear filters')).toBeUndefined()
    })

    it('shows no shown line when no row is hidden', () => {
      view.draw(<Held />)
      expect(text()).not.toContain('shown.')
    })

    it('shows the empty state of a text with no row, with Clear filters and no table', () => {
      view.draw(<Held start={{ ...START_VIEW, text: 'zzz' }} />)
      expect(text()).toContain('No problem matches the filters.')
      expect(button('Clear filters')).toBeDefined()
      expect(view.container.querySelector('table')).toBeNull()
      expect(text()).not.toContain('No problems.')
    })

    it('shows the text of no entity when entityOnly is on with no scope', () => {
      view.draw(<Held start={{ ...START_VIEW, entityOnly: true }} />)
      expect(text()).toContain('No entity of the product is selected.')
      expect(button('Clear filters')).toBeDefined()
      expect(view.container.querySelector('table')).toBeNull()
    })

    it('shows `No problems.` with an empty list and a filter on, and no Clear filters', () => {
      view.draw(<Held problems={[]} start={off('error')} />)
      expect(text()).toContain('No problems.')
      expect(text()).not.toContain('No problem matches')
      expect(view.container.querySelector('table')).toBeNull()
      expect(button('Clear filters')).toBeUndefined()
    })
  })

  describe('Clear filters', () => {
    it('keeps the sort, sets each filter of START_VIEW, and focuses the text box', () => {
      const onView = vi.fn()
      const start: ProblemView = {
        severities: { error: true, warning: false, message: true },
        text: 'coin',
        entityOnly: true,
        sort: { column: 'file', direction: 'descending' },
      }
      view.draw(<Held start={start} scope={() => true} onView={onView} />)
      click(button('Clear filters'))
      expect(onView).toHaveBeenCalledWith({ ...START_VIEW, sort: start.sort })
      expect(document.activeElement).toBe(box())
      expect(box()?.value).toBe('')
      expect(text()).not.toContain('shown.')
    })
  })

  describe('the sort', () => {
    it('calls onView with nextSort on a header click, and shows the direction', () => {
      const onView = vi.fn()
      view.draw(<Held onView={onView} />)
      click(button('Message'))
      expect(onView).toHaveBeenLastCalledWith({ ...START_VIEW, sort: { column: 'message', direction: 'ascending' } })
      click(button(/^Message/))
      expect(onView).toHaveBeenLastCalledWith({ ...START_VIEW, sort: { column: 'message', direction: 'descending' } })
      expect(view.container.querySelector('th[aria-sort="descending"]')?.textContent).toContain('Message')
    })

    it('sorts the rows by File with no file last', () => {
      view.draw(<Held start={{ ...START_VIEW, sort: { column: 'file', direction: 'descending' } }} />)
      expect(messages().slice(0, 2)).toEqual(['the text is not valid JSON', 'warn coin'])
      expect(messages().at(-1)).toBe('note')
    })
  })

  describe('the selection of the rows that show', () => {
    const goTo = (): PlaceResult => ({ found: false, text: 'No place.' })
    const select = (name: string) => {
      click(bodyRows().find((each) => each.textContent.includes(name)))
    }

    it('leaves when a filter hides the selected row', () => {
      view.draw(<Held onGoTo={goTo} />)
      select('the text is not valid JSON')
      expect(view.container.querySelector('tr[aria-selected="true"]')).not.toBeNull()
      expect(view.container.querySelector('[role="status"]')).not.toBeNull()
      click(button('Errors 2'))
      expect(view.container.querySelector('tr[aria-selected="true"]')).toBeNull()
      expect(view.container.querySelector('[role="status"]')).toBeNull()
      click(button('Errors 2'))
      expect(view.container.querySelector('tr[aria-selected="true"]')).toBeNull()
    })

    it('stays when a filter keeps the selected row', () => {
      view.draw(<Held onGoTo={goTo} />)
      select('the text is not valid JSON')
      click(button('Warnings 3'))
      expect(view.container.querySelector('tr[aria-selected="true"]')?.textContent).toContain('not valid JSON')
    })

    it('leaves when a sort moves the selected row past the limit', () => {
      view.draw(<Held onGoTo={goTo} limit={2} />)
      select('the text is not valid JSON')
      click(button(/^Severity/))
      click(button(/^Severity/))
      expect(messages()).toHaveLength(2)
      expect(view.container.querySelector('tr[aria-selected="true"]')).toBeNull()
      expect(view.container.querySelector('[role="status"]')).toBeNull()
    })
  })

  describe('with no view', () => {
    it('shows the rows with the sort Severity ascending', () => {
      view.draw(<ProblemsPanel problems={[...guide].reverse()} />)
      expect(messages()[0]).toBe('Count failed in tick: no coin left')
      expect(messages().at(-1)).toBe('note')
      expect(view.container.querySelector('th[aria-sort="ascending"]')?.textContent).toContain('Severity')
      expect(button('Errors 2')?.getAttribute('aria-pressed')).toBe('true')
    })
  })
})
